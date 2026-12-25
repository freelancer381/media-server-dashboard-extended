// What happens on a winter's day in front of the office (winter.js and newyear.js): every now and then the snow plough
// comes by, somebody pulls a sledge along the pavement, kids build a snowman or have a snowball fight, and go home.
// When and how often is up to life.js.
import { bake } from './scenery.js';
import { Y } from './street.js';
import { life } from './life.js';

// neon snow suits
const SUITS = [
  { skin: '#f3cfae', hair: '#6b4024', shirt: '#ff3f8f', shorts: '#5b3fc4', trim: '#ffe04a', wool: '#22c3b8', scarf: '#ffe04a', shoes: '#2c3140' },
  { skin: '#8a5a3c', hair: '#1f1a17', shirt: '#22c3b8', shorts: '#24262f', trim: '#ff8a1f', wool: '#ff8a1f', scarf: '#ff3f8f', shoes: '#f4f4f4' },
  { skin: '#f6d9c4', hair: '#e0b04a', shirt: '#ffe04a', shorts: '#2f6fd6', trim: '#ff5a3c', tails: true, wool: '', scarf: '#e8344f', shoes: '#5b3fc4' },
  { skin: '#c98f66', hair: '#2b1d16', shirt: '#7be04a', shorts: '#b04fe0', trim: '#ffffff', cap: '#e8344f', scarf: '#2f6fd6', shoes: '#2c3140' },
  { skin: '#e0ac82', hair: '#5a3a22', shirt: '#5cb6ff', shorts: '#e8344f', trim: '#ffffff', wool: '#e8344f', scarf: '#ffffff', shoes: '#24262f' },
  { skin: '#5f3d2a', hair: '#1f1a17', shirt: '#ff8a1f', shorts: '#22a88f', trim: '#ffe04a', wool: '#5b3fc4', scarf: '#7be04a', shoes: '#f4f4f4' },
].map((s) => ({ ...s, warm: true }));

export function snowDays(o, land, T) {
  const { THREE, scene, add, cached, rbox, box, cyl, group, outline, toonSteps, REDUCED } = o;
  const { ticks, height, day } = land, { kid, pose, quiet, toon, watch, go, facing, ball, torus, shade } = T;
  const clamp = (x) => Math.min(1, Math.max(0, x)), soft = (a, b, x) => { const u = clamp((x - a) / (b - a)); return u * u * (3 - 2 * u); };
  const white = new THREE.MeshToonMaterial({ color: '#e6eefb', gradientMap: toonSteps });
  const L = life(o, land, T), { act } = L, light = () => day.out;

  const kids = SUITS.map(kid);
  const here = kids.map(() => false);
  kids.forEach((k, i) => watch(k.root, 1.2, () => here[i]));

  // ---------- a snowman, 90s style ----------
  const MAN = { x: 17.4, z: 1.2 }, SIZE = [0.62, 0.45, 0.33], AT = [0.52, 1.32, 1.95];
  let made = 99;  // seconds into the work on it; it stays there until the next one is begun
  const man = watch(group(MAN.x, height(MAN.x, MAN.z), MAN.z, scene, 0.75), 2.3, () => made > 24);
  const balls = SIZE.map((r) => { const b = ball(1, white, 0, 0, 0); b.scale.setScalar(r); watch(b, 1, () => b.userData.on); return b; });
  const deco = [
    (g) => { for (const x of [-0.11, 0.11]) ball(0.04, '#1c2130', x, 2.02, 0.29, g); for (let i = 0; i < 5; i++) ball(0.022, '#1c2130', -0.12 + i * 0.06, 1.84 + Math.abs(i - 2) * 0.02, 0.31, g); const n = add(new THREE.ConeGeometry(0.05, 0.32, 10), '#e8812f', 0, 1.94, 0.45, g); n.rotation.x = Math.PI / 2; },
    (g) => { for (const s of [-1, 1]) { const a = cyl(0.022, 0.032, 0.8, '#5a3d2a', s * 0.7, 1.5, 0, g, 6); a.rotation.z = -s * 1.05; const m = ball(0.085, '#ff3f8f', s * 1.05, 1.7, 0, g); m.scale.set(1, 1.2, 0.8); } },
    // a cap the wrong way round, neon shades, and a portable cassette player with its headphones on
    (g) => { ball(0.35, '#5b3fc4', 0, 2.06, -0.02, g).scale.set(1, 0.75, 1.02); rbox(0.36, 0.04, 0.26, 0.018, '#ffe04a', 0, 2.09, -0.42, g); ball(0.035, '#ffe04a', 0, 2.33, -0.02, g); },
    (g) => { for (const s of [-1, 1]) { rbox(0.2, 0.13, 0.04, 0.03, '#ff3f8f', s * 0.115, 2.02, 0.315, g); rbox(0.165, 0.095, 0.05, 0.025, '#1c1d28', s * 0.115, 2.02, 0.32, g); } rbox(0.08, 0.03, 0.03, 0.01, '#ff3f8f', 0, 2.04, 0.33, g); },
    (g) => { torus(0.37, 0.022, Math.PI, '#24262f', 0, 2, 0, g); for (const s of [-1, 1]) ball(0.095, '#ff8a1f', s * 0.35, 1.97, 0, g).scale.set(0.5, 1, 1); torus(0.32, 0.07, Math.PI * 2, '#22c3b8', 0, 1.66, 0, g).rotation.x = Math.PI / 2; rbox(0.13, 0.42, 0.06, 0.025, '#22c3b8', 0.16, 1.46, 0.4, g).rotation.x = -0.15; rbox(0.24, 0.17, 0.08, 0.02, '#ffe04a', -0.2, 1.16, 0.43, g); rbox(0.16, 0.08, 0.085, 0.01, '#3a3d4a', -0.2, 1.18, 0.435, g); },
  ].map((make) => { const g = group(0, 0, 0, man); make(g); bake(THREE, g, toon, outline); quiet(g); return g; });
  const whole = AT.map((y, i) => { const b = ball(1, white, 0, y, 0, man); b.scale.setScalar(SIZE[i]); return b; });
  quiet(man); balls.forEach(quiet);
  const manShade = shade(man, 0.02, 0.75);
  const DECO_AT = [45, 48, 51, 54, 57];

  const from = [[46, -3], [47, 0], [48, 3]], work = [[21.6, 5.4], [14.8, 4.6], [22.4, -1.6]];
  const ROLL = [[12, 24, 0.14], [16, 32, 0.12], [26, 39, 0.1]], LIFT = [24, 34, 41];
  function snowman(t) {
    kids.slice(0, 3).forEach((k, i) => {
      here[i] = true;
      const [r0, r1] = ROLL[i], [wx, wz] = work[i], dx = wx - MAN.x, dz = wz - MAN.z, len = Math.hypot(dx, dz), near = [MAN.x + dx / len * 1.15, MAN.z + dz / len * 1.15];
      const back = [wx + dx / len * 0.7, wz + dz / len * 0.7], stand = [MAN.x + dx / len * 1.55, MAN.z + dz / len * 1.55];
      const moving = go(k, t, [[0, ...from[i]], [r0 - 2.5, ...back], [r0, ...back], [r1, ...near], [r1 + 2, ...near], [r1 + 3, ...stand], [66 + i, ...stand], [80.5, 48, 2 + i * 1.5]]);
      if (!moving && t < 66) {
        facing(k, MAN.x, MAN.z);
        const busy = Math.sin((REDUCED ? 1 : t) * 6 + i * 2), cheer = t > 58;
        if (t > r1 && t < r1 + 2) pose(k, { arm: [1.5, 1.5], knee: [0.3, 0.3], hip: [0.3, 0.3] });  // up with it
        else if (cheer) { const j = Math.abs(busy); k.body.position.y = j * 0.25; k.shadow.position.y = 0.015; pose(k, { out: [2.5 + busy * 0.2, 2.5 - busy * 0.2], elbow: [0.2, 0.2], knee: [j * 0.6, j * 0.6], hip: [j * 0.3, j * 0.3] }); }
        else if (t > r1 && t > 43) pose(k, { arm: [1.3 + busy * 0.25, 1.3 - busy * 0.25], elbow: [0.5, 0.5] });
        else pose(k, { arm: [0.5 + busy * 0.15, 0.5 - busy * 0.15], elbow: [0.9, 0.9] });
      } else if (t > r0 && t < r1) {  // bent forward, pushing a ball that grows
        k.body.rotation.x = 0.45; pose(k, { hip: [0.4 + Math.sin(t * 5) * 0.5, 0.4 - Math.sin(t * 5) * 0.5], knee: [0.4, 0.4], arm: [1.2, 1.2], elbow: [0.2, 0.2] });
      }
      // its ball
      const b = balls[i], u = clamp((t - r0) / (r1 - r0)), up = soft(LIFT[i], LIFT[i] + 1.8, t), r = ROLL[i][2] + (SIZE[i] - ROLL[i][2]) * Math.sqrt(u);
      b.userData.on = t > r0 - 1.5 && t < LIFT[i] + 1.8;
      const ahead = 0.42 + r, bx = k.root.position.x - dx / len * ahead, bz = k.root.position.z - dz / len * ahead, fx = u < 1 ? bx : bx + (MAN.x - bx) * up, fz = u < 1 ? bz : bz + (MAN.z - bz) * up, g = height(fx, fz);
      b.position.set(fx, u < 1 ? g + r * 0.9 : g + SIZE[i] * 0.9 + (AT[i] - SIZE[i] * 0.9) * up + (i ? Math.sin(up * Math.PI) * 0.35 : 0), fz);
      b.scale.setScalar(r); b.rotation.set(-t * 2, 0, 0);
    });
  }

  // ---------- a snowball fight between two walls of snow ----------
  const FORTS = [{ x: 18.4, z: 8.9 }, { x: 22.6, z: 3.4 }], way = new THREE.Vector2(FORTS[1].x - FORTS[0].x, FORTS[1].z - FORTS[0].z).normalize();
  FORTS.forEach((f, side) => {
    const g = group(f.x, height(f.x, f.z), f.z, scene, Math.atan2(way.x, way.y) + (side ? Math.PI : 0));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 6 - row; i++) { const a = (i - (5 - row) / 2) * 0.36; rbox(0.44, 0.3, 0.3, 0.09, '#e6eefb', Math.sin(a) * 1.3, 0.13 + row * 0.27, Math.cos(a) * 1.3 - 0.85, g).rotation.y = a; }
    bake(THREE, g, toon); quiet(g); watch(g, 0.7);
  });
  const post = [0, 1, 2, 3].map((i) => { const f = FORTS[i >> 1], s = i >> 1 ? 1 : -1, off = i % 2 ? 0.62 : -0.62; return [f.x + way.x * s * 0.75 - way.y * off, f.z + way.y * s * 0.75 + way.x * off]; });
  const FLY = 0.8, EVERY = 0.62, BEGIN = 9, END = 44;
  const shots = Array.from({ length: Math.floor((END - BEGIN) / EVERY) }, (_, n) => { const by = (n * 3 + (n >> 2)) % 4, at = by < 2 ? 2 + ((n * 5 + 1) >> 1) % 2 : (n * 7 >> 1) % 2; return { at: BEGIN + n * EVERY, by, to: at, hit: (n * 11) % 7 < 4 }; });
  const flying = [0, 1, 2].map(() => { const b = ball(0.1, white, 0, 0, 0); quiet(b); watch(b, 1.5, () => b.userData.on); return b; });
  const N = 42, puffAt = new THREE.BufferAttribute(new Float32Array(N * 3), 3), puffGeo = new THREE.BufferGeometry(); puffGeo.setAttribute('position', puffAt);
  const puff = new THREE.Points(puffGeo, new THREE.PointsMaterial({ map: T.halo, color: '#f4f8ff', size: 9 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false })); puff.frustumCulled = false; puff.raycast = () => {}; puff.visible = false; land.outdoor(puff); scene.add(puff);
  function fight(t) {
    const team = kids.slice(1, 5);
    team.forEach((k, i) => {
      here[i + 1] = true;
      const [x, z] = post[i], moving = go(k, t, [[0, 47, -2 + i * 2], [7.5 + i * 0.4, x, z], [47 + i * 0.3, x, z], [56, 48, -4 + i * 2.5]]);
      if (moving) return;
      const f = FORTS[1 - (i >> 1)]; facing(k, f.x, f.z);
      const mine = shots.find((s) => s.by === i && t > s.at - 0.55 && t < s.at + 0.45), hit = shots.find((s) => s.hit && s.to === i && t > s.at + FLY && t < s.at + FLY + 0.8);
      let duck = 0.55 + 0.2 * Math.sin(t * 2 + i * 2);
      if (hit) { const u = (t - hit.at - FLY) / 0.8, w = Math.sin(u * Math.PI); k.body.rotation.x = -0.35 * w; pose(k, { out: [0.3 + 1.6 * w, 0.3 + 1.6 * w], hip: [0.2, 0.2], knee: [0.3, 0.3] }); k.head.rotation.x = -0.3 * w; return; }
      if (mine) {
        const u = t - mine.at, back = soft(-0.55, -0.15, u) * (1 - soft(-0.12, 0.1, u)), out = soft(-0.12, 0.1, u) * (1 - soft(0.15, 0.45, u)); duck *= 1 - Math.max(back, out);
        k.body.rotation.x = -0.18 * back + 0.3 * out; pose(k, { hip: [duck, duck], knee: [duck * 1.8, duck * 1.8], arm: [0.9, 2.7 * back + 1.2 * out], elbow: [0.4, 1.2 * back + 0.1], out: [0.2, 0.15] });
      } else pose(k, { hip: [duck, duck], knee: [duck * 1.8, duck * 1.8], arm: [0.6, 0.6], elbow: [1.2 + 0.2 * Math.sin(t * 9 + i), 1.2 - 0.2 * Math.sin(t * 9 + i)], out: [-0.1, -0.1] });  // making the next one
      k.body.position.y = -duck * 0.24;
    });
    let n = 0, spark = 0;
    for (const s of shots) {
      const u = (t - s.at) / FLY, a = team[s.by].root.position, b = team[s.to].root.position, miss = s.hit ? 1 : 1.35;
      const at = (v) => [a.x + (b.x - a.x) * v * miss, a.y + 1.25 + (b.y + 0.85 - a.y - 1.25) * v + 4 * 1.05 * v * (1 - v) - (s.hit ? 0 : 0.85 * v * v), a.z + (b.z - a.z) * v * miss];
      if (u > 0 && u < 1 && n < 3) { const f = flying[n++]; f.position.set(...at(u)); f.userData.on = true; }
      const w = (u - 1) * FLY / 0.6;
      if (w > 0 && w < 1 && spark < 3) { const [x, y, z] = at(1); for (let i = 0; i < 14; i++) { const j = spark * 14 + i, g = i * 2.4, r = 0.2 + (i % 4) * 0.13; puffAt.setXYZ(j, x + Math.cos(g) * r * w, y + 0.5 * w * (1 + i % 3 * 0.5) - 1.5 * w * w, z + Math.sin(g) * r * w); } spark++; }
    }
    for (let j = spark * 14; j < N; j++) puffAt.setXYZ(j, 0, -50, 0);
    puffAt.needsUpdate = true; puff.visible = spark > 0;
  }

  // ---------- a sledge on the pavement ----------
  const sledge = group(0, 0, 0), seat = group(0, 0, 0, sledge);
  for (const x of [-0.2, 0.2]) { rbox(0.05, 0.06, 0.95, 0.02, '#c8473c', x, 0.04, 0, seat); const c = torus(0.14, 0.028, Math.PI / 2, '#c8473c', x, 0.17, 0.47, seat); c.rotation.set(0, Math.PI / 2, 0); c.rotation.z = -Math.PI / 2; for (const z of [-0.28, 0.24]) box(0.04, 0.16, 0.04, '#a87440', x, 0.13, z, seat); }
  for (let i = 0; i < 3; i++) rbox(0.13, 0.035, 0.85, 0.015, '#d9a866', -0.16 + i * 0.16, 0.23, 0, seat);
  bake(THREE, seat, toon, outline); quiet(seat);
  const little = kid({ ...SUITS[4], shirt: '#ff5a3c', shorts: '#ffe04a', trim: '#5cb6ff', wool: '#ffe04a', scarf: '#5cb6ff' }); sledge.add(little.root); little.root.scale.setScalar(0.6); little.root.position.set(0, -0.09, -0.12); little.shadow.visible = false;
  const cord = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.25, 0.5), new THREE.Vector3(0.2, 0.62, 1.35)]), new THREE.LineBasicMaterial({ color: '#8a3b2f' })); cord.raycast = () => {}; sledge.add(cord);
  function sledging(t) {
    const k = kids[5]; here[5] = true; go(k, t, [[0, -48, 12.2], [58, 56, 12.2]]);
    k.shoulderR.rotation.x = 0.55; k.elbowR.rotation.x = 0; k.body.rotation.x = 0.14;
    sledge.position.set(k.root.position.x - 1.5, Y.walk, 12.2); sledge.rotation.y = Math.PI / 2;
    pose(little, { hip: [1.35, 1.35], knee: [0.4, 0.4], out: [0.25, 1.5 + Math.sin(t * 7) * 0.4], arm: [0.5, 0], open: 0.15 }); little.head.rotation.y = -0.7;
  }

  // ---------- the snow plough ----------
  const truck = watch(group(0, Y.road, 0), 2, () => truck.userData.on), OR = '#ff8a1f';
  rbox(3.1, 1.15, 1.75, 0.08, '#8c94a3', -0.95, 1.35, 0, truck); rbox(2.9, 0.3, 1.5, 0.12, '#cfb48c', -0.95, 1.95, 0, truck);  // the bed, full of grit
  rbox(1.5, 1.75, 1.8, 0.16, OR, 1.45, 1.55, 0, truck); rbox(4.7, 0.32, 1.5, 0.05, '#3a3d4a', 0.1, 0.62, 0, truck); box(0.08, 0.7, 1.5, '#9fd8f2', 2.2, 1.95, 0, truck); for (const s of [-1, 1]) { box(0.8, 0.62, 0.06, '#9fd8f2', 1.5, 1.98, s * 0.9, truck); rbox(0.06, 0.34, 0.2, 0.02, '#24262f', 2.2, 1.95, s * 1.1, truck); ball(0.13, '#fff0b8', 2.22, 0.98, s * 0.6, truck); }
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) box(0.22, 0.34, 0.03, i % 2 ? '#e8344f' : '#ffffff', -2.2 + i * 0.24, 1.0, s * 0.885, truck);
  for (const x of [-1.7, -0.75, 1.5]) for (const z of [-0.78, 0.78]) { cyl(0.42, 0.42, 0.28, '#24262f', x, 0.42, z, truck).rotation.x = Math.PI / 2; cyl(0.19, 0.19, 0.3, '#c9ccd6', x, 0.42, z, truck).rotation.x = Math.PI / 2; }
  { const blade = group(3, 0.52, 0, truck, 0.35); for (const [y, x, turn] of [[-0.28, 0.1, 0.35], [0, 0, 0], [0.28, 0.1, -0.35]]) box(0.09, 0.34, 3, y ? '#f0f2f7' : '#e8344f', x, y, 0, blade).rotation.z = turn; box(0.8, 0.12, 0.12, '#3a3d4a', -0.45, 0, 0, blade); }
  cyl(0.13, 0.15, 0.2, '#ffb52e', 1.3, 2.53, 0, truck); bake(THREE, truck, toon, outline); quiet(truck);
  { const s = shade(truck, 0.03); s.scale.set(2.7, 1, 1.15); }
  const beacon = T.aura(1.3, 2.6, 0, 2.6, '#ff9a2e', truck), beam = T.pool(5.4, 0.08, 0, 2.6, T.glowMat('#ffe6b0'), truck);
  const M = 110, sprayAt = new THREE.BufferAttribute(new Float32Array(M * 3), 3), sprayGeo = new THREE.BufferGeometry(); sprayGeo.setAttribute('position', sprayAt);
  const spray = new THREE.Points(sprayGeo, new THREE.PointsMaterial({ map: T.halo, color: '#eef4ff', size: 13 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); spray.frustumCulled = false; spray.raycast = () => {}; truck.add(spray);
  let last = null;
  function drive(t, u, back) {
    const x = back ? 66 - u * 132 : -66 + u * 132, side = back ? 14.85 : 18.15;
    truck.userData.on = true; truck.position.set(x, Y.road + (REDUCED ? 0 : Math.abs(Math.sin(t * 13)) * 0.025), side); truck.rotation.y = back ? Math.PI : 0;
    const blade = x + (back ? -3 : 3); T.plough(back ? 0 : 1, last == null ? (REDUCED ? -95 : blade) : last, blade); last = blade;
    const turn = REDUCED ? 0.8 : Math.max(0, Math.sin(t * 5.5)); beacon.material.color.set('#ff9a2e').multiplyScalar(0.25 + 0.75 * turn); beacon.scale.setScalar(1.6 + turn * 1.8);
    beam.visible = day.dark > 0.1; beam.material.color.set('#ffe6b0').multiplyScalar(0.5 * day.dark);
    for (let i = 0; i < M; i++) { const v = (t * 1.5 + i / M * 7) % 1, w = (i * 0.618) % 1; sprayAt.setXYZ(i, 3.1 - v * 1.7 - w * 0.5, 0.2 + v * (1.5 + w) - v * v * (1.6 + w), 1.1 + w * 0.35 + v * 1.0); }  // to the side of the road
    sprayAt.needsUpdate = true;
  }

  // ---------- when ----------
  const none = () => { here.fill(false); balls.forEach((b) => { b.userData.on = false; }); };
  const grow = () => { whole.forEach((b, i) => { b.visible = made >= LIFT[i] + 1.8; }); deco.forEach((g, i) => { g.visible = made >= DECO_AT[i]; }); manShade.visible = made >= LIFT[0] + 1.8; };
  act({ needs: ['lawn'], when: light, rest: [70, 200], stay: [81, 81], in: 5, open: 0.55, still: 61, fit: (x) => Math.max(x, 81),
    run(a) {  // the old one sinks into the snow first
      const t = a.u - 5; none(); man.scale.setScalar(t < 0 ? Math.max(0.001, 1 - (t + 5) / 3) : 1); if (t < 0) return;
      made = t; grow(); snowman(t);
    }, end() { none(); made = 99; grow(); } });
  act({ needs: ['lawn'], when: light, rest: [60, 190], stay: [57, 57], fit: (x) => Math.max(x, 57), open: 0.4,
    run(a) { none(); flying.forEach((b) => { b.userData.on = false; }); fight(a.u); }, end() { none(); flying.forEach((b) => { b.userData.on = false; }); puff.visible = false; } });
  const pull = act({ needs: ['walk'], when: light, rest: [60, 200], stay: [58, 58], fit: (x) => Math.max(x, 58), open: 0.3, run(a) { sledging(a.u); }, end() { here[5] = false; } });
  watch(sledge, 1.2, () => pull.on);
  for (const lane of [0, 1]) act({ needs: [`lane${lane}`, 'plough'], rest: [90, 260], stay: [24, 32], open: lane * 0.4, still: lane ? 13 : null, begin() { last = null; },
    run(a, t) { drive(REDUCED ? 0 : t, REDUCED ? 0.47 : a.u / a.length, !lane); }, end() { truck.userData.on = false; }, });
  L.traffic({ snow: o.depth, often: 0.8 });
  const wrap = (s) => ({ warm: true, ...s });
  L.passersBy({ often: 0.9, adults: [wrap({ skin: '#f3cfae', hair: '#6b4024', shirt: '#7a3f3f', shorts: '#3a4a68', trim: '#e9d8bd', wool: '#3f6f5a', scarf: '#e0a02e' }), wrap({ skin: '#5f3d2a', hair: '#1f1a17', shirt: '#c8a06a', shorts: '#3a3d4a', trim: '#7a3f3f', tails: true, scarf: '#d8343f' }), wrap({ skin: '#f6d9c4', hair: '#c9ccd6', shirt: '#4f5f7a', shorts: '#2c3140', trim: '#c9ccd6', wool: '#8a94a8', scarf: '#c9ccd6' })],
    kids: [wrap({ skin: '#e0ac82', hair: '#3b2a20', shirt: '#7be04a', shorts: '#2f6fd6', trim: '#ff5fb0', wool: '#ff5fb0', scarf: '#ffe04a' }), wrap({ skin: '#8a5a3c', hair: '#1f1a17', shirt: '#b04fe0', shorts: '#24262f', trim: '#ffe04a', wool: '#7be0ff', scarf: '#ff8a1f' })] });
}
