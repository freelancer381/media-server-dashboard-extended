// The neighbourhood around the office, the same all year: the street in front of it, houses with gardens and a video
// shop behind it, old street lamps, and the kids who live there. The seasonal editions (summer.js, winter.js, ...)
// decide what happens in it.
import { bake, plainer, dice, ROOM_X, ROOM_Z, GROUND } from './scenery.js';

// The street runs along the front of the room.
export const WALK = [11.2, 13.1], ROAD = [13.2, 19.8], FAR = [19.9, 21.5];
export const Y = { walk: GROUND + 0.16, road: GROUND + 0.04 };
// x, z, turn, wall, roof, and whether it is the video shop
const HOUSES = [[-24, -13, 1.35, '#f3d9a4', '#b5563f'], [-22.5, 3, 1.57, '#a9d0e6', '#5d6480'], [-13, -21, 0.25, '#f0b8a0', '#7a4a3c', true], [1.5, -22.5, 0, '#cfe3b4', '#8a5a44'], [15.5, -21, -0.15, '#f6e7c8', '#4f6f8f'], [27, -12, -0.9, '#e6c4dc', '#a34f4a']];
const LAMPS = [[-14, 20.6], [-3, 20.6], [8, 20.6], [19, 20.6], [30, 20.6], [-15.5, 7], [-15.5, -6], [-5.5, -13], [7, -13], [16.5, -8]];

const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const byHouse = (x, z, r) => HOUSES.some(([hx, hz]) => Math.hypot(x - hx, z - hz) < r);

/** For scenery(): keeps the forest off the street and away from the houses, and the ground flat there. */
export const plan = {
  clear: (x, z) => (z > ROOM_Z && z < 33) || (x > ROOM_X && x < 27 && z > -5 && z < 33) || (x > -16 && x < -5 && z > -20 && z < -9) || byHouse(x, z, 6.4) || LAMPS.some(([lx, lz]) => Math.hypot(x - lx, z - lz) < 1.6),
  street: (x, z) => (z > WALK[0] - 0.2 && z < FAR[1] + 0.3) || byHouse(x, z, 4),
  level: (x, z) => Math.max(ease(ROOM_Z + 0.5, WALK[0] - 0.4, z) * (1 - ease(FAR[1] + 0.6, FAR[1] + 5, z)), ...HOUSES.map(([hx, hz]) => 1 - ease(4.6, 8, Math.hypot(x - hx, z - hz)))),
  /** How far the pavement or the road lies above the ground there. */
  above: (x, z) => ((z >= WALK[0] && z <= WALK[1]) || (z >= FAR[0] && z <= FAR[1]) ? Y.walk - GROUND : z > WALK[1] && z < FAR[0] ? Y.road - GROUND : 0),
};

/** s: what scenery() returned. depth: 0..1, how much snow has gathered. */
export function town(o, s, { depth = 0 } = {}) {
  const { THREE, scene, add, cached, rbox, box, cyl, group, canvasTexture, outline, toonSteps, REDUCED } = o;
  const { ball, capsule, torus } = plainer(o);
  const { ticks, props, height, day, outdoor } = s;
  const cover = ease(0.02, 0.42, depth);  // the ground is white long before the roofs are full
  const quiet = (obj) => obj.traverse((m) => { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; });
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonSteps });
  const paint = (tex, extra) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, ...extra });
  const still = (m) => { m.raycast = () => {}; return m; };

  // ---------- the street ----------
  let plough = () => {};
  {
    const strip = (z0, z1, y, material, len = 190) => outdoor(still(add(new THREE.PlaneGeometry(len, z1 - z0).rotateX(-Math.PI / 2), material, 0, y, (z0 + z1) / 2, scene, false)));
    const tiled = (w, h, repeat, draw) => { const t = canvasTexture(w, h, draw); t.wrapS = THREE.RepeatWrapping; t.repeat.x = repeat; return t; };
    const specks = (g, w, h, n, colors) => { const r = dice(5); for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(r() * w, r() * h, 1.5, 1.5); } };
    const slabs = tiled(256, 256, 190 / 1.9, (g, w, h) => { g.fillStyle = '#d6cfc2'; g.fillRect(0, 0, w, h); specks(g, w, h, 500, ['#c9c1b3', '#e2dccf']); g.strokeStyle = '#b3aa9b'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); });
    const asphalt = tiled(512, 512, 190 / (ROAD[1] - ROAD[0]), (g, w, h) => {
      g.fillStyle = '#62646f'; g.fillRect(0, 0, w, h); specks(g, w, h, 2600, ['#6d6f7a', '#575963', '#747682']);
      g.fillStyle = '#f2d66a'; g.fillRect(w * 0.12, h / 2 - 5, w * 0.38, 10);
      g.fillStyle = 'rgba(240,240,240,.75)'; g.fillRect(0, 14, w, 6); g.fillRect(0, h - 20, w, 6);
    });
    strip(...WALK, Y.walk, paint(slabs)); strip(...FAR, Y.walk, paint(slabs)); strip(ROAD[0] - 0.05, ROAD[1] + 0.05, Y.road, paint(asphalt));
    const curb = new THREE.MeshBasicMaterial({ color: '#b9b2a6', toneMapped: false });
    const edge = (h, d, y, z) => outdoor(still(add(new THREE.BoxGeometry(190, h, d), curb, 0, y, z, scene, false)));
    for (const z of [WALK[1] + 0.03, FAR[0] - 0.03]) edge(0.2, 0.16, Y.walk - 0.08, z);
    for (const z of [WALK[0], FAR[1]]) edge(0.3, 0.06, Y.walk - 0.14, z);
    const lid = cyl(0.42, 0.42, 0.02, '#4a4c56', -4.6, Y.road + 0.005, 18.1); lid.castShadow = false; torus(0.42, 0.03, Math.PI * 2, '#8a8c96', -4.6, Y.road + 0.01, 18.1).rotation.x = Math.PI / 2; outdoor(still(lid));

    // Snow on it. Each half of the road is a row of pieces, so a snow plough can clear them one after the other.
    if (cover > 0.05) {
      const blots = tiled(512, 256, 190 / 14, (g, w, h) => {
        const r = dice(12); g.clearRect(0, 0, w, h); g.fillStyle = `rgba(255,255,255,${0.96 * ease(0.25, 1, cover)})`; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffffff'; for (let i = 0; i < 30 + cover * 90; i++) { const x = r() * w, y = r() * h, q = 8 + r() * 34 * cover; for (const dx of [-w, 0, w]) { g.beginPath(); g.ellipse(x + dx, y, q * 1.6, q, 0, 0, 7); g.fill(); } }
      });
      const rows = (z0, z1, y, dips) => {
        const geo = new THREE.PlaneGeometry(190, z1 - z0, 190, 12).rotateX(-Math.PI / 2), a = geo.attributes.position, col = new THREE.BufferAttribute(new Float32Array(a.count * 4), 4), c = new THREE.Color();
        const base = [], N = 191;
        for (let i = 0; i < a.count; i++) { const v = a.getZ(i) / (z1 - z0) + 0.5, track = dips ? Math.max(0, 1 - Math.min(Math.abs(v - 0.3), Math.abs(v - 0.7)) * 9) : 0; c.set('#e9f0fc').lerp(new THREE.Color('#a9b4cc'), track * 0.7); base[i] = 1 - track * 0.35; col.setXYZW(i, c.r, c.g, c.b, base[i]); }
        geo.setAttribute('color', col);
        const m = outdoor(still(add(geo, new THREE.MeshBasicMaterial({ map: blots, vertexColors: true, transparent: true, depthWrite: false, toneMapped: false }), 0, y, (z0 + z1) / 2, scene, false))); m.renderOrder = 1;
        const left = new Float32Array(N).fill(1);
        return { left, show() { for (let i = 0; i < a.count; i++) { const v = Math.floor(i / N) / 12, side = Math.min(1, Math.max(0, Math.abs(v - 0.5) * 12 - 5)); col.setW(i, base[i] * Math.max(side * 0.85, left[i % N])); } col.needsUpdate = true; } };
      };
      rows(...WALK, Y.walk + 0.012); rows(...FAR, Y.walk + 0.012);
      const mid = (ROAD[0] + ROAD[1]) / 2, lanes = [rows(ROAD[0], mid, Y.road + 0.012, true), rows(mid, ROAD[1], Y.road + 0.012, true)];
      let since = 0;
      ticks.push((t, dt) => {  // it snows on: what was cleared fills up again
        since += dt; if (since < 0.5) return;
        for (const l of lanes) { let any = false; for (let i = 0; i < l.left.length; i++) if (l.left[i] < 1) { l.left[i] = Math.min(1, l.left[i] + since / 170); any = true; } if (any) l.show(); }
        since = 0;
      });
      plough = (lane, x0, x1) => { const l = lanes[lane]; let any = false; for (let i = Math.max(0, Math.ceil(Math.min(x0, x1) + 95)); i <= Math.min(190, Math.max(x0, x1) + 95); i++) if (l.left[i] > 0.1) { l.left[i] = 0.08; any = true; } if (any) l.show(); };
      // what the plough pushed aside
      if (depth > 0.4) {
        const r = dice(77), n = 190, heap = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.42, 1), outdoorMat('#dbe5f7'), n * 2), at = new THREE.Object3D();
        for (let i = 0; i < n * 2; i++) { at.position.set((i % n) - 95 + r(), Y.road + 0.02, i < n ? ROAD[0] + 0.12 : ROAD[1] - 0.12); at.rotation.y = r() * 6; const k = (0.6 + r() * 0.8) * ease(0.3, 1, depth); at.scale.set(1.5 * k, 0.75 * k, 0.75 * k); at.updateMatrix(); heap.setMatrixAt(i, at.matrix); }
        heap.frustumCulled = false; scene.add(still(heap));
      }
    }
  }
  function outdoorMat(color) { return outdoor(new THREE.Mesh(undefined, new THREE.MeshToonMaterial({ color, gradientMap: toonSteps }))).material; }

  // ---------- light: the soft glow of a lamp, on the ground and in the air ----------
  const halo = canvasTexture(128, 128, (g) => { const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,.55)'); gr.addColorStop(0.6, 'rgba(255,255,255,.16)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, 128, 128); g.fillStyle = gr; g.fillRect(0, 0, 128, 128); });
  const glowMat = (color, k = 1) => new THREE.MeshBasicMaterial({ map: halo, color, transparent: true, opacity: k, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
  const pool = (x, y, z, r, m, parent = scene) => { const p = still(add(cached('pool', () => new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2)), m, x, y, z, parent, false)); p.scale.set(r, 1, r); p.renderOrder = 3; return p; };
  const aura = (x, y, z, size, color, parent = scene) => { const a = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); a.position.set(x, y, z); a.scale.setScalar(size); a.raycast = () => {}; a.renderOrder = 4; parent.add(a); return a; };

  // ---------- old street lamps: sodium light, which starts dim and pink and warms up to orange ----------
  {
    const COLD = new THREE.Color('#ff6f7d'), WARM = new THREE.Color('#ffa83e'), c = new THREE.Color();
    const lamps = LAMPS.map(([x, z], i) => {
      const y = height(x, z), g = group(x, y, z, scene, z > ROOM_Z ? Math.PI : z < -ROOM_Z ? 0 : x < 0 ? Math.PI / 2 : -Math.PI / 2), M = '#4c5560';
      cyl(0.12, 0.16, 0.5, M, 0, 0.25, 0, g, 10); cyl(0.05, 0.08, 4.1, M, 0, 2.3, 0, g, 8); const arm = torus(0.55, 0.045, Math.PI / 2, M, 0, 4.3, 0.55, g); arm.rotation.y = Math.PI / 2;
      const hood = rbox(0.34, 0.16, 0.72, 0.07, M, 0, 4.86, 0.85, g); hood.rotation.x = 0.08; if (depth > 0.3) rbox(0.3, 0.1 * depth, 0.62, 0.04 * depth, '#eef4ff', 0, 4.96, 0.85, g);
      bake(THREE, g, toon, outline); outdoor(g); quiet(g);
      const glass = new THREE.MeshBasicMaterial({ color: '#d8d4c8', toneMapped: false }), light = glowMat('#ffa83e');
      still(add(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.55, 2), glass, 0, 4.77, 0.86, g, false));
      const shine = pool(0, 0.05, 1.3, 5.6, light, g), air = aura(0, 4.7, 0.86, 2.3, '#ffa83e', g);
      if (z > ROOM_Z) shine.position.y = 0.03;
      props.push({ obj: g, h: 4.9 });
      return { glass, light, air, k: day.lamps ? 1 : 0, wait: (i * 7 % 10) * 0.35, i };
    });
    ticks.push((t, dt) => {
      for (const l of lamps) {
        // they come on one after the other when it gets dark, and take a while
        if (!day.lamps) { l.k = Math.max(0, l.k - dt); l.from = 0; } else if (l.k < 1) { l.from = (l.from || 0) + dt; if (l.from > l.wait) l.k = REDUCED ? 1 : Math.min(1, l.k + dt / 9); }
        const start = l.k > 0 && l.k < 0.12 && !REDUCED ? 0.6 + 0.4 * Math.sin(t * 21) : 1;
        const tired = l.i === 3 && !REDUCED && t % 23 > 21.6 ? 0.72 + 0.28 * Math.sin(t * 17) : 1;  // one of them needs a new bulb
        const k = Math.min(1, 0.25 * ease(0, 0.08, l.k) + 0.75 * l.k) * start * tired;
        c.copy(COLD).lerp(WARM, ease(0.1, 0.9, l.k));
        l.light.color.copy(c).multiplyScalar(0.95 * k); l.air.material.color.copy(c).multiplyScalar(0.75 * k); l.air.visible = k > 0.01;
        l.glass.color.set('#d8d4c8').lerp(c.lerp(new THREE.Color('#fff0c4'), 0.6), k);
      }
    });
    // the room lights up the ground around it in the evening
    const cv = canvasTexture(256, 256, (g) => { g.clearRect(0, 0, 256, 256); g.filter = 'blur(20px)'; g.fillStyle = '#ffffff'; g.fillRect(46, 46, 164, 164); g.filter = 'none'; });
    const m = new THREE.MeshBasicMaterial({ map: cv, color: '#ffb765', transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const spill = still(add(new THREE.PlaneGeometry((ROOM_X * 2) * 1.62, (ROOM_Z * 2) * 1.62).rotateX(-Math.PI / 2), m, 0, GROUND + 0.24, 0, scene, false)); spill.renderOrder = 2;
    ticks.push(() => { m.opacity = 0.4 * day.dark; spill.visible = day.dark > 0.02; });
  }

  // ---------- houses with gardens behind the room ----------
  const smoke = [];
  HOUSES.forEach(([x, z, turn, wall, roof, shop], i) => {
    const h = group(x, height(x, z), z, scene, turn), slope = Math.atan2(1.9, 2.2), lit = [];
    box(6, 3.2, 4.4, wall, 0, 1.6, 0, h); box(6.2, 0.3, 4.6, '#b9b2a6', 0, 0.1, 0, h);
    add(cached('gable', () => { const s = new THREE.Shape(); s.moveTo(-2.2, 0); s.lineTo(2.2, 0); s.lineTo(0, 1.9); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 5.9, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-2.95, 0, 0); }), wall, 0, 3.2, 0, h);
    for (const s of [-1, 1]) {
      box(6.7, 0.2, 3.15, roof, 0, 4.1, s * 1.18, h).rotation.x = s * slope;
      // the snow on the roof: first patches near the ridge, then a thin sheet, in the end a thick, soft blanket
      if (depth > 0.06) {
        const thick = 0.05 + 0.42 * ease(0.1, 1, depth), full = ease(0.06, 0.4, depth), len = 3.2 * (0.35 + 0.65 * full), up = (3.2 - len) / 2;
        const n = 0.1 + thick / 2, cy = 4.1 + Math.cos(slope) * n + Math.sin(slope) * up, cz = 1.18 + Math.sin(slope) * n - Math.cos(slope) * up;
        const blanket = rbox(6.35 + 0.4 * full, thick, len, thick * 0.45, '#eef4ff', 0, cy, s * cz, h); blanket.rotation.x = s * slope;
        const r = dice(i * 9 + s + 3), low = { y: cy - Math.sin(slope) * len / 2, z: cz + Math.cos(slope) * len / 2 };
        for (let k = 0; k < 9; k++) { const b = ball(1, '#eef4ff', -3 + k * 0.75 + r() * 0.2, low.y + 0.02, s * (low.z - 0.1), h); b.scale.set(0.34 + r() * 0.2, 0.08 + thick * 0.55 + r() * 0.05, 0.16 + thick * 0.4 * r()); }
        if (depth > 0.6) for (let k = 0; k < 13; k++) { const ice = 0.14 + r() * 0.42 * ease(0.55, 1, depth); add(cached('icicle', () => new THREE.ConeGeometry(0.05, 1, 6).rotateX(Math.PI)), '#cfe6fb', -3.1 + k * 0.52, low.y - 0.1 - ice / 2, s * (low.z - 0.06), h).scale.y = ice; }
      }
    }
    if (depth > 0.1) { const d = 0.08 + 0.3 * depth; rbox(6.75, d, 0.6, d * 0.45, '#eef4ff', 0, 5.12 + d / 2, 0, h); rbox(0.72, d, 0.72, d * 0.4, '#eef4ff', 1.8, 5.68 + d / 2, -0.5, h); }
    box(0.6, 1.5, 0.6, '#9a5a48', 1.8, 4.92, -0.5, h);
    const pane = (px, py, w, k) => lit.push([px, py, w, k]);
    if (shop) {
      // the video shop: a big window, a striped awning, neon above it
      box(3.1, 1.75, 0.1, '#ffffff', -1.05, 1.35, 2.2, h); box(2.9, 1.55, 0.14, '#2f3a56', -1.05, 1.35, 2.2, h); box(1.1, 2, 0.1, '#c8473c', 1.75, 1.15, 2.22, h); box(0.8, 1, 0.12, '#7fbfe6', 1.75, 1.5, 2.23, h); ball(0.06, '#f0c24b', 1.35, 1.05, 2.32, h);
      box(3.9, 1.05, 0.12, '#2a2350', -0.6, 3.72, 2.95, h); for (const s of [-1, 1]) box(0.08, 0.8, 0.5, '#4c5560', -0.6 + s * 1.5, 3.45, 2.7, h); if (depth > 0.1) rbox(3.95, 0.06 + 0.2 * depth, 0.3, 0.03 + 0.08 * depth, '#eef4ff', -0.6, 4.28 + 0.1 * depth, 2.95, h);
      for (let k = 0; k < 10; k++) box(0.34, 0.05, 0.75, k % 2 ? '#ffffff' : '#d8343f', -2.58 + k * 0.34, 2.32, 2.55, h).rotation.x = 0.38;
    } else {
      box(1, 1.9, 0.1, ['#c8473c', '#3f7f5a', '#3f6fa8'][i % 3], 0, 1.1, 2.22, h); box(1.2, 2.1, 0.06, '#ffffff', 0, 1.15, 2.2, h); ball(0.06, '#f0c24b', 0.35, 1.05, 2.3, h);
      for (const wx of [-1.9, 1.9]) {
        box(1.3, 1.2, 0.06, '#ffffff', wx, 1.85, 2.2, h); box(1.1, 1, 0.1, '#7fbfe6', wx, 1.85, 2.21, h); box(0.05, 1, 0.12, '#ffffff', wx, 1.85, 2.23, h); box(1.1, 0.05, 0.12, '#ffffff', wx, 1.85, 2.23, h); box(1.3, 0.2, 0.3, '#8a5a3c', wx, 1.18, 2.34, h); pane(wx, 1.85, 1.1, wx < 0 ? 0 : 1);
        for (let k = 0; k < 5; k++) ball(0.11, cover > 0.2 ? '#eef4ff' : ['#ff6f91', '#ffd84a', '#ffffff'][(k + i) % 3], wx - 0.5 + k * 0.25, 1.33, 2.36, h);
      }
    }
    for (const [bx, bz] of [[-2.6, 2.7], [2.7, 2.8], [3.5, 0.6]]) { ball(0.55, '#4f9a4a', bx, 0.35, bz, h).scale.set(1, 0.85, 1); if (cover > 0.15) ball(0.56, '#eef4ff', bx, 0.42 + 0.12 * depth, bz, h).scale.set(0.96, 0.4 + 0.5 * depth, 0.96); }
    bake(THREE, h, toon); outdoor(h); quiet(h);

    // light in the windows; in one of them somebody watches television
    const mats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: '#ffc774', transparent: true, toneMapped: false })), planes = lit.map(([px, py, w, k]) => still(add(cached('pane', () => new THREE.PlaneGeometry(1.1, 1)), mats[k], px, py, 2.268, h, false)));
    const ground = glowMat('#ffb765'), carpet = pool(0, 0.06, 3.7, 2.7, ground, h), tv = i === 3 ? 1 : -1;
    ticks.push((t) => {
      const on = day.dark > 0.25 && day.awake(i);
      planes.forEach((p) => { p.visible = on; }); carpet.visible = on && !shop; ground.color.set('#ffb765').multiplyScalar(0.42 * day.dark);
      if (tv === 1 && on) mats[1].color.set('#8fb8ff').multiplyScalar(REDUCED ? 0.85 : 0.72 + 0.1 * Math.sin(t * 1.7) + 0.08 * Math.sin(t * 4.1 + 1));
    });
    if (shop) {
      const wares = canvasTexture(512, 272, (g, w, H) => {
        const gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#f2fff4'); gr.addColorStop(1, '#bfe6d6'); g.fillStyle = gr; g.fillRect(0, 0, w, H);  // the light of fluorescent tubes
        g.fillStyle = '#ffffff'; g.fillRect(20, 14, 200, 9); g.fillRect(290, 14, 200, 9);
        const r = dice(1995); for (let row = 0; row < 3; row++) { g.fillStyle = '#8a6a4c'; g.fillRect(0, 104 + row * 72, w, 8); for (let k = 0; k < 21; k++) { g.fillStyle = ['#d8343f', '#2f6fd6', '#f0b52e', '#5b3fc4', '#22a88f', '#24262f', '#ff6fa3'][Math.floor(r() * 7)]; g.fillRect(8 + k * 24, 52 + row * 72 + r() * 5, 18, 50); } }
      });
      const inside = new THREE.MeshBasicMaterial({ map: wares, toneMapped: false }), w = still(add(new THREE.PlaneGeometry(2.9, 1.55), inside, -1.05, 1.35, 2.275, h, false)); w.renderOrder = 0;
      const neon = (text, color, W, px, py, size, z = 2.31) => { const tex = canvasTexture(512, 128, (g, w2, h2) => { g.clearRect(0, 0, w2, h2); g.font = `italic 800 ${size}px "Trebuchet MS", "Segoe UI", sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'; g.shadowColor = color; g.shadowBlur = 22; g.strokeStyle = color; g.lineWidth = 9; g.strokeText(text, w2 / 2, h2 / 2 + 4); g.shadowBlur = 0; g.strokeStyle = '#fff6fb'; g.lineWidth = 3; g.strokeText(text, w2 / 2, h2 / 2 + 4); }); const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }); still(add(new THREE.PlaneGeometry(W, W / 4), m, px, py, z, h, false)); return m; };
      const signs = [neon('VIDEO', '#ff3f9f', 3.8, -0.6, 3.72, 104, 3.02), neon('OPEN', '#35d6ff', 1.1, 1.75, 1.55, 84)], light = glowMat('#c8ffe6'), rose = glowMat('#ff4fa6');
      const a = pool(-1, 0.07, 3.7, 2.6, light, h), b = pool(-0.5, 0.08, 3.4, 3.4, rose, h);
      ticks.push((t) => {
        const open = day.shop, hum = REDUCED ? 1 : t % 31 > 29.8 ? 0.75 + 0.25 * Math.sin(t * 19) : 1, k = open ? 1 : 0.16;
        inside.color.setScalar((0.35 + 0.65 * k) * (day.dark > 0.3 ? hum : 0.8)); signs[0].color.setScalar(day.dark > 0.2 ? (0.3 + 0.7 * k) * hum : 0.85); signs[1].color.setScalar(open ? 1 : 0.2);
        light.color.set('#c8ffe6').multiplyScalar(0.42 * day.dark * k * hum); rose.color.set('#ff4fa6').multiplyScalar(0.3 * day.dark * k); a.visible = b.visible = day.dark > 0.05;
      });
    }
    if (cover > 0 || day.cold) for (let k = 0; k < 4; k++) { const p = new THREE.Sprite(new THREE.SpriteMaterial({ map: halo, color: '#dfe4ee', transparent: true, depthWrite: false, toneMapped: false })); p.raycast = () => {}; h.add(p); smoke.push({ p, k, i }); }
  });
  if (smoke.length) ticks.push((t) => { for (const { p, k, i } of smoke) { const u = REDUCED ? (k + 0.5) / 4 : (t * 0.09 + k / 4 + i * 0.13) % 1; p.position.set(1.8 + u * 1.6 + Math.sin(u * 5 + i) * 0.2, 5.8 + u * 2.6, -0.5); p.scale.setScalar(0.5 + u * 1.5); p.material.opacity = 0.5 * Math.min(1, u * 6) * (1 - u); p.material.color.set('#dfe4ee').multiplyScalar(1 - 0.55 * day.dark); } });

  // ---------- kids ----------
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#1c2030', transparent: true, opacity: 0.26, depthWrite: false, toneMapped: false });
  const shade = (parent, y, r = 0.36, k = 1) => { const m = add(cached('blob', () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), shadowMat, 0, y, 0, parent, false); m.scale.set(r * k, 1, r); m.raycast = () => {}; return m; };
  /** The same build as the staff, smaller and in shorts, or with `warm` in a snow suit. Each limb is one mesh; joints: hip, knee, shoulder, elbow. */
  function kid(s) {
    const root = group(0, 0, 0), joint = (x, y, z, parent) => { const g = group(x, y, z, parent); g.userData.joint = true; return g; };
    root.scale.setScalar(0.8);
    const body = joint(0, 0, 0, root), k = { root, body };
    for (const [side, x] of [['L', -0.12], ['R', 0.12]]) {
      const hip = joint(x, 0.62, 0, body), knee = joint(0, -0.3, 0, hip);
      capsule(0.115, 0.34, s.shorts, 0, -0.12, 0, hip); ball(s.warm ? 0.1 : 0.085, s.warm ? s.shorts : s.skin, 0, -0.27, 0, hip);
      capsule(s.warm ? 0.1 : 0.075, 0.28, s.warm ? s.shorts : s.skin, 0, -0.1, 0, knee); cyl(s.warm ? 0.1 : 0.08, s.warm ? 0.1 : 0.08, 0.1, s.warm ? s.trim : '#ffffff', 0, -0.2, 0, knee, 14); if (s.pads) ball(0.09, '#2c3140', 0, 0.01, 0.06, knee);
      rbox(0.17, 0.12, 0.29, 0.05, s.shoes || '#f4f4f4', 0, -0.27, 0.05, knee); rbox(0.175, 0.035, 0.3, 0.015, s.trim, 0, -0.32, 0.05, knee);
      if (s.skates) for (const z of [-0.07, 0.03, 0.13]) { const w = cyl(0.045, 0.045, 0.04, '#ffe04a', 0, -0.36, z, knee, 10); w.rotation.z = Math.PI / 2; }
      k['hip' + side] = hip; k['knee' + side] = knee;
    }
    capsule(0.21, 0.56, s.shirt, 0, 0.87, 0, body).scale.set(1, 1, 0.76); cyl(0.215, 0.215, 0.09, s.trim, 0, 0.93, 0, body, 28).scale.z = 0.77; ball(0.2, s.shorts, 0, 0.66, 0, body).scale.set(1.05, 0.6, 0.8);
    cyl(0.07, 0.075, 0.1, s.skin, 0, 1.16, 0, body);
    for (const [side, x] of [['L', -0.25], ['R', 0.25]]) {
      const shoulder = joint(x, 1.05, 0, body), elbow = joint(0, -0.23, 0, shoulder);
      capsule(0.09, 0.24, s.shirt, 0, -0.07, 0, shoulder); capsule(s.warm ? 0.085 : 0.06, 0.22, s.warm ? s.shirt : s.skin, 0, -0.16, 0, shoulder);
      capsule(s.warm ? 0.08 : 0.058, 0.22, s.warm ? s.shirt : s.skin, 0, -0.09, 0, elbow); ball(s.warm ? 0.085 : 0.07, s.warm ? s.mitt || s.trim : s.skin, 0, -0.22, 0, elbow);
      k['shoulder' + side] = shoulder; k['elbow' + side] = elbow;
    }
    const head = joint(0, 1.41, 0, body); k.head = head;
    ball(0.28, s.skin, 0, 0, 0, head).scale.set(1, 0.96, 0.95);
    for (const x of [-1, 1]) { ball(0.06, s.skin, x * 0.27, -0.01, 0, head); ball(0.056, '#ffffff', x * 0.1, 0.02, 0.232, head).scale.set(0.85, 1.1, 0.5); ball(0.036, '#33241c', x * 0.1, 0.015, 0.254, head).scale.set(1, 1.15, 0.5); ball(0.012, '#ffffff', x * 0.1 + 0.014, 0.035, 0.272, head); ball(0.05, '#f2958b', x * 0.17, -0.07, 0.2, head).scale.set(1, 0.6, 0.35); }
    const smile = torus(0.065, 0.014, Math.PI, '#7a2e2e', 0, -0.09, 0.25, head); smile.rotation.z = Math.PI; ball(0.036, s.skin, 0, -0.03, 0.27, head);
    const hair = ball(0.29, s.hair, 0, 0.07, -0.04, head); hair.scale.set(1.02, 0.85, 1.03);
    if (s.scarf) { torus(0.17, 0.065, Math.PI * 2, s.scarf, 0, 1.17, 0, body).rotation.x = Math.PI / 2; rbox(0.11, 0.3, 0.05, 0.02, s.scarf, 0.1, 1.02, 0.18, body); }
    if (s.wool) {
      ball(0.312, s.wool, 0, 0.09, -0.03, head).scale.set(1, 0.93, 1.03); cyl(0.31, 0.315, 0.1, s.trim, 0, 0.09, -0.03, head, 22); ball(0.095, s.trim, 0, 0.41, -0.03, head);
    } else if (s.cap) {  // backwards, of course
      ball(0.303, s.cap, 0, 0.085, -0.03, head).scale.set(1, 0.84, 1.03); rbox(0.32, 0.03, 0.22, 0.015, s.trim, 0, 0.1, -0.37, head); torus(0.1, 0.014, Math.PI, s.skin, 0, 0.16, 0.235, head); ball(0.03, s.trim, 0, 0.345, -0.03, head);
    } else if (s.helmet) { ball(0.325, s.helmet, 0, 0.09, -0.03, head).scale.set(1, 0.82, 1.08); for (const x of [-0.1, 0, 0.1]) rbox(0.035, 0.03, 0.36, 0.012, '#2c3140', x, 0.345, -0.03, head);
    } else if (s.tails) {
      rbox(0.44, 0.09, 0.18, 0.045, s.hair, 0, 0.17, 0.13, head); for (const x of [-1, 1]) { ball(0.05, s.trim, x * 0.29, 0.1, -0.08, head); capsule(0.075, 0.34, s.hair, x * 0.36, -0.06, -0.09, head).rotation.z = x * 0.35; }
    } else if (s.bowl) rbox(0.52, 0.11, 0.24, 0.05, s.hair, 0, 0.13, 0.13, head);
    else for (let i = 0; i < 7; i++) { const c = add(cached('tuft', () => new THREE.ConeGeometry(0.075, 0.2, 8)), s.hair, -0.18 + (i % 4) * 0.12, 0.29, 0.08 - Math.floor(i / 4) * 0.16, head); c.rotation.x = 0.3; }
    root.traverse((g) => { if (g.userData.joint) bake(THREE, g, toon, outline); });
    k.shadow = shade(root, 0.015);
    quiet(root);
    return k;
  }
  // angles for a pose: hips, knees, shoulders (forward), arms out to the side, elbows
  function pose(k, { hip = [0, 0], knee = [0, 0], arm = [0, 0], out = [0.12, 0.12], elbow = [0, 0], open = 0 }) {
    k.hipL.rotation.set(-hip[0], 0, -open); k.hipR.rotation.set(-hip[1], 0, open); k.kneeL.rotation.x = knee[0]; k.kneeR.rotation.x = knee[1];
    k.shoulderL.rotation.set(-arm[0], 0, -out[0]); k.shoulderR.rotation.set(-arm[1], 0, out[1]); k.elbowL.rotation.x = -elbow[0]; k.elbowR.rotation.x = -elbow[1];
  }
  const SKIN = ['#f3cfae', '#8a5a3c', '#e0ac82', '#f6d9c4', '#5f3d2a', '#c98f66'];
  /** Somebody or something in front of the room: steps aside when it would hide the room; `on` says when it is there at all. */
  const fresh = [];  // they are often put together only after this call, so they get their outdoor colours a little later
  const watch = (obj, h = 1.5, on = null) => { props.push({ obj, h, on }); fresh.push(obj); return obj; };
  ticks.push(() => { while (fresh.length) outdoor(fresh.pop()); });
  /** Round a long, narrow loop on the road: where, which way, and how far into the turn. */
  const loop = (a, cx, cz, ax, az) => ({ x: cx + Math.sin(a) * ax, z: cz + Math.cos(a) * az, turn: Math.atan2(Math.cos(a) * ax, -Math.sin(a) * az), straight: Math.cos(a) });
  /** Along points [time, x, z]: walks, runs, stands. Returns whether the way is still going on. */
  function go(k, t, way, still = null) {
    let i = 0; while (i < way.length - 2 && t >= way[i + 1][0]) i++;
    const [t0, x0, z0] = way[i], [t1, x1, z1] = way[i + 1], u = Math.min(1, Math.max(0, (t - t0) / (t1 - t0))), len = Math.hypot(x1 - x0, z1 - z0), x = x0 + (x1 - x0) * u, z = z0 + (z1 - z0) * u, moving = len > 0.05 && u > 0 && u < 1;
    k.root.position.set(x, height(x, z), z); k.body.position.y = 0; k.body.rotation.x = 0; k.head.rotation.set(0, 0, 0); k.shadow.position.y = 0.015;
    if (moving) {
      const v = len / (t1 - t0), run = v > 2, s = Math.sin(u * len * (run ? 3.1 : 4.6)), a = run ? 0.95 : 0.55;
      k.root.rotation.y = Math.atan2(x1 - x0, z1 - z0); k.body.rotation.x = run ? 0.16 : 0.03; k.body.position.y = run ? Math.abs(s) * 0.08 : 0;
      pose(k, { hip: [s * a, -s * a], knee: [Math.max(0, -s) * a * 1.3 + 0.1, Math.max(0, s) * a * 1.3 + 0.1], arm: [-s * a, s * a], elbow: run ? [1.1, 1.1] : [0.3, 0.3] });
    } else if (still != null) k.root.rotation.y = still;
    return moving;
  }
  const facing = (k, x, z) => { k.root.rotation.y = Math.atan2(x - k.root.position.x, z - k.root.position.z); };
  return { kid, pose, shade, quiet, toon, paint, SKIN, watch, loop, go, facing, plough, halo, glowMat, pool, aura, still, ball, capsule, torus };
}
