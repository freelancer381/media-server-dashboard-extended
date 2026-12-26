# Changelog

All notable changes. Versions follow [Semantic Versioning](https://semver.org). The section of a release
becomes its GitHub release text, so write it for the people who run the dashboard.

## Unreleased

Added:
- VPN check with a security guard (Settings → Live feed, off until switched on). Every two minutes the dashboard asks ipinfo.io which internet provider its traffic leaves through, so it works with any VPN on its machine or the router, Docker containers included. Your home provider, set once with "This is my home connection" or by typing its name, means the VPN is down: the guard in the data center is gone, a red light spins, the sign flashes red, and the live feed and the problem banners say so. Any other provider means it is on. With the VPN in a gluetun container (only the download client behind it), choose gluetun instead: the dashboard asks gluetun's control server, with an API key that may only read, whether the VPN runs and which address it has; gluetun's address being the dashboard's own counts as down, as that is a leak. A test setup with ProtonVPN is in `extras/gluetun`. Only the provider and country are kept, never an address.

## 1.2.1 - 2026-12-25

Fixed:
- The plain office was visible for a moment before the seasonal edition appeared. The room now shows once the edition is in place, and the edition loads sooner.

## 1.2.0 - 2026-12-25

Added:
- **Autumn** edition of the office (September 22 to November 30, around Halloween): golden and red trees, falling leaves, somebody raking them, somebody jumping into the pile, and a kite. It comes by itself like the others; other dates, always or off: Settings → Look. Preview: `?autumn`.
- **From autumn to winter:** the first snow falls in the middle of November and stays a little longer each day, on the grass, the street and the roofs of the houses, until everything is covered at Christmas. It follows the dates of the winter edition.
- **A neighbourhood in every seasonal edition:** the street and the houses that only the summer had, plus a video rental shop with a neon sign.
- **Time of day** in the seasonal editions: dawn, day, a golden late afternoon, dusk and night. In the evening old sodium street lamps warm up from pink to orange, windows light up, a television flickers, and the kids go home. New Year and Halloween stay at night.
- **Winter:** a snow plough clears the street and the snow slowly covers it again; kids build a snowman, have a snowball fight or pull a sledge.
- A preview can show another time of day and another amount of snow: `?winter&time=18:30&snow=0.4`.

Changed:
- The street has a life of its own instead of a fixed loop: cars, the post van, cyclists, somebody with a dog and the kids come and go at random times. That goes for the kids of the summer edition and the ice cream truck, too.
- Snow falls more slowly.

## 1.1.0 - 2026-12-25

Added:
- Four more seasonal editions of the office. Each comes by itself every year; other dates, always or off: Settings → Look. Winter stays as it is, with New Year in the middle of it.
- **New Year** (December 30 to January 1): fireworks over the snowy forest, most of them right after midnight, balloons, confetti, party hats, and a wall clock that counts down the last hour of the year. Preview: add `?newyear` to the office's address.
- **Spring and Easter** (March 20 to April 30): blossoming trees, flowers, painted eggs in the grass, hopping bunnies, sheep, butterflies and the Easter Bunny. Preview: `?spring`.
- **Summer** (July 1 to August 31): summer holidays like in the 90s. A street in front of the office with kids who jump a ramp on a BMX, do kickflips, skate, skip rope and play hopscotch, a boombox, an open hydrant and an ice cream truck. Preview: `?summer`.
- **Halloween** (October 18 to November 1): a moonlit autumn forest with bats and ghosts, a small graveyard, glowing pumpkins, a bubbling cauldron, cobwebs, and a costume for everyone. Preview: `?halloween`.

## 1.0.1 - 2026-12-25

Changed:
- The winter edition of the office now comes by itself every year from December 1 to January 6, without switching it on first. Other dates, always or off: Settings → Look. If you had chosen "Off" in 1.0.0, please choose it once more: 1.0.0 saved it for everyone, so it can't be told apart.

Security:
- The lockout after eight wrong passwords could be got around by sending many tries at the same time. Tries are counted before they are checked now, an IPv6 network counts as one visitor, and at most two passwords are checked at once. Confirming an update and changing the password have the same limit.
- An app's API key was sent along when the app redirected to another server. It now stays with the app's own address (or the same host moving from http to https).
- A manipulated answer from SABnzbd could run a script on the dashboard page (its queue count was shown as it came).

Fixed:
- An address with an impossible port, such as `http://192.168.1.5:99999`, could be saved and then kept the service from starting. It is refused now, and one that is already saved is left out so it can be corrected.
- Saving the settings failed with "invalid JSON" once the uploaded tile icons added up to more than 64 KB.
- One nonsensical value from an app could stop the statistics for good; it is skipped now. After resetting the team board and restarting, the statistics stopped counting feed events; they go on counting.
- Unexpected data gets a clear error instead of a dropped connection, and many pages opening at once are no longer turned away.

## 1.0.0 - 2026-12-25

Added:
- **Winter edition** of the office (Settings → Look): a snowy forest at dusk around the room, falling snow, a snowman, snow on the walls and winter in the windows, light strings, a Christmas tree with ornaments, lights and presents in the break room, and a bobble, Santa or fur hat for everyone. Off unless you switch it on: always, or every year between two dates you pick (December 1 to January 6 unless changed). Open pages change by themselves on the day. Add `?winter` to the office's address to have a look first.

## 0.5.4 - 2026-12-14

Plex, free seating and the projector are by Curbob: thank you!

Added:
- Plex as a built-in app (Settings → Apps, with its token: open any item → ⋯ → Get Info → View XML, the `X-Plex-Token` at the end of the address). It does what Jellyfin does: who is watching what, with progress, device and transcoding; the latest watched; the library's numbers; "is watching" lines in the live feed. It fills the dashboard's Home Cinema card and the TV above the office couch, the office has a Plex worker who sits at a desk while something streams, posters open in it, and the statistics show streams and transcodes. With Jellyfin and Plex both set up, Jellyfin fills the Home Cinema card and each worker still shows what it is streaming. A Plex added as a custom app before keeps working; switch on the built-in one and remove the custom entry to get all of this.
- Office: the media server brings a projector to its desk. Once its worker sits down to stream, a beam lights a roll-up screen behind the desk with the title; when they leave, it goes with them. With Jellyfin and Plex both set up, it is the one that fills the Home Cinema card's (Jellyfin).

Changed:
- Office: the desks are free seating. Whoever has work takes a free desk and gives it back on their break, so an idle or stopped app no longer blocks one. Before, the first six apps had a desk each and the rest always worked standing at the whiteboard, even with desks empty; now the whiteboard is only used while all six desks are taken. A worker goes back to the desk they had last when it is free, so with six apps or fewer everyone keeps their own desk. Workers at the whiteboard no longer stand inside each other with more than eleven apps (only with more than eleven busy at once).

Fixed:
- With a built-in Jellyfin, the first look for problems after a start failed (`watch_alerts: KeyError`) because Jellyfin hadn't been asked yet.
- Settings → Updates: typing the password to install an update could suddenly stop going into the field, and what was typed was gone. The page redrew the release card, password field included, every time it refreshed the update status (every few seconds). It now redraws it only when the release changes. Enter in the password field installs, and the automatic-update choice no longer jumps back while being changed.

## 0.5.3 - 2026-11-05

Added:
- **Unraid template** (`unraid/media-server-dashboard.xml`, see [docs/unraid.md](docs/unraid.md)): one command adds it, then Docker → Add Container. App data in `/mnt/user/appdata`, the array's free space through a read-only `/mnt/user` mapping, the Unraid server's name and numbers on the dashboard.
- The container image takes `PUID` and `PGID` (default 1000:1000): it hands `/data` to them on start and then runs without root. A data folder that root created, as on a fresh NAS share, no longer needs a `chown` by hand. With `user:` in Compose (as on a Synology) nothing changes.

## 0.5.2 - 2026-11-05

Added:
- Jellyfin as a built-in app (Settings → Apps, with an API key from Jellyfin's Dashboard → API Keys): who is watching what, with progress, device and transcoding; the latest watched per profile; the library's numbers; "is watching" lines in the live feed (instantly with Jellyfin's webhook plugin). It fills the dashboard's Home Cinema card and the TV above the office couch, the office has a Jellyfin worker, posters open in it, and the statistics show streams and transcodes over time. A Jellyfin added as a custom app before keeps working; switch on the built-in one and remove the custom entry to get all of this.

Changed:
- The office is the start page now (`/`), with Settings, Sign out, Stats, Full screen and "Dashboard →" in its top right. The dashboard moved to `/dashboard`; old links to `/office` still work. Settings → Account → "After signing in, show" picks the office or the dashboard. It replaces "Open the office with the start page after signing in".

Changed:
- Hiding a problem banner (×) now asks for how long: 1 hour, 1 day, 1 week or for good. It stays hidden for that time even when the problem goes away and comes back in between (such as "Memory is running low"), in every browser, and it no longer posts its chat lines in the office meanwhile. "N hidden problems" under the banners lists them with "Show again". A changing number doesn't count as a new problem ("3 failed downloads" stays hidden at 4).

## 0.5.1 - 2026-11-03

Fixed:
- Settings: several blocks had no room between their parts, so rows ran into each other: the start page options and its tile list, "Check for updates" and the release below it, the domain, Proxmox, webhook and update boxes. "Install new versions automatically" and its hour now sit on one line.
- Statistics: "When things happen" ran out of its card on narrower windows.

## 0.5.0 - 2026-11-03

Added:
- **Statistics** (📊 Stats, `/stats`): graphs and numbers kept for up to two years, a point per minute for a day, per hour for 90 days and per day after that. Covers CPU, memory, load, network and disk I/O with average and peak; download speed per client, gigabytes per day and queue length; every app's response time; Prowlarr's indexers (queries, grabs, failures, response time); the live feed per day and a weekday × hour heatmap; and the library in detail (qualities, codecs, HDR, audio, genres, decades, studios, the biggest titles, added per month). Saved in `stats.json` in the data folder.
- **Full screen and kiosk mode** for wall tablets on the dashboard, the office and the statistics: "⛶ Full screen" or the F key. In kiosk mode (`?kiosk` in the address, full screen, or as an app on the home screen) the screen stays on, the pointer hides, settings and sign-out are hidden and the page refreshes once a night. The dashboard can be added to the home screen and opens full screen on the page last used.
- **Docker and Synology without Proxmox** show the machine they run on: CPU, memory, swap, load, disk I/O, uptime and the free space of the mounted folders, from `/proc` (network: the container's own, or the host's with `network_mode: host`).
- qBittorrent and rdtclient now show real numbers for today, this week and this month: the dashboard counts them itself.
- qBittorrent can report a finished torrent instantly: "Run external program on torrent finished" with `curl -fsS --data-urlencode "torrent=%N" <webhook URL>` (details in Settings → Live feed).
- `MSD_TRUSTED_PROXIES` and `trusted_proxies` take ranges such as `172.16.0.0/12`, so a Docker network created again with a new gateway keeps working.
- The demo (`--demo`) has qBittorrent next to SABnzbd, and the README has screenshots.

Fixed:
- Setup wizard: "Behind my own reverse proxy" told Docker installs to forward to port 80, which only applies to the Proxmox LXC (Caddy). In Docker it now says the published port (8900) and to set `MSD_TRUSTED_PROXIES`; the README has a table for both.

Changed:
- Office: the view goes down to almost level and zooms in further, towards the pointer, so the boards and posters on the walls can be read up close. Move it with the right mouse button or two fingers; "Reset view" brings back the whole room.
- Office: more to do on a break. A table football table, a reading corner with two armchairs, and the two bean bags that were only furniture so far. Everyone on a break gets a spot of their own, and the games are only played in pairs: nobody plays ping pong alone any more. When a partner goes back to work, the other one finds a seat.

## 0.4.1 - 2026-11-03

Fixed:
- Updates were refused with "invalid signature: … release.json: permission denied" since 0.3.5. The signature check runs as an unprivileged user, which couldn't reach its files inside the update service's folder. It now can, and still sees nothing else there (update service 1.3.1).
- Because the update service itself can't check releases until then, update to this release from the Proxmox host once: `cd /root/media-server-dashboard && git pull`, then `bash proxmox/install-lxc.sh --update <CTID>`.

## 0.4.0 - 2026-11-03

Added:
- qBittorrent and rdtclient (Real-Debrid / AllDebrid) as download clients: speed, queue, finished and failed downloads in the live feed, Radarr's and Sonarr's titles for each torrent. rdtclient speaks qBittorrent's Web API, so both sign in with user and password (or none, with qBittorrent's "Bypass authentication" for the dashboard's address).
- Several download clients at once, for example SABnzbd plus qBittorrent or rdtclient plus qBittorrent: the download card, speed graph and parcel pile add them up, each worker in the office shows its own queue, and pauses and failures are reported per client.

Changed:
- If you added qBittorrent as a custom app before, switch on the built-in one under Settings → Apps and remove the custom one (both can't have the same name). qBittorrent's preset for custom apps is gone.
- qBittorrent keeps no per-day numbers, so "Today", "This week" and "This month" show "–" for it; "All time" comes from qBittorrent.

## 0.3.5 - 2026-11-03

Security (second audit):
- Saved API keys and the Proxmox token were reused for a changed address, so an open session could send them to any server (connection test or saving). They are now only reused for the same server; a new address needs them again.
- Sessions are known to the server: each sign-in gets its own, signing out ends it on the server, a new password ends all of them, "Sign out everywhere" in the account settings, and they expire after 30 days unused (180 at most). Open live streams close when their session ends.
- The app can no longer write Caddy's configuration: a root helper (`msd-caddy.py`) writes the site from the checked settings.
- The update service runs cosign as `nobody` in a folder of its own, and is sandboxed by systemd; the app's sandbox is stricter (falls back automatically where a container can't apply it).
- New installs and `install-lxc.sh --update` take the newest signed release and check it like the updater does (`MSD_FROM_CHECKOUT=1` for this checkout instead).
- `/api/open` only redirects to plain http(s) addresses and encodes what a media server returns.

Run `install-lxc.sh --update <CTID>` once on the Proxmox host for the Caddy helper, the new sandbox and the signed install path.

## 0.3.4 - 2026-11-03

Security (from an audit):
- A negative `Content-Length` made the server read and buffer everything until the connection ended, without logging in (memory exhaustion); it is now refused with 400.
- Connections that send nothing more are closed after 20 seconds, and at most 200 requests are handled at a time, instead of one thread each, kept forever.
- Pages carry a Content-Security-Policy (only this server's own scripts, connections and frames; posters from TMDB/TheTVDB).
- Setting a new password needs the current one, so an unlocked browser alone can't take the account.
- Demo mode, which has no login, no longer makes the connection tests' network requests for visitors.
- New passwords are hashed with 600,000 PBKDF2 rounds (OWASP 2023); existing ones keep working.
- The list of failed logins is pruned instead of growing with every address.

## 0.3.3 - 2026-11-03

- The project moved to github.com/freelancer381/media-server-dashboard-extended; images are now `ghcr.io/freelancer381/media-server-dashboard-extended`.
- The update service follows a moved repository (GitHub forwards it) and checks signatures against the repository's current name, so installations keep updating after the move.

- HEAD requests are answered like GET without a body (`curl -I`, uptime monitors) instead of "501 Not Implemented".

## 0.3.2 - 2026-11-03

- Address: a new option "Behind my own reverse proxy" (Nginx Proxy Manager, Traefik, Synology …). The container then serves plain HTTP without redirects, so the proxy's HTTPS no longer loops ("too many redirects"); the login lockout sees the real visitor and the cookie is marked secure.

## 0.3.1 - 2026-11-03

- Office: when the Proxmox host can't be reached, the server catches fire and the staff run around shouting; they calm down and go back when it answers again.
- Posters on the dashboard and in the office open the title in Plex or Jellyfin (set up as a custom app), otherwise in Radarr or Sonarr.
- Live feed: dismiss single messages or clear them all, in the office and in a new Live card on the dashboard; dashboard warnings can be dismissed until the problem comes back.
- After saving the settings or finishing the setup, the page and every open dashboard or office tab reload by themselves once the server is back (no more F5).
- No more German leftovers: old feed lines from before 0.2.1 are dropped, an older update service's messages show in English, dates and times use an English format.
- The update service now updates itself from verified releases.

## 0.3.0 - 2026-11-02

- NZBGet as a download client next to SABnzbd (JSON-RPC with user and password), with an extension for instant live-feed messages.
- Settings: tabs instead of the wizard once set up, a save bar on every tab when something changed.
- "Version X available" on the dashboard and in the office, with a one-time heads-up per version.
- Docs: Nginx Proxy Manager (and why port 8900 on the LXC gives a 502).

- Office: click a worker, its name tag or its speech bubble to open that app (optional separate browser address per app in the settings).
- Office: every worker has a place of its own; from the seventh on they work at the whiteboard and get their own break spots, so nobody stands inside anybody else. Called back halfway, workers retrace their steps instead of walking through desks.
- Office: name tags and bubbles stay inside the view and step aside instead of covering each other; the live feed moved to the empty top-left corner.
- Start page: tiles and the table update in place; numbers glide, bars ease, new tiles fade in.
- Graceful restarts: the server saves and closes on stop (also as PID 1 in Docker), pages show "Reconnecting …" and reload once when a newer version is running.
- Dashboard: tidier header, focus outlines, smoother meters; animations respect "reduce motion".

## 0.2.1 - 2026-11-02

- Everything is in English now: the setup wizard and settings, the live feed, the start page, update messages, the README and the guides.

- The release workflow now also verifies the container image's signature before publishing.
- Docs: which hosts a firewall must allow for updates and image pulls.

## 0.2.0 - 2026-11-02

First release of the extended edition.

- **Proxmox:** host stats, storages and guests through the Proxmox API (read-only `PVEAuditor` token); the apps are reached over the network by URL and API key.
- **Setup wizard** at `/setup`, later the settings: user, address (IP or domain with HTTPS through Caddy), Proxmox, apps with connection tests, custom apps with presets, start page, live feed, updates.
- **Start page** beside the office: tiles or a table with your own icons and links, online checks and per-guest CPU, RAM and traffic.
- **Live feed:** webhooks from Radarr, Sonarr, Lidarr, Readarr, Prowlarr, Bazarr and SABnzbd (Apprise), Jellyfin and your own tools, plus what the dashboard notices itself, as a chat in the office. Pages update live over Server-Sent Events.
- **Office game:** XP, levels, badges, today's numbers and a streak of days without errors for every worker.
- **One-click updates** from Settings → Updates: only releases signed by this repository's release workflow are installed, with a backup, a health check and an automatic rollback.
- **Installer** for Proxmox (`proxmox/install-lxc.sh`): creates the LXC with your choice of storage, CPU, RAM and network and installs everything.
