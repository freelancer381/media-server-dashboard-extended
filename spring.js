// The office's spring edition: a meadow with blossoming trees, flowers, butterflies and a few sheep, the Easter
// Bunny with a basket, eggs hidden in the grass, and ears, wreaths and bonnets for everyone.
// Loaded by office.html only while the edition is on (Settings → Look, or ?spring to preview it).
import { scenery, pageCss, bake, plainer, dice } from './scenery.js';
import { town, plan } from './street.js';
import { life } from './life.js';

const SHEEP = [[-19.5, -5.4, 1.1, 0], [-20.8, -3.2, 0.4, 1], [-6.4, -18.6, 0.2, 0], [-3.4, -20.4, -0.5, 0], [-5.2, -21.6, 0.9, 1]];  // x, z, turn, lamb

export function start(o) {
  const { ball, capsule, torus } = plainer(o);
  const { THREE, scene, sky, cornerPlant, add, mat, cached, rbox, cyl, group, outline, toonSteps, REDUCED } = o;
  const rnd = dice(404);

  function blossomTree(merged, seed, top, low) {
    const r = dice(seed), a = new THREE.Color(top), b = new THREE.Color(low), bark = new THREE.Color('#7a5646');
    const parts = [{ geo: new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6).translate(0, 0.22, 0), color: () => bark }];
    for (let i = 0; i < 7; i++) {
      const g = i / 6 * Math.PI * 2, s = i ? 0.16 + r() * 0.06 : 0.24;
      parts.push({ geo: new THREE.IcosahedronGeometry(s, 1).translate(i ? Math.cos(g) * 0.18 : 0, i ? 0.52 + r() * 0.18 : 0.75, i ? Math.sin(g) * 0.18 : 0), color: (ny, y) => b.clone().lerp(a, Math.min(1, Math.max(0, (y - 0.42) / 0.45))) });
    }
    return merged(parts);
  }
  const s = scenery(o, rnd, {
    name: '🐣 Spring Edition',
    css: pageCss('linear-gradient(#6fb4e8 0%, #a9d8f2 55%, #dff0dc 100%)', '26, 48, 44', '#e4ffd9', '150, 230, 130'),
    trees: (merged) => [blossomTree(merged, 3, '#ffd3e4', '#f093b8'), blossomTree(merged, 5, '#b9e07a', '#6fae57'), blossomTree(merged, 8, '#fffaf6', '#f3cfdc'), blossomTree(merged, 11, '#a5d672', '#5f9f55')], kinds: 4,
    haze: '#b8dcd8', ground: { near: '#9fd173', far: '#79b98a', shade: '#6ea95c', warm: '#fff0b8' },
    lights: ['#ffb3d1', '#ffe37a', '#a5e8b0', '#a9d4ff'], bulb: [1.25, 1.7, 1.25],  // little eggs
    ...plan, clear: (x, z) => plan.clear(x, z) || SHEEP.some(([sx, sz]) => Math.hypot(x - sx, z - sz) < 3.2), mid: '04-10',
  });
  const { ticks, props, height, leaves, day, outdoor } = s;
  const T = town(o, s), L = life(o, s, T), { SKIN, kid, go, pose } = T;
  L.traffic();
  L.passersBy({ adults: [{ skin: SKIN[0], hair: '#6b4024', warm: true, shirt: '#8fb8d8', trim: '#ffffff', shorts: '#4f5f7a', cap: '#c8a06a' }, { skin: SKIN[4], hair: '#1f1a17', warm: true, shirt: '#ff9ac2', trim: '#ffffff', shorts: '#6a7a9a', tails: true }, { skin: SKIN[3], hair: '#c9ccd6', warm: true, shirt: '#b8a0d8', trim: '#ffffff', shorts: '#8a7a5f', bowl: true }],
    kids: [{ skin: SKIN[2], hair: '#3b2a20', warm: true, shirt: '#ffd84a', trim: '#ff5a3c', shorts: '#4f8fd6', cap: '#5fa85a' }, { skin: SKIN[5], hair: '#2b1d16', warm: true, shirt: '#ff7fa8', trim: '#ffffff', shorts: '#5b3fc4', tails: true }] });
  L.cyclist({ skin: SKIN[2], hair: '#8a5a30', warm: true, shirt: '#7be04a', trim: '#ffffff', shorts: '#4f5f8f', helmet: '#ff5a3c' }, '#ff8a1f', [35, 130]);
  // two of them look for eggs, from nest to nest
  [{ skin: SKIN[3], hair: '#e0b04a', shirt: '#a5e8b0', trim: '#ff8fb8', shorts: '#6fb4e8', tails: true }, { skin: SKIN[1], hair: '#1f1a17', shirt: '#ffb35c', trim: '#ffffff', shorts: '#5f7f4a', cap: '#ffe37a' }].forEach((look, i) => {
    const k = kid({ warm: true, ...look }), basket = o.group(0, -0.36, 0.06, k.elbowL); cyl(0.17, 0.12, 0.17, '#c99257', 0, 0, 0, basket, 14); torus(0.15, 0.018, Math.PI, '#a87440', 0, 0.07, 0, basket); for (const [x, c] of [[-0.06, '#ff7fa8'], [0.06, '#5fb4f0'], [0, '#ffd04a']]) ball(0.055, c, x, 0.1, x, basket); bake(THREE, basket, T.toon, outline); T.quiet(basket);
    const hunt = L.act({ when: () => day.out, rest: [40, 150], stay: [0, 0], open: 0.6, still: 24,
      begin(a) { const p = [[17.5, 1.5], [21, 4.5], [18.4, 8.6], [23, 8], [15.4, 4], [22, 0]].sort(() => Math.random() - 0.5), way = [[0, 50, 2 + i * 3]]; let t = 0; for (const [x, z] of p) { const [, px, pz] = way[way.length - 1], q = Math.hypot(x - px, z - pz) / 2.3; way.push([t += q, x, z], [t += 2.5 + Math.random() * 3, x, z]); } way.push([t += 14, 50, 5]); a.way = way; a.length = t; },
      run(a, t) { if (!go(k, a.u, a.way)) { const d = 0.5 + 0.3 * Math.sin((REDUCED ? 1 : t) * 3); k.body.position.y = -0.16; k.body.rotation.x = 0.45; pose(k, { hip: [0.9, 0.9], knee: [1.2, 1.2], arm: [0.4, 0.8 + d], elbow: [0.3, 0.3] }); k.head.rotation.x = 0.2; } } });
    T.watch(k.root, 1.5, () => hunt.on);
  });
  const quiet = (obj) => obj.traverse((m) => { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; });
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonSteps });
  const spot = () => { let x, z; do { x = (rnd() - 0.5) * 56; z = (rnd() - 0.5) * 50; } while ((Math.abs(x) < 13.4 && Math.abs(z) < 10.4) || plan.street(x, z)); return [x, z]; };

  // ---------- flowers in the grass, petals in the air ----------
  const flower = new THREE.Shape();
  for (let i = 0; i <= 40; i++) { const a = i / 40 * Math.PI * 2, r = 0.075 + 0.05 * Math.abs(Math.sin(a * 2.5)); flower[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  leaves(new THREE.ShapeGeometry(flower, 1).rotateX(-Math.PI / 2), ['#ffffff', '#ffe04a', '#ff9ac2', '#c9a5ff', '#ffb35c'], 900, 0.8);
  const petal = new THREE.Shape(); petal.moveTo(0, -0.08); petal.quadraticCurveTo(0.08, 0, 0, 0.08); petal.quadraticCurveTo(-0.08, 0, 0, -0.08);
  leaves(new THREE.ShapeGeometry(petal, 3).rotateX(-Math.PI / 2), ['#ffc4da', '#ffe3ee', '#f7a8c8'], 260, 0.75, 70);

  // ---------- painted eggs ----------
  const eggGeo = (r) => { const g = new THREE.SphereGeometry(r, 24, 18), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i), k = 1 - 0.16 * y / r; a.setXYZ(i, a.getX(i) * k, y * 1.28, a.getZ(i) * k); } g.computeVertexNormals(); return g; };
  const EGGS = [['#ff7fa8', '#fff2f6', 'zigzag'], ['#5fb4f0', '#fff6c9', 'dots'], ['#ffd04a', '#e8604f', 'bands'], ['#a57be0', '#d9f7b0', 'zigzag'], ['#6fcf8a', '#ffffff', 'dots']].map(([a, b, kind]) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128;
    const g = cv.getContext('2d'); g.fillStyle = a; g.fillRect(0, 0, 256, 128); g.fillStyle = g.strokeStyle = b; g.lineWidth = 7;
    if (kind === 'dots') for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { g.beginPath(); g.arc(x * 32 + (y % 2) * 16 + 8, 28 + y * 25, 6, 0, 7); g.fill(); }
    if (kind === 'bands') for (const y of [36, 64, 92]) g.fillRect(0, y - 5, 256, 10);
    if (kind === 'zigzag') for (const y of [46, 82]) { g.beginPath(); for (let x = 0; x <= 16; x++) g[x ? 'lineTo' : 'moveTo'](x * 16, y + (x % 2 ? 9 : -9)); g.stroke(); }
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 });
  });
  const egg = (i, s, x, y, z, parent = scene) => { const m = add(cached('egg', () => eggGeo(0.2)), EGGS[i % EGGS.length], x, y, z, parent); m.scale.setScalar(s); return m; };
  {
    const at = new THREE.Object3D(), per = 9;
    for (const m of EGGS) {
      const eggs = new THREE.InstancedMesh(cached('egg', () => eggGeo(0.2)), m, per);
      for (let i = 0; i < per; i++) { const [x, z] = spot(); at.position.set(x, height(x, z) + 0.14, z); at.rotation.set(rnd() * 0.9 - 0.45, rnd() * 6, rnd() * 1.2 - 0.6); at.scale.setScalar(1 + rnd() * 0.4); at.updateMatrix(); eggs.setMatrixAt(i, at.matrix); }
      eggs.raycast = () => {}; eggs.frustumCulled = false; scene.add(outdoor(eggs));
    }
  }
  // nests on the viewer's side, where they are easy to find
  for (const [x, z] of [[-6.5, 11.6], [9.8, 11.4], [14.6, 3.2]]) {
    const n = group(x, height(x, z), z);
    for (let i = 0; i < 3; i++) torus(0.4 - i * 0.03, 0.08, Math.PI * 2, i % 2 ? '#c99b5a' : '#dcb673', 0, 0.06 + i * 0.07, 0, n).rotation.x = Math.PI / 2;
    [[-0.14, 0.1], [0.16, 0.08], [0, -0.15]].forEach(([ex, ez], i) => egg(i + Math.round(x + 20), 0.95, ex, 0.24, ez, n));
    quiet(n); props.push({ obj: n, h: 0.6 });
  }

  // ---------- bunnies ----------
  function rabbit(fur, belly) {
    const g = group(0, 0, 0);
    ball(0.26, fur, 0, 0.3, -0.05, g).scale.set(0.9, 0.95, 1.2); ball(0.2, fur, 0, 0.55, 0.22, g); ball(0.1, belly, 0, 0.36, -0.38, g);
    ball(0.12, belly, 0, 0.27, 0.17, g).scale.set(1, 1.1, 0.7);
    for (const s of [-1, 1]) {
      const ear = capsule(0.05, 0.36, fur, s * 0.08, 0.83, 0.16, g); ear.rotation.set(-0.15, 0, -s * 0.16);
      const inner = capsule(0.025, 0.26, '#f5a9bd', s * 0.082, 0.83, 0.2, g); inner.rotation.set(-0.15, 0, -s * 0.16);
      ball(0.026, '#241d2a', s * 0.09, 0.59, 0.39, g); capsule(0.055, 0.26, fur, s * 0.14, 0.06, 0.12, g).rotation.x = Math.PI / 2; ball(0.13, fur, s * 0.19, 0.2, -0.16, g);
    }
    ball(0.025, '#f07f9c', 0, 0.54, 0.42, g);
    bake(THREE, g, toon, outline); quiet(g);
    return g;
  }
  const hoppers = [['#c9a27a', '#fff6ea', 21.5, 1.5], ['#f4f1ee', '#ffffff', 19.6, 7], ['#9a8f8a', '#f2ece6', 16, -3], ['#e0c8a8', '#ffffff', -15.6, -3]].map(([fur, belly, x, z], i) => {
    const g = rabbit(fur, belly); props.push({ obj: g, h: 1.1 });
    return { g, x, z, i };
  });
  ticks.push((t) => hoppers.forEach(({ g, x, z, i }) => {
    // round a small circle in hops, with a rest every now and then
    const step = REDUCED ? i * 3 : t * 1.5 + i * 7, whole = Math.floor(step), u = step - whole, rest = whole % 7 > 3, at = (n) => (n - Math.floor(n / 7) * 3 - Math.max(0, (n % 7) - 4)) * 0.42;
    const a = at(whole) + (rest ? 0 : Math.min(1, u / 0.7) * 0.42), r = 1.5;
    const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
    const hop = rest || REDUCED ? 0 : Math.sin(Math.min(1, u / 0.7) * Math.PI) * 0.4;
    g.position.set(px, height(px, pz) + hop, pz); g.rotation.set(hop ? (u - 0.35) * 0.9 : 0, -a, 0);
  }));

  // ---------- the Easter Bunny, with a basket, in front of the room ----------
  {
    const b = group(16, height(16, 6.2), 6.2, scene, 0.7), fur = '#f3ebe2', vest = '#5fa8e0';
    ball(0.62, fur, 0, 0.75, 0, b).scale.set(1, 1.15, 0.9); ball(0.635, vest, 0, 0.82, -0.02, b).scale.set(1, 0.92, 0.9); ball(0.42, '#ffffff', 0, 0.78, 0.26, b).scale.set(0.85, 1.1, 0.85);
    ball(0.46, fur, 0, 1.75, 0, b); ball(0.17, '#ffffff', 0, 0.55, -0.62, b);
    for (const s of [-1, 1]) {
      const ear = capsule(0.12, 0.95, fur, s * 0.2, 2.5, -0.02, b); ear.rotation.z = -s * 0.14; capsule(0.06, 0.7, '#f5a9bd', s * 0.2, 2.5, 0.08, b).rotation.z = -s * 0.14;
      ball(0.055, '#241d2a', s * 0.17, 1.84, 0.41, b); ball(0.02, '#ffffff', s * 0.17 + 0.02, 1.87, 0.455, b); ball(0.13, '#ffffff', s * 0.1, 1.62, 0.38, b).scale.set(1, 0.8, 0.8);
      ball(0.075, '#f7b6bf', s * 0.29, 1.66, 0.33, b).scale.set(1, 0.7, 0.5);
      capsule(0.17, 0.62, fur, s * 0.3, 0.12, 0.2, b).rotation.x = Math.PI / 2; const arm = capsule(0.12, 0.62, vest, s * 0.58, 1.02, 0.18, b); arm.rotation.set(-0.7, 0, s * 0.35); ball(0.13, fur, s * 0.62, 0.86, 0.42, b);
    }
    ball(0.055, '#f07f9c', 0, 1.72, 0.47, b); rbox(0.09, 0.11, 0.04, 0.01, '#ffffff', 0, 1.51, 0.45, b);
    for (const s of [-1, 1]) add(cached('bow2', () => new THREE.ConeGeometry(0.11, 0.2, 4)), '#ff7fa8', s * 0.12, 1.33, 0.42, b).rotation.z = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    // the basket
    cyl(0.4, 0.3, 0.34, '#c99257', 0, 0.68, 0.78, b, 20); torus(0.4, 0.045, Math.PI * 2, '#a87440', 0, 0.85, 0.78, b).rotation.x = Math.PI / 2; torus(0.38, 0.035, Math.PI, '#a87440', 0, 0.86, 0.78, b);
    bake(THREE, b, toon, outline);
    [[-0.17, 0.02], [0.17, 0.05], [0, -0.14], [0.02, 0.18]].forEach(([x, z], i) => { egg(i, 0.82, x, 0.95, 0.78 + z, b).rotation.set(0.4 - i * 0.2, i, 0.3); });
    quiet(b); props.push({ obj: b, h: 2.4 });
    ticks.push((t) => { b.scale.set(0.8, 0.8 * (REDUCED ? 1 : 1 + Math.sin(t * 2) * 0.012), 0.8); });
  }

  // ---------- sheep behind the room ----------
  for (const [x, z, turn, lamb] of SHEEP) {
    const g = group(x, height(x, z), z, scene, turn);
    for (let i = 0; i < 15; i++) { const a = i * 2.4, y = 1 - 2 * (i + 0.5) / 15, r = Math.sqrt(1 - y * y); ball(0.3, i % 3 ? '#fbf8f2' : '#f0ebe2', Math.cos(a) * r * 0.36, 0.85 + y * 0.28, Math.sin(a) * r * 0.55, g); }
    ball(0.23, '#4a4048', 0, 1.05, 0.86, g).scale.set(0.85, 1, 1.15); ball(0.2, '#fbf8f2', 0, 1.27, 0.75, g);
    for (const s of [-1, 1]) { ball(0.09, '#4a4048', s * 0.23, 1.12, 0.78, g).scale.set(1.5, 0.6, 0.7); ball(0.035, '#ffffff', s * 0.1, 1.1, 1.07, g); for (const lz of [-0.35, 0.38]) cyl(0.065, 0.055, 0.5, '#4a4048', s * 0.22, 0.25, lz, g, 8); }
    bake(THREE, g, toon, outline); quiet(g); outdoor(g); g.scale.setScalar(lamb ? 0.62 : 1);
  }

  // ---------- butterflies ----------
  const wingGeo = new THREE.Shape(); wingGeo.moveTo(0, 0.02); wingGeo.bezierCurveTo(0.05, 0.26, 0.32, 0.28, 0.28, 0.08); wingGeo.bezierCurveTo(0.27, 0, 0.18, 0, 0.14, -0.01); wingGeo.bezierCurveTo(0.24, -0.04, 0.2, -0.22, 0.08, -0.17); wingGeo.quadraticCurveTo(0.02, -0.14, 0, -0.02);
  const wing = new THREE.ShapeGeometry(wingGeo, 6).rotateX(-Math.PI / 2);
  const flutter = ['#ff9ad0', '#ffd84a', '#7fc4ff', '#ffffff', '#ffa85c', '#c79bff', '#ffd84a'].map((c, i) => {
    const g = group(0, 0, 0), m = new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide, toneMapped: false });
    const wings = [1, -1].map((s) => { const w = group(0, 0, 0, g); add(wing, m, 0, 0, 0, w, false); w.scale.x = s; return [w, s]; });
    capsule(0.018, 0.2, '#3a2f3c', 0, 0, 0, g).rotation.x = Math.PI / 2;
    quiet(g); g.scale.setScalar(1.5);
    const [x, z] = [[-4, 11], [18, 3], [14.8, 8], [15, -4], [-15, 2], [-4, -12.5], [6, -12]][i];
    return { g, wings, x, z, i };
  });
  ticks.push((t) => flutter.forEach(({ g, wings, x, z, i }) => {
    g.visible = day.dark < 0.4;  // they sleep at night
    const u = REDUCED ? i : t * 0.35 + i * 2;
    g.position.set(x + Math.sin(u) * 1.8, 0.7 + Math.sin(u * 2.3 + i) * 0.35 + (z < 0 || x < 0 ? 3.6 : 0), z + Math.sin(u * 1.7) * 1.1);
    g.rotation.y = Math.atan2(Math.cos(u) * 1.8, Math.cos(u * 1.7) * 1.9);
    const f = REDUCED ? 0.5 : 0.15 + Math.abs(Math.sin(t * 9 + i)) * 1.1;
    for (const [w, s] of wings) w.rotation.z = f * s;
  }));

  // ---------- a spring sky in the windows ----------
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7cc4f4'); gr.addColorStop(1, '#e2f5ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(255,255,255,.95)'; for (const [x, y, r] of [[52, 52, 16], [74, 46, 21], [98, 54, 15]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#8fcb6a'; g.beginPath(); g.moveTo(0, h * 0.8); g.quadraticCurveTo(w * 0.4, h * 0.68, w, h * 0.82); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.strokeStyle = '#7a5646'; g.lineWidth = 9; g.beginPath(); g.moveTo(190, h * 0.86); g.lineTo(188, h * 0.55); g.stroke();
    for (const [x, y, r, c] of [[188, 118, 34, '#f7a3c4'], [162, 134, 24, '#f093b8'], [214, 134, 24, '#ffc4da'], [186, 96, 22, '#ffd3e4']]) { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    for (let i = 0; i < 40; i++) { g.fillStyle = ['#ffffff', '#ffe04a', '#ff9ac2'][i % 3]; g.beginPath(); g.arc(rnd() * w, h * (0.86 + rnd() * 0.13), 2.6, 0, 7); g.fill(); }
    sky.needsUpdate = true;
  }

  // ---------- a vase of branches hung with eggs, in the corner of the break room ----------
  for (const m of cornerPlant) m.visible = false;
  {
    const c = group(11, 0, -7.75);
    add(cached('vase', () => new THREE.LatheGeometry([[0, 0], [0.26, 0], [0.38, 0.22], [0.4, 0.5], [0.28, 0.82], [0.2, 0.98], [0.26, 1.08]].map(([r, y]) => new THREE.Vector2(r, y)), 32)), mat('#7fb7dd', { side: THREE.DoubleSide, roughness: 0.4 }), 0, 0, 0, c);
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 9; i++) {
      const a = i / 9 * Math.PI * 2, lean = 0.28 + (i % 3) * 0.13, dir = new THREE.Vector3(Math.cos(a) * lean, 1, Math.sin(a) * lean).normalize(), len = 1.5 + (i % 4) * 0.2, from = new THREE.Vector3(0, 0.95, 0);
      const s = cyl(0.014, 0.022, len, '#8a6448', 0, 0, 0, c, 6); s.quaternion.setFromUnitVectors(up, dir); s.position.copy(from).addScaledVector(dir, len / 2);
      for (let k = 1; k < 6; k++) { const p = from.clone().addScaledVector(dir, len * (0.3 + k * 0.14)); ball(0.045, k % 2 ? '#ffe04a' : '#f7a3c4', p.x + Math.sin(k * 2 + i) * 0.05, p.y, p.z + Math.cos(k * 3 + i) * 0.05, c).castShadow = false; }
      const tip = from.clone().addScaledVector(dir, len * (0.62 + (i % 3) * 0.14));
      cyl(0.005, 0.005, 0.16, '#ffffff', tip.x, tip.y - 0.08, tip.z, c, 4).castShadow = false; egg(i, 0.5, tip.x, tip.y - 0.27, tip.z, c);
    }
    [[-0.95, 0.75], [-0.6, 1.1], [-0.95, 1.2]].forEach(([x, z], i) => { egg(i + 2, 0.85, x, 0.2, z, c).rotation.set(0.5, i, 0.9); });
  }

  for (const p of props) outdoor(p.obj);

  // ---------- something for every head ----------
  const hats = {
    ears(head, n) {
      const fur = ['#ffffff', '#c9a27a', '#b9b2b6'][n % 3];
      o.torus(0.296, 0.016, Math.PI, fur, 0, 0.03, -0.02, head);
      for (const s of [-1, 1]) { const e = o.capsule(0.07, 0.46, fur, s * 0.13, 0.5, -0.02, head); e.rotation.z = -s * 0.16; const i = o.capsule(0.035, 0.34, '#f5a9bd', s * 0.13, 0.5, 0.035, head); i.rotation.z = -s * 0.16; i.userData.noOutline = true; }
    },
    wreath(head) {
      o.torus(0.3, 0.03, Math.PI * 2, '#5f9f55', 0, 0.16, -0.03, head).rotation.x = Math.PI / 2 - 0.12;
      for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; o.ball(i % 3 ? 0.052 : 0.068, ['#ff8fb8', '#ffffff', '#ffd84a', '#b592f0'][i % 4], Math.sin(a) * 0.31, 0.17 + Math.cos(a) * 0.035, Math.cos(a) * 0.31 - 0.03, head); }
    },
    chick(head) {
      const d = o.ball(0.32, '#ffd84a', 0, 0.1, -0.03, head); d.scale.set(1, 0.98, 1.02);
      for (const s of [-1, 1]) { o.ball(0.032, '#241d2a', s * 0.1, 0.27, 0.225, head).userData.noOutline = true; const w = o.ball(0.1, '#ffc52e', s * 0.32, 0.08, -0.04, head); w.scale.set(0.45, 1.1, 0.9); }
      const beak = add(cached('beak', () => new THREE.ConeGeometry(0.05, 0.11, 10)), '#f28a2e', 0, 0.21, 0.31, head); beak.rotation.x = Math.PI / 2;
      for (const x of [-0.04, 0, 0.04]) { const f = o.capsule(0.018, 0.13, '#ffc52e', x, 0.45, -0.03, head); f.rotation.z = -x * 9; }
    },
    bonnet(head, n) {
      const band = ['#ff8fb8', '#6fb4e8', '#9fd173'][n % 3];
      cyl(0.47, 0.49, 0.03, '#f0d394', 0, 0.15, -0.03, head, 36); const d = o.ball(0.29, '#f0d394', 0, 0.15, -0.03, head); d.scale.set(1, 0.85, 1);
      cyl(0.296, 0.3, 0.075, band, 0, 0.195, -0.03, head, 32); for (const [x, c] of [[0.1, '#ffffff'], [0.17, '#ffd84a']]) o.ball(0.055, c, x, 0.22, 0.25, head);
    },
  };
  const ORDER = ['ears', 'wreath', 'chick', 'bonnet'];
  const kind = (p) => ORDER[p.i % ORDER.length];
  return { hat: (p) => hats[kind(p)](p.head, p.i >> 2), covers: (p) => ['chick', 'bonnet'].includes(kind(p)), tick(t, dt) { for (const f of ticks) f(t, dt); } };
}
