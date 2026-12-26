#!/usr/bin/env python3
"""Media server dashboard and 3D office for a Proxmox homelab. Standard library only.

Runs in its own LXC (or any Linux box) and watches everything from the outside over the network:
the Proxmox host through its API (read-only token), and Radarr, Sonarr, Prowlarr, Bazarr, SABnzbd and any
other app you add, wherever they run (other LXCs, Docker, VMs). API keys and the Proxmox token stay on the
server; only the fields picked out below reach the browser.

    python3 server.py          run; without a finished setup it opens the setup wizard at /setup
    python3 server.py --demo   made-up data, for trying it out or taking screenshots

Settings live in $MSD_DATA/config.json (default: next to this file), written by the setup wizard.
"""
import base64
import hashlib
import hmac
import ipaddress
import html
import http.client
import http.cookies
import itertools
import json
import os
import queue
import re
import secrets
import shutil
import signal
import socket
import ssl
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import deque
from datetime import datetime, timedelta, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import history as historymod
import live as livemod

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.environ.get("MSD_DATA") or HERE
DEMO = "--demo" in sys.argv
CONFIG_FILE = os.path.join(DATA, "config.json")
SECRET_FILE = os.path.join(DATA, ".secret")
SETUP_TOKEN_FILE = os.path.join(DATA, "setup-token.txt")
try:
    with open(os.path.join(HERE, "VERSION"), encoding="utf-8") as _f:
        VERSION = _f.read().strip()
except OSError:
    VERSION = "0.0.0-dev"
os.makedirs(DATA, exist_ok=True)
# Changes with every start: open pages reload once after a restart (saved settings, update) without F5.
BOOT = str(int(time.time() * 1000))


def load_config():
    try:
        with open(CONFIG_FILE, encoding="utf-8") as f:
            return json.load(f)
    except OSError:
        return {}
    except ValueError as e:
        sys.exit(f"{CONFIG_FILE} is not valid JSON: {e}")


CONFIG = load_config()
# The environment wins over config.json (Docker: MSD_PORT, MSD_BIND, MSD_TRUSTED_PROXIES).
PORT = int(os.environ.get("MSD_PORT") or CONFIG.get("port") or 8900)
BIND = os.environ.get("MSD_BIND") or CONFIG.get("bind") or "0.0.0.0"
TITLE = CONFIG.get("title") or "Media Server Dashboard"
AUTH = CONFIG.get("auth") or {}
SETUP_DONE = bool(AUTH.get("user") and AUTH.get("hash"))
# Requests from these addresses are a reverse proxy (Caddy in the LXC): the real client is in X-Forwarded-For.


class Networks:
    """Addresses and ranges ("172.18.0.1", "172.16.0.0/12", "fd00::/8"); `ip in Networks(...)` checks against all of them.
    Docker gives a network a new gateway when it is created again, so a range keeps working where an address wouldn't."""

    def __init__(self, entries):
        self.nets = []
        for e in entries:
            try:
                self.nets.append(ipaddress.ip_network(str(e).strip(), strict=False))
            except ValueError:
                print(f"trusted proxies: ignoring {str(e)[:60]!r}, not an address or range", flush=True)

    def __contains__(self, ip):
        try:
            a = ipaddress.ip_address(ip)
        except ValueError:
            return False
        a = getattr(a, "ipv4_mapped", None) or a  # ::ffff:172.18.0.1 on a dual-stack socket
        return any(a.version == n.version and a in n for n in self.nets)

    def __bool__(self):
        return bool(self.nets)


TRUSTED_PROXIES = Networks(list(CONFIG.get("trusted_proxies") or []) + [p for p in os.environ.get("MSD_TRUSTED_PROXIES", "").split(",") if p.strip()])
INTERNET_CHECK = CONFIG.get("internet_check") or "1.1.1.1:443"
# Behind the user's own reverse proxy (Nginx Proxy Manager, Traefik …) in front of the LXC's Caddy:
# Caddy then only serves HTTP and hands on what that proxy said about the visitor (see caddy_site).
BEHIND_PROXY = bool(CONFIG.get("behind_proxy"))
WATCH_GUESTS = [str(g) for g in CONFIG.get("watch_guests") or []]
STORAGES = CONFIG.get("storages") or []  # empty: every active storage on the node
PVE = CONFIG.get("proxmox") or {}
HOME = CONFIG.get("home") or {}
GAME = CONFIG.get("game") or {}
VPN = CONFIG.get("vpn") or {}  # {"enabled", "mode", "home_asn", "home_provider", "gluetun_url", "gluetun_key"}: see the VPN check
WEBHOOK_TOKEN = CONFIG.get("webhook_token") or ""
settings_updates = lambda: CONFIG.get("updates") or {}
LIVE = livemod.Live(DATA, enabled=GAME.get("enabled", True))
STATS = historymod.Recorder(os.path.join(DATA, "stats.json"))  # the long-term numbers for /stats
LIVE.next_id = max(LIVE.next_id, STATS.last_event + 1)  # after "Reset" and a restart the numbering would start over, and the statistics count by it
STARTED = time.time()
# The root-owned update service (scripts/install-in-container.sh): its settings, and where it takes requests.
UPDATER_CONF = os.environ.get("MSD_UPDATER_CONF") or "/etc/media-server-dashboard/updater.json"
UPDATE_DIR = os.path.join(DATA, "updater")
MODE = os.environ.get("MSD_MODE") or ""  # "docker" in the container image
# Where releases come from. Without the update service (Docker, by hand) the app only says that one is out.
RELEASE_REPO = os.environ.get("MSD_UPDATE_REPO", "freelancer381/media-server-dashboard-extended")
notice = {}

# The apps the dashboard knows by heart. Anything else is a custom app: "arr" (Lidarr, Readarr, Whisparr...)
# or "generic" (any HTTP API with a status URL).
BUILTIN = {
    "radarr": {"name": "Radarr", "kind": "radarr", "api": "v3", "port": 7878},
    "sonarr": {"name": "Sonarr", "kind": "sonarr", "api": "v3", "port": 8989},
    "prowlarr": {"name": "Prowlarr", "kind": "prowlarr", "api": "v1", "port": 9696},
    "bazarr": {"name": "Bazarr", "kind": "bazarr", "api": "", "port": 6767},
    "sabnzbd": {"name": "SABnzbd", "kind": "sabnzbd", "api": "", "port": 8080},
    "nzbget": {"name": "NZBGet", "kind": "nzbget", "api": "", "port": 6789},
    # rdtclient (Real-Debrid / AllDebrid) speaks qBittorrent's Web API, so one reader covers both.
    "qbittorrent": {"name": "qBittorrent", "kind": "qbittorrent", "api": "", "port": 8080},
    "rdtclient": {"name": "rdtclient", "kind": "qbittorrent", "api": "", "port": 6500},
    # The media servers: who is watching what, the latest watched, the library (fill the Home Cinema card and the office's TV).
    # With both set up, Jellyfin fills the card; each one's worker still shows what it is streaming.
    "jellyfin": {"name": "Jellyfin", "kind": "jellyfin", "api": "", "port": 8096},
    "plex": {"name": "Plex", "kind": "plex", "api": "", "port": 32400},
}
MEDIA_KEYS = ("jellyfin", "plex")  # in the order they fill the Home Cinema card
# The download clients. Any number of them may be set up; the download card, graph and the office's parcel
# pile show them together (state["sab"]), each one's own state is in dl_state.
DL_KEYS = ("sabnzbd", "nzbget", "qbittorrent", "rdtclient")
# These sign in with user and password, and may run without one (qBittorrent's "bypass for localhost/subnets").
LOGIN_KEYS = ("nzbget", "qbittorrent", "rdtclient")


def make_app(key, a, base=None):
    base = base or {}
    url = (a.get("url") or "").rstrip("/")
    u = urllib.parse.urlparse(url)
    return {
        "key": key, "name": a.get("name") or base.get("name") or key, "kind": base.get("kind") or a.get("kind") or "generic",
        "api": a.get("api_version") or base.get("api", "v1"), "url": url, "api_key": a.get("api_key") or "",
        "host": u.hostname, "port": u.port or (443 if u.scheme == "https" else 80), "verify": a.get("verify_tls", True),
        "auth": a.get("auth") or ("query" if base.get("kind") == "sabnzbd" else "header"),
        "auth_name": a.get("auth_name") or {"bazarr": "X-API-KEY", "jellyfin": "X-Emby-Token", "plex": "X-Plex-Token"}.get(base.get("kind"), "X-Api-Key"),
        "health_path": a.get("health_path") or "/",
        "username": a.get("username") or "",  # NZBGet and qBittorrent sign in with user and password
        # Where the app's own web interface opens from the office (the API address unless set separately).
        "web_url": (a.get("web_url") or url).rstrip("/"),
    }


def try_app(key, a, base=None):
    """[app], or [] for a saved address nobody can read: the service starts anyway, so it can be corrected."""
    try:
        return [make_app(key, a, base)]
    except ValueError as e:
        print(f"{key}: left out, its address is not valid ({e})", flush=True)
        return []


def configured_apps(cfg):
    apps = []
    for key, base in BUILTIN.items():
        a = (cfg.get("apps") or {}).get(key) or {}
        # NZBGet and qBittorrent may run without a password; every other app needs its API key.
        if a.get("url") and (a.get("api_key") or key in LOGIN_KEYS) and a.get("enabled", True):
            apps += try_app(key, a, base)
    for i, a in enumerate(cfg.get("custom_apps") or []):
        if a.get("url") and a.get("name") and a.get("enabled", True):
            apps += try_app("custom-" + re.sub(r"[^a-z0-9]+", "-", a["name"].lower()).strip("-"), a)
    return apps


APPS = configured_apps(CONFIG)
BY_KIND = {a["key"]: a for a in APPS if a["key"] in BUILTIN}  # the built-in apps by their key (= kind, except rdtclient)
DOWNLOADERS = [BY_KIND[k] for k in DL_KEYS if k in BY_KIND]
DL_NAMES = {a["name"] for a in DOWNLOADERS}

PAGES = {"/": "office.html", "/dashboard": "index.html", "/stats": "stats.html"}  # the office is the start; the dashboard on request
# Served without a sign-in: browsers fetch a web app's manifest and icons without the login cookie.
SEASON_FILES = ("winter", "newyear", "spring", "summer", "autumn", "halloween")  # the office's seasonal editions
STATIC = {"/kiosk.js": ("kiosk.js", "text/javascript; charset=utf-8"), **{f"/{n}.js": (f"{n}.js", "text/javascript; charset=utf-8") for n in ("scenery", "street", "life", "snow", *SEASON_FILES)}, "/icon-180.png": ("icons/icon-180.png", "image/png"),
          "/icon-192.png": ("icons/icon-192.png", "image/png"), "/icon-512.png": ("icons/icon-512.png", "image/png"),
          "/icon-maskable-512.png": ("icons/icon-maskable-512.png", "image/png")}
MANIFEST = {"name": "Media Server Dashboard", "short_name": "Dashboard", "start_url": "/?app", "scope": "/", "display": "fullscreen",
            "display_override": ["fullscreen", "standalone"], "background_color": "#0a0e1a", "theme_color": "#0a0e1a", "orientation": "any",
            "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png"},
                      {"src": "/icon-maskable-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}
VENDOR = {"/vendor/three.module.min.js": "three.module.min.js", "/vendor/OrbitControls.js": "OrbitControls.js", "/vendor/RoundedBoxGeometry.js": "RoundedBoxGeometry.js"}  # the 3D office's library, served as-is
POSTER_HOSTS = ("https://image.tmdb.org/", "https://artworks.thetvdb.com/")
poster_cache = {}
poster_lock = threading.Lock()
MAX_ATTEMPTS = 8
LOCKOUT = 5 * 60

TICK = 2            # seconds between system samples
KEEP = 150          # samples kept: 5 minutes

history = {k: deque(maxlen=KEEP) for k in ("t", "cpu", "mem", "rx", "tx", "disk", "sab")}
state = {"system": {}, "services": [], "cinema": {"enabled": False, "profiles": [], "streams": [], "watched": [], "missing_drives": []},
         "sab": {"ok": False}, "radarr": {"ok": False}, "sonarr": {"ok": False}, "prowlarr": {"ok": False}, "bazarr": {"ok": False},
         "jellyfin": {"ok": None}, "plex": {"ok": None}, "vpn": {"status": "unknown"},  # not asked yet (the alert check runs before the first read)
         "custom": {}, "activity": {}, "network": {}, "disks": [], "proxmox": {"ok": None, "guests": []}}
for _k in BUILTIN:  # apps that aren't set up say so, instead of looking broken
    if _k not in BY_KIND and _k not in DL_KEYS:
        state[_k] = {"ok": False, "off": True}
dl_state = {}  # download client key -> its own state, in the shape of state["sab"]
state["sab"] = {"ok": False, "off": not DOWNLOADERS, "client": " + ".join(a["name"] for a in DOWNLOADERS) or "SABnzbd"}


# ---------- HTTP ----------
def ssl_context(verify=True, ca_file=None):
    if verify is False:
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        return ctx
    return ssl.create_default_context(cafile=ca_file) if ca_file else ssl.create_default_context()


DEFAULT_SSL = ssl_context()
INSECURE_SSL = ssl_context(False)
FAIL = (OSError, ValueError, KeyError, TypeError, IndexError, AttributeError, http.client.HTTPException, urllib.error.URLError)


class KeepKeysHome(urllib.request.HTTPRedirectHandler):
    """Follows redirects, but an app's key stays with the app: the same address, or the same host moving up to
    https. Another port on the host is another service."""

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        new = super().redirect_request(req, fp, code, msg, headers, newurl)
        if new:
            was, now = origin_of(req.full_url), origin_of(new.full_url)
            if not was or not now or not (now == was or (now[1] == was[1] and (was[0], now[0]) == ("http", "https"))):
                for k in list(new.headers):
                    if k.lower() not in ("accept", "user-agent"):
                        del new.headers[k]
        return new


openers = {}  # one per certificate setting


def fetch(req, timeout, context=None):
    context = context or DEFAULT_SSL
    if context not in (DEFAULT_SSL, INSECURE_SSL):
        return urllib.request.build_opener(urllib.request.HTTPSHandler(context=context), KeepKeysHome).open(req, timeout=timeout)
    if context not in openers:
        openers[context] = urllib.request.build_opener(urllib.request.HTTPSHandler(context=context), KeepKeysHome)
    return openers[context].open(req, timeout=timeout)


def whole(v):
    """A count from an app's answer as a number, whatever it sent."""
    try:
        return max(0, int(float(v or 0)))
    except (TypeError, ValueError, OverflowError):
        return 0


def http_get(url, headers=None, timeout=6, context=None, raw=False):
    req = urllib.request.Request(url, headers={"Accept": "application/json", **(headers or {})})
    with fetch(req, timeout, context) as r:
        return r.read(65536) if raw else json.load(r, parse_constant=lambda _: None)  # NaN would break the pages' JSON


def app_url(a, path):
    """Full URL and headers for a request to one app's API. `path` is relative to the API root."""
    headers = {}
    if a["kind"] == "sabnzbd":
        return f"{a['url']}/api?output=json&apikey={urllib.parse.quote(a['api_key'])}&mode={path}", headers
    if a["kind"] in ("radarr", "sonarr", "prowlarr", "arr"):
        url = f"{a['url']}/api/{a['api']}/{path}"
    elif a["kind"] == "bazarr":
        url = f"{a['url']}/api/{path}"
    else:
        url = a["url"] + "/" + path.lstrip("/")
    if a["api_key"] and a["auth"] == "query":
        url += ("&" if "?" in url else "?") + f"{urllib.parse.quote(a['auth_name'])}={urllib.parse.quote(a['api_key'])}"
    elif a["api_key"] and a["auth"] == "header":
        headers[a["auth_name"]] = a["api_key"]
    return url, headers


def app_get(a, path, timeout=6, raw=False):
    """GET one of the apps' APIs. Raises on any failure; the callers catch it."""
    url, headers = app_url(a, path)
    return http_get(url, headers, timeout=timeout, context=DEFAULT_SSL if a["verify"] else INSECURE_SSL, raw=raw)


def reachable(host, port, timeout=3):
    """Milliseconds to open a TCP connection, or None. Works unprivileged, unlike ping."""
    started = time.time()
    try:
        with socket.create_connection((host, port), timeout=timeout):
            return (time.time() - started) * 1000
    except (OSError, TypeError, ValueError, OverflowError):
        return None


# ---------- the Proxmox host, every couple of seconds ----------
def pve_get(p, path, timeout=5):
    ctx = ssl_context(p.get("verify_tls", True), p.get("ca_file") or None)
    url = p["url"].rstrip("/") + "/api2/json/" + path.lstrip("/")
    return http_get(url, {"Authorization": f"PVEAPIToken={p['token_id']}={p['token_secret']}"}, timeout=timeout, context=ctx)["data"]


pve = lambda path, timeout=5: pve_get(PVE, path, timeout)


class Counter:
    """Turns ever-growing byte counters into a rate. Proxmox refreshes guest counters only every ~10 s,
    so a rate is worked out when the total moves and held until it moves again."""

    def __init__(self):
        self.total = self.at = None
        self.rate = 0.0

    def update(self, total, now):
        if self.total is None or total < self.total:  # first reading, or a guest restarted and its counter reset
            self.total, self.at = total, now
            return self.rate
        if total != self.total:
            self.rate = (total - self.total) / max(now - self.at, 0.5)
            self.total, self.at = total, now
        elif now - self.at > 25:  # nothing moved for a few refreshes: really idle
            self.rate = 0.0
        return self.rate


counters = {k: Counter() for k in ("rx", "tx", "disk")}
guest_counters = {}  # vmid -> {"rx": Counter, "tx": Counter}, for the start page tiles


def read_host():
    node = PVE["node"]
    st = pve(f"nodes/{node}/status")
    guests = pve("cluster/resources?type=vm")
    now = time.time()
    mine = [g for g in guests if g.get("node") == node]
    running = [g for g in mine if g.get("status") == "running"]
    # Host traffic as the sum of its guests': what the media apps download and serve.
    rx = counters["rx"].update(sum(g.get("netin", 0) for g in running), now)
    tx = counters["tx"].update(sum(g.get("netout", 0) for g in running), now)
    disk = counters["disk"].update(sum(g.get("diskread", 0) + g.get("diskwrite", 0) for g in running), now)

    mem = st.get("memory") or {}
    swap = st.get("swap") or {}
    total = mem.get("total") or 1
    cpu = float(st.get("cpu") or 0) * 100
    wait = float(st.get("wait") or 0) * 100
    info = st.get("cpuinfo") or {}
    state["system"].update(
        host=node, cpu_name=info.get("model", ""), cores=int(info.get("cpus") or 1),
        pve=st.get("pveversion", ""), kernel=(st.get("current-kernel") or {}).get("release") or st.get("kversion", ""),
        booted=int((now - float(st.get("uptime") or 0)) * 1000), speed_limit=100,
        cpu={"user": round(cpu - wait, 1), "system": round(wait, 1), "idle": round(100 - cpu, 1)},
        load=[float(x) for x in st.get("loadavg") or (0, 0, 0)],
        memory={"total": total, "used": mem.get("used", 0), "free_level": round((mem.get("free", total) / total) * 100),
                "swap_total": swap.get("total", 0), "swap_used": swap.get("used", 0)},
    )
    def rates(g):
        c = guest_counters.setdefault(g.get("vmid"), {"rx": Counter(), "tx": Counter()})
        if g.get("status") != "running":
            return 0, 0
        return round(c["rx"].update(g.get("netin", 0), now)), round(c["tx"].update(g.get("netout", 0), now))
    seen = state["proxmox"].get("guests") or []
    before = {g["id"]: g["status"] for g in seen}
    for g in mine:
        old = before.get(g.get("vmid"))
        if seen and old and old != g.get("status"):
            kind = "health" if g.get("status") != "running" else "recover"
            LIVE.emit("Proxmox", kind, f"{'LXC' if g.get('type') == 'lxc' else 'VM'} {g.get('vmid')} ({g.get('name') or '?'}) is now {g.get('status')}",
                      "warning" if kind == "health" else "success")
    state["proxmox"] = {"ok": True, "guests": sorted(({
        "id": g.get("vmid"), "name": g.get("name"), "type": g.get("type"), "status": g.get("status"),
        "cpu": round(float(g.get("cpu") or 0) * 100, 1), "mem": g.get("mem", 0), "maxmem": g.get("maxmem", 0),
        "uptime": g.get("uptime", 0), **dict(zip(("rx", "tx"), rates(g))),
    } for g in mine), key=lambda g: g["id"] or 0)}
    history["t"].append(int(now * 1000))
    history["cpu"].append(round(cpu))
    history["mem"].append(round(mem.get("used", 0) / total * 100, 1))
    history["rx"].append(round(rx))
    history["tx"].append(round(tx))
    history["disk"].append(round(disk))
    history["sab"].append(state["sab"].get("speed", 0))


# ---------- without Proxmox (Docker, Synology, by hand): the machine itself, from /proc ----------
# In a container /proc/stat, /proc/meminfo, /proc/loadavg and /proc/diskstats describe the whole host (unless
# lxcfs narrows them to the container, as in an LXC); /proc/net/dev is the container's own network.
local_cpu = {}
DISK_RE = re.compile(r"^(sd[a-z]+|hd[a-z]+|vd[a-z]+|xvd[a-z]+|nvme\d+n\d+|mmcblk\d+|md\d+|sata\d+|synoboot)$")


def read_local(proc="/proc"):
    now = time.time()
    with open(f"{proc}/stat", encoding="ascii") as f:
        cpu = [int(x) for x in f.readline().split()[1:]]
    busy, total = sum(cpu) - cpu[3] - (cpu[4] if len(cpu) > 4 else 0), sum(cpu)
    wait = cpu[4] if len(cpu) > 4 else 0
    last = local_cpu.get("last")
    local_cpu["last"] = (busy, total, wait)
    if last and total > last[1]:
        dt = total - last[1]
        use, io = (busy - last[0]) / dt * 100, (wait - last[2]) / dt * 100
    else:
        use = io = 0.0
    mem = {}
    with open(f"{proc}/meminfo", encoding="ascii") as f:
        for line in f:
            k, _, v = line.partition(":")
            mem[k] = int(v.split()[0]) * 1024 if v.split() else 0
    with open(f"{proc}/loadavg", encoding="ascii") as f:
        load = [float(x) for x in f.read().split()[:3]]
    with open(f"{proc}/uptime", encoding="ascii") as f:
        up = float(f.read().split()[0])
    rx = tx = 0
    with open(f"{proc}/net/dev", encoding="ascii") as f:
        for line in f.readlines()[2:]:
            name, _, rest = line.partition(":")
            v = rest.split()
            if name.strip() != "lo" and len(v) >= 9:
                rx += int(v[0]); tx += int(v[8])
    io_bytes = 0
    try:
        with open(f"{proc}/diskstats", encoding="ascii") as f:
            for line in f:
                v = line.split()
                if len(v) >= 10 and DISK_RE.match(v[2]):
                    io_bytes += (int(v[5]) + int(v[9])) * 512
    except OSError:
        pass
    if "model" not in local_cpu:
        local_cpu["model"] = ""
        try:
            with open(f"{proc}/cpuinfo", encoding="utf-8", errors="replace") as f:
                local_cpu["model"] = next((l.split(":", 1)[1].strip() for l in f if l.lower().startswith(("model name", "hardware", "processor\t:")) and ":" in l and not l.split(":", 1)[1].strip().isdigit()), "")
        except OSError:
            pass
    r_rx, r_tx, r_io = counters["rx"].update(rx, now), counters["tx"].update(tx, now), counters["disk"].update(io_bytes, now)
    total_mem = mem.get("MemTotal") or 1
    used = total_mem - mem.get("MemAvailable", mem.get("MemFree", 0))
    state["system"].update(
        # HOST_HOSTNAME: Unraid passes its server name to every container
        source="local", host=os.environ.get("MSD_HOST_NAME") or os.environ.get("HOST_HOSTNAME") or socket.gethostname(),
        cpu_name=local_cpu["model"], cores=os.cpu_count() or 1,
        pve="", kernel=os.uname().release, booted=int((now - up) * 1000), speed_limit=100,
        cpu={"user": round(use - io, 1), "system": round(io, 1), "idle": round(100 - use, 1)}, load=load,
        memory={"total": total_mem, "used": used, "free_level": round(mem.get("MemAvailable", 0) / total_mem * 100),
                "swap_total": mem.get("SwapTotal", 0), "swap_used": mem.get("SwapTotal", 0) - mem.get("SwapFree", 0)},
    )
    history["t"].append(int(now * 1000))
    history["cpu"].append(round(use))
    history["mem"].append(round(used / total_mem * 100, 1))
    history["rx"].append(round(r_rx))
    history["tx"].append(round(r_tx))
    history["disk"].append(round(r_io))
    history["sab"].append(state["sab"].get("speed", 0))


LOCAL_FS = {"ext2", "ext3", "ext4", "xfs", "btrfs", "zfs", "f2fs", "nfs", "nfs4", "cifs", "smb3", "fuse.mergerfs", "fuse.shfs", "exfat", "vfat", "ntfs3", "fuseblk"}


def read_local_disks(proc="/proc"):
    """The drives mounted here (in Docker: /data and the media folders), each one once."""
    disks, seen = [], set()
    with open(f"{proc}/mounts", encoding="utf-8", errors="replace") as f:
        mounts = [l.split()[:3] for l in f if len(l.split()) >= 3]
    # A share mounted at /mnt/... (Unraid's /mnt/user) names the drive better than /data on the same one.
    mounts.sort(key=lambda m: not m[1].startswith("/mnt/"))
    for dev, path, fs in mounts:
        path = path.replace("\\040", " ")
        if fs not in LOCAL_FS or path.startswith(("/etc/", "/proc", "/sys", "/dev")) or os.path.isfile(path):
            continue
        try:
            st, du = os.stat(path), shutil.disk_usage(path)
        except OSError:
            continue
        if st.st_dev in seen or not du.total:
            continue
        seen.add(st.st_dev)
        disks.append({"name": path, "total": du.total, "free": du.free})
    if STORAGES:
        disks = [d for d in disks if d["name"] in STORAGES] or disks
    state["disks"] = sorted(disks, key=lambda d: -d["total"])[:12]


def local_loop():
    while True:
        started = time.time()
        try:
            read_local()
        except (OSError, ValueError, IndexError) as e:
            print(f"local stats: {e}", flush=True)
            return  # not a Linux /proc: no host numbers then
        time.sleep(max(0.1, TICK - (time.time() - started)))


def system_loop():
    while True:
        started = time.time()
        try:
            read_host()
        except FAIL as e:
            state["proxmox"] = {"ok": False, "error": f"{type(e).__name__}: {e}"[:200], "guests": state["proxmox"].get("guests", [])}
        time.sleep(max(0.1, TICK - (time.time() - started)))


def looped(every, fn):
    def run():
        while True:
            try:
                fn()
            except Exception as e:  # one bad reading must not stop the dashboard
                print(f"{fn.__name__}: {type(e).__name__}: {e}", flush=True)
            time.sleep(every)
    threading.Thread(target=run, daemon=True).start()


def read_disks():
    disks = []
    for s in pve(f"nodes/{PVE['node']}/storage"):
        if not s.get("active") or not s.get("total"):
            continue
        if STORAGES and s.get("storage") not in STORAGES:
            continue
        disks.append({"name": s["storage"], "total": s["total"], "free": s.get("avail", s["total"] - s.get("used", 0))})
    state["disks"] = disks


def read_network():
    lan = ""
    try:  # which address this container uses to reach the Proxmox host (nothing is actually sent)
        target = urllib.parse.urlparse(PVE["url"]).hostname if PVE else "1.1.1.1"
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect((target, 9))
            lan = s.getsockname()[0]
    except OSError:
        pass
    host, _, port = INTERNET_CHECK.rpartition(":")
    ms = reachable(host, int(port))
    state["network"] = {"lan": lan, "vpn": False, "online": ms is not None, "ping": round(ms, 1) if ms is not None else None}


# ---------- the start page next to the office ----------
def tile_target(t):
    """host, port to check for a tile: its own "IP:port" if given, otherwise taken from its URL."""
    check = (t.get("check") or "").strip()
    if check:
        host, _, port = check.rpartition(":") if re.search(r":\d+$", check) else (check, "", "")
        return host.strip("[]"), int(port or 80)
    u = urllib.parse.urlparse(t.get("url") or "")
    return u.hostname, u.port or (443 if u.scheme == "https" else 80)


home_checks = {}


def read_home():
    out = {}
    for i, t in enumerate(HOME.get("tiles") or []):
        host, port = tile_target(t)
        ms = reachable(host, port, timeout=2) if host else None
        out[i] = {"up": ms is not None, "ms": round(ms) if ms is not None else None}
    home_checks.clear()
    home_checks.update(out)


def home_payload():
    if not HOME.get("enabled"):
        return {"enabled": False}
    guests = {str(g["id"]): g for g in state["proxmox"].get("guests", [])}
    tiles = []
    for i, t in enumerate(HOME.get("tiles") or []):
        g = guests.get(str(t.get("guest") or ""))
        tiles.append({
            "name": t.get("name"), "url": t.get("url") or "", "icon": t.get("icon") or "", "check": "%s:%s" % tile_target(t),
            **home_checks.get(i, {"up": None, "ms": None}),
            "guest": {k: g.get(k) for k in ("id", "name", "type", "status", "cpu", "mem", "maxmem", "rx", "tx", "uptime")} if g else None,
        })
    return {"enabled": True, "side": HOME.get("side", "right"), "layout": HOME.get("layout", "grid"), "tiles": tiles}


# ---------- apps ----------
def read_services():
    """Does each app accept connections on its port?"""
    out = []
    for a in APPS:
        ms = reachable(a["host"], a["port"])
        out.append({"name": a["name"], "key": a["key"], "url": a["web_url"], "up": ms is not None, "ms": None if ms is None else round(ms, 1)})
    state["services"] = out


def poster(item):
    for img in item.get("images", []):
        if img.get("coverType") == "poster" and str(img.get("remoteUrl", "")).startswith("https://"):
            return img["remoteUrl"]
    return None


arr_slow = {}
arr_seen = {}  # what was already in each app's "recently added", so only new arrivals become events


def read_arr(kind):
    a = BY_KIND.get(kind)
    if not a:
        return
    movies = kind == "radarr"
    get = lambda p: app_get(a, p)
    include = "includeMovie=true" if movies else "includeSeries=true&includeEpisode=true"
    try:
        slow = arr_slow.get(kind)
        if not slow or time.time() - slow["at"] > 60:
            start = datetime.now(timezone.utc)
            end = start + timedelta(days=14)
            fmt = "%Y-%m-%dT%H:%M:%SZ"
            slow = {
                "at": time.time(), "status": get("system/status"), "health": get("health"), "roots": get("rootfolder"),
                "missing": get("wanted/missing?pageSize=1"),
                "items": get("movie" if movies else "series"),
                "history": get(f"history?pageSize=8&eventType=3&sortKey=date&sortDirection=descending&{include}"),
                "calendar": get(f"calendar?start={start.strftime(fmt)}&end={end.strftime(fmt)}" + ("" if movies else "&includeSeries=true")),
            }
            slow["nerd"] = library_details(slow["items"], movies, slow["roots"])
            arr_slow[kind] = slow
    except FAIL:
        state[kind] = {"ok": False}
        arr_slow.pop(kind, None)
        return

    ep = lambda e: f"S{e.get('seasonNumber', 0):02d}E{e.get('episodeNumber', 0):02d}"

    items = slow["items"]
    if movies:
        have = [m for m in items if m.get("hasFile")]
        have.sort(key=lambda m: (m.get("movieFile") or {}).get("dateAdded") or m.get("added") or "", reverse=True)
        recent = [{
            "title": m.get("title"), "year": m.get("year"), "poster": poster(m), "size": m.get("sizeOnDisk", 0),
            "quality": ((m.get("movieFile") or {}).get("quality") or {}).get("quality", {}).get("name"),
            "when": (m.get("movieFile") or {}).get("dateAdded") or m.get("added"),
            "open": open_link("movie", m.get("title"), m.get("year"), m.get("titleSlug")),
        } for m in have[:8]]
        library = {"total": len(items), "have": len(have), "size": sum(m.get("sizeOnDisk", 0) for m in items)}
    else:
        stat = lambda s, k: (s.get("statistics") or {}).get(k, 0)
        recent = [{
            "title": (h.get("series") or {}).get("title") or h.get("sourceTitle"),
            "sub": ep(h["episode"]) + " " + h["episode"].get("title", "") if h.get("episode") else "",
            "poster": poster(h.get("series") or {}),
            "quality": ((h.get("quality") or {}).get("quality") or {}).get("name"), "when": h.get("date"),
            "open": open_link("show", (h.get("series") or {}).get("title") or "", (h.get("series") or {}).get("year"), (h.get("series") or {}).get("titleSlug")),
        } for h in slow["history"].get("records", [])]
        library = {"total": len(items), "have": sum(stat(s, "episodeFileCount") for s in items), "episodes": sum(stat(s, "episodeCount") for s in items), "size": sum(stat(s, "sizeOnDisk") for s in items)}

    upcoming = []
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    for c2 in slow["calendar"]:
        if c2.get("hasFile"):
            continue
        if movies:
            when = next((d for d in (c2.get("digitalRelease"), c2.get("physicalRelease"), c2.get("inCinemas")) if d and d >= now), None)
            if when:
                upcoming.append({"kind": "Movie", "title": c2.get("title"), "when": when})
        elif c2.get("airDateUtc"):
            upcoming.append({"kind": "Episode", "title": f"{(c2.get('series') or {}).get('title', '')} {ep(c2)}".strip(), "when": c2["airDateUtc"]})

    keys = {(r.get("title"), r.get("sub"), r.get("when")) for r in recent}
    old = arr_seen.get(kind)
    if old is not None and not LIVE.hooked(a["name"]):
        for r in recent:
            if (r.get("title"), r.get("sub"), r.get("when")) not in old:
                what = f"{r['title']}" + (f" ({r['year']})" if r.get("year") else "") + (f" {r['sub'].split(' ')[0]}" if r.get("sub") else "")
                LIVE.emit(a["name"], "import", f"imported {what}" + (f" in {r['quality']}" if r.get("quality") else ""), "success")
    arr_seen[kind] = keys | (old or set())
    state[kind] = {
        "ok": True, "version": slow["status"].get("version"), "library": library, "missing": slow["missing"].get("totalRecords", 0),
        "recent": recent, "upcoming": upcoming,
        "health": [{"level": h.get("type"), "message": h.get("message")} for h in slow["health"]],
        "roots": [{"path": r.get("path"), "ok": r.get("accessible", True)} for r in slow["roots"]], "nerd": slow.get("nerd"),
    }


def library_details(items, movies, roots):
    """The library taken apart for the statistics page: qualities, codecs, decades, genres, the biggest titles."""
    from collections import Counter
    have = [m for m in items if (m.get("hasFile") if movies else (m.get("statistics") or {}).get("episodeFileCount"))]
    size = lambda m: (m.get("sizeOnDisk") if movies else (m.get("statistics") or {}).get("sizeOnDisk")) or 0
    top = lambda c, n=12: [[k, v] for k, v in c.most_common(n) if k]
    out = {
        "decades": sorted([[d, n] for d, n in Counter(f"{(m.get('year') or 0) // 10 * 10}s" for m in items if m.get("year")).items()]),
        "genres": top(Counter(g for m in items for g in m.get("genres") or [])),
        "largest": [{"title": m.get("title"), "year": m.get("year"), "size": size(m)} for m in sorted(have, key=size, reverse=True)[:8]],
        "monitored": sum(1 for m in items if m.get("monitored")), "total": len(items), "have": len(have),
        "avg_size": round(sum(size(m) for m in have) / len(have)) if have else 0,
        "added": sorted([[k, n] for k, n in Counter((m.get("added") or "")[:7] for m in items if m.get("added", "")[:4].isdigit() and m["added"][:4] >= "2000").items()])[-24:],
        "roots": [{"path": r.get("path"), "free": r.get("freeSpace"), "total": r.get("totalSpace")} for r in roots],
    }
    if movies:
        files = [m.get("movieFile") or {} for m in have]
        info = [f.get("mediaInfo") or {} for f in files]
        q = [((f.get("quality") or {}).get("quality") or {}) for f in files]
        out.update(
            quality=top(Counter(x.get("name") for x in q)), resolution=top(Counter(f"{x['resolution']}p" for x in q if x.get("resolution"))),
            video=top(Counter(i.get("videoCodec") for i in info)), audio=top(Counter(i.get("audioCodec") for i in info)),
            hdr=top(Counter(i.get("videoDynamicRangeType") or "SDR" for i in info if i)), channels=top(Counter(str(i.get("audioChannels")) for i in info if i.get("audioChannels"))),
            studios=top(Counter(m.get("studio") for m in items), 8), certification=top(Counter(m.get("certification") for m in items), 8),
            runtime=sum(m.get("runtime") or 0 for m in have),  # minutes
        )
    else:
        st = lambda m, k: (m.get("statistics") or {}).get(k) or 0
        out.update(
            status=top(Counter(m.get("status") for m in items)), networks=top(Counter(m.get("network") for m in items), 8),
            types=top(Counter(m.get("seriesType") for m in items)), seasons=sum(st(m, "seasonCount") for m in items),
            runtime=sum((m.get("runtime") or 0) * st(m, "episodeFileCount") for m in items),
            complete=sum(1 for m in items if st(m, "episodeCount") and st(m, "episodeFileCount") >= st(m, "episodeCount")),
        )
    return out


# ---------- posters open the title in Plex or Jellyfin (or in Radarr/Sonarr) ----------
def open_link(kind, title, year, slug):
    q = {"kind": kind, "title": title or ""}
    if year:
        q["year"] = year
    if slug:
        q["slug"] = slug
    return "/api/open?" + urllib.parse.urlencode(q)


def media_server():
    """The Plex or Jellyfin the posters open in: a built-in one (Jellyfin first), or one set up as a custom app: (kind, app)."""
    for k in MEDIA_KEYS:
        if BY_KIND.get(k):
            return k, BY_KIND[k]
    for a in APPS:
        if a["kind"] != "generic":
            continue
        tag = (a["auth_name"] + " " + a["name"]).lower()
        if "x-plex-token" in tag or "plex" in a["name"].lower():
            return "plex", a
    for a in APPS:
        tag = (a["auth_name"] + " " + a["name"]).lower()
        if a["kind"] == "generic" and ("x-emby-token" in tag or "jellyfin" in tag or "emby" in tag):
            return "jellyfin", a
    return None, None


open_cache = {}


def find_in_media_server(kind, title, year):
    """The web address of a movie or show in Plex/Jellyfin, or None."""
    ms, a = media_server()
    if not a or not title:
        return None
    key = (ms, kind, title.lower(), str(year or ""))
    hit = open_cache.get(key)
    if hit and time.time() - hit[0] < 1800:
        return hit[1]
    web = a["web_url"].rstrip("/")
    good_year = lambda y: not year or not y or abs(int(y) - int(year)) <= 1
    url = None
    if ms == "plex":
        ident = app_get(a, "/identity")
        mid = (ident.get("MediaContainer") or {}).get("machineIdentifier")
        found = app_get(a, "/search?" + urllib.parse.urlencode({"query": title, "limit": 20}))
        want = "movie" if kind == "movie" else "show"
        items = (found.get("MediaContainer") or {}).get("Metadata") or []
        match = next((m for m in items if m.get("type") == want and m.get("title", "").lower() == title.lower() and good_year(m.get("year"))), None) \
            or next((m for m in items if m.get("type") == want and good_year(m.get("year"))), None)
        if mid and match:
            url = f"{web}/web/index.html#!/server/{mid}/details?key=" + urllib.parse.quote(f"/library/metadata/{match['ratingKey']}", safe="")
    else:
        info = app_get(a, "/System/Info/Public")
        found = app_get(a, "/Items?" + urllib.parse.urlencode({"searchTerm": title, "Recursive": "true", "Limit": 20,
                                                                 "IncludeItemTypes": "Movie" if kind == "movie" else "Series"}))
        items = found.get("Items") or []
        match = next((m for m in items if m.get("Name", "").lower() == title.lower() and good_year(m.get("ProductionYear"))), None) \
            or next((m for m in items if good_year(m.get("ProductionYear"))), None)
        if match:
            url = f"{web}/web/#/details?id={urllib.parse.quote(str(match['Id']), safe='')}&serverId={urllib.parse.quote(str(info.get('Id', '')), safe='')}"
    open_cache[key] = (time.time(), url)
    return url


def open_target(kind, title, year, slug):
    try:
        url = find_in_media_server(kind, title, year)
    except FAIL:
        url = None
    if url:
        return url
    arr = BY_KIND.get("radarr" if kind == "movie" else "sonarr")
    if arr and slug and re.fullmatch(r"[a-z0-9-]+", slug):
        return f"{arr['web_url']}/{'movie' if kind == 'movie' else 'series'}/{slug}"
    ms, a = media_server()
    if ms == "plex":
        return f"{a['web_url']}/web/index.html#!/search?query=" + urllib.parse.quote(title or "")
    return None


def read_radarr():
    read_arr("radarr")


def read_sonarr():
    read_arr("sonarr")


def read_prowlarr():
    a = BY_KIND.get("prowlarr")
    if not a:
        return
    try:
        indexers = app_get(a, "indexer")
        state["prowlarr"] = {
            "ok": True, "version": app_get(a, "system/status").get("version"), "indexers": len(indexers),
            "enabled": sum(1 for i in indexers if i.get("enable")),
            "health": [{"level": h.get("type"), "message": h.get("message")} for h in app_get(a, "health")],
        }
    except FAIL:
        state["prowlarr"] = {"ok": False}
        return
    try:  # per indexer: queries, grabs, failures, response time (for the statistics page)
        st = app_get(a, "indexerstats", timeout=10).get("indexers") or []
        state["prowlarr"]["stats"] = sorted(({
            "name": i.get("indexerName"), "queries": i.get("numberOfQueries", 0), "grabs": i.get("numberOfGrabs", 0),
            "failed": i.get("numberOfFailedQueries", 0) + i.get("numberOfFailedGrabs", 0), "ms": i.get("averageResponseTime", 0),
        } for i in st if isinstance(i, dict)), key=lambda x: -x["queries"])[:20]
    except FAIL:
        pass


# ---------- Jellyfin: sessions, users, what was watched, the library ----------
jf_slow = {"at": 0.0}
jf_seen = {}  # session key -> title, for "is watching" lines in the feed


def jf_get(a, path, timeout=6):
    """Jellyfin's API with its key: the old header and the newer Authorization form, so every version understands it."""
    headers = {"Accept": "application/json", "X-Emby-Token": a["api_key"],
               "Authorization": f'MediaBrowser Client="Media Server Dashboard", Device="Dashboard", DeviceId="msd", Version="{VERSION}", Token="{a["api_key"]}"'}
    return http_get(a["url"] + path, headers, timeout=timeout, context=DEFAULT_SSL if a["verify"] else INSECURE_SSL)


def jf_title(item):
    """'Severance S02E05', 'Dune (2021)', 'Daft Punk – Contact'."""
    kind, name = item.get("Type"), item.get("Name") or ""
    if kind == "Episode":
        se = f" S{item.get('ParentIndexNumber') or 0:02d}E{item.get('IndexNumber') or 0:02d}" if item.get("IndexNumber") is not None else ""
        return f"{item.get('SeriesName') or name}{se}"
    if kind == "Movie" and item.get("ProductionYear"):
        return f"{name} ({item['ProductionYear']})"
    if kind == "Audio" and item.get("Artists"):
        return f"{item['Artists'][0]} – {name}"
    return name


def jf_when(text):
    try:
        return int(datetime.strptime(text[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp() * 1000)
    except (TypeError, ValueError):
        return None


def read_jellyfin():
    a = BY_KIND.get("jellyfin")
    if not a:
        return
    try:
        sessions = jf_get(a, "/Sessions?activeWithinSeconds=960")
        if time.time() - jf_slow["at"] > 60:  # the slow part once a minute
            info = jf_get(a, "/System/Info")
            users = [u for u in jf_get(a, "/Users") if not (u.get("Policy") or {}).get("IsDisabled")]
            counts = jf_get(a, "/Items/Counts")
            watched = []
            for u in users[:12]:
                q = "&".join(["SortBy=DatePlayed", "SortOrder=Descending", "IncludeItemTypes=Movie,Episode", "Recursive=true", "Limit=5", "Fields=UserData", "Filters=IsPlayed"])
                try:
                    items = jf_get(a, f"/Users/{urllib.parse.quote(u['Id'])}/Items?{q}").get("Items") or []
                except FAIL:
                    continue
                for it in items:
                    ud = it.get("UserData") or {}
                    when = jf_when(ud.get("LastPlayedDate"))
                    if when:
                        watched.append({"who": u.get("Name"), "title": jf_title(it), "pct": round(ud.get("PlayedPercentage") or 100), "when": when})
            jf_slow.update(at=time.time(), info=info, counts=counts, watched=sorted(watched, key=lambda w: -w["when"])[:8],
                           profiles=[u.get("Name") for u in users if not (u.get("Policy") or {}).get("IsHidden")][:8] or [u.get("Name") for u in users][:8])
    except FAIL:
        jf_slow["at"] = 0
        return media_down(a, "jellyfin")
    streams = []
    for ses in sessions if isinstance(sessions, list) else []:
        it = ses.get("NowPlayingItem")
        if not it:
            continue
        ps = ses.get("PlayState") or {}
        run, pos = it.get("RunTimeTicks") or 0, ps.get("PositionTicks") or 0
        transcoding = ps.get("PlayMethod") == "Transcode" or bool((ses.get("TranscodingInfo") or {}) and not (ses.get("TranscodingInfo") or {}).get("IsVideoDirect", True))
        streams.append({"title": jf_title(it), "who": ses.get("UserName") or "", "pct": round(pos / run * 100) if run else 0, "paused": bool(ps.get("IsPaused")),
                        "transcoding": transcoding, "device": ses.get("DeviceName") or "", "client": ses.get("Client") or "", "service": a["name"],
                        "key": f"{ses.get('Id')}|{it.get('Id')}"})
    info, counts = jf_slow.get("info") or {}, jf_slow.get("counts") or {}
    media_up(a, "jellyfin", jf_seen, streams, profiles=jf_slow.get("profiles") or [], watched=jf_slow.get("watched") or [],
             info={"version": info.get("Version"), "server": info.get("ServerName"),
                   "library": {"movies": counts.get("MovieCount", 0), "series": counts.get("SeriesCount", 0), "episodes": counts.get("EpisodeCount", 0),
                               "songs": counts.get("SongCount", 0), "albums": counts.get("AlbumCount", 0), "books": counts.get("BookCount", 0)}})


# ---------- what the media servers share: the feed, the Home Cinema card, each worker's task ----------
now_playing = {}  # media server name -> its streams, for its worker's task (also when the other server fills the card)


def cinema_key():
    """The media server that fills the Home Cinema card: the first one set up."""
    return next((k for k in MEDIA_KEYS if k in BY_KIND), None)


def media_state():
    """The state of the media server that fills the card, for the statistics: {ok, app, version, server, library} or None."""
    k = cinema_key()
    return state.get(k) if k and state.get(k, {}).get("ok") else None


def media_down(a, key):
    state[key] = {"ok": False, "app": a["name"]}
    now_playing[a["name"]] = []
    if cinema_key() == key:
        state["cinema"] = {**state["cinema"], "enabled": True, "ok": False, "server": a["name"], "streams": []}


def media_up(a, key, seen, streams, profiles, watched, info):
    """One media server's new state. `streams` carry a "key" (session|item) so a new one is noticed for the feed."""
    # The feed: someone starts watching (a webhook says it at once and in full, then this stays quiet).
    keys = {s["key"]: s for s in streams}
    if seen.get("_ready") and not LIVE.hooked(a["name"]):
        for k, st in keys.items():
            if k not in seen:
                LIVE.emit(a["name"], "play", f"{st['who'] + ' is watching' if st['who'] else 'now playing:'} {st['title']}" + (" (transcoding)" if st["transcoding"] else ""), "info")
    seen.clear()
    seen.update({k: v["title"] for k, v in keys.items()}, _ready=True)
    streams = [{k: v for k, v in s.items() if k != "key"} for s in streams]
    now_playing[a["name"]] = streams
    state[key] = {"ok": True, "app": a["name"], **info}
    if cinema_key() == key:
        state["cinema"] = {"enabled": True, "ok": True, "server": a["name"], "profiles": profiles, "streams": streams,
                           "watched": watched, "missing_drives": [], "transcoding": sum(1 for s in streams if s["transcoding"])}


# ---------- Plex: sessions, accounts, what was watched, the library ----------
px_slow = {"at": 0.0}
px_seen = {}  # session key -> title, for "is watching" lines in the feed
# Plex's library types: what /library/sections/<id>/all?type=N counts for each kind of section.
PX_COUNTS = {"movie": [(1, "movies")], "show": [(2, "series"), (4, "episodes")], "artist": [(9, "albums"), (10, "songs")]}


def px_get(a, path, timeout=6):
    """Plex's API as JSON, with its token (X-Plex-Token) and the client headers Plex likes to see."""
    headers = {"Accept": "application/json", "X-Plex-Token": a["api_key"], "X-Plex-Product": "Media Server Dashboard",
               "X-Plex-Version": VERSION, "X-Plex-Client-Identifier": "media-server-dashboard"}
    return http_get(a["url"] + path, headers, timeout=timeout, context=DEFAULT_SSL if a["verify"] else INSECURE_SSL).get("MediaContainer") or {}


def px_title(m):
    """'Severance S02E05', 'Dune (2021)', 'Daft Punk – Contact'."""
    kind, name = m.get("type"), m.get("title") or ""
    if kind == "episode":
        se = f" S{m.get('parentIndex') or 0:02d}E{m.get('index') or 0:02d}" if m.get("index") is not None else ""
        return f"{m.get('grandparentTitle') or name}{se}"
    if kind == "movie" and m.get("year"):
        return f"{name} ({m['year']})"
    if kind == "track" and (m.get("grandparentTitle") or m.get("originalTitle")):
        return f"{m.get('originalTitle') or m['grandparentTitle']} – {name}"
    return name


def px_transcoding(m):
    """Plex says "transcode" for what it converts and "copy" for what it only repackages (direct stream)."""
    ts = m.get("TranscodeSession")
    if not ts:
        return False
    decisions = {ts.get("videoDecision"), ts.get("audioDecision")} - {None}
    return "transcode" in decisions if decisions else True


def px_library(a):
    lib = {"movies": 0, "series": 0, "episodes": 0, "songs": 0, "albums": 0, "books": 0}
    for sec in px_get(a, "/library/sections").get("Directory") or []:
        for t, field in PX_COUNTS.get(sec.get("type"), []):
            try:
                found = px_get(a, f"/library/sections/{urllib.parse.quote(str(sec.get('key')))}/all?type={t}&X-Plex-Container-Start=0&X-Plex-Container-Size=0")
            except FAIL:
                continue
            lib[field] += int(found.get("totalSize", found.get("size", 0)) or 0)
    return lib


def read_plex():
    a = BY_KIND.get("plex")
    if not a:
        return
    try:
        sessions = px_get(a, "/status/sessions").get("Metadata") or []
        if time.time() - px_slow["at"] > 60:  # the slow part once a minute
            root = px_get(a, "/")
            accounts = [u for u in px_get(a, "/accounts").get("Account") or [] if u.get("name") and int(u.get("id") or 0) > 0]
            names = {int(u["id"]): u["name"] for u in accounts}
            watched = []
            hist = px_get(a, "/status/sessions/history/all?sort=viewedAt:desc&X-Plex-Container-Start=0&X-Plex-Container-Size=40").get("Metadata") or []
            for h in hist:
                if h.get("type") not in ("movie", "episode") or not h.get("viewedAt"):
                    continue
                item = {"who": names.get(int(h.get("accountID") or 0), ""), "title": px_title(h), "pct": 100, "when": int(h["viewedAt"]) * 1000}
                if not any(w["who"] == item["who"] and w["title"] == item["title"] for w in watched):  # a rewatch counts once
                    watched.append(item)
            px_slow.update(at=time.time(), root=root, library=px_library(a), watched=watched[:8], profiles=[u["name"] for u in accounts][:8])
    except FAIL:
        px_slow["at"] = 0
        return media_down(a, "plex")
    streams = []
    for m in sessions:
        user, player = m.get("User") or {}, m.get("Player") or {}
        run, pos = int(m.get("duration") or 0), int(m.get("viewOffset") or 0)
        streams.append({"title": px_title(m), "who": user.get("title") or "", "pct": round(pos / run * 100) if run else 0,
                        "paused": player.get("state") == "paused", "transcoding": px_transcoding(m),
                        "device": player.get("title") or "", "client": player.get("product") or "", "service": a["name"],
                        "key": f"{(m.get('Session') or {}).get('id') or m.get('sessionKey')}|{m.get('ratingKey')}"})
    root = px_slow.get("root") or {}
    media_up(a, "plex", px_seen, streams, profiles=px_slow.get("profiles") or [], watched=px_slow.get("watched") or [],
             info={"version": root.get("version"), "server": root.get("friendlyName"), "library": px_slow.get("library") or {}})


# ---------- VPN check: does the traffic go out through the home connection? ----------
# Two ways, chosen in the settings:
# - "self" (any VPN on the dashboard's machine or the router; Docker containers go out the same way): an IP
#   lookup says which provider the traffic leaves through. The home provider, learned once in the settings,
#   means the VPN is down; any other means it is on.
# - "gluetun" (the VPN in a gluetun container, only the download client behind it): gluetun's control server
#   says whether the VPN runs and which public address it has. The same address as the dashboard's own means
#   gluetun's traffic leaks out through the home connection, which counts as down.
# Only the provider and country are kept, never an address.
VPN_LOOKUP = os.environ.get("MSD_VPN_LOOKUP") or "https://ipinfo.io/json"
vpn_cache = {}  # gluetun's public address -> its provider, so a steady VPN costs one lookup


def vpn_lookup(ip=None, keep_ip=False):
    """Which provider the traffic (or an address) leaves through: {"asn": "AS209103", "provider": "Proton AG", "country": "CH"}."""
    url = VPN_LOOKUP.replace("/json", f"/{urllib.parse.quote(ip)}/json") if ip else VPN_LOOKUP
    info = http_get(url, {"User-Agent": "media-server-dashboard"}, timeout=8)
    asn, _, provider = str(info.get("org") or "").partition(" ")
    if not re.fullmatch(r"AS\d+", asn):  # no ASN in front: the whole thing is the name
        asn, provider = "", str(info.get("org") or "")
    out = {"asn": asn, "provider": provider.strip()[:80], "country": str(info.get("country") or "")[:2]}
    return {**out, "ip": str(info.get("ip") or "")} if keep_ip else out


def gluetun_get(url, key, path):
    return http_get(url.rstrip("/") + path, {"X-API-Key": key}, timeout=6)


def gluetun_check(url, key):
    """("on" | "down", provider info, why) from gluetun's control server. Raises when it can't be asked."""
    running = gluetun_get(url, key, "/v1/vpn/status").get("status")
    if running != "running":
        return "down", {}, f"gluetun says the VPN is {running or 'not running'}"
    ip = str(gluetun_get(url, key, "/v1/publicip/ip").get("public_ip") or "")
    if not ip:
        return "on", {}, ""  # running, but gluetun hasn't looked up its address yet
    if ip not in vpn_cache:
        vpn_cache.clear()
        vpn_cache[ip] = vpn_lookup(ip)
    own = vpn_lookup(keep_ip=True)
    if own["ip"] and own["ip"] == ip:
        return "down", vpn_cache[ip], "gluetun's traffic is leaving through your home connection"
    return "on", vpn_cache[ip], ""


def vpn_verdict(look, home_asn, home_provider):
    """"down" when the traffic leaves through the home provider, "on" when it is another one, "unset" before the home
    one is known, and "unknown" when the answer has nothing to compare with it: not knowing must not look like all clear."""
    if not home_asn and not home_provider:
        return "unset"
    if home_asn:  # set by the button: compare the provider's number
        if not look["asn"]:
            return "unknown"
        return "down" if look["asn"] == home_asn else "on"
    if not look["provider"]:  # typed: compare a part of the name
        return "unknown"
    return "down" if home_provider.strip().lower() in look["provider"].lower() else "on"


def read_vpn():
    if not VPN.get("enabled"):
        state["vpn"] = {"status": "off"}  # the check is switched off
        return
    gluetun = VPN.get("mode") == "gluetun"
    try:
        if gluetun:
            status, look, why = gluetun_check(VPN.get("gluetun_url") or "", VPN.get("gluetun_key") or "")
        else:
            look = vpn_lookup()
            status = vpn_verdict(look, VPN.get("home_asn") or "", VPN.get("home_provider") or "")
            why = {"down": f"traffic is leaving through your home connection ({look['provider']})",
                   "unknown": "the lookup named no provider to compare with your home connection"}.get(status, "")
    except FAIL as e:
        refused = isinstance(e, urllib.error.HTTPError) and e.code in (401, 403)
        why = ("gluetun refused the API key" if refused else "no answer from gluetun") if gluetun else "no answer from the check"
        state["vpn"] = {**state["vpn"], "status": "unknown", "why": why}
        return
    # The feed hears of it from watch_alerts(): "VPN is down: ..." and "solved: ...", and nothing while it is hidden.
    state["vpn"] = {"status": status, "provider": look.get("provider", ""), "country": look.get("country", ""), "why": why, "via": "gluetun" if gluetun else ""}


def read_bazarr():
    a = BY_KIND.get("bazarr")
    if not a:
        return
    try:
        health = app_get(a, "system/health")["data"]
        state["bazarr"] = {"ok": True, "health": [{"level": "warning", "message": f"{h.get('object')}: {h.get('issue')}"} for h in health]}
    except FAIL:
        state["bazarr"] = {"ok": False}


def check_custom(a):
    """One look at a custom app: is its API answering, and (for *arr apps) what does its health page say?"""
    if a["kind"] == "arr":
        status = app_get(a, "system/status")
        return {"ok": True, "version": status.get("version"), "health": [{"level": h.get("type"), "message": h.get("message")} for h in app_get(a, "health")]}
    app_get(a, a["health_path"], raw=True)  # any 2xx is fine; errors raise
    return {"ok": True, "health": []}


def read_custom():
    out = {}
    for a in APPS:
        if a["kind"] not in ("arr", "generic"):
            continue
        try:
            out[a["key"]] = check_custom(a)
        except FAIL:
            out[a["key"]] = {"ok": False}
    state["custom"] = out


def utc_ms(text):
    return datetime.strptime(text[:19], "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).timestamp() * 1000


download_titles = {}  # SABnzbd download id -> the movie or episode it is, from Radarr and Sonarr
download_owner = {}  # SABnzbd download id -> "Radarr" or "Sonarr"


def read_activity():
    """What the *arr apps and Bazarr are busy with right now, for the office."""
    act, titles, owner = {}, {}, {}
    for a in APPS:
        if a["kind"] not in ("radarr", "sonarr", "prowlarr", "arr"):
            continue
        get = lambda p: app_get(a, p)
        try:
            jobs = [x.get("commandName") or x.get("name") for x in get("command") if x.get("status") in ("started", "queued")]
            if a["kind"] == "prowlarr":
                last = (get("history?pageSize=1&sortKey=date&sortDirection=descending").get("records") or [None])[0]
                if not jobs and last and time.time() * 1000 - utc_ms(last["date"]) < 90 * 1000:
                    query = (last.get("data") or {}).get("query")
                    jobs = [f"Searching for {query}" if query else "Checking RSS feeds"]
            elif a["kind"] in ("radarr", "sonarr"):
                # Their queue says which movie or episode each download is, so SABnzbd's file names can be shown properly.
                movies = a["kind"] == "radarr"
                q = get("queue?pageSize=500&" + ("includeMovie=true" if movies else "includeSeries=true&includeEpisode=true"))
                for r in q.get("records", []):
                    if r.get("downloadId"):
                        titles[r["downloadId"].lower()] = nice_title(r, movies)
                        owner[r["downloadId"].lower()] = a["name"]
                waiting = q.get("totalRecords", 0)
                if waiting and not jobs:
                    jobs = [f"Waiting on {waiting} download{'s' if waiting > 1 else ''}"]
        except FAIL:
            continue
        act[a["name"]] = jobs[0] if jobs else None
        job = act[a["name"]] or ""
        if "Search" in job and job != state["activity"].get(a["name"]) and not LIVE.hooked(a["name"]):
            LIVE.emit(a["name"], "search", "searching: " + re.sub(r"(?<=[a-z])(?=[A-Z])", " ", job), "info")
    b = BY_KIND.get("bazarr")
    if b:
        try:
            tasks = app_get(b, "system/tasks")["data"]
            act[b["name"]] = next((t["name"] for t in tasks if t.get("job_running")), None)
        except FAIL:
            pass
    state["activity"] = act
    download_titles.clear()
    download_titles.update(titles)
    download_owner.clear()
    download_owner.update(owner)


def dl_named(name):
    """One download client's own state, by its name."""
    return next((s for k, s in list(dl_state.items()) if BY_KIND.get(k, {}).get("name") == name), {})


def up_next(name, n=5):
    """The next downloads, for the popup on a service box: a download client's own queue in its order,
    or for Radarr and Sonarr their own downloads across all download clients."""
    if name in DL_NAMES:
        sab = dl_named(name)
    elif name in ("Radarr", "Sonarr"):
        sab = state["sab"]
    else:
        return []
    out = []
    for s in sab.get("queue", []) if sab.get("ok") else []:
        sid = (s.get("id") or "").lower()
        if name not in DL_NAMES and download_owner.get(sid) != name:
            continue
        out.append({"title": download_titles.get(sid) or tidy(s["title"]), "pct": round(s["pct"]), "size": s.get("size")})
        if len(out) == n:
            break
    return out


def nice_title(r, movie):
    if movie:
        m = r.get("movie") or {}
        return f"{m['title']} ({m['year']})" if m.get("title") and m.get("year") else m.get("title") or tidy(r.get("title", ""))
    series, ep = r.get("series") or {}, r.get("episode") or {}
    if series.get("title") and ep:
        return f"{series['title']} S{ep.get('seasonNumber', 0):02d}E{ep.get('episodeNumber', 0):02d}"
    return tidy(r.get("title", ""))


def tidy(name):
    """A release file name made readable: 'Atlantis.The.Lost.Empire.2001.1080p...' becomes 'Atlantis The Lost Empire (2001)'."""
    n = re.sub(r"[._]+", " ", name).strip()
    ep = re.match(r"(.+?)\s+(S\d\d?E\d\d?)\b", n, re.I)
    if ep:
        return f"{ep[1].strip()} {ep[2].upper()}"
    year = re.match(r"(.+?)\s*[\(\[]?((?:19|20)\d\d)[\)\]]?(?:\s|$)", n)
    return f"{year[1].strip()} ({year[2]})" if year else n


def showing(name):
    """What a media server is playing (the first stream not paused), for the projector in the office; else None."""
    playing = [s for s in now_playing.get(name, []) if not s.get("paused")]
    return playing[0]["title"] if playing else None


def activity(name):
    """The task an app is busy with, or None when it has nothing to do."""
    if any(BY_KIND.get(k, {}).get("name") == name for k in MEDIA_KEYS):
        playing = [s for s in now_playing.get(name, []) if not s.get("paused")]
        if not playing:
            return None
        s = playing[0]
        more = f" (+{len(playing) - 1} more)" if len(playing) > 1 else ""
        return f"{'Transcoding' if s.get('transcoding') else 'Streaming'} {s['title']}{' for ' + s['who'] if s.get('who') else ''}{more}"
    if name in DL_NAMES:
        sab = dl_named(name)
        if not sab.get("ok") or sab["paused"] or not (sab["speed"] > 0 or sab["queueTotal"]):
            return None
        top = sab["queue"][0] if sab["queue"] else None
        if not top:
            return "Downloading"
        title = download_titles.get((top.get("id") or "").lower()) or tidy(top["title"])
        return f"Downloading {title} · {round(top['pct'])}%"
    return state["activity"].get(name)


dl_seen = {}  # download client key -> its queue at the last look: id -> name


def dl_done(a, st):
    """One download client's new state, and the combined one for the download card."""
    dl_state[a["key"]] = st
    merge_downloads()


def merge_downloads():
    parts = [dl_state.get(a["key"]) or {"ok": False, "client": a["name"]} for a in DOWNLOADERS]
    if len(parts) < 2:
        if parts:
            state["sab"] = parts[0]
        return
    name = " + ".join(p["client"] for p in parts)
    up = [p for p in parts if p.get("ok")]
    if not up:
        state["sab"] = {"ok": False, "client": name}
        return
    speed, left = sum(p["speed"] for p in up), sum(p["left"] for p in up)
    totals = {}
    for k in ("day", "week", "month", "total"):
        known = [p["totals"][k] for p in up if p["totals"].get(k) is not None]
        totals[k] = sum(known) if known else None
    # Taking turns, so the first rows show what every client is busy with, not one client's whole queue.
    queue = [q for row in itertools.zip_longest(*[[{**q, "client": p["client"]} for q in p["queue"]] for p in up]) for q in row if q]
    state["sab"] = {
        "ok": True, "client": name, "version": None, "paused": all(p["paused"] for p in up),
        "speed": speed, "left": left, "eta": clock(left / speed) if speed and left else "",
        "queueTotal": sum(p["queueTotal"] for p in up), "queue": queue[:120],
        "failed": sum(p["failed"] for p in up), "totals": totals,
    }


def read_sab():
    a = BY_KIND.get("sabnzbd")
    if not a:
        return
    try:
        q = app_get(a, "queue&limit=60")["queue"]  # enough to find the next few of Radarr's and of Sonarr's
        failed = app_get(a, "history&limit=1&failed_only=1")["history"].get("noofslots", 0)
        failed = whole(failed)
        st = app_get(a, "server_stats")
    except FAIL:
        dl_done(a, {"ok": False, "client": a["name"]})
        return
    num = lambda v: float(v or 0)
    seen = dl_seen.get(a["key"])
    ids = {s.get("nzo_id"): html.unescape(s.get("filename") or "") for s in q.get("slots", []) if s.get("nzo_id")}
    gone = [i for i in seen if i not in ids] if seen is not None else []
    if gone and not LIVE.hooked(a["name"]):
        try:
            slots = app_get(a, "history&limit=30")["history"].get("slots", [])
        except FAIL:
            slots = []
        done = {h.get("nzo_id"): h for h in slots}
        for i in gone:
            h = done.get(i)
            if not h:
                continue
            name = download_titles.get(i.lower()) or tidy(h.get("name") or seen[i])
            if h.get("status") == "Completed":
                LIVE.emit(a["name"], "download", f"finished downloading {name}", "success")
            elif h.get("status") == "Failed":
                LIVE.emit(a["name"], "error", f"download failed: {name} ({livemod.clean(h.get('fail_message'), 120)})", "error")
    dl_seen[a["key"]] = ids
    dl_done(a, {
        "ok": True, "client": a["name"], "version": q.get("version"), "paused": bool(q.get("paused")),
        "speed": num(q.get("kbpersec")) * 1024, "left": num(q.get("mbleft")) * 1048576, "eta": q.get("timeleft"),
        "queueTotal": whole(q.get("noofslots_total")),
        "queue": [{"id": s.get("nzo_id"), "title": html.unescape(s.get("filename") or ""), "pct": num(s.get("percentage")), "left": s.get("timeleft"), "size": s.get("size"), "state": s.get("status")} for s in q.get("slots", [])],
        "failed": failed,
        "totals": {k: whole(st.get(k)) for k in ("day", "week", "month", "total")},
    })


# ---------- NZBGet: JSON-RPC with user and password ----------
def nzb_call(a, method, *params, timeout=8):
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    if a.get("username") or a["api_key"]:
        headers["Authorization"] = "Basic " + base64.b64encode(f"{a.get('username', '')}:{a['api_key']}".encode()).decode()
    body = json.dumps({"method": method, "params": list(params), "id": 1}).encode()
    req = urllib.request.Request(a["url"] + "/jsonrpc", data=body, headers=headers)
    with fetch(req, timeout, DEFAULT_SSL if a["verify"] else INSECURE_SSL) as r:
        out = json.load(r)
    if out.get("error"):
        raise ValueError(str(out["error"])[:200])
    return out["result"]


def nzb_bytes(d, prefix):
    """NZBGet splits big numbers into Lo/Hi 32-bit halves."""
    return ((d.get(prefix + "Hi") or 0) << 32) + (d.get(prefix + "Lo") or 0)


def nzb_id(g):
    """The id Radarr and Sonarr know a download by: their "drone" parameter, or NZBGet's own id."""
    for prm in g.get("Parameters") or []:
        if prm.get("Name") == "drone" and prm.get("Value"):
            return str(prm["Value"])
    return str(g.get("NZBID"))


def clock(seconds):
    seconds = int(seconds)
    return f"{seconds // 3600}:{seconds % 3600 // 60:02d}:{seconds % 60:02d}"


def read_nzbget():
    a = BY_KIND.get("nzbget")
    if not a:
        return
    try:
        st = nzb_call(a, "status")
        groups = nzb_call(a, "listgroups", 0)
        hist = nzb_call(a, "history", False)
        vols = nzb_call(a, "servervolumes")
        version = nzb_call(a, "version")
    except FAIL:
        dl_done(a, {"ok": False, "client": a["name"]})
        return
    speed = float(st.get("DownloadRate") or 0)
    left = nzb_bytes(st, "RemainingSize") or (st.get("RemainingSizeMB") or 0) * 1048576
    queue = []
    for g in groups:
        total, rem = nzb_bytes(g, "FileSize"), nzb_bytes(g, "RemainingSize")
        queue.append({"id": nzb_id(g), "title": g.get("NZBName") or g.get("NZBNicename") or "", "pct": (total - rem) / total * 100 if total else 0,
                      "left": clock(rem / speed) if speed and rem else "", "size": f"{total / 1073741824:.1f} GB", "state": (g.get("Status") or "").title()})
    # Finished downloads for the live feed, as with SABnzbd: what left the queue, looked up in the history.
    ids = {q["id"]: q["title"] for q in queue}
    seen = dl_seen.get(a["key"])
    if seen is not None and not LIVE.hooked(a["name"]):
        done = {nzb_id(h): h for h in hist[:50]}
        for i in [i for i in seen if i not in ids]:
            h = done.get(i)
            if not h:
                continue
            name = download_titles.get(i.lower()) or tidy(h.get("Name") or seen[i])
            status = str(h.get("Status") or "")
            if status.startswith("SUCCESS"):
                LIVE.emit(a["name"], "download", f"finished downloading {name}", "success")
            elif status.startswith("FAILURE"):
                LIVE.emit(a["name"], "error", f"download failed: {name} ({status.split('/', 1)[-1].lower()})", "error")
    dl_seen[a["key"]] = ids
    totals = {"day": 0, "week": 0, "month": 0, "total": 0}
    v = next((x for x in vols if x.get("ServerID") == 0), vols[0] if vols else None)
    if v:
        days, slot = v.get("BytesPerDays") or [], int(v.get("DaySlot") or 0)
        per_day = lambda back: sum(nzb_bytes(days[slot - i], "Size") for i in range(back) if 0 <= slot - i < len(days))
        totals = {"day": per_day(1), "week": per_day(7), "month": per_day(30), "total": nzb_bytes(v, "TotalSize")}
    dl_done(a, {
        "ok": True, "client": a["name"], "version": version, "paused": bool(st.get("DownloadPaused")),
        "speed": speed, "left": left, "eta": clock(left / speed) if speed and left else "",
        "queueTotal": len(groups), "queue": queue[:60],
        "failed": sum(1 for h in hist[:100] if str(h.get("Status") or "").startswith("FAILURE")),
        "totals": totals,
    })


# ---------- qBittorrent Web API (rdtclient too): sign in, then a session cookie ----------
qb_cookies = {}  # app key -> the cookie its login gave
qb_alltime = {}  # app key -> {"at": time, "bytes": all-time downloaded, or None}
qb_session = {}  # app key -> what qBittorrent had downloaded in its session at the last look
QB_STATES = {"downloading": "Downloading", "forcedDL": "Downloading", "metaDL": "Getting metadata", "forcedMetaDL": "Getting metadata",
             "stalledDL": "Stalled", "queuedDL": "Queued", "pausedDL": "Paused", "stoppedDL": "Paused", "checkingDL": "Checking",
             "allocating": "Allocating", "moving": "Moving", "checkingResumeData": "Checking"}
QB_NO_ETA = 8640000  # what qBittorrent reports when it can't tell


def qb_login(a, jar):
    """Sign in with user and password. Without a user name it relies on qBittorrent's
    "bypass authentication" for the dashboard's address and sends no cookie."""
    if not (a.get("username") or a["api_key"]):
        jar[a["key"]] = ""
        return
    body = urllib.parse.urlencode({"username": a.get("username", ""), "password": a["api_key"]}).encode()
    # qBittorrent refuses requests whose Referer/Origin isn't its own address (CSRF protection).
    req = urllib.request.Request(a["url"] + "/api/v2/auth/login", data=body, headers={
        "Referer": a["url"], "Origin": a["url"], "Content-Type": "application/x-www-form-urlencoded"})
    with fetch(req, 8, DEFAULT_SSL if a["verify"] else INSECURE_SSL) as r:
        text = r.read(256).decode(errors="replace").strip()
        cookie = "; ".join(c.split(";", 1)[0].strip() for c in r.headers.get_all("Set-Cookie") or [])
    if not text.lower().startswith("ok"):
        raise ValueError("wrong user name or password")
    jar[a["key"]] = cookie


def qb_get(a, path, raw=False, jar=None):
    """GET from the Web API, signing in first and again when the session has run out."""
    jar = qb_cookies if jar is None else jar
    if a["key"] not in jar:
        qb_login(a, jar)
    for attempt in (0, 1):
        headers = {"Referer": a["url"], **({"Cookie": jar[a["key"]]} if jar.get(a["key"]) else {})}
        try:
            return http_get(f"{a['url']}/api/v2/{path}", headers, timeout=8, context=DEFAULT_SSL if a["verify"] else INSECURE_SSL, raw=raw)
        except urllib.error.HTTPError as e:
            if e.code not in (401, 403) or attempt:
                raise
            qb_login(a, jar)


def qb_version(a, jar=None):
    return qb_get(a, "app/version", raw=True, jar=jar).decode(errors="replace").strip()[:40]


def qb_size(t):
    """-1 or 0 while the torrent's metadata is still on its way."""
    size = max((v for v in (t.get("size"), t.get("total_size")) if isinstance(v, (int, float))), default=0)
    return f"{size / 1073741824:.1f} GB" if size > 0 else ""


def read_qbittorrent(key):
    a = BY_KIND.get(key)
    if not a:
        return
    try:
        version = qb_version(a)
        # Only what is still downloading, whatever is seeding (often thousands of torrents) stays out of it.
        torrents = qb_get(a, "torrents/info?filter=downloading&sort=added_on")
    except FAIL:
        qb_cookies.pop(key, None)
        dl_done(a, {"ok": False, "client": a["name"]})
        return
    try:
        info = qb_get(a, "transfer/info")
    except FAIL:
        info = {}  # rdtclient may not have it: the torrents' own speeds then
    try:
        errored = len(qb_get(a, "torrents/info?filter=errored"))
    except FAIL:
        errored = 0
    alltime = qb_alltime.get(key)
    if not alltime or time.time() - alltime["at"] > 600:  # the full sync is big: every ten minutes is plenty
        try:
            got = (qb_get(a, "sync/maindata?rid=0").get("server_state") or {}).get("alltime_dl")
        except FAIL:
            got = None
        alltime = qb_alltime[key] = {"at": time.time(), "bytes": got}
    num = lambda v: float(v or 0)
    # What came in since the last look, for today's numbers: qBittorrent counts its session's bytes; without
    # that (rdtclient) the torrents' speeds over the time since.
    now, last = time.time(), qb_session.get(key)
    if "dl_info_data" in info:
        got = num(info["dl_info_data"])
        if last is not None:
            STATS.add_bytes(key, got - last["bytes"] if got >= last["bytes"] else got)
        qb_session[key] = {"bytes": got, "at": now}
    else:
        if last is not None:
            STATS.add_bytes(key, sum(num(t.get("dlspeed")) for t in torrents if isinstance(t, dict)) * min(now - last["at"], 60))
        qb_session[key] = {"bytes": 0, "at": now}
    active = [t for t in torrents if isinstance(t, dict) and t.get("hash") and num(t.get("progress")) < 1
              and t.get("state") not in ("error", "missingFiles")]
    # qBittorrent's queue order where it has one (priority 1, 2, ...), otherwise the order they were added.
    active.sort(key=lambda t: (int(t.get("priority") or 0) <= 0, int(t.get("priority") or 0), num(t.get("added_on"))))
    speed = num(info.get("dl_info_speed")) if "dl_info_speed" in info else sum(num(t.get("dlspeed")) for t in active)
    left = sum(num(t.get("amount_left")) for t in active)
    queue = [{"id": t["hash"], "title": str(t.get("name") or ""), "pct": num(t.get("progress")) * 100,
              "left": clock(t["eta"]) if isinstance(t.get("eta"), (int, float)) and 0 < t["eta"] < QB_NO_ETA else "",
              "size": qb_size(t),
              "state": QB_STATES.get(t.get("state"), str(t.get("state") or "").title())} for t in active]
    ids = {q["id"]: q["title"] for q in queue}
    seen = dl_seen.get(key)
    gone = [i for i in seen if i not in ids][:50] if seen is not None else []
    if gone and not LIVE.hooked(a["name"]):
        # Finished, failed or removed: ask about just these.
        try:
            now = {t.get("hash"): t for t in qb_get(a, "torrents/info?hashes=" + "|".join(urllib.parse.quote(i) for i in gone))}
        except FAIL:
            now = {}
        for i in gone:
            t = now.get(i)
            if not t:
                continue  # removed before it finished
            name = download_titles.get(i.lower()) or tidy(t.get("name") or seen[i])
            if t.get("state") in ("error", "missingFiles"):
                LIVE.emit(a["name"], "error", f"download failed: {name} ({livemod.clean(t.get('state'), 40)})", "error")
            elif num(t.get("progress")) >= 1:
                LIVE.emit(a["name"], "download", f"finished downloading {name}", "success")
    dl_seen[key] = ids
    dl_done(a, {
        "ok": True, "client": a["name"], "version": version,
        "paused": bool(active) and all(t.get("state") in ("pausedDL", "stoppedDL") for t in active),
        "speed": speed, "left": left, "eta": clock(left / speed) if speed and left else "",
        "queueTotal": len(active), "queue": queue[:60], "failed": errored,
        # qBittorrent keeps no per-day numbers: the dashboard counts them itself (from when it first saw the client).
        "totals": {"day": STATS.downloaded(key, 1), "week": STATS.downloaded(key, 7), "month": STATS.downloaded(key, 30),
                   "total": alltime["bytes"] if alltime["bytes"] is not None else STATS.downloaded(key, historymod.KEEP_DAYS)},
    })


# ---------- what needs attention ----------
def app_state(key):
    if key in DL_KEYS:
        return dl_state.get(key, {})
    if key in BUILTIN:
        return state[key]
    return state["custom"].get(key, {})


def alerts():
    out = []
    add = lambda level, source, msg: out.append({"level": level, "source": source, "message": msg})
    if state["vpn"].get("status") == "down":
        add("error", "VPN", f"VPN is down: {state['vpn'].get('why') or 'traffic is leaving through your home connection'}")
    if not PVE:
        if state["system"].get("source") != "local":  # in Docker the machine's own numbers stand in
            add("warning", "Proxmox", "Not set up yet, so there are no host stats. Open the settings to add it.")
    elif state["proxmox"].get("ok") is False:
        add("error", "Proxmox", f"API not reachable ({state['proxmox'].get('error', 'error')})")
    guests = {str(g["id"]): g for g in state["proxmox"].get("guests", [])}
    guests.update({str(g["name"]): g for g in state["proxmox"].get("guests", []) if g.get("name")})
    if state["proxmox"].get("ok"):
        for want in WATCH_GUESTS:
            g = guests.get(want)
            if not g:
                add("warning", "Proxmox", f"Guest {want} not found on {PVE['node']}")
            elif g["status"] != "running":
                add("error", "Proxmox", f"{g['type'].upper()} {g['id']} ({g.get('name') or '?'}) is {g['status']}")
    for s in state["services"]:
        if not s["up"]:
            add("error", s["name"], "Not reachable")
        elif app_state(s["key"]).get("ok") is False:
            add("error", s["name"], "Reachable, but the API isn't answering: check the URL and API key")
    for a in APPS:
        if a["key"] in DL_KEYS:
            continue
        s = app_state(a["key"])
        if not s.get("ok"):
            continue
        for h in s.get("health", []):
            add("error" if h["level"] == "error" else "warning", a["name"], h["message"])
        for r in s.get("roots", []):
            if not r["ok"]:
                add("error", a["name"], f"Root folder not reachable: {r['path']}")
        if "roots" in s and not s["roots"]:
            add("warning", a["name"], "No root folder set, so nothing can be imported")
    for a in DOWNLOADERS:
        sab = dl_state.get(a["key"]) or {}
        if sab.get("ok"):
            if sab["paused"]:
                add("warning", a["name"], "Downloads are paused")
            if sab["failed"]:
                add("warning", a["name"], f"{sab['failed']} failed download(s) in history")
    for d in state["disks"]:
        if d["free"] / d["total"] < 0.1:
            add("warning", "Drives", f"{d['name']} is over 90% full")
    net = state["network"]
    if net and not net["online"]:
        add("error", "Network", "No internet connection")
    if state["system"].get("memory", {}).get("free_level", 100) < 10:
        add("warning", "Memory", "Memory is running low")
    recent = list(history["cpu"])[-30:]
    if len(recent) == 30 and min(recent) > 90:
        add("warning", "CPU", "Above 90% for the last minute")
    return out


alert_seen = None
payload_cache = {"at": 0.0, "body": ""}
payload_lock = threading.Lock()


def current_payload():
    """The page data, worked out at most once a second however many pages are open."""
    with payload_lock:
        if time.time() - payload_cache["at"] > 1:
            payload_cache["body"] = demo.payload(TITLE, VERSION, BOOT) if DEMO else payload()
            payload_cache["at"] = time.time()
        return payload_cache["body"]


def push_loop():
    """Live data for every open page over SSE, every two seconds while someone is watching."""
    while True:
        time.sleep(2)
        if LIVE.subscribers:
            try:
                LIVE.broadcast_raw("data", current_payload())
            except Exception as e:
                print(f"push_loop: {type(e).__name__}: {e}", flush=True)


# ---------- hidden problems: dismissed for a while or for good, the same in every browser ----------
SNOOZE_FILE = os.path.join(DATA, "snoozed.json")
snooze_lock = threading.Lock()
SNOOZE_FOR = {"1h": 3600, "1d": 86400, "1w": 7 * 86400, "forever": 0}


def _load_snoozed():
    try:
        with open(SNOOZE_FILE, encoding="utf-8") as f:
            data = json.load(f)
        return {str(k)[:300]: float(v) for k, v in data.items()} if isinstance(data, dict) else {}
    except (OSError, ValueError, TypeError):
        return {}


snoozed = _load_snoozed()


def alert_key(a):
    """Which problem this is, whatever its numbers say today ("3 failed downloads" and "4 failed downloads" are one)."""
    return f"{a['source']}|{re.sub(r'[0-9]+(?:[.,][0-9]+)?', '#', a['message'])}"


def is_snoozed(a, now=None):
    until = snoozed.get(alert_key(a))
    return until is not None and (until == 0 or until > (now or time.time()))


def snooze(key, how):
    """Hide a problem for an hour, a day, a week or for good ("forever"); "show" brings it back."""
    key = str(key or "")[:300]
    if "|" not in key:
        raise ValueError("unknown problem")
    with snooze_lock:
        now = time.time()
        for k in [k for k, u in snoozed.items() if u and u <= now]:
            del snoozed[k]  # long over
        if how == "show":
            snoozed.pop(key, None)
        elif how in SNOOZE_FOR:
            if key not in snoozed and len(snoozed) >= 200:
                raise ValueError("too many hidden problems")
            snoozed[key] = now + SNOOZE_FOR[how] if SNOOZE_FOR[how] else 0
        else:
            raise ValueError("unknown duration")
        write_private(SNOOZE_FILE, json.dumps(snoozed))
        payload_cache["at"] = 0  # the next page update shows it


def visible_alerts():
    """The problems to show and to announce, and the ones that are hidden right now."""
    shown, hidden, now = [], [], time.time()
    for a in alerts():
        if is_snoozed(a, now):
            u = snoozed.get(alert_key(a))
            hidden.append({**a, "key": alert_key(a), "until": int(u * 1000) if u else None})
        else:
            shown.append({**a, "key": alert_key(a)})
    return shown, hidden


def watch_alerts():
    """New problems and solved problems, as chat lines from whoever has them."""
    global alert_seen
    # Hidden problems don't get chat lines either (otherwise "memory is running low" would keep coming and going).
    now = {(a["source"], a["message"]): a for a in visible_alerts()[0] if not (a["source"] == "Proxmox" and " is " in a["message"])}
    if alert_seen is not None:
        for key, a in now.items():
            if key not in alert_seen:
                LIVE.emit(a["source"], "error" if a["level"] == "error" else "health", a["message"], a["level"])
        for key, a in alert_seen.items():
            if key not in now:
                LIVE.emit(a["source"], "recover", "is back" if a["message"] in ("Not reachable",) else f"solved: {a['message']}", "success")
    alert_seen = now


# ---------- the statistics page ----------
stats_saved = [time.time()]
dl_seen_at = {}  # download client key -> when its speed was last counted (SABnzbd and NZBGet: bytes for the charts)


def record_stats():
    """Every ten seconds: the numbers worth keeping into the long-term history, and the feed's new events into the days."""
    now = time.time()
    v = {}
    if (state["proxmox"].get("ok") or state["system"].get("source") == "local") and history_has_samples():
        v.update(cpu=history["cpu"][-1], mem=history["mem"][-1], rx=history["rx"][-1], tx=history["tx"][-1], disk=history["disk"][-1],
                 load=(state["system"].get("load") or [None])[0],
                 guests=sum(1 for g in state["proxmox"].get("guests", []) if g.get("status") == "running"))
    sab = state["sab"]
    if sab.get("ok"):
        v.update(dl=sab.get("speed", 0), queue=sab.get("queueTotal", 0))
    for a in DOWNLOADERS:
        s = dl_state.get(a["key"]) or {}
        if s.get("ok"):
            v["dl:" + a["name"]] = s.get("speed", 0)
            if a["kind"] != "qbittorrent":  # qBittorrent's bytes are counted exactly in read_qbittorrent
                if a["key"] in dl_seen_at:
                    STATS.add_bytes(a["key"], s.get("speed", 0) * min(now - dl_seen_at[a["key"]], 60))
                dl_seen_at[a["key"]] = now
    for svc in state["services"]:
        if svc.get("ms") is not None:
            v["ms:" + svc["name"]] = svc["ms"]
    v.update(alerts=len(visible_alerts()[0]), viewers=len(LIVE.subscribers))
    if media_state():
        v.update(streams=len(state["cinema"].get("streams", [])), transcodes=state["cinema"].get("transcoding", 0))
    STATS.add(v, now)
    STATS.count_events(LIVE.recent(500))
    if now - stats_saved[0] > 300:
        stats_saved[0] = now
        try:
            STATS.save()
        except OSError as e:
            print(f"stats: {e}", flush=True)


def history_has_samples():
    return bool(history["cpu"])


STATS_RANGES = {"1h": ("minute", 3600), "24h": ("minute", 86400), "7d": ("hour", 7 * 86400), "30d": ("hour", 30 * 86400),
                "90d": ("hour", 90 * 86400), "1y": ("day", 365 * 86400), "2y": ("day", 730 * 86400)}


def process_info():
    """The dashboard's own process, for the curious."""
    info = {"pid": os.getpid(), "python": sys.version.split()[0], "threads": threading.active_count(), "started": int(STARTED * 1000)}
    try:
        import resource
        info["max_rss"] = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss * 1024
        info["cpu_seconds"] = round(sum(resource.getrusage(resource.RUSAGE_SELF)[:2]), 1)
    except (ImportError, OSError):
        pass
    try:
        with open("/proc/self/status", encoding="ascii") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    info["rss"] = int(line.split()[1]) * 1024
    except (OSError, ValueError):
        pass
    try:
        info["data_bytes"] = sum(os.path.getsize(os.path.join(DATA, n)) for n in ("events.json", "game.json", "stats.json", "config.json") if os.path.exists(os.path.join(DATA, n)))
    except OSError:
        pass
    return info


def stats_payload(rng):
    with sessions_lock:
        signed_in = len(sessions)
    proc = {**process_info(), "sessions": signed_in, "viewers": len(LIVE.subscribers), "apps": len(APPS)}
    if DEMO:
        return {**demo.stats(rng, STATS_RANGES), "game": LIVE.summary(), "process": proc}
    tier, span = STATS_RANGES.get(rng, STATS_RANGES["24h"])
    now = time.time()
    days = 30 if span <= 30 * 86400 else min(365, int(span // 86400))
    names = {a["key"]: a["name"] for a in DOWNLOADERS}
    return {
        "range": rng if rng in STATS_RANGES else "24h", "now": int(now * 1000), "title": TITLE, "version": VERSION,
        "series": STATS.series(tier, since=now - span), "days": STATS.day_counts(days), "since": int(STATS.since * 1000),
        "clients": names, "live": {k: list(v) for k, v in history.items()},
        "system": state["system"], "proxmox": state["proxmox"], "disks": state["disks"], "network": state["network"],
        "services": state["services"], "downloads": dict(dl_state), "sab": state["sab"],
        "library": {k: {x: state[k].get(x) for x in ("version", "library", "missing", "nerd")} for k in ("radarr", "sonarr") if state[k].get("ok")},
        "prowlarr": {x: state["prowlarr"].get(x) for x in ("version", "indexers", "stats") if state["prowlarr"].get("ok")},
        # "jellyfin" is the media server that fills the Home Cinema card, Plex too (its name is in "app").
        "jellyfin": {**media_state(), "profiles": state["cinema"].get("profiles", []), "watched": state["cinema"].get("watched", [])} if media_state() else None,
        "game": LIVE.summary(), "events_total": STATS.last_event,
        "process": proc,
    }


# ---------- the seasonal editions of the office: always, never, or between two dates of the year ----------
# Where two dates overlap, the first one listed here counts.
SEASONS = {name: {"mode": "auto", "from": first, "to": last} for name, first, last in (
    ("newyear", "12-30", "01-01"), ("spring", "03-20", "04-30"),  # Easter Sunday is always between March 22 and April 25
    ("summer", "07-01", "08-31"), ("halloween", "10-18", "11-01"), ("winter", "12-01", "01-06"), ("autumn", "09-22", "11-30"))}
SEASON_KEYS = {name: "season" if name == "winter" else name for name in SEASONS}  # in config.json; "season" is from when there was only winter


def month_day(text, default):
    """"12-01" if that is a day of the year (February 29 included), else the default."""
    try:
        return datetime.strptime(f"2024-{text}", "%Y-%m-%d").strftime("%m-%d")
    except (TypeError, ValueError):
        return default


def season_settings(v, name="winter"):
    v, default = v if isinstance(v, dict) else {}, SEASONS[name]
    return {"mode": v.get("mode") if v.get("mode") in ("off", "auto", "on") else default["mode"],
            "from": month_day(v.get("from"), default["from"]), "to": month_day(v.get("to"), default["to"])}


def saved_season(cfg, name="winter"):
    """The saved choice. 1.0.0 wrote "off" with every save, whether anyone had chosen it or not: without the
    "chosen" mark an "off" means nobody did, and the default applies."""
    v = cfg.get(SEASON_KEYS[name])
    if isinstance(v, dict) and v.get("mode") == "off" and not v.get("chosen"):
        v = None
    return season_settings(v, name)


def season(cfg, today=None):
    """The edition for today, or "". Both dates count; a range may run over New Year (December 1 to January 6).
    One whose dates include today comes before one that is always on."""
    day = today or datetime.now().strftime("%m-%d")
    always = ""
    for name in SEASONS:
        v = saved_season(cfg, name)
        if v["mode"] == "auto" and (v["from"] <= day <= v["to"] if v["from"] <= v["to"] else day >= v["from"] or day <= v["to"]):
            return name
        if v["mode"] == "on":
            always = always or name
    return always


FIRST_SNOW, FULL_SNOW = 16, 24  # days before and after the winter edition begins


def snow(cfg, today=None):
    """How much snow lies around the office, 0 to 1. The first of it falls while it is still autumn, and it gathers
    day by day until the roofs are full."""
    day = today or datetime.now().strftime("%m-%d")
    now, v = season(cfg, day), saved_season(cfg)
    if now not in ("autumn", "winter", "newyear"):
        return 0
    if v["mode"] != "auto":
        return 0 if now == "autumn" else 1
    of_year = lambda md: datetime.strptime(f"2024-{md}", "%Y-%m-%d").timetuple().tm_yday
    since = (of_year(day) - of_year(v["from"]) + 183) % 366 - 183  # the days since winter began, less than 0 before it
    if now == "autumn" and since < 0:
        # only if winter really comes next
        last = saved_season(cfg, "autumn")["to"]
        if season(cfg, (datetime.strptime(f"2024-{last}", "%Y-%m-%d") + timedelta(days=1)).strftime("%m-%d")) not in ("winter", "newyear"):
            return 0
    elif now == "newyear" and season({**cfg, "newyear": {"mode": "off", "chosen": True}}, day) != "winter":
        return 1
    return round(max(0.0, min(1.0, (since + FIRST_SNOW) / (FIRST_SNOW + FULL_SNOW))), 2)


def payload():
    upcoming = sorted(state["radarr"].get("upcoming", []) + state["sonarr"].get("upcoming", []), key=lambda u: u["when"])[:8]
    issues, hidden = visible_alerts()
    services = [{"name": s["name"], "up": s["up"], "url": s.get("url") or "", "issues": [a for a in issues if a["source"] == s["name"]], "task": activity(s["name"]) if s["up"] else None, "showing": showing(s["name"]) if s["up"] else None, "projector": s.get("key") == cinema_key(), "next": up_next(s["name"]) if s["up"] else []} for s in state["services"]]
    sab = state["sab"]
    if sab.get("queue"):  # downloads by the name they'll have in the library
        sab = {**sab, "queue": [{**q, "name": download_titles.get((q.get("id") or "").lower()) or tidy(q["title"])} for q in sab["queue"]]}
    body = {k: v for k, v in state.items() if k != "custom"}
    return json.dumps({
        "title": TITLE, "now": int(time.time() * 1000), "alerts": issues, "hidden_alerts": hidden, "history": {k: list(v) for k, v in history.items()},
        "upcoming": upcoming, **body, "services": services, "sab": sab, "home": home_payload(),
        "version": VERSION, "boot": BOOT, "update": update_brief(), "season": season(CONFIG), "snow": snow(CONFIG),
    })


# ---------- updates: the app asks, the root-owned update service does the work ----------
def updater_conf():
    try:
        with open(UPDATER_CONF, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def status_file():
    conf = updater_conf() or {}
    return conf.get("status_file") or os.path.join(conf.get("work_dir") or "/var/lib/media-server-dashboard-updater", "public", "status.json")


def update_status():
    try:
        with open(status_file(), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def update_request(action, **extra):
    """Hand a job to the update service: it watches this file (systemd path unit) and removes it when it starts."""
    req = {"action": action, "at": int(time.time()), "nonce": secrets.token_hex(8), **extra}
    os.makedirs(UPDATE_DIR, exist_ok=True)
    tmp = os.path.join(UPDATE_DIR, ".request.tmp")
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(req, f)
    os.replace(tmp, os.path.join(UPDATE_DIR, "request.json"))
    return req


def vkey(v):
    m = re.fullmatch(r"(\d+)\.(\d+)\.(\d+)", v or "")
    return tuple(int(x) for x in m.groups()) if m else (-1,)


def check_notice():
    """Docker and hand installs: is there a newer release? Only a notice; nothing is installed from here."""
    if not RELEASE_REPO or not re.fullmatch(r"[\w.-]+/[\w.-]+", RELEASE_REPO):
        return
    rel = http_get(f"https://api.github.com/repos/{RELEASE_REPO}/releases/latest", {"Accept": "application/vnd.github+json", "User-Agent": "media-server-dashboard"}, timeout=10)
    v = (rel.get("tag_name") or "").lstrip("v")
    notice.clear()
    if vkey(v) > vkey(VERSION):
        notice.update(version=v, url=rel.get("html_url") or "", name=rel.get("name") or v)


# Update services installed before 0.2.1 write German step names and messages; show them in English.
OLD_UPDATER_WORDS = [
    ("Release prüfen", "Check release"), ("Signatur prüfen", "Check signature"), ("Herunterladen", "Download"), ("Sicherung", "Back up"),
    ("Entpacken", "Unpack"), ("Umschalten", "Switch over"), ("Neustart", "Restart"), ("Gesundheitscheck", "Health check"), ("Aufräumen", "Clean up"),
    ("angefragt von", "requested by"), ("Signatur gültig: release.json stammt vom Release-Workflow", "Signature valid: release.json comes from the release workflow"),
    ("geladen", "downloaded"), ("SHA-256 stimmt", "SHA-256 matches"), ("läuft wieder", "is running again"), ("läuft", "is running"), ("Fertig", "Done"),
    ("Abgelehnt", "Refused"), ("Es wurde nichts geändert", "Nothing was changed"), ("Fehler", "Error"), ("Signatur ungültig", "invalid signature"),
    ("ist nicht neuer als", "is not newer than"), ("Zurück auf", "Back to"), ("ignoriert", "ignored"),
]


def english(value):
    if isinstance(value, str):
        for de, en in OLD_UPDATER_WORDS:
            value = value.replace(de, en)
        return value
    if isinstance(value, list):
        return [english(v) for v in value]
    if isinstance(value, dict):
        return {k: english(v) for k, v in value.items()}
    return value


def update_info():
    conf = updater_conf()
    st = english(update_status())
    return {
        "managed": bool(conf), "mode": MODE or ("lxc" if conf else "manual"), "notice": dict(notice) or None, "version": VERSION, "repo": (conf or {}).get("repo"), "channel": (conf or {}).get("channel", "stable"),
        "auto": bool(settings_updates().get("auto")), "hour": int(settings_updates().get("hour", 4)), "status": st,
        "pending": os.path.exists(os.path.join(UPDATE_DIR, "request.json")), "acked": settings_updates().get("acked") or "",
    }


def update_brief():
    """What the dashboard header needs: a newer release, or an update running or needing attention."""
    st = update_status()
    avail = st.get("available") or {}
    last = st.get("last") or {}
    if not updater_conf():
        return {"available": notice.get("version"), "state": "idle", "last": {}, "acked": True}
    return {"available": avail.get("version") if avail.get("installable") else None, "state": st.get("state") or "idle",
            "last": last, "acked": not last.get("id") or (settings_updates().get("acked") or "") == last.get("id")}


def update_loop():
    """Asks the update service to look for releases every 6 hours, installs at the chosen hour if wanted,
    and tells open pages when the service writes something new."""
    last_check, last_auto, mtime = 0.0, "", 0.0
    while True:
        try:
            if not updater_conf() and time.time() - last_check > 6 * 3600:
                last_check = time.time()
                try:
                    check_notice()
                except FAIL:
                    pass
            if updater_conf():
                now = time.time()
                if now - last_check > 6 * 3600:
                    update_request("check", requested_by="schedule")
                    last_check = now
                st = update_status()
                avail = st.get("available") or {}
                day = time.strftime("%Y-%m-%d")
                if (settings_updates().get("auto") and avail.get("installable") and time.localtime().tm_hour == int(settings_updates().get("hour", 4))
                        and last_auto != day and st.get("state") not in ("running",)):
                    update_request("install", version=avail["version"], requested_by="auto")
                    last_auto = day
                    LIVE.emit("Dashboard", "info", f"installs version {avail['version']} automatically", "info")
                try:
                    m = os.path.getmtime(status_file())
                except OSError:
                    m = 0
                if m != mtime:
                    mtime = m
                    LIVE.broadcast("update", update_info())
        except Exception as e:  # never let this stop the dashboard
            print(f"update_loop: {type(e).__name__}: {e}", flush=True)
        time.sleep(2 if update_status().get("state") == "running" else 10)


def save_settings(**changes):
    """Change a few top-level settings without the wizard (and without a restart)."""
    c = load_config()
    c.update(changes)
    write_private(CONFIG_FILE, json.dumps(c, indent=2) + "\n")
    CONFIG.update(changes)


# ---------- accounts ----------
failures = {}  # who (an address, or "confirm") -> [attempts, locked until, last try]
failures_lock = threading.Lock()
hashing = threading.BoundedSemaphore(2)  # checking a password costs a processor core for a moment: two at a time


def password_try(who, check):
    """One password attempt: "ok", "wrong" or "locked". It is counted before it is checked, so many tries at
    once don't get around the lockout."""
    now = time.time()
    with failures_lock:
        attempts, until, _ = failures.get(who, (0, 0, 0))
        if until > now:
            return "locked"
        attempts = 1 if until else attempts + 1  # a finished lockout starts counting again
        failures[who] = [attempts, now + LOCKOUT if attempts >= MAX_ATTEMPTS else 0, now]
        if len(failures) > 5000:  # forget old entries instead of growing with every address that ever failed
            for k in [k for k, v in failures.items() if now - v[-1] > 3600 and v[1] < now]:
                failures.pop(k, None)
    with hashing:
        good = check()
    if good:
        with failures_lock:
            failures.pop(who, None)
        return "ok"
    return "wrong"


def address_group(ip):
    """Whoever has one IPv6 address has a whole /64 of them: they count as one."""
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return ip
    a = getattr(a, "ipv4_mapped", None) or a
    return str(ipaddress.ip_network(f"{a}/64", strict=False)) if a.version == 6 else str(a)
hook_times = deque()  # when the last webhooks came in, for a simple limit per minute
ITERATIONS = 600_000  # OWASP 2023 for PBKDF2-SHA256; hashes made with fewer keep working


def private_file(path, make):
    """A value in a file only this user can read, created the first time it's needed."""
    try:
        with open(path, encoding="utf-8") as f:
            value = f.read().strip()
        if value:
            return value
    except OSError:
        pass
    value = make()
    with open(os.open(path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(value + "\n")
    return value


def hash_password(pw, salt=None, iterations=ITERATIONS):
    salt = salt or secrets.token_hex(16)
    return {"salt": salt, "iterations": iterations, "hash": hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), iterations).hex()}


def check_login(user, pw):
    if not SETUP_DONE:
        return False
    given = hash_password(pw, AUTH["salt"], AUTH.get("iterations", ITERATIONS))["hash"]
    return hmac.compare_digest(user.strip().lower().encode(), AUTH["user"].lower().encode()) & hmac.compare_digest(given, AUTH["hash"])


# ---------- sessions: one per sign-in, known to the server, so they can end ----------
SESSIONS_FILE = os.path.join(DATA, "sessions.json")
SESSION_IDLE = 30 * 86400     # unused for 30 days: signed out
SESSION_MAX = 180 * 86400     # and after 180 days in any case
sessions_lock = threading.Lock()


def _load_sessions():
    try:
        with open(SESSIONS_FILE, encoding="utf-8") as f:
            data = json.load(f)
        # Bound to the password: sessions from before a password change don't count.
        return data.get("s", {}) if data.get("auth") == AUTH.get("hash") else {}
    except (OSError, ValueError, AttributeError):
        return {}


sessions = _load_sessions()
sessions_saved_at = [0.0]


def _save_sessions(force=False):
    if not force and time.time() - sessions_saved_at[0] < 300:
        return
    sessions_saved_at[0] = time.time()
    try:
        write_private(SESSIONS_FILE, json.dumps({"auth": AUTH.get("hash"), "s": sessions}))
    except OSError as e:
        print(f"sessions: could not save: {e}", flush=True)


sid_hash = lambda sid: hashlib.sha256(sid.encode()).hexdigest()  # only the hash is kept on disk


def session_new(ip, agent):
    sid = secrets.token_urlsafe(32)
    with sessions_lock:
        now = time.time()
        for k in [k for k, v in sessions.items() if now - v["seen"] > SESSION_IDLE or now - v["created"] > SESSION_MAX]:
            sessions.pop(k)
        sessions[sid_hash(sid)] = {"created": now, "seen": now, "ip": ip, "agent": (agent or "")[:80]}
        _save_sessions(force=True)
    return sid


def session_valid(sid):
    if not sid or len(sid) > 100:
        return False
    with sessions_lock:
        s = sessions.get(sid_hash(sid))
        now = time.time()
        if not s or now - s["seen"] > SESSION_IDLE or now - s["created"] > SESSION_MAX:
            return False
        s["seen"] = now
        _save_sessions()
        return True


def session_end(sid=None, everyone=False):
    with sessions_lock:
        if everyone:
            sessions.clear()
        elif sid:
            sessions.pop(sid_hash(sid), None)
        _save_sessions(force=True)


def setup_token():
    return private_file(SETUP_TOKEN_FILE, lambda: secrets.token_hex(4) + "-" + secrets.token_hex(4))


# ---------- the setup wizard ----------
DOMAIN_RE = re.compile(r"^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$")
CUSTOM_KINDS = ("arr", "generic")
AUTH_KINDS = ("header", "query", "none")


def public_config():
    """The settings for the wizard to show: everything except secrets, which are only flagged as set."""
    c = CONFIG
    p = c.get("proxmox") or {}
    return {
        "setup_done": SETUP_DONE, "demo": DEMO, "title": TITLE, "user": AUTH.get("user", ""),
        "domain": c.get("domain", ""), "tls": c.get("tls", "public"), "ip_access": c.get("ip_access", True), "behind_proxy": bool(c.get("behind_proxy")),
        "caddy": bool(c.get("caddy_site_file") or c.get("caddy_managed")), "lan": state["network"].get("lan", ""), "port": PORT, "docker": MODE == "docker",
        "proxmox": {"url": p.get("url", ""), "node": p.get("node", ""), "token_id": p.get("token_id", ""), "has_secret": bool(p.get("token_secret")),
                    "verify_tls": p.get("verify_tls", True), "ca_file": p.get("ca_file", "")},
        "storages": STORAGES, "watch_guests": WATCH_GUESTS, **{key: saved_season(c, name) for name, key in SEASON_KEYS.items()},
        "apps": {k: {"enabled": bool(a.get("url")) and a.get("enabled", True), "url": a.get("url", ""), "web_url": a.get("web_url", ""), "username": a.get("username", ""),
                     "has_key": bool(a.get("api_key")), "verify_tls": a.get("verify_tls", True)}
                 for k, a in ((k, (c.get("apps") or {}).get(k) or {}) for k in BUILTIN)},
        "builtin": {k: {"name": b["name"], "port": b["port"]} for k, b in BUILTIN.items()},
        "custom_apps": [{**{k: v for k, v in a.items() if k != "api_key"}, "has_key": bool(a.get("api_key"))} for a in c.get("custom_apps") or []],
        "home": {"enabled": bool(HOME.get("enabled")), "side": HOME.get("side", "right"), "layout": HOME.get("layout", "grid"),
                 "start": bool(HOME.get("start")), "tiles": HOME.get("tiles") or []},
        # The webhook address is a secret too, but whoever may open the settings needs it to set up the apps.
        "webhook": {"token": WEBHOOK_TOKEN if SETUP_DONE else "", "set": bool(WEBHOOK_TOKEN)},
        "game": {"enabled": GAME.get("enabled", True)},
        "vpn": {"enabled": bool(VPN.get("enabled")), "mode": "gluetun" if VPN.get("mode") == "gluetun" else "self", "home_asn": VPN.get("home_asn", ""),
                "home_provider": VPN.get("home_provider", ""), "gluetun_url": VPN.get("gluetun_url", ""), "has_key": bool(VPN.get("gluetun_key"))},
        "landing": "dashboard" if c.get("landing") == "dashboard" else "office",
        "updates": update_info() if SETUP_DONE else {"managed": bool(updater_conf()), "version": VERSION},
    }


def origin_of(url):
    try:
        u = urllib.parse.urlparse(url or "")
        return (u.scheme.lower(), (u.hostname or "").lower(), u.port or (443 if u.scheme == "https" else 80))
    except ValueError:
        return None


def vpn_settings(v, old):
    """The VPN check's settings from the wizard; gluetun's API key is kept when not re-entered, for the same address."""
    asn = (v.get("home_asn") or "").strip().upper()
    mode = "gluetun" if v.get("mode") == "gluetun" else "self"
    raw = (v.get("gluetun_url") or "").strip()
    if raw and "://" not in raw:
        raw = "http://" + raw  # "172.19.0.1:8001" or "gluetun:8000": gluetun's control server speaks plain HTTP
    url = clean_url(raw) if mode == "gluetun" and raw else ""
    return {"enabled": bool(v.get("enabled")), "mode": mode, "home_asn": asn if re.fullmatch(r"AS\d{1,10}", asn) else "",
            "home_provider": re.sub(r"\s+", " ", v.get("home_provider") or "").strip()[:80], "gluetun_url": url,
            "gluetun_key": (v.get("gluetun_key") or "").strip()[:200] or keep_secret(old.get("gluetun_url"), url, old.get("gluetun_key", "")) if url else ""}


def keep_secret(saved_url, new_url, secret):
    """A saved key or token is only reused for the server it was entered for. Pointed at another address,
    it has to be entered again; otherwise an open session could send it to any server."""
    o = origin_of(saved_url)
    return secret if o and o[1] and o == origin_of(new_url) else ""


def wizard_test(req):
    """Try a connection with what the wizard has filled in so far. Returns what was found, or why it failed."""
    what = req.get("what")
    if DEMO and what != "hook":
        return {"ok": False, "error": "connection tests are off in demo mode"}  # no login in the demo: no requests for visitors
    try:
        if what == "proxmox":
            p = dict(req.get("proxmox") or {})
            if not p.get("token_secret"):
                saved_p = CONFIG.get("proxmox") or {}
                p["token_secret"] = keep_secret(saved_p.get("url"), p.get("url"), saved_p.get("token_secret", ""))
            for k in ("url", "token_id", "token_secret"):
                if not p.get(k):
                    return {"ok": False, "error": f"{k} is missing"}
            nodes = [n["node"] for n in pve_get(p, "nodes")]
            node = p.get("node") if p.get("node") in nodes else nodes[0]
            storages = [{"name": s["storage"], "type": s.get("type"), "total": s.get("total", 0), "used": s.get("used", 0)}
                        for s in pve_get(p, f"nodes/{node}/storage") if s.get("active") and s.get("total")]
            guests = [{"id": g["vmid"], "name": g.get("name"), "type": g.get("type"), "status": g.get("status")}
                      for g in pve_get(p, "cluster/resources?type=vm") if g.get("node") == node]
            version = pve_get(p, "version").get("version")
            return {"ok": True, "version": version, "nodes": nodes, "node": node, "storages": storages, "guests": sorted(guests, key=lambda g: g["id"])}
        if what == "app":
            a = dict(req.get("app") or {})
            key = a.get("key", "")
            saved = ((CONFIG.get("apps") or {}).get(key) if key in BUILTIN else
                     next((c for c in CONFIG.get("custom_apps") or [] if c.get("name") == a.get("name")), None)) or {}
            if not a.get("api_key"):
                a["api_key"] = keep_secret(saved.get("url"), a.get("url"), saved.get("api_key", ""))
            if not a.get("url"):
                return {"ok": False, "error": "URL is missing"}
            app = make_app(key or "custom", a, BUILTIN.get(key))
            if app["kind"] == "qbittorrent":
                jar = {}  # its own login: the running dashboard's session stays with the saved server
                v = qb_version(app, jar)
                qb_get(app, "torrents/info?filter=downloading&limit=1", jar=jar)
                return {"ok": True, "version": v}
            if app["kind"] == "nzbget":
                nzb_call(app, "status")
                return {"ok": True, "version": nzb_call(app, "version")}
            if app["kind"] == "sabnzbd":
                v = app_get(app, "version").get("version")
                app_get(app, "queue&limit=1")["queue"]  # version works without a key; the queue proves the key
                return {"ok": True, "version": v}
            if app["kind"] == "plex":
                root = px_get(app, "/")  # needs the token, unlike /identity
                return {"ok": True, "version": root.get("version"), "app": root.get("friendlyName")}
            if app["kind"] == "jellyfin":
                info = jf_get(app, "/System/Info")  # needs the key, unlike /System/Info/Public
                return {"ok": True, "version": info.get("Version"), "app": info.get("ServerName")}
            if app["kind"] == "bazarr":
                return {"ok": True, "version": (app_get(app, "system/status").get("data") or {}).get("bazarr_version")}
            if app["kind"] in ("radarr", "sonarr", "prowlarr", "arr"):
                st = app_get(app, "system/status")
                return {"ok": True, "version": st.get("version"), "app": st.get("appName")}
            app_get(app, app["health_path"], raw=True)
            return {"ok": True}
        if what == "vpn":
            v = vpn_settings(req.get("vpn") or {}, CONFIG.get("vpn") or {})
            if v["mode"] != "gluetun":
                return {"ok": True, **vpn_lookup()}
            if not (v["gluetun_url"] and v["gluetun_key"]):
                return {"ok": False, "error": "gluetun's address and API key are missing"}
            status, look, why = gluetun_check(v["gluetun_url"], v["gluetun_key"])
            return {"ok": True, "status": status, "why": why, **look}
        if what == "hook":
            LIVE.emit(req.get("source") or "Dashboard", "test", "Test from the settings: the live feed works 👋", "info")
            return {"ok": True}
        return {"ok": False, "error": "unknown test"}
    except urllib.error.HTTPError as e:
        hint = {401: "wrong API key or token", 403: "not allowed", 404: "path not found (check the URL base)"}.get(e.code, "")
        return {"ok": False, "error": f"HTTP {e.code} {hint}".strip()}
    except urllib.error.URLError as e:
        reason = e.reason
        if isinstance(reason, ssl.SSLCertVerificationError):
            return {"ok": False, "error": f"certificate not trusted ({reason.verify_message}). Enter a CA file or switch off certificate checking."}
        return {"ok": False, "error": f"not reachable: {reason}"}
    except FAIL as e:
        return {"ok": False, "error": f"{type(e).__name__}: {e}"[:200]}


def clean_url(u):
    u = (u or "").strip().rstrip("/")
    try:
        p = urllib.parse.urlparse(u)
        good = p.scheme in ("http", "https") and p.hostname and p.port != 0  # .port raises when it is out of range
    except ValueError:
        good = False
    if not good or re.search(r"[\x00-\x20\x7f]", u):
        raise ValueError(f"invalid URL: {u[:100] or '(empty)'}")
    return u


def build_config(req):
    """The new config.json from the wizard's answers, keeping saved secrets that weren't re-entered."""
    old = CONFIG
    c = {k: v for k, v in old.items() if k in ("port", "bind", "trusted_proxies", "caddy_site_file", "caddy_managed", "internet_check", "updates")}
    c["webhook_token"] = secrets.token_urlsafe(24) if req.get("new_webhook_token") or not old.get("webhook_token") else old["webhook_token"]
    c["game"] = {"enabled": bool((req.get("game") or {}).get("enabled", True))}
    c["vpn"] = vpn_settings(req.get("vpn") or {}, old.get("vpn") or {})
    if c["vpn"]["enabled"] and c["vpn"]["mode"] == "self" and not (c["vpn"]["home_asn"] or c["vpn"]["home_provider"]):
        raise ValueError("VPN check: set your home connection (button) or type your home internet provider")
    if c["vpn"]["enabled"] and c["vpn"]["mode"] == "gluetun" and not (c["vpn"]["gluetun_url"] and c["vpn"]["gluetun_key"]):
        raise ValueError("VPN check: gluetun needs its address and an API key (a new address needs the key again)")
    c["title"] = (req.get("title") or "").strip()[:80] or "Media Server Dashboard"
    c["landing"] = "dashboard" if req.get("landing") == "dashboard" else "office"  # what opens after signing in
    for name, key in SEASON_KEYS.items():
        if key in req:
            c[key] = {**season_settings(req[key], name), "chosen": True}
        elif old.get(key):
            c[key] = old[key]

    user = (req.get("user") or "").strip()
    if not re.fullmatch(r"[A-Za-z0-9._@-]{2,64}", user):
        raise ValueError("User name: 2–64 characters, only letters, digits and . _ @ -")
    pw = req.get("password") or ""
    if pw and old.get("auth", {}).get("hash"):
        a = old["auth"]
        given = str(req.get("current_password") or "")
        result = password_try("confirm", lambda: hmac.compare_digest(hash_password(given, a["salt"], a.get("iterations", ITERATIONS))["hash"], a["hash"])) if given else "wrong"
        if result == "locked":
            raise ValueError("Too many wrong passwords, try again in a few minutes")
        if result != "ok":
            raise ValueError("To set a new password, enter the current one")
    if pw:
        if len(pw) < 10:
            raise ValueError("Password: at least 10 characters")
        c["auth"] = {"user": user, **hash_password(pw)}
    elif old.get("auth", {}).get("hash"):
        c["auth"] = {**old["auth"], "user": user}
    else:
        raise ValueError("Please set a password")

    domain = (req.get("domain") or "").strip().lower().rstrip(".")
    if domain and not DOMAIN_RE.match(domain):
        raise ValueError(f"invalid domain: {domain}")
    c["domain"] = domain
    c["behind_proxy"] = bool(req.get("behind_proxy"))
    c["tls"] = "internal" if req.get("tls") == "internal" else "public"
    c["ip_access"] = bool(req.get("ip_access", True))

    p = req.get("proxmox") or {}
    if p.get("url"):
        old_p = old.get("proxmox") or {}
        secret = p.get("token_secret") or keep_secret(old_p.get("url"), p.get("url"), old_p.get("token_secret", ""))
        if not (p.get("node") and p.get("token_id") and secret):
            raise ValueError("Proxmox: node, token ID and secret are needed (a new address needs the secret again)")
        c["proxmox"] = {"url": clean_url(p["url"]), "node": p["node"].strip(), "token_id": p["token_id"].strip(), "token_secret": secret,
                        "verify_tls": bool(p.get("verify_tls", True)), **({"ca_file": p["ca_file"].strip()} if (p.get("ca_file") or "").strip() else {})}
    c["storages"] = [str(s) for s in req.get("storages") or []]
    c["watch_guests"] = [str(g) for g in req.get("watch_guests") or []]

    c["apps"] = {}
    for key in BUILTIN:
        a = (req.get("apps") or {}).get(key) or {}
        if not a.get("enabled"):
            continue
        old_a = (old.get("apps") or {}).get(key) or {}
        k = a.get("api_key") or keep_secret(old_a.get("url"), a.get("url"), old_a.get("api_key", ""))
        if not k and key not in LOGIN_KEYS:  # NZBGet and qBittorrent may run without a password
            raise ValueError(f"{BUILTIN[key]['name']}: API key is missing (a new address needs the key again)")
        c["apps"][key] = {"url": clean_url(a.get("url")), "api_key": k, "verify_tls": bool(a.get("verify_tls", True)),
                          **({"username": a["username"].strip()[:64]} if (a.get("username") or "").strip() else {}),
                          **({"web_url": clean_url(a["web_url"])} if (a.get("web_url") or "").strip() else {})}

    c["custom_apps"] = []
    # Only the built-in apps that are switched on: a custom "qBittorrent" from before it was built in still saves.
    seen = set(BUILTIN[k]["name"].lower() for k in c["apps"])
    for a in req.get("custom_apps") or []:
        name = (a.get("name") or "").strip()[:40]
        if not name:
            raise ValueError("A custom app has no name")
        if name.lower() in seen:
            raise ValueError(f"name used twice: {name}")
        seen.add(name.lower())
        kind = a.get("kind") if a.get("kind") in CUSTOM_KINDS else "generic"
        auth = a.get("auth") if a.get("auth") in AUTH_KINDS else "header"
        prev = next((x for x in old.get("custom_apps") or [] if x.get("name") == name), {})
        entry = {"name": name, "kind": kind, "url": clean_url(a.get("url")), "auth": auth, "verify_tls": bool(a.get("verify_tls", True)),
                 **({"web_url": clean_url(a["web_url"])} if (a.get("web_url") or "").strip() else {}),
                 "api_key": a.get("api_key") or keep_secret(prev.get("url"), a.get("url"), prev.get("api_key", ""))}
        if auth != "none":
            entry["auth_name"] = (a.get("auth_name") or "X-Api-Key").strip()[:64]
        if kind == "arr":
            entry["api_version"] = a.get("api_version") if a.get("api_version") in ("v1", "v3") else "v1"
        else:
            entry["health_path"] = "/" + (a.get("health_path") or "/").strip().lstrip("/")
        if kind == "arr" and not entry["api_key"]:
            raise ValueError(f"{name}: API key is missing")
        c["custom_apps"].append(entry)

    h = req.get("home") or {}
    tiles = []
    for t in (h.get("tiles") or [])[:60]:
        name = (t.get("name") or "").strip()[:40]
        if not name:
            raise ValueError("A tile has no name")
        url = (t.get("url") or "").strip()
        check = (t.get("check") or "").strip()
        if url:
            url = clean_url(url)
        if check and not re.fullmatch(r"\[?[A-Za-z0-9.:-]+\]?(:\d{1,5})?", check):
            raise ValueError(f"{name}: invalid IP:port")
        port = re.search(r":(\d+)$", check)
        if port and not 1 <= int(port[1]) <= 65535 and check.count(":") == 1:
            raise ValueError(f"{name}: invalid IP:port")
        if not url and not check:
            raise ValueError(f"{name}: enter a URL or IP:port")
        tiles.append({"name": name, "url": url, "check": check, "guest": str(t.get("guest") or ""), "icon": clean_icon(t.get("icon"), name)})
    c["home"] = {"enabled": bool(h.get("enabled")), "side": "left" if h.get("side") == "left" else "right",
                 "layout": "table" if h.get("layout") == "table" else "grid", "start": bool(h.get("start")), "tiles": tiles}
    return c


ICON_RE = re.compile(r"^data:image/(png|jpeg|webp|gif|svg\+xml);base64,[A-Za-z0-9+/=]+$")


def clean_icon(icon, name):
    """An icon is either a few characters (an emoji) or a small image the wizard has already shrunk."""
    icon = (icon or "").strip()
    if icon.startswith("data:"):
        if len(icon) > 150_000 or not ICON_RE.match(icon):
            raise ValueError(f"{name}: icon too large or not an image")
        return icon
    return icon[:8]


def caddy_site(c):
    """The Caddy site for the reverse proxy in the LXC: HTTPS on the domain if there is one, plain HTTP by IP otherwise.
    Behind another proxy: plain HTTP only (that proxy does HTTPS; redirecting here would loop), passing on what the
    proxy said about the visitor in headers of our own. Debian's Caddy 2.6 has no trusted_proxies setting for this."""
    up = f"reverse_proxy 127.0.0.1:{c.get('port') or 8900}"
    if c.get("behind_proxy"):
        return ("# Written by the dashboard's setup wizard; changes here are overwritten.\n"
                "# Behind your own reverse proxy: HTTP only, no redirects.\n"
                f"http:// {{\n    {up} {{\n"
                "        header_up X-Msd-Peer {http.request.remote.host}\n"
                "        header_up X-Msd-Forwarded-For {http.request.header.X-Forwarded-For}\n"
                "        header_up X-Msd-Forwarded-Proto {http.request.header.X-Forwarded-Proto}\n"
                "    }\n}\n")
    blocks = []
    if c.get("domain"):
        tls = "\n    tls internal" if c.get("tls") == "internal" else ""
        blocks.append(f"{c['domain']} {{\n    {up}{tls}\n}}")
    if not c.get("domain") or c.get("ip_access", True):
        blocks.append(f"http:// {{\n    {up}\n}}")
    return "# Written by the dashboard's setup wizard; changes here are overwritten.\n" + "\n\n".join(blocks) + "\n"


def write_private(path, text):
    tmp = path + ".tmp"
    with open(os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
        f.write(text)
    os.replace(tmp, path)


def goodbye(reason):
    """Tell open pages the server is going away (they show "reconnecting" and come back by themselves) and save."""
    try:
        LIVE.broadcast("bye", {"reason": reason})
        time.sleep(0.2)
    finally:
        LIVE.flush()
        try:
            STATS.save(force=True)
        except OSError:
            pass


def on_sigterm(signum, frame):
    # docker stop / systemctl stop: as PID 1 in a container Python would ignore SIGTERM without a handler.
    goodbye("stop")
    os._exit(0)


def save_and_restart(c):
    if (c.get("auth") or {}).get("hash") != AUTH.get("hash"):
        session_end(everyone=True)  # a new password signs everyone out
    write_private(CONFIG_FILE, json.dumps(c, indent=2) + "\n")
    if c.get("caddy_managed"):
        # Caddy's site is written by a root helper from the saved settings (msd-caddy.path watches this file);
        # the app can't write Caddy's configuration itself.
        with open(os.path.join(DATA, "caddy-request"), "w", encoding="utf-8") as f:
            f.write(str(time.time()))
    elif c.get("caddy_site_file"):
        try:  # installs from before 0.3.5 that haven't run install-in-container.sh again
            with open(c["caddy_site_file"], "w", encoding="utf-8") as f:
                f.write(caddy_site(c))
        except OSError as e:
            print(f"caddy site: {e}", flush=True)
    try:
        os.remove(SETUP_TOKEN_FILE)
    except OSError:
        pass

    def restart():
        time.sleep(0.7)
        goodbye("restart")
        os.execv(sys.executable, [sys.executable] + sys.argv)
    threading.Thread(target=restart, daemon=True).start()


def dashboard_url(c, lan):
    """Where to go after saving: the new domain if Caddy serves it; otherwise stay on the address in use
    (in Docker or behind your own proxy, only the browser knows the right one)."""
    if c.get("domain") and (c.get("caddy_site_file") or c.get("caddy_managed")) and not c.get("behind_proxy"):
        return f"https://{c['domain']}/"
    return "/"


# ---------- web server ----------
class BadRequest(Exception):
    pass


class Server(ThreadingHTTPServer):
    """At most MAX_CONNECTIONS requests at a time; further connections are closed at once instead of each
    taking a thread (open pages hold one each for the live stream)."""
    request_queue_size = 128  # connections waiting to be accepted; Python's 5 drops some when many pages come at once
    daemon_threads = True
    MAX_CONNECTIONS = 200

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.slots = threading.BoundedSemaphore(self.MAX_CONNECTIONS)

    def process_request(self, request, client_address):
        if not self.slots.acquire(blocking=False):
            self.shutdown_request(request)
            return
        try:
            super().process_request(request, client_address)
        except Exception:
            self.slots.release()
            raise

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            self.slots.release()


class Handler(BaseHTTPRequestHandler):
    # A request has 20 s to arrive; a connection that sends nothing more is closed instead of holding a
    # thread forever. The live stream writes at least every 15 s, so it isn't affected.
    timeout = 20
    def via_proxy(self, header):
        """What the user's own proxy (in front of Caddy) said, if this came through Caddy from the local network."""
        if not BEHIND_PROXY or self.client_address[0] not in TRUSTED_PROXIES:
            return None
        try:
            if not ipaddress.ip_address(self.headers.get("X-Msd-Peer", "").strip()).is_private:
                return None
        except ValueError:
            return None
        return self.headers.get(header, "")

    def client_ip(self):
        ip = self.client_address[0]
        chain = [p.strip() for p in (self.via_proxy("X-Msd-Forwarded-For") or "").split(",") if p.strip()]
        if chain:
            return chain[-1]  # the visitor as the user's proxy saw it
        if ip in TRUSTED_PROXIES:
            forwarded = [p.strip() for p in self.headers.get("X-Forwarded-For", "").split(",") if p.strip()]
            if forwarded:
                return forwarded[-1]  # the address the proxy itself saw; earlier entries are client-supplied
        return ip

    def https(self):
        if (self.via_proxy("X-Msd-Forwarded-Proto") or "") == "https":
            return True
        return self.client_address[0] in TRUSTED_PROXIES and self.headers.get("X-Forwarded-Proto", "") == "https"

    def authed(self):
        if DEMO and not SETUP_DONE:
            return True
        return SETUP_DONE and session_valid(self.session_id())

    def session_id(self):
        try:
            cookies = http.cookies.SimpleCookie(self.headers.get("Cookie", ""))
        except http.cookies.CookieError:
            return ""
        return cookies["dash_auth"].value if "dash_auth" in cookies else ""

    def may_setup(self):
        """The wizard is open to a signed-in user, or before the first setup to whoever has the setup token."""
        if self.authed():
            return True
        if SETUP_DONE:
            return False
        return hmac.compare_digest(self.headers.get("X-Setup-Token", "").strip().encode(), setup_token().encode())

    def redirect(self, to, cookie=None):
        self.send_response(303)
        self.send_header("Location", to)
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.send_header("Content-Length", "0")
        self.end_headers()

    # Scripts and styles are inline in the pages; everything else may only come from here (posters from
    # TMDB/TheTVDB), and nothing may be sent elsewhere or framed.
    CSP = ("default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; "
           "img-src 'self' data: blob: https://image.tmdb.org https://artworks.thetvdb.com; connect-src 'self'; "
           "object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'")

    def page(self, name):
        with open(os.path.join(HERE, name), "rb") as f:
            body = f.read().replace(b"{{TITLE}}", html.escape(TITLE).encode()).replace(b"{{VERSION}}", html.escape(VERSION).encode()).replace(b"{{BOOT}}", BOOT.encode())
            now, lies = ("", 0) if DEMO else (season(CONFIG), snow(CONFIG))  # as in /api/data; the demo has previews only
            body = body.replace(b"{{SEASON}}", now.encode()).replace(b"{{SNOW}}", str(lies).encode())
            self.reply(200, body, "text/html; charset=utf-8", csp=True)

    def json(self, code, obj):
        self.reply(code, json.dumps(obj).encode(), "application/json")

    def do_HEAD(self):
        """The same answers as GET without the body (curl -I, uptime monitors). Never holds the live stream open."""
        self.head_only = True
        if self.path.split("?")[0] == "/api/stream":
            return self.reply(200 if self.authed() else 401, b"", "text/event-stream")
        return self.do_GET()

    def do_GET(self):
        path = self.path.split("?")[0]
        if path == "/healthz":
            return self.json(200, {"ok": True, "version": VERSION, "boot": BOOT})
        if path in STATIC:
            name, ctype = STATIC[path]
            with open(os.path.join(HERE, name), "rb") as f:
                return self.reply(200, f.read(), ctype)
        if path == "/manifest.webmanifest":
            return self.reply(200, json.dumps({**MANIFEST, "name": TITLE or MANIFEST["name"]}).encode(), "application/manifest+json")
        if path == "/setup":
            return self.page("setup.html") if self.authed() or not SETUP_DONE else self.redirect("/login")
        if path == "/setup/config":
            return self.json(200, public_config()) if self.may_setup() else self.json(401, {"error": "setup token or sign-in needed"})
        if not SETUP_DONE and not DEMO:
            return self.redirect("/setup")
        if path == "/login":
            return self.page("login.html")
        if path == "/logout":
            session_end(self.session_id())  # ends it on the server too, not just in this browser
            return self.redirect("/login", "dash_auth=; Path=/; Max-Age=0; HttpOnly; SameSite=Strict")
        if path == "/api/data":
            if not self.authed():
                return self.reply(401, b"Login needed", "text/plain")
            return self.reply(200, current_payload().encode(), "application/json")
        if path == "/api/stream":
            return self.stream() if self.authed() else self.reply(401, b"Login needed", "text/plain")
        if path == "/api/open":
            if not self.authed():
                return self.redirect("/login")
            q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
            g = lambda k: (q.get(k) or [""])[0][:200]
            target = open_target("movie" if g("kind") == "movie" else "show", g("title"), g("year") if g("year").isdigit() else "", g("slug"))
            # Only plain http(s) addresses, and nothing that could break the header (a hostile media server's answer).
            if target and (not re.match(r"^https?://", target) or re.search(r"[\x00-\x20\x7f]", target)):
                target = None
            return self.redirect(target) if target else self.reply(404, b"Not found in Plex, Jellyfin, Radarr or Sonarr", "text/plain")
        if path == "/api/stats":
            if not self.authed():
                return self.json(401, {"error": "sign-in needed"})
            rng = (urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("range") or ["24h"])[0]
            return self.reply(200, json.dumps(stats_payload(rng)).encode(), "application/json")
        if path == "/api/update":
            return self.json(200, update_info()) if self.authed() else self.json(401, {"error": "sign-in needed"})
        if DEMO and path.startswith("/demo-poster/"):
            return self.reply(200, demo.poster(path), "image/svg+xml")
        if path == "/office":  # the old address of the office, from before it became the start page
            q = urllib.parse.urlparse(self.path).query
            return self.redirect("/" + ("?" + q if q else ""))
        if path in PAGES:
            return self.page(PAGES[path]) if self.authed() else self.redirect("/login")
        if path == "/poster":
            return self.poster() if self.authed() else self.reply(401, b"Login needed", "text/plain")
        if path in VENDOR:
            if not self.authed():
                return self.reply(401, b"Login needed", "text/plain")
            with open(os.path.join(HERE, "vendor", VENDOR[path]), "rb") as f:
                return self.reply(200, f.read(), "text/javascript; charset=utf-8")
        self.reply(404, b"Not found", "text/plain")

    def poster(self):
        """Posters for the office board, fetched here so the 3D page can draw them (the image sites don't allow that directly)."""
        url = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("u", [""])[0]
        if DEMO and url.startswith("/demo-poster/"):
            return self.reply(200, demo.poster(url), "image/svg+xml")
        if not url.startswith(POSTER_HOSTS):
            return self.reply(400, b"Not a poster", "text/plain")
        url = url.replace("/t/p/original/", "/t/p/w500/")
        with poster_lock:
            cached = poster_cache.get(url)
        if not cached:
            try:
                with fetch(url, 8) as r:
                    cached = (r.read(2_000_000), r.headers.get("Content-Type", "image/jpeg"))
                if not re.match(r"image/(jpeg|png|webp|gif|avif)\b", cached[1]):
                    raise ValueError("not a picture")
            except (OSError, ValueError, http.client.HTTPException):
                return self.reply(502, b"Poster unavailable", "text/plain")
            with poster_lock:
                poster_cache[url] = cached
                while len(poster_cache) > 40:
                    poster_cache.pop(next(iter(poster_cache)))
        self.reply(200, *cached)

    def stream(self):
        """Server-Sent Events: the history once, then live data, chat lines, game and update news as they happen."""
        q = LIVE.subscribe()
        try:
            self.send_response(200)
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            send = lambda name, data: self.wfile.write(f"event: {name}\ndata: {data}\n\n".encode()) or self.wfile.flush()
            self.wfile.write(b"retry: 2000\n\n")  # reconnect quickly after a restart
            send("hello", json.dumps({"events": LIVE.recent(), "game": LIVE.summary(), "version": VERSION, "boot": BOOT}, ensure_ascii=False))
            send("data", current_payload())
            while True:
                try:
                    name, data = q.get(timeout=15)
                    send(name, data)
                except queue.Empty:
                    if not self.authed():  # signed out (here or everywhere) while the page was open
                        return
                    self.wfile.write(b": ping\n\n")
                    self.wfile.flush()
        except (OSError, ValueError):
            pass  # the page went away
        finally:
            LIVE.unsubscribe(q)

    def hook(self, rest):
        token, _, path_source = rest.partition("/")  # /hook/<token> or /hook/<token>/<source>
        path_source = urllib.parse.unquote(path_source)
        if not WEBHOOK_TOKEN or not hmac.compare_digest(token.encode(), WEBHOOK_TOKEN.encode()):
            time.sleep(0.5)
            return self.json(404, {"ok": False})
        now = time.time()
        hook_times.append(now)
        while hook_times and now - hook_times[0] > 60:
            hook_times.popleft()
        if len(hook_times) > 120:
            return self.json(429, {"ok": False, "error": "too many webhooks per minute"})
        raw = self.body(262144)
        try:
            if self.headers.get("Content-Type", "").startswith("application/x-www-form-urlencoded"):
                # curl --data-urlencode from a download client's "run on finish" (qBittorrent: torrent=%N)
                body = dict(urllib.parse.parse_qsl(raw.decode("utf-8", "replace"), keep_blank_values=True))
                if body.get("torrent"):
                    body = {"kind": "download", "level": "success", "text": "finished downloading " + tidy(body["torrent"][:300])}
            else:
                body = json.loads(raw or b"{}")
            source_hint = path_source or urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query).get("source", [""])[0]
            source, kind, text, level = livemod.parse_hook(body, source_hint)
        except ValueError as e:
            return self.json(400, {"ok": False, "error": str(e)})
        ev = LIVE.emit(source, kind, text, level, via="hook")
        self.json(200, {"ok": True, "id": ev["id"]})

    def same_origin_json(self):
        """POSTs that change something: JSON only, so a form on another site can't send them."""
        return self.headers.get("Content-Type", "").startswith("application/json")

    def body(self, limit=65536):
        try:
            size = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            size = -1
        if size < 0:
            raise BadRequest("invalid Content-Length")
        if size > limit:
            raise BadRequest("too large")
        return self.rfile.read(size)

    def json_body(self, limit=65536):
        """A JSON object, or a 400 that says so."""
        try:
            req = json.loads(self.body(limit) or b"{}")
        except (ValueError, RecursionError):
            raise BadRequest("invalid JSON")
        if not isinstance(req, dict):
            raise BadRequest("a JSON object is expected")
        return req

    def do_POST(self):
        try:
            return self.post()
        except BadRequest as e:
            return self.json(400, {"ok": False, "error": str(e)})
        except (AttributeError, TypeError, KeyError, ValueError, RecursionError) as e:  # fields of a kind nobody expects
            print(f"{self.path.split('?')[0][:40]}: {type(e).__name__}", flush=True)
            return self.json(400, {"ok": False, "error": "unexpected data"})

    def post(self):
        path = self.path.split("?")[0]
        if path == "/login":
            return self.login()
        if path.startswith("/hook/"):
            return self.hook(path[len("/hook/"):])
        if path == "/api/sessions/end-all":
            if not self.authed() or not self.same_origin_json():
                return self.json(401, {"ok": False, "error": "sign-in needed"})
            session_end(everyone=True)
            return self.json(200, {"ok": True})
        if path.startswith("/api/update/") or path in ("/api/game/reset", "/api/alerts/snooze"):
            if not self.authed():
                return self.json(401, {"ok": False, "error": "sign-in needed"})
            if not self.same_origin_json():
                return self.json(415, {"ok": False, "error": "JSON expected"})
            return self.json(*self.update_action(path, self.json_body()))
        if path in ("/setup/test", "/setup/save"):
            # JSON only, and from this page: a form on another site can't send either.
            if not self.headers.get("Content-Type", "").startswith("application/json"):
                return self.json(415, {"error": "JSON expected"})
            if not self.may_setup():
                return self.json(401, {"ok": False, "error": "wrong setup token or not signed in"})
            req = self.json_body(12_000_000)  # up to 60 tiles with an uploaded icon each
            if path == "/setup/test":
                return self.json(200, wizard_test(req))
            if DEMO:
                return self.json(400, {"ok": False, "error": "Nothing is saved in demo mode"})
            try:
                c = build_config(req)
            except ValueError as e:
                return self.json(400, {"ok": False, "error": str(e)})
            self.json(200, {"ok": True, "url": dashboard_url(c, state["network"].get("lan", ""))})
            return save_and_restart(c)
        self.reply(404, b"Not found", "text/plain")

    def update_action(self, path, req):
        if path == "/api/game/reset":
            LIVE.reset()
            return 200, {"ok": True}
        if path == "/api/alerts/snooze":
            try:
                snooze(req.get("key"), req.get("for"))
            except ValueError as e:
                return 400, {"ok": False, "error": str(e)}
            return 200, {"ok": True}
        if path == "/api/update/settings":
            hour = int(req.get("hour", 4)) % 24
            save_settings(updates={**settings_updates(), "auto": bool(req.get("auto")), "hour": hour})
            return 200, {"ok": True, **update_info()}
        if path == "/api/update/ack":
            save_settings(updates={**settings_updates(), "acked": str(req.get("id") or "")})
            return 200, {"ok": True}
        if not updater_conf():
            return 400, {"ok": False, "error": "Updates are only available on installs made with install-in-container.sh (LXC)."}
        if update_status().get("state") == "running":
            return 409, {"ok": False, "error": "An update is already running."}
        if path == "/api/update/check":
            update_request("check", requested_by=AUTH.get("user"))
            return 200, {"ok": True}
        if path == "/api/update/install":
            # Like signing a change: the password again, so an open session alone can't install.
            result = password_try("confirm", lambda: check_login(AUTH.get("user", ""), str(req.get("password") or "")))
            if result != "ok":
                time.sleep(0.8)
                return 403, {"ok": False, "error": "wrong password" if result == "wrong" else "too many attempts, try again in a few minutes"}
            avail = update_status().get("available") or {}
            version = str(req.get("version") or "")
            if not re.fullmatch(r"\d+\.\d+\.\d+", version) or version != avail.get("version") or not avail.get("installable"):
                return 400, {"ok": False, "error": "This version can't be installed right now. Check for updates first."}
            update_request("install", version=version, requested_by=AUTH.get("user"))
            LIVE.emit("Dashboard", "info", f"update to {version} started by {AUTH.get('user')}", "info")
            return 200, {"ok": True}
        return 404, {"ok": False, "error": "unknown"}

    def login(self):
        ip = self.client_ip()
        form = urllib.parse.parse_qs(self.body(4096).decode("utf-8", "replace"))
        user, given = form.get("user", [""])[0], form.get("password", [""])[0]
        result = password_try(address_group(ip), lambda: check_login(user, given))
        if result == "locked":
            return self.redirect("/login?e=locked")
        if result == "ok":
            secure = "; Secure" if self.https() else ""
            sid = session_new(ip, self.headers.get("User-Agent", ""))
            return self.redirect("/dashboard" if CONFIG.get("landing") == "dashboard" else "/", f"dash_auth={sid}; Path=/; Max-Age={SESSION_IDLE}; HttpOnly; SameSite=Strict{secure}")
        time.sleep(0.8)
        self.redirect("/login?e=1")

    def reply(self, code, body, ctype, csp=False):
        self.send_response(code)
        if csp:
            self.send_header("Content-Security-Policy", self.CSP)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.end_headers()
        if not getattr(self, "head_only", False):
            self.wfile.write(body)

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    os.makedirs(DATA, exist_ok=True)
    print(f"{TITLE}{' (demo)' if DEMO else ''}: listening on {BIND}:{PORT}", flush=True)
    if not SETUP_DONE:
        print(f"Setup not finished: open /setup and enter the setup token: {setup_token()}  (also in {SETUP_TOKEN_FILE})", flush=True)
    threading.Thread(target=push_loop, daemon=True).start()
    if DEMO:
        import demo
        threading.Thread(target=demo.events, args=(LIVE,), daemon=True).start()
    else:
        threading.Thread(target=update_loop, daemon=True).start()
        looped(10, watch_alerts)
        looped(10, record_stats)
        looped(30, read_network)
        looped(120, read_vpn)  # ipinfo.io's free use is 50,000 a month: this is about 22,000
        if HOME.get("enabled") and HOME.get("tiles"):
            looped(10, read_home)
        if PVE:
            threading.Thread(target=system_loop, daemon=True).start()
            looped(30, read_disks)
        elif os.path.exists("/proc/stat"):
            threading.Thread(target=local_loop, daemon=True).start()
            looped(30, read_local_disks)
        if APPS:
            print("watching: " + ", ".join(a["name"] for a in APPS), flush=True)
            looped(5, read_services)
            looped(5, read_sab)
            looped(5, read_nzbget)
            for _k in ("qbittorrent", "rdtclient"):
                if _k in BY_KIND:
                    looped(5, lambda k=_k: read_qbittorrent(k))
            looped(5, read_radarr)
            looped(5, read_sonarr)
            looped(60, read_prowlarr)
            looped(30, read_bazarr)
            looped(5, read_jellyfin)
            looped(5, read_plex)
            looped(15, read_custom)
            looped(5, read_activity)
    signal.signal(signal.SIGTERM, on_sigterm)
    Server((BIND, PORT), Handler).serve_forever()
