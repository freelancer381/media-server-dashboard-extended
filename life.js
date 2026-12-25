// Life in the street: who comes by, when, and for how long. Nothing here runs in a fixed loop. Every act (kids playing,
// a car, somebody walking the dog) has pauses and lengths of its own that are drawn anew each time; it waits until the
// place it needs is free, the actors come in from outside the picture, stay for a while and leave again.
import { bake } from './scenery.js';
import { Y, ROAD } from './street.js';

export const between = (a, b) => a + Math.random() * (b - a);
const EDGE = 54;  // from here on nobody sees them

/** act({ needs, when, rest, stay, open, still, begin, run, end }):
    needs   places, "lane0" (towards the left), "lane1", "walk", "farwalk", "lawn"; "lane0:play" shares it with other "play"
    when    () -> may it happen now? If not any more, whoever is there goes home
    rest    [least, most] seconds until the next time
    stay    [least, most] seconds; fit(seconds) may round them; `in` and `out` (set by begin) come on top
    open    how likely it is already going on when the page opens
    still   for people who asked for less motion: the moment to show, in seconds after arriving (none: not shown) */
export function life(o, land, T) {
  const { THREE, add, cached, rbox, box, cyl, group, outline, REDUCED } = o;
  const { ticks, height, day } = land, { kid, pose, quiet, toon, go, ball, torus, capsule, shade } = T;
  const acts = [], places = new Map();
  const parts = (n) => { const [place, who = Symbol('only one')] = n.split(':'); return [place, who]; };
  const free = (a) => a.needs.every((n) => { const [place, who] = parts(n), p = places.get(place); return !p || !p.count || p.who === who; });
  const take = (a) => { a.held = a.needs.map(parts); for (const [place, who] of a.held) { const p = places.get(place); if (p && p.count) p.count++; else places.set(place, { who, count: 1 }); } };
  function act(spec) {
    const a = { needs: [], rest: [30, 90], stay: [0, 0], in: 0, out: 0, open: 0, when: () => true, fit: (x) => x, ...spec, on: false, u: 0 };
    acts.push(a);
    return a;
  }
  function start(a, t, into = 0) {
    a.length = a.fit(between(...a.stay));
    if (a.begin) a.begin(a);
    take(a); a.on = true; a.t0 = t - (into ? a.in + a.length * into : 0);
  }
  let begun = false;
  ticks.push((t, dt) => {
    if (!begun) {
      begun = true;
      for (const a of acts) {
        a.next = t + between(2, a.rest[1] * 0.8);
        if (REDUCED) { if (a.still != null && a.when() && free(a)) { a.length = 1e6; if (a.begin) a.begin(a); take(a); a.on = true; a.u = a.in + a.still; } }
        else if (Math.random() < a.open && a.when() && free(a)) start(a, t, between(0.05, 0.5));
      }
    }
    for (const a of acts) {
      if (REDUCED) { if (a.on) a.run(a, t, dt); continue; }
      if (!a.on) {
        if (t < a.next) continue;
        if (!a.when() || !free(a)) { a.next = t + between(1.5, 6); continue; }
        start(a, t);
      }
      a.u = t - a.t0;
      if (!a.when() && a.u < a.in + a.length) a.length = Math.min(a.length, a.fit(Math.max(0, a.u - a.in)));
      if (a.u >= a.in + a.length + a.out) {
        a.on = false; a.next = t + between(...a.rest);
        for (const [place] of a.held) places.get(place).count--;
        if (a.end) a.end(a);
      } else a.run(a, t, dt);
    }
  });

  /** Somebody comes along the pavement to (x, z), and leaves by either side. Returns whether they are there. */
  function plan(k, a, { x, z, lane = 12.2, late = 0 }) {
    const v = between(1.8, 2.5), s = Math.random() < 0.5 ? -1 : 1, e = Math.random() < 0.6 ? s : -s;
    const t1 = late + Math.abs(x - s * EDGE) / v, t2 = Math.abs(x - e * EDGE) / v;
    a.in = Math.max(a.in, t1 + 0.9); a.out = Math.max(a.out, t2 + 0.9 + late);
    k.trip = { x, z, lane, s, e, t1, t2, late };
  }
  function visit(k, a) {
    const { x, z, lane, s, e, t1, t2, late } = k.trip, u = a.u, left = u - a.in - a.length;
    if (left < late * 0.5) { go(k, u, [[late, s * EDGE, lane], [t1, x, lane], [t1 + 0.8, x, z]]); return u >= t1 + 0.8; }
    go(k, left - late * 0.5, [[0, x, z], [0.8, x, lane], [0.8 + t2, e * EDGE, lane]]);
    return false;
  }
  const reset = (a) => { a.in = 0; a.out = 0; };

  /** Rounds on the road: in from the left along the near side of a long loop, some laps, and off to the right. */
  const LAP = Math.PI * 2;
  const laps = (w) => (s) => Math.ceil(Math.max(s, 0.01) * w / LAP) * LAP / w;
  function ride(a, { cx, cz, ax, az, w, lag = 0 }) {
    const v = ax * w, u = a.u - lag, t1 = (cx + EDGE) / v, stay = a.length;
    if (u < t1 || u >= t1 + stay) return { x: u < t1 ? cx - (t1 - u) * v : cx + (u - t1 - stay) * v, z: cz + az, turn: Math.PI / 2, straight: 1 };
    return T.loop((u - t1) * w, cx, cz, ax, az);
  }
  const rideTimes = ({ cx, ax, w, lag = 0 }) => ({ in: (cx + EDGE) / (ax * w) + lag, out: (EDGE - cx) / (ax * w) });

  // ---------- wheels ----------
  const tube = (parent) => (a, b, r, c) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = cyl(r, r, 1, c, 0, 0, 0, parent, 8); m.scale.y = p.distanceTo(q); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); };
  /** A BMX bike, rolling towards +z. */
  function bicycle(parent, C) {
    const bike = group(0, 0, 0, parent), wheels = [], bar = tube(bike);
    for (const z of [-0.5, 0.5]) { const w = group(0, 0.3, z, bike); w.userData.joint = true; torus(0.26, 0.045, Math.PI * 2, '#24262f', 0, 0, 0, w).rotation.y = Math.PI / 2; for (let i = 0; i < 3; i++) box(0.02, 0.48, 0.03, '#e8eaf2', 0, 0, 0, w).rotation.x = i * Math.PI / 3; bake(THREE, w, toon, outline); wheels.push(w); }
    bar([0, 0.3, -0.5], [0, 0.33, -0.04], 0.03, C); bar([0, 0.33, -0.04], [0, 0.62, -0.2], 0.035, C); bar([0, 0.62, -0.2], [0, 0.3, -0.5], 0.025, C); bar([0, 0.33, -0.04], [0, 0.66, 0.36], 0.035, C); bar([0, 0.6, -0.18], [0, 0.7, 0.35], 0.03, C);
    for (const x of [-0.07, 0.07]) bar([x, 0.3, 0.5], [x * 0.6, 0.74, 0.34], 0.024, '#e8eaf2'); bar([0, 0.7, 0.35], [0, 0.98, 0.28], 0.026, '#e8eaf2'); bar([-0.27, 1, 0.24], [0.27, 1, 0.24], 0.024, '#e8eaf2');
    for (const x of [-0.25, 0.25]) bar([x, 1, 0.24], [x * 1.25, 1, 0.22], 0.036, '#ffe04a'); rbox(0.13, 0.05, 0.24, 0.02, '#24262f', 0, 0.67, -0.22, bike); rbox(0.3, 0.17, 0.02, 0.01, '#ffe04a', 0, 0.87, 0.35, bike); bar([-0.19, 0.33, -0.04], [0.19, 0.33, -0.04], 0.03, '#24262f');
    bake(THREE, bike, toon, outline); quiet(bike);
    return { bike, wheels };
  }
  const pedal = (k, c) => { pose(k, { hip: [0.75 + Math.sin(c) * 0.42, 0.75 - Math.sin(c) * 0.42], knee: [0.95 + Math.sin(c) * 0.35, 0.95 - Math.sin(c) * 0.35], arm: [1.15, 1.15], out: [0.12, 0.12], elbow: [0.25, 0.25] }); k.body.position.y = 0.06; k.body.rotation.x = 0.16; };

  // ---------- cars from back then ----------
  function car({ kind, color, second = '#e8eaf2' }, snow) {
    const g = group(0, Y.road, 0), glass = '#9fd0ea', dark = '#24262f', L = { hatch: 3.3, wagon: 4, van: 4, pickup: 4.1, post: 4.2 }[kind], tall = kind === 'van' || kind === 'post', W = 1.62;
    if (tall) {
      rbox(L, 1.05, W, 0.14, color, 0, 0.85, 0, g); rbox(L * 0.98, 0.95, W * 0.97, 0.2, second, -0.04, 1.72, 0, g);
      box(0.08, 0.55, W * 0.8, glass, L / 2 - 0.05, 1.72, 0, g).rotation.z = 0.12;
      for (const s of [-1, 1]) { for (const x of kind === 'post' ? [1.35] : [-1.2, 0.05, 1.25]) box(0.85, 0.48, 0.04, glass, x, 1.72, s * W * 0.487, g); if (kind === 'post') { box(1.5, 0.1, 0.04, color, -0.75, 1.95, s * W * 0.487, g); box(1.1, 0.1, 0.04, color, -0.75, 1.7, s * W * 0.487, g); } }
      if (kind === 'post') rbox(2.7, 0.35, W * 0.95, 0.08, second, -0.6, 2.28, 0, g);
    } else {
      rbox(L, 0.62, W, 0.14, color, 0, 0.72, 0, g); rbox(L * 1.01, 0.1, W * 1.02, 0.04, second, 0, 0.62, 0, g);
      const [cw, cx] = { hatch: [1.95, -0.45], wagon: [2.6, -0.55], pickup: [1.35, 0.25] }[kind];
      rbox(cw, 0.62, W * 0.88, 0.16, color, cx, 1.26, 0, g); for (const s of [-1, 1]) { const n = cw > 1.5 ? 2 : 1; for (let i = 0; i < n; i++) box((cw - 0.35) / n - 0.08, 0.38, 0.04, glass, cx + (n > 1 ? (i - 0.5) * (cw - 0.3) / 2 : 0), 1.28, s * W * 0.443, g); }
      box(0.06, 0.44, W * 0.74, glass, cx + cw / 2 - 0.02, 1.27, 0, g).rotation.z = 0.3; box(0.06, 0.4, W * 0.72, glass, cx - cw / 2 + 0.02, 1.27, 0, g).rotation.z = -0.15;
      if (kind === 'pickup') { box(1.5, 0.06, W * 0.8, '#3a3d4a', -1.2, 1.04, 0, g); for (const s of [-1, 1]) rbox(1.6, 0.24, 0.1, 0.04, color, -1.2, 1.12, s * W * 0.46, g); }
      if (kind === 'wagon') { for (const s of [-1, 1]) box(L * 0.8, 0.24, 0.03, '#a8774a', -0.1, 0.82, s * W * 0.5, g); for (const s of [-1, 1]) box(1.9, 0.05, 0.05, dark, -0.6, 1.62, s * 0.5, g); for (const [x, c] of [[-1, '#c8473c'], [-0.3, '#7a5a3c']]) rbox(0.62, 0.22, 0.8, 0.06, c, x, 1.76, 0, g); }
    }
    for (const x of [-1, 1]) rbox(0.14, 0.2, W * 0.98, 0.05, dark, x * L / 2, 0.52, 0, g);
    for (const x of [-L * 0.31, L * 0.31]) for (const s of [-1, 1]) { cyl(0.31, 0.31, 0.22, dark, x, 0.31, s * W * 0.44, g, 18).rotation.x = Math.PI / 2; cyl(0.15, 0.15, 0.24, '#d4d7e0', x, 0.31, s * W * 0.44, g, 12).rotation.x = Math.PI / 2; }
    for (const s of [-1, 1]) { box(0.05, 0.16, 0.26, '#fff3c9', L / 2 + 0.01, 0.78, s * 0.56, g); box(0.05, 0.18, 0.22, '#e8344f', -L / 2 - 0.01, 0.8, s * 0.6, g); }
    if (snow > 0.35) { const top = tall ? (kind === 'post' ? 2.48 : 2.22) : 1.58; rbox(tall ? L * 0.9 : 1.6, 0.16, W * 0.8, 0.07, '#eef4ff', tall ? -0.05 : kind === 'pickup' ? 0.25 : -0.5, top + 0.05, 0, g); if (!tall) rbox(0.8, 0.08, W * 0.8, 0.035, '#eef4ff', L / 2 - 0.55, 1.06, 0, g); }
    bake(THREE, g, toon, outline); quiet(g); shade(g, 0.02).scale.set(L * 0.58, 1, 1.05);
    const beam = T.pool(L / 2 + 2.3, 0.07, 0, 2.3, T.glowMat('#ffe9b8'), g), tail = T.pool(-L / 2 - 0.7, 0.07, 0, 1.1, T.glowMat('#ff3f3f'), g), lights = [-0.56, 0.56].map((z) => T.aura(L / 2 + 0.08, 0.8, z, 0.9, '#ffe9b8', g));
    return { g, L, tall, shine(brake) { const k = day.dark; beam.visible = tail.visible = k > 0.1; beam.material.color.set('#ffe9b8').multiplyScalar(0.6 * k); tail.material.color.set('#ff3f3f').multiplyScalar((brake ? 0.8 : 0.35) * k); for (const l of lights) { l.visible = k > 0.1; l.material.color.set('#ffe9b8').multiplyScalar(0.9 * k); } } };
  }
  /** Where a car is that comes in, stops at x (or not), and goes on; along one axis, from -EDGE-20 on. */
  function drive(u, v, stop, wait) {
    const from = -EDGE - 16; if (stop == null) return [from + u * v, false];
    const D = 9, brake = 2 * D / v, t1 = (stop - D - from) / v;
    if (u < t1) return [from + u * v, false];
    if (u < t1 + brake) { const w = u - t1; return [stop - D + v * w - v * w * w / (2 * brake), true]; }
    if (u < t1 + brake + wait) return [stop, true];
    const w = u - t1 - brake - wait; return w < brake ? [stop + v * w * w / (2 * brake), false] : [stop + D + (w - brake) * v, false];
  }
  const parked = (v, stop) => ({ in: (stop - 9 + EDGE + 16) / v + 18 / v, out: 18 / v + (EDGE + 16 - stop - 9) / v });

  function traffic({ snow = 0, often = 1 } = {}) {
    const fleet = [{ kind: 'hatch', color: '#d8343f' }, { kind: 'wagon', color: '#3f7f8a', second: '#d9c9a8' }, { kind: 'van', color: '#f08a2e', second: '#fff3dc' }, { kind: 'pickup', color: '#4f6fb8' }, { kind: 'post', color: '#f0b52e', second: '#fff7e6' }, { kind: 'hatch', color: '#7fc4a8', second: '#24262f' }].map((c) => ({ ...car(c, snow), used: false }));
    for (const c of fleet) T.watch(c.g, c.tall ? 1.9 : 1.5, () => c.used);
    for (const lane of [0, 1]) act({
      needs: [`lane${lane}`], rest: [16 / often, 75 / often],
      begin(a) {
        const pool = fleet.filter((c) => !c.used); a.car = pool[Math.floor(Math.random() * pool.length)]; if (!a.car) { a.in = 0; a.length = 0; a.out = 0; return; }
        a.car.used = true; a.v = between(7, 10.5) * (snow > 0.2 ? 0.62 : 1) * (day.dark > 0.5 ? 0.9 : 1);
        // now and then one of them stops for a while; the post nearly always does
        a.stop = Math.random() < (a.car.tall ? 0.6 : 0.2) ? between(-2, 13) : null; a.wait = between(9, 32);
        a.in = 0; a.length = a.stop == null ? (EDGE + 16) * 2 / a.v : (() => { const p = parked(a.v, a.stop); return p.in + a.wait + p.out; })(); a.out = 0;
      },
      run(a, t) {
        const c = a.car; if (!c) return;
        const [x, brake] = drive(a.u, a.v, a.stop, a.wait), side = lane ? 1 : -1, idle = brake && a.u % 1 >= 0 ? Math.sin(t * 31) * 0.006 : 0;
        const pull = a.stop == null ? 0 : Math.max(0, 1 - Math.abs(x - a.stop) / 9);  // towards the kerb
        c.g.position.set(x * side, Y.road + idle, lane ? 18.05 + 0.75 * pull * pull * (3 - 2 * pull) : 14.95 - 0.75 * pull * pull * (3 - 2 * pull)); c.g.rotation.y = lane ? 0 : Math.PI; c.shine(brake);
      },
      end(a) { if (a.car) a.car.used = false; },
    });
  }

  // ---------- people going somewhere ----------
  function dog(color, ear) {
    const g = group(0, 0, 0); capsule(0.13, 0.55, color, 0, 0.34, 0, g).rotation.x = Math.PI / 2; ball(0.14, color, 0, 0.52, 0.32, g); ball(0.075, color, 0, 0.48, 0.45, g); ball(0.03, '#1c1d28', 0, 0.51, 0.52, g);
    for (const s of [-1, 1]) { ball(0.06, ear, s * 0.12, 0.54, 0.28, g).scale.set(0.5, 1.5, 0.9); ball(0.02, '#1c1d28', s * 0.055, 0.56, 0.44, g); } const tail = capsule(0.03, 0.26, color, 0, 0.48, -0.34, g); tail.rotation.x = -0.6; torus(0.12, 0.025, Math.PI * 2, '#d8343f', 0, 0.45, 0.24, g).rotation.x = Math.PI / 2 - 0.5;
    const legs = [[-1, 1], [1, 1], [-1, -1], [1, -1]].map(([s, f]) => { const l = group(s * 0.08, 0.28, f * 0.19, g); l.userData.joint = true; capsule(0.04, 0.28, color, 0, -0.13, 0, l); bake(THREE, l, toon, outline); return l; });
    bake(THREE, g, toon, outline); quiet(g); shade(g, 0.015, 0.24, 1.0);
    return { g, legs };
  }
  /** looks: the clothes of three grown-ups; kids: of two who are on their way together; dressed for the season. */
  function passersBy({ adults, kids = [], often = 1 }) {
    const people = adults.map((s) => { const k = kid(s); k.root.scale.setScalar(1); return k; }), pals = kids.map(kid), pet = dog('#c98f56', '#8a5a34'), cord = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: '#a33b3b' })); cord.frustumCulled = false; cord.raycast = () => {}; o.scene.add(cord); cord.visible = false;
    const walk = (list, { rest, needs, when, speed = [1.2, 1.7], extra, z, open = 0.3 }) => {
      const a = act({
        needs, when, rest: rest.map((x) => x / often), open, stay: [0, 0],
        begin(a) { a.v = between(...speed); a.s = Math.random() < 0.5 ? -1 : 1; a.pause = Math.random() < 0.35 ? between(3, 9) : 0; a.at = between(-6, 14); a.in = 0; a.length = 2 * EDGE / a.v + a.pause + 2; a.out = 0; },
        run(a, t) {
          const t1 = (a.at * a.s + EDGE) / a.v;
          list.forEach((k, i) => { const d = i * 1.05; const m = go(k, a.u - d / a.v, [[0, -a.s * EDGE, z + (i % 2) * 0.35], [t1, a.at, z + (i % 2) * 0.35], [t1 + a.pause, a.at, z + (i % 2) * 0.35], [2 * EDGE / a.v + a.pause, a.s * EDGE, z + (i % 2) * 0.35]]); if (!m) { pose(k, { arm: [0.1, 0.1 + 0.05 * Math.sin(t * 2)], elbow: [0.2, 0.3] }); k.head.rotation.y = Math.sin(t * 0.9) * 0.6; } });
          if (extra) extra(a, t, list[0]);
        },
        fit: (x) => x, end() { cord.visible = cord.visible && !extra; },
      });
      list.forEach((k) => T.watch(k.root, 1.25, () => a.on));
      return a;
    };
    const up = () => day.awake(1);
    const walker = walk([people[0]], { rest: [35, 130], needs: ['farwalk'], when: up, z: 20.9, extra(a, t, k) {
      const g = pet.g, p = k.root.position, r = k.root.rotation.y, moving = !(a.u > (a.at * a.s + EDGE) / a.v && a.u < (a.at * a.s + EDGE) / a.v + a.pause), w = moving ? Math.sin(t * 11) * 0.55 : 0;
      g.position.set(p.x + Math.sin(r) * 1.15, p.y, p.z + Math.cos(r) * 1.15 + 0.28); g.rotation.y = moving ? r : r + 0.9; pet.legs.forEach((l, i) => { l.rotation.x = i % 3 ? w : -w; });
      k.shoulderL.rotation.x = -0.65; const at = cord.geometry.attributes.position; at.setXYZ(0, p.x + Math.sin(r) * 0.35 + 0.05, p.y + 0.85, p.z + 0.1); at.setXYZ(1, g.position.x + Math.sin(r) * 0.2, p.y + 0.5, g.position.z); at.needsUpdate = true; cord.visible = k.root.visible;
    } });
    T.watch(pet.g, 1.25, () => walker.on);
    if (people[1]) walk([people[1]], { rest: [40, 150], needs: ['walk'], when: up, z: 12.75, speed: [1.4, 1.9] });
    if (people[2]) walk([people[2]], { rest: [60, 170], needs: ['farwalk'], when: up, z: 21, speed: [1.1, 1.5], open: 0.1 });
    if (pals.length) walk(pals, { rest: [45, 150], needs: ['walk'], when: () => day.out, z: 12, speed: [1.7, 2.3], open: 0.4 });
  }
  /** Somebody on a bicycle, on the right side of the road. */
  function cyclist(look, color, rest = [40, 140]) {
    const all = group(0, Y.road, 0), { wheels } = bicycle(all, color), k = kid(look); all.add(k.root); k.root.position.set(0, 0.17, -0.2); k.shadow.visible = false; shade(all, 0.02).scale.set(0.2, 1, 0.7);
    for (const lane of [0, 1]) act({ needs: [`lane${lane}`], rest, when: () => day.out && !cyclist.busy, begin(a) { cyclist.busy = all.userData.on = true; a.v = between(3.6, 5.2); a.length = 2 * EDGE / a.v; }, end() { cyclist.busy = all.userData.on = false; },
      run(a, t, dt) { const x = -EDGE + a.u * a.v; all.position.set(lane ? x : -x, Y.road, (lane ? ROAD[1] - 0.85 : ROAD[0] + 0.85) + Math.sin(t * 1.3) * 0.08); all.rotation.y = (lane ? 1 : -1) * Math.PI / 2 + Math.sin(t * 2.6) * 0.03; for (const w of wheels) w.rotation.x += a.v * dt / 0.3; pedal(k, t * a.v * 1.5); } });
    T.watch(all, 1.5, () => all.userData.on);
  }
  return { act, ride, rideTimes, laps, plan, visit, reset, bicycle, pedal, car, drive, parked, traffic, passersBy, cyclist, EDGE };
}
