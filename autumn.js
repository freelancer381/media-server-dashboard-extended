// The office's autumn edition: red and golden trees, falling leaves, a pile of them to jump into, a kite in the wind.
// In its last two weeks it turns into winter: the first flakes, white patches in the grass, a thin sheet on the roofs
// (o.depth, 0 to 1, how much snow has gathered; winter.js takes over from there).
// Loaded by office.html only while the edition is on (Settings → Look, or ?autumn to preview it).
import { scenery, pageCss, bake, plainer, dice } from './scenery.js';
import { town, plan } from './street.js';
import { life } from './life.js';

export function start(o) {
  const { THREE, scene, sky, cornerPlant, add, cached, rbox, cyl, group, outline, REDUCED } = o;
  const { ball, capsule, torus } = plainer(o);
  const rnd = dice(922), depth = o.depth, white = Math.min(1, depth / 0.4);

  function autumnTree(merged, seed, top, low) {
    const r = dice(seed), a = new THREE.Color(top), b = new THREE.Color(low), snow = new THREE.Color('#e4ecfb'), bark = new THREE.Color('#5b4034');
    const parts = [{ geo: new THREE.CylinderGeometry(0.03, 0.05, 0.6, 6).translate(0, 0.27, 0), color: () => bark }];
    for (let i = 0; i < 7; i++) {
      const g = i / 6 * Math.PI * 2, s = (i ? 0.16 + r() * 0.06 : 0.24) * (1 - white * 0.22);  // they lose their leaves
      parts.push({ geo: new THREE.IcosahedronGeometry(s, 1).translate(i ? Math.cos(g) * 0.18 : 0, i ? 0.52 + r() * 0.18 : 0.75, i ? Math.sin(g) * 0.18 : 0), color: (ny, y) => { const c = b.clone().lerp(a, Math.min(1, Math.max(0, (y - 0.42) / 0.45))); return ny > 1.05 - white * 0.75 ? c.lerp(snow, 0.9) : c; } });
    }
    return merged(parts);
  }
  // snow stays in patches first, and closes from there
  const patch = (x, z) => 0.5 + 0.22 * Math.sin(x * 0.9 + Math.sin(z * 0.7) * 1.7) + 0.2 * Math.sin(z * 1.1 - x * 0.35 + 2) + 0.12 * Math.sin(x * 2.3 + z * 1.9);
  const s = scenery(o, rnd, {
    name: depth > 0.02 ? '🍂 First Snow' : '🍂 Autumn Edition',
    css: pageCss('linear-gradient(#6f9fc8 0%, #cfdbe2 60%, #f2dcb4 100%)', '44, 30, 26', '#ffe3bd', '255, 170, 80'),
    trees: (merged) => [autumnTree(merged, 3, '#f0a03a', '#b5552a'), autumnTree(merged, 5, '#e2c34a', '#b5802e'), autumnTree(merged, 8, '#d8583a', '#8f3a2c'), autumnTree(merged, 12, '#c98a3a', '#7f5a30')], kinds: 4,
    haze: '#b9c0c4', ground: { near: '#b3b25c', far: '#8c9468', shade: '#8a7a42', warm: '#ffe2a0' },
    lights: ['#ffb03a', '#ff7a3a', '#ffd86a', '#e8553a'],
    ...plan, mid: '10-12', cold: true, cover: depth > 0 ? (x, z) => { const a = 1.12 - white * 1.35, u = Math.min(1, Math.max(0, (patch(x, z) - a) / 0.22)); return u * u * (3 - 2 * u) * 0.96; } : null,
  });
  const { ticks, height, leaves, snowfall, day, outdoor } = s;
  const T = town(o, s, { depth }), { kid, pose, quiet, toon, SKIN, go } = T;
  const { watch } = T, L = life(o, s, T), { act } = L, light = () => day.out;
  if (depth > 0) snowfall(Math.round(150 + 900 * white));

  // ---------- leaves ----------
  const leaf = new THREE.Shape(); leaf.moveTo(0, -0.16); leaf.quadraticCurveTo(0.13, 0, 0, 0.16); leaf.quadraticCurveTo(-0.13, 0, 0, -0.16);
  const leafGeo = new THREE.ShapeGeometry(leaf, 3).rotateX(-Math.PI / 2), LEAVES = ['#e8932f', '#d0552c', '#e5bb42', '#b0482f', '#c9782e'];
  leaves(leafGeo, LEAVES, Math.round(1000 * (1 - white * 0.75)), 0.8, Math.round(110 * (1 - white * 0.7)));

  // ---------- a pile of leaves, somebody with a rake, and somebody who can't resist ----------
  {
    const P = { x: 18.2, z: 6.4 }, g = group(P.x, height(P.x, P.z), P.z), r = dice(31);
    for (let i = 0; i < 9; i++) { const a = i * 2.4, q = Math.sqrt(i / 9) * 0.8; ball(0.42 - q * 0.16, LEAVES[i % 5], Math.cos(a) * q, 0.2 + (1 - q) * 0.22, Math.sin(a) * q, g).scale.y = 0.75; }
    for (let i = 0; i < 90; i++) { const a = r() * 6.3, q = r() * 1.35, m = add(leafGeo, LEAVES[i % 5], Math.cos(a) * q, 0.08 + Math.max(0, 1 - q) * 0.68, Math.sin(a) * q, g, false); m.rotation.set(r() * 1.4 - 0.7, r() * 6, r() * 1.4 - 0.7); m.scale.setScalar(0.9); }
    const pile = bake(THREE, g, new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: o.toonSteps, side: THREE.DoubleSide })); quiet(g); watch(g, 0.9);
    const raker = kid({ warm: true, skin: SKIN[1], hair: '#1f1a17', shirt: '#d8453a', shorts: '#3f5f8f', trim: '#f0c24b', cap: '#2f8a5a', shoes: '#5a3d2a', mitt: SKIN[1] });
    const rake = group(0, 0, 0, raker.root); cyl(0.025, 0.025, 1.7, '#d9a866', 0, 0.75, 0.62, rake, 6).rotation.x = -0.75; rbox(0.5, 0.05, 0.05, 0.02, '#3f7f5a', 0, 0.12, 1.2, rake); for (let i = 0; i < 6; i++) cyl(0.012, 0.012, 0.16, '#3f7f5a', -0.2 + i * 0.08, 0.06, 1.23, rake, 4);
    bake(THREE, rake, toon, outline); quiet(rake);
    const jumper = kid({ warm: true, skin: SKIN[3], hair: '#d06a34', shirt: '#f0b52e', shorts: '#7a4fb5', trim: '#ffffff', scarf: '#d8453a', tails: true, shoes: '#c8473c', mitt: SKIN[3] });
    const N = 34, up = new THREE.InstancedMesh(leafGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), N), at = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < N; i++) up.setColorAt(i, c.set(LEAVES[i % 5])); up.frustumCulled = false; up.raycast = () => {}; outdoor(up); scene.add(up);
    const SPOT = [P.x + 2.5, P.z - 1.5], FARM = [[0, 50, 1], [14, ...SPOT]];
    const raking = act({ needs: ['lawn:leaves'], when: light, rest: [40, 140], stay: [50, 130], in: 14, out: 15, open: 0.7, still: 5, run(a, t) {
      const left = a.u - a.in - a.length, sweep = REDUCED ? 0.4 : Math.sin(t * 2.2);
      if (left > 0 ? go(raker, left, [[0, ...SPOT], [15, 50, -1]]) : go(raker, a.u, FARM)) { rake.position.z = 0; raker.shoulderR.rotation.x = -0.9; return; }
      raker.root.rotation.y = -1.05; raker.body.rotation.x = 0.16 + sweep * 0.08;
      pose(raker, { hip: [0.25, -0.15], knee: [0.15, 0.15], arm: [0.8 + sweep * 0.2, 1.1 + sweep * 0.2], elbow: [0.5, 0.3], out: [-0.25, -0.2] }); rake.position.z = sweep * 0.2;
    } });
    watch(raker.root, 1.5, () => raking.on);
    const jumping = act({ needs: ['lawn:leaves'], when: light, rest: [30, 130], stay: [22, 75], fit: (x) => Math.ceil(Math.max(x, 0.1) / 22) * 22, in: 17, out: 18, open: 0.6, still: 12, run(a, t) {
      const at = P.x - 1.5, home = [48, 12], left = a.u - a.in - a.length;
      up.visible = false; pile.scale.y = 1;
      if (a.u < a.in) go(jumper, a.u, [[0, ...home], [16, P.x + 1.2, P.z + 3.4], [17, at - 1, P.z + 2.6]]);
      else if (left > 0) go(jumper, left, [[0, at - 1, P.z + 2.6], [1, P.x + 1.2, P.z + 3.4], [18, ...home]]);
      else leap(t, REDUCED ? 12 : (a.u - a.in) % 22);
    }, end() { up.visible = false; pile.scale.y = 1; } });
    watch(jumper.root, 1.5, () => jumping.on);
    // a run-up, a jump, a while in the leaves
    const leap = (t, u) => {
      const X = P.x - 2.5, Z = P.z + 2.6, y0 = height(P.x, P.z), k = jumper;
      const fly = Math.min(1, Math.max(0, (u - 8.2) / 0.8)), land = u >= 9 && u < 17;
      up.visible = u > 8.9 && u < 10.6 && g.visible;
      if (u < 8.2) go(k, u, [[0, X, Z], [6.4, X, Z], [8.2, P.x - 1.9, P.z + 0.87]], 2);
      else if (u < 9) { k.root.position.set(P.x - 1.9 * (1 - fly), y0 + Math.sin(fly * Math.PI) * 1 + 0.3 * fly, P.z + 0.87 * (1 - fly)); k.root.rotation.y = 2; pose(k, { hip: [1.1 * fly, 1.1 * fly], knee: [0.6, 0.6], out: [2.4, 2.4] }); k.shadow.position.y = -1; }
      else if (land) { k.root.position.set(P.x, y0 + 0.02, P.z); k.root.rotation.y = 0.9; k.body.rotation.x = 0; const w = REDUCED ? 0.5 : Math.sin(t * 7); pose(k, { hip: [1.45, 1.45], knee: [0.2, 0.2], out: [2.1 + w * 0.3, 2.1 - w * 0.3], open: 0.3 }); k.shadow.position.y = -1; }
      else go(k, u, [[17, P.x, P.z], [18, P.x - 1.6, P.z + 0.8], [20, X, Z], [22, X, Z]], 2);
      pile.scale.y = land ? 0.8 : 1;
      if (up.visible) { const v = u - 8.9; for (let i = 0; i < N; i++) { const a = i * 2.4, q = 0.4 + (i % 5) * 0.28; at.position.set(P.x + Math.cos(a) * q * v * 1.4, y0 + 0.6 + v * (1.6 + i % 4 * 0.4) - v * v * 1.25, P.z + Math.sin(a) * q * v * 1.4); at.rotation.set(v * 5 + i, i, v * 4); at.updateMatrix(); up.setMatrixAt(i, at.matrix); } up.instanceMatrix.needsUpdate = true; }
    };
  }

  // ---------- a kite ----------
  {
    const k = kid({ warm: true, skin: SKIN[2], hair: '#3b2a20', shirt: '#4f8fd6', shorts: '#5a4a3c', trim: '#ffffff', scarf: '#f0b52e', wool: '#d8453a', shoes: '#24262f', mitt: SKIN[2] }); k.root.position.set(-6, height(-6, -13.4), -13.4);
    const kite = group(0, 0, 0), body = new THREE.BufferGeometry(); body.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.8, 0, -0.55, 0.15, 0, 0, 0.15, 0.1, 0, 0.8, 0, 0, 0.15, 0.1, 0.55, 0.15, 0, -0.55, 0.15, 0, 0, -0.85, 0, 0, 0.15, 0.1, 0, 0.15, 0.1, 0, -0.85, 0, 0.55, 0.15, 0], 3)); const kc = ['#ff5a3c', '#ffd84a', '#4ab4f0', '#5fd38a'].flatMap((x) => { const c = new THREE.Color(x); return [c, c, c].flatMap((v) => [v.r, v.g, v.b]); }); body.setAttribute('color', new THREE.Float32BufferAttribute(kc, 3));
    const sail = add(body, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, toneMapped: false }), 0, 0, 0, kite, false); sail.scale.setScalar(1.35);
    const tail = Array.from({ length: 6 }, (_, i) => { const b = capsule(0.055, 0.3, ['#ff5a3c', '#ffd84a', '#4ab4f0'][i % 3], 0, -1.4 - i * 0.36, 0, kite); b.rotation.z = Math.PI / 2; return b; }); quiet(kite);
    const cord = new THREE.Line(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(6), 3)), new THREE.LineBasicMaterial({ color: '#f4efe4', transparent: true, opacity: 0.7 })); cord.frustumCulled = false; cord.raycast = () => {}; scene.add(cord);
    const wind = act({ when: light, rest: [60, 200], stay: [60, 170], in: 6, out: 6, open: 0.6, still: 10, run(a, t) {
      const w = REDUCED ? 1 : t, high = Math.min(1, a.u / 6, Math.max(0, (a.in + a.length + a.out - a.u) / 6)), x = -9 + Math.sin(w * 0.5) * 1.6, y = -2 + 10.4 * high * (2 - high) + Math.sin(w * 0.8) * 0.6, z = -16 + Math.cos(w * 0.37);
      kite.position.set(x, y, z); kite.rotation.set(-0.3, 0.75, Math.sin(w * 1.3) * 0.3); tail.forEach((b, i) => { b.position.x = Math.sin(w * 3 - i * 0.8) * 0.1 * (i + 1); });
      T.facing(k, x, z); const pull = Math.sin(w * 1.3) * 0.15; k.head.rotation.x = -0.4; pose(k, { arm: [1.7 + pull, 1.9 - pull], elbow: [0.4, 0.2], hip: [0.25, -0.2], knee: [0.1, 0.1] });
      const at = cord.geometry.attributes.position, p = k.root.position; at.setXYZ(0, p.x + 0.1, p.y + 1.35, p.z - 0.35); at.setXYZ(1, x, y, z); at.needsUpdate = true;
    }, end() { cord.visible = false; }, begin() { cord.visible = true; } });
    cord.visible = false; watch(k.root, 1.5, () => wind.on); watch(kite, 0.1, () => wind.on);
  }

  // ---------- whoever comes by ----------
  const coat = (x) => ({ warm: true, ...x });
  L.traffic({ snow: depth });
  L.passersBy({ adults: [coat({ skin: SKIN[0], hair: '#6b4024', shirt: '#8a5a3a', trim: '#e9d8bd', shorts: '#3f4f68', cap: '#5f6a4a', scarf: '#d8453a' }), coat({ skin: SKIN[4], hair: '#1f1a17', shirt: '#d0702c', trim: '#3a3d4a', shorts: '#3a3d4a', tails: true, scarf: '#f0c24b' }), coat({ skin: SKIN[3], hair: '#c9ccd6', shirt: '#5f6a7a', trim: '#c9ccd6', shorts: '#4a3f38', wool: '#a33b3b' })],
    kids: [coat({ skin: SKIN[2], hair: '#3b2a20', shirt: '#f0b52e', trim: '#2f6fb8', shorts: '#3f5f8f', cap: '#d8453a' }), coat({ skin: SKIN[1], hair: '#1f1a17', shirt: '#22a88f', trim: '#f6e7c8', shorts: '#6a4a3c', wool: '#e06a8b' })] });
  if (white < 0.5) L.cyclist({ warm: true, skin: SKIN[5], hair: '#2b1d16', shirt: '#3f6f9f', trim: '#ffffff', shorts: '#5a4a3c', helmet: '#f0c24b' }, '#2f8a5a', [50, 170]);

  // ---------- an autumn sky in the windows ----------
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, depth > 0 ? '#a9b9cc' : '#8fbbe0'); gr.addColorStop(1, '#f1e6cf');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.8)'; for (const [x, y, r] of [[60, 50, 18], [88, 44, 23], [118, 54, 17], [190, 76, 14], [210, 72, 17]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    for (const [x, y, r, c] of [[34, 150, 38, '#d0702c'], [78, 162, 30, '#e5a83a'], [150, 158, 34, '#b84a2c'], [204, 150, 40, '#e0932f'], [246, 166, 28, '#c9552c']]) { g.fillStyle = '#5b4034'; g.fillRect(x - 4, y, 8, 60); g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#b0a855'; g.fillRect(0, h * 0.79, w, h);
    if (depth > 0) { g.fillStyle = `rgba(236,242,252,${white * 0.9})`; g.fillRect(0, h * 0.79, w, h); g.fillStyle = '#ffffff'; for (let i = 0; i < 20 + white * 50; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.6, 0, 7); g.fill(); } }
    sky.needsUpdate = true;
  }

  // ---------- wellingtons, an umbrella and a basket of apples in the corner of the break room ----------
  for (const m of cornerPlant) m.visible = false;
  {
    const c = group(11, 0, -7.75);
    cyl(0.27, 0.23, 0.75, '#8a9a8f', 0.1, 0.375, -0.2, c, 24); torus(0.27, 0.025, Math.PI * 2, '#6f7f75', 0.1, 0.75, -0.2, c).rotation.x = Math.PI / 2;
    [['#d8453a', 0, 0.12], ['#2f6fb8', 0.16, -0.14]].forEach(([col, x, lean]) => { const u = group(0.1 + x - 0.05, 0.1, -0.2, c); u.rotation.z = lean; cyl(0.03, 0.03, 1.4, '#6b4a2f', 0, 0.75, 0, u, 8); add(cached('furled', () => new THREE.ConeGeometry(0.13, 0.95, 10).rotateX(Math.PI)), col, 0, 0.72, 0, u); torus(0.09, 0.028, Math.PI, '#6b4a2f', 0.09, 1.45, 0, u); });
    for (const x of [-0.85, -0.55]) { rbox(0.24, 0.62, 0.26, 0.08, '#f0b52e', x, 0.33, 0.1, c); rbox(0.24, 0.2, 0.46, 0.08, '#f0b52e', x, 0.1, 0.22, c); rbox(0.25, 0.05, 0.48, 0.02, '#5a3d2a', x, 0.025, 0.22, c); }
    cyl(0.42, 0.32, 0.36, '#c99257', -0.1, 0.18, 0.95, c, 22); torus(0.42, 0.04, Math.PI * 2, '#a87440', -0.1, 0.36, 0.95, c).rotation.x = Math.PI / 2; torus(0.4, 0.035, Math.PI, '#a87440', -0.1, 0.36, 0.95, c);
    for (let i = 0; i < 8; i++) { const a = i * 2.4, q = i ? 0.24 : 0; ball(0.12, i % 3 ? '#d8343f' : '#9fbf3f', -0.1 + Math.cos(a) * q, 0.4 + (i ? 0 : 0.07), 0.95 + Math.sin(a) * q, c); }
  }

  // ---------- something for the wind and the rain ----------
  const KNIT = [['#d0702c', '#f6e7c8'], ['#5f7f4a', '#f0c24b'], ['#a33b3b', '#f6e7c8']];
  const hats = {
    knit(head, n) { const [w, b] = KNIT[n % 3]; o.ball(0.318, w, 0, 0.1, -0.03, head).scale.set(1, 0.98, 1.02); cyl(0.322, 0.327, 0.13, b, 0, 0.08, -0.03, head, 36); },
    flat(head, n) { const c = ['#8a7a5f', '#5f6a7a', '#7a4f3f'][n % 3], d = o.ball(0.33, c, 0, 0.17, 0, head); d.scale.set(1.02, 0.52, 1.12); d.rotation.x = 0.12; rbox(0.36, 0.045, 0.2, 0.02, c, 0, 0.12, 0.33, head).rotation.x = 0.25; o.ball(0.03, c, 0, 0.35, -0.02, head); },
    rain(head) { cyl(0.36, 0.5, 0.09, '#f5c62e', 0, 0.12, -0.06, head, 36); o.ball(0.31, '#f5c62e', 0, 0.13, -0.03, head).scale.set(1, 0.92, 1.02); cyl(0.312, 0.318, 0.05, '#e0a51e', 0, 0.17, -0.03, head, 32); },
    muffs(head, n) { const c = ['#e06a8b', '#4f9fc8', '#f0b52e'][n % 3]; o.torus(0.31, 0.022, Math.PI, '#3a3d4a', 0, 0.02, -0.02, head); for (const s of [-1, 1]) o.ball(0.105, c, s * 0.31, 0, -0.01, head).scale.set(0.6, 1, 1); },
  };
  const ORDER = ['knit', 'flat', 'muffs', 'rain'], kind = (p) => ORDER[p.i % ORDER.length];
  return { hat: (p) => hats[kind(p)](p.head, p.i >> 2), covers: (p) => kind(p) !== 'muffs', tick(t, dt) { for (const f of ticks) f(t, dt); } };
}
