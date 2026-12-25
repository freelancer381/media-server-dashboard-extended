// The office's summer edition: summer holidays like in the 90s. A street in front of the office with kids on a
// BMX, a skateboard and inline skates, hopscotch, skipping rope, an open hydrant, a boombox and an ice cream truck;
// houses and gardens behind it; shades and sun hats for everyone.
// Loaded by office.html only while the edition is on (Settings → Look, or ?summer to preview it).
import { scenery, pageCss, bake, plainer, dice, ROOM_X, ROOM_Z, GROUND } from './scenery.js';

// The street runs along the front of the room.
const WALK = [11.2, 13.1], ROAD = [13.2, 19.8], FAR = [19.9, 21.5];
const HOUSES = [[-24, -13, 1.35, '#f3d9a4', '#b5563f'], [-22.5, 3, 1.57, '#a9d0e6', '#5d6480'], [-13, -21, 0.25, '#f0b8a0', '#7a4a3c'], [1.5, -22.5, 0, '#cfe3b4', '#8a5a44'], [15.5, -21, -0.15, '#f6e7c8', '#4f6f8f'], [27, -12, -0.9, '#e6c4dc', '#a34f4a']];

export function start(o) {
  const { ball, capsule, torus } = plainer(o);
  const { THREE, scene, sky, cornerPlant, add, mat, cached, rbox, box, cyl, group, canvasTexture, outline, toonSteps, REDUCED } = o;
  const rnd = dice(1994);

  function leafyTree(merged, seed, top, low) {
    const r = dice(seed), a = new THREE.Color(top), b = new THREE.Color(low), bark = new THREE.Color('#6e4c3a');
    const parts = [{ geo: new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6).translate(0, 0.22, 0), color: () => bark }];
    for (let i = 0; i < 7; i++) {
      const g = i / 6 * Math.PI * 2, s = i ? 0.17 + r() * 0.06 : 0.26;
      parts.push({ geo: new THREE.IcosahedronGeometry(s, 1).translate(i ? Math.cos(g) * 0.18 : 0, i ? 0.52 + r() * 0.18 : 0.76, i ? Math.sin(g) * 0.18 : 0), color: (ny, y) => b.clone().lerp(a, Math.min(1, Math.max(0, (y - 0.4) / 0.5))) });
    }
    return merged(parts);
  }
  const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const { ticks, props, height, leaves } = scenery(o, rnd, {
    name: '☀️ Summer Edition',
    css: pageCss('linear-gradient(#3fa4e8 0%, #8fd0f5 55%, #ffe9b8 100%)', '18, 42, 62', '#fff0b8', '255, 214, 90'),
    trees: (merged) => [leafyTree(merged, 2, '#7cc35a', '#3f8a48'), leafyTree(merged, 6, '#94cf5e', '#4f9a4a'), leafyTree(merged, 9, '#63b05a', '#35784a')], kinds: 3,
    haze: '#a8d6e0', ground: { near: '#8ccb62', far: '#62ac78', shade: '#569a4e', warm: '#ffefae' },
    lights: ['#ff6b5a', '#ffd84a', '#5fd38a', '#5cb6ff'],
    clear: (x, z) => (z > ROOM_Z && z < 33) || HOUSES.some(([hx, hz]) => Math.hypot(x - hx, z - hz) < 6.4),
    level: (x, z) => Math.max(ease(ROOM_Z + 0.5, WALK[0] - 0.4, z) * (1 - ease(FAR[1] + 0.6, FAR[1] + 5, z)), ...HOUSES.map(([hx, hz]) => 1 - ease(4.6, 8, Math.hypot(x - hx, z - hz)))),
  });
  const quiet = (obj) => obj.traverse((m) => { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; });
  const toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toonSteps });
  const paint = (tex, extra) => new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, ...extra });

  const dot = new THREE.Shape(); for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2, r = 0.06 + 0.035 * Math.abs(Math.sin(a * 2.5)); dot[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  leaves(new THREE.ShapeGeometry(dot, 1).rotateX(-Math.PI / 2), ['#ffffff', '#ffe04a', '#ffffff'], 420, 0.85);

  // ---------- the street ----------
  const Y = { walk: GROUND + 0.16, road: GROUND + 0.04 };
  {
    const strip = (z0, z1, y, material, len = 190) => { const m = add(new THREE.PlaneGeometry(len, z1 - z0).rotateX(-Math.PI / 2), material, 0, y, (z0 + z1) / 2, scene, false); m.raycast = () => {}; return m; };
    const tiled = (w, h, repeat, draw) => { const t = canvasTexture(w, h, draw); t.wrapS = THREE.RepeatWrapping; t.repeat.x = repeat; return t; };
    const specks = (g, w, h, n, colors) => { const r = dice(5); for (let i = 0; i < n; i++) { g.fillStyle = colors[i % colors.length]; g.fillRect(r() * w, r() * h, 1.5, 1.5); } };
    const slabs = tiled(256, 256, 190 / 1.9, (g, w, h) => { g.fillStyle = '#d6cfc2'; g.fillRect(0, 0, w, h); specks(g, w, h, 500, ['#c9c1b3', '#e2dccf']); g.strokeStyle = '#b3aa9b'; g.lineWidth = 5; g.strokeRect(0, 0, w, h); });
    const asphalt = tiled(512, 512, 190 / (ROAD[1] - ROAD[0]), (g, w, h) => {
      g.fillStyle = '#62646f'; g.fillRect(0, 0, w, h); specks(g, w, h, 2600, ['#6d6f7a', '#575963', '#747682']);
      g.fillStyle = '#f2d66a'; g.fillRect(w * 0.12, h / 2 - 5, w * 0.38, 10);
      g.fillStyle = 'rgba(240,240,240,.75)'; g.fillRect(0, 14, w, 6); g.fillRect(0, h - 20, w, 6);
    });
    strip(WALK[0], WALK[1], Y.walk, paint(slabs)); strip(FAR[0], FAR[1], Y.walk, paint(slabs)); strip(ROAD[0] - 0.05, ROAD[1] + 0.05, Y.road, paint(asphalt));
    const curb = new THREE.MeshBasicMaterial({ color: '#b9b2a6', toneMapped: false });
    for (const z of [WALK[1] + 0.03, FAR[0] - 0.03]) { const c = add(new THREE.BoxGeometry(190, 0.2, 0.16), curb, 0, Y.walk - 0.08, z, scene, false); c.raycast = () => {}; }
    for (const z of [WALK[0], FAR[1]]) { const c = add(new THREE.BoxGeometry(190, 0.3, 0.06), curb, 0, Y.walk - 0.14, z, scene, false); c.raycast = () => {}; }
    // chalk on the road, and a manhole
    const chalk = canvasTexture(1024, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineWidth = 7;
      g.strokeStyle = 'rgba(255,240,140,.85)'; g.beginPath(); g.arc(120, 120, 46, 0, 7); g.stroke(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; g.beginPath(); g.moveTo(120 + Math.cos(a) * 62, 120 + Math.sin(a) * 62); g.lineTo(120 + Math.cos(a) * 88, 120 + Math.sin(a) * 88); g.stroke(); }
      ['rgba(255,140,170,.85)', 'rgba(255,220,120,.85)', 'rgba(140,220,170,.85)', 'rgba(130,190,255,.85)'].forEach((c, i) => { g.strokeStyle = c; g.beginPath(); g.arc(400, 210, 150 - i * 20, Math.PI, 0); g.stroke(); });
      g.font = '700 92px "Comic Sans MS", "Chalkboard SE", cursive'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText("SUMMER", 600, 128); g.fillStyle = 'rgba(255,170,210,.85)'; g.fillText("'94 ♥", 680, 226);
    });
    const art = add(new THREE.PlaneGeometry(6, 1.5).rotateX(-Math.PI / 2), paint(chalk, { transparent: true, depthWrite: false }), 11, Y.road + 0.015, 17, scene, false); art.raycast = () => {}; art.renderOrder = 1;
    const lid = cyl(0.42, 0.42, 0.02, '#4a4c56', -4.6, Y.road + 0.01, 18.1); lid.castShadow = false; torus(0.42, 0.03, Math.PI * 2, '#8a8c96', -4.6, Y.road + 0.02, 18.1).rotation.x = Math.PI / 2;
  }

  // ---------- houses with gardens behind the room ----------
  HOUSES.forEach(([x, z, turn, wall, roof], i) => {
    const h = group(x, height(x, z), z, scene, turn);
    box(6, 3.2, 4.4, wall, 0, 1.6, 0, h); box(6.2, 0.3, 4.6, '#b9b2a6', 0, 0.1, 0, h);
    const gable = add(cached('gable', () => { const s = new THREE.Shape(); s.moveTo(-2.2, 0); s.lineTo(2.2, 0); s.lineTo(0, 1.9); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 5.9, bevelEnabled: false }).rotateY(Math.PI / 2).translate(-2.95, 0, 0); }), wall, 0, 3.2, 0, h);
    gable.castShadow = false;
    for (const s of [-1, 1]) { const r = box(6.7, 0.2, 3.15, roof, 0, 4.1, s * 1.18, h); r.rotation.x = s * Math.atan2(1.9, 2.2); }
    box(0.6, 1.3, 0.6, '#9a5a48', 1.8, 5, -0.5, h);
    box(1, 1.9, 0.1, ['#c8473c', '#3f7f5a', '#3f6fa8'][i % 3], 0, 1.1, 2.22, h); box(1.2, 2.1, 0.06, '#ffffff', 0, 1.15, 2.2, h); ball(0.06, '#f0c24b', 0.35, 1.05, 2.3, h);
    for (const wx of [-1.9, 1.9]) { box(1.3, 1.2, 0.06, '#ffffff', wx, 1.85, 2.2, h); box(1.1, 1, 0.1, '#7fbfe6', wx, 1.85, 2.21, h); box(0.05, 1, 0.12, '#ffffff', wx, 1.85, 2.22, h); box(1.1, 0.05, 0.12, '#ffffff', wx, 1.85, 2.22, h); box(1.3, 0.2, 0.3, '#8a5a3c', wx, 1.18, 2.34, h); for (let k = 0; k < 5; k++) ball(0.11, ['#ff6f91', '#ffd84a', '#ffffff'][(k + i) % 3], wx - 0.5 + k * 0.25, 1.33, 2.36, h); }
    for (const [bx, bz] of [[-2.6, 2.7], [2.7, 2.8], [3.5, 0.6]]) ball(0.55, '#4f9a4a', bx, 0.35, bz, h).scale.set(1, 0.85, 1);
    bake(THREE, h, toon); quiet(h);
  });

  // ---------- kids ----------
  const shadowMat = new THREE.MeshBasicMaterial({ color: '#1c2030', transparent: true, opacity: 0.26, depthWrite: false, toneMapped: false });
  const shade = (parent, y, r = 0.36, k = 1) => { const m = add(cached('blob', () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), shadowMat, 0, y, 0, parent, false); m.scale.set(r * k, 1, r); m.raycast = () => {}; return m; };
  /** The same build as the staff, smaller and in shorts. Each limb is one mesh; joints: hip, knee, shoulder, elbow. */
  function kid(s) {
    const root = group(0, 0, 0), joint = (x, y, z, parent) => { const g = group(x, y, z, parent); g.userData.joint = true; return g; };
    root.scale.setScalar(0.8);
    const body = joint(0, 0, 0, root), k = { root, body };
    for (const [side, x] of [['L', -0.12], ['R', 0.12]]) {
      const hip = joint(x, 0.62, 0, body), knee = joint(0, -0.3, 0, hip);
      capsule(0.115, 0.34, s.shorts, 0, -0.12, 0, hip); ball(0.085, s.skin, 0, -0.27, 0, hip);
      capsule(0.075, 0.28, s.skin, 0, -0.1, 0, knee); cyl(0.08, 0.08, 0.1, '#ffffff', 0, -0.2, 0, knee, 14); if (s.pads) ball(0.09, '#2c3140', 0, 0.01, 0.06, knee);
      rbox(0.17, 0.12, 0.29, 0.05, s.shoes || '#f4f4f4', 0, -0.27, 0.05, knee); rbox(0.175, 0.035, 0.3, 0.015, s.trim, 0, -0.32, 0.05, knee);
      if (s.skates) for (const z of [-0.07, 0.03, 0.13]) { const w = cyl(0.045, 0.045, 0.04, '#ffe04a', 0, -0.36, z, knee, 10); w.rotation.z = Math.PI / 2; }
      k['hip' + side] = hip; k['knee' + side] = knee;
    }
    capsule(0.21, 0.56, s.shirt, 0, 0.87, 0, body).scale.set(1, 1, 0.76); cyl(0.215, 0.215, 0.09, s.trim, 0, 0.93, 0, body, 28).scale.z = 0.77; ball(0.2, s.shorts, 0, 0.66, 0, body).scale.set(1.05, 0.6, 0.8);
    cyl(0.07, 0.075, 0.1, s.skin, 0, 1.16, 0, body);
    for (const [side, x] of [['L', -0.25], ['R', 0.25]]) {
      const shoulder = joint(x, 1.05, 0, body), elbow = joint(0, -0.23, 0, shoulder);
      capsule(0.09, 0.24, s.shirt, 0, -0.07, 0, shoulder); capsule(0.06, 0.22, s.skin, 0, -0.16, 0, shoulder);
      capsule(0.058, 0.22, s.skin, 0, -0.09, 0, elbow); ball(0.07, s.skin, 0, -0.22, 0, elbow);
      k['shoulder' + side] = shoulder; k['elbow' + side] = elbow;
    }
    const head = joint(0, 1.41, 0, body); k.head = head;
    ball(0.28, s.skin, 0, 0, 0, head).scale.set(1, 0.96, 0.95);
    for (const x of [-1, 1]) { ball(0.06, s.skin, x * 0.27, -0.01, 0, head); ball(0.056, '#ffffff', x * 0.1, 0.02, 0.232, head).scale.set(0.85, 1.1, 0.5); ball(0.036, '#33241c', x * 0.1, 0.015, 0.254, head).scale.set(1, 1.15, 0.5); ball(0.012, '#ffffff', x * 0.1 + 0.014, 0.035, 0.272, head); ball(0.05, '#f2958b', x * 0.17, -0.07, 0.2, head).scale.set(1, 0.6, 0.35); }
    const smile = torus(0.065, 0.014, Math.PI, '#7a2e2e', 0, -0.09, 0.25, head); smile.rotation.z = Math.PI; ball(0.036, s.skin, 0, -0.03, 0.27, head);
    const hair = ball(0.29, s.hair, 0, 0.07, -0.04, head); hair.scale.set(1.02, 0.85, 1.03);
    if (s.cap) {  // backwards, of course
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
  const watch = (obj, h = 1.5) => { props.push({ obj, h }); return obj; };
  /** Round a long, narrow loop on the road: where, which way, and how far into the turn. */
  const loop = (a, cx, cz, ax, az) => ({ x: cx + Math.sin(a) * ax, z: cz + Math.cos(a) * az, turn: Math.atan2(Math.cos(a) * ax, -Math.sin(a) * az), straight: Math.cos(a) });

  // the BMX, and a ramp to jump
  {
    const RAMP = { x: 5, z: 15.6, w: 2, h: 0.62 };
    const ramp = group(RAMP.x, Y.road, RAMP.z);
    const board = box(Math.hypot(RAMP.w, RAMP.h), 0.06, 1.3, '#d9a866', -RAMP.w / 2, RAMP.h / 2, 0, ramp); board.rotation.z = Math.atan2(RAMP.h, RAMP.w);
    for (const z of [-0.5, 0.5]) box(0.1, RAMP.h, 0.1, '#a87440', -0.08, RAMP.h / 2, z, ramp); for (let i = 0; i < 3; i++) box(0.42, 0.19, 0.24, '#b5563f', -0.35, 0.1 + i * 0.2, i % 2 ? 0.12 : -0.12, ramp);
    bake(THREE, ramp, toon, outline); quiet(ramp); watch(ramp, 0.8);
    const all = watch(group(0, 0, 0), 1.9), bike = group(0, 0, 0, all), wheels = [];
    for (const z of [-0.5, 0.5]) { const w = group(0, 0.3, z, bike); w.userData.joint = true; torus(0.26, 0.045, Math.PI * 2, '#24262f', 0, 0, 0, w).rotation.y = Math.PI / 2; for (let i = 0; i < 3; i++) box(0.02, 0.48, 0.03, '#e8eaf2', 0, 0, 0, w).rotation.x = i * Math.PI / 3; bake(THREE, w, toon, outline); wheels.push(w); }
    const tube = (a, b, r, c) => { const p = new THREE.Vector3(...a), q = new THREE.Vector3(...b), m = cyl(r, r, 1, c, 0, 0, 0, bike, 8); m.scale.y = p.distanceTo(q); m.position.copy(p).lerp(q, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.sub(p).normalize()); };
    const C = '#ff3f8f';
    tube([0, 0.3, -0.5], [0, 0.33, -0.04], 0.03, C); tube([0, 0.33, -0.04], [0, 0.62, -0.2], 0.035, C); tube([0, 0.62, -0.2], [0, 0.3, -0.5], 0.025, C); tube([0, 0.33, -0.04], [0, 0.66, 0.36], 0.035, C); tube([0, 0.6, -0.18], [0, 0.7, 0.35], 0.03, C);
    for (const x of [-0.07, 0.07]) tube([x, 0.3, 0.5], [x * 0.6, 0.74, 0.34], 0.024, '#e8eaf2'); tube([0, 0.7, 0.35], [0, 0.98, 0.28], 0.026, '#e8eaf2'); tube([-0.27, 1, 0.24], [0.27, 1, 0.24], 0.024, '#e8eaf2');
    for (const x of [-0.25, 0.25]) tube([x, 1, 0.24], [x * 1.25, 1, 0.22], 0.036, '#ffe04a'); rbox(0.13, 0.05, 0.24, 0.02, '#24262f', 0, 0.67, -0.22, bike); rbox(0.3, 0.17, 0.02, 0.01, '#ffe04a', 0, 0.87, 0.35, bike); tube([-0.19, 0.33, -0.04], [0.19, 0.33, -0.04], 0.03, '#24262f');
    bake(THREE, bike, toon, outline); quiet(bike);
    const k = kid({ skin: SKIN[0], hair: '#6b4024', shirt: '#22c3b8', trim: '#ffe04a', shorts: '#5b3fc4', helmet: '#ff5a3c', shoes: '#f4f4f4' });
    all.add(k.root); k.root.position.set(0, 0.17, -0.2); k.shadow.visible = false; const under = shade(all, 0.02, 0.3, 1); under.scale.set(0.2, 1, 0.7);
    ticks.push((t, dt) => {
      const a = REDUCED ? 0.1 : t * 0.5, p = loop(a, RAMP.x, 14.9, 7.6, 0.7), speed = REDUCED ? 0 : 3.8 * Math.max(0.25, Math.abs(p.straight));
      let y = 0, tip = 0;
      if (p.straight > 0) {  // on the near side of the loop: up the ramp, and a jump
        const d = p.x - RAMP.x + 0.1, AIR = 3.1;
        if (d > -RAMP.w && d <= 0) { y = (d + RAMP.w) / RAMP.w * RAMP.h; tip = Math.atan2(RAMP.h, RAMP.w); }
        else if (d > 0 && d < AIR) { const u = d / AIR; y = RAMP.h * (1 - u) + 4 * 0.95 * u * (1 - u); tip = 0.42 - u * 0.75; }
      }
      all.position.set(p.x, Y.road, p.z + (p.straight > 0 ? (RAMP.z - p.z) * Math.min(1, p.straight * 1.4) : 0)); all.rotation.y = p.turn;
      bike.position.y = y; k.root.position.y = 0.17 + y; bike.rotation.x = -tip; k.root.rotation.x = -tip; under.position.y = 0.02; under.visible = y < 0.3 || p.x > RAMP.x;
      for (const w of wheels) w.rotation.x += speed * dt / 0.3;
      const air = y > 0.05, c = air ? 0.6 : (REDUCED ? 0 : t * 7);
      pose(k, { hip: [0.75 + Math.sin(c) * 0.42, 0.75 - Math.sin(c) * 0.42], knee: [0.95 + Math.sin(c) * 0.35, 0.95 - Math.sin(c) * 0.35], arm: [1.15, 1.15], out: [0.12, 0.12], elbow: [0.25, 0.25] });
      k.body.position.y = 0.06; k.body.rotation.x = 0.16;
    });
  }

  // a skateboarder who ollies and kickflips
  {
    const all = watch(group(0, 0, 0), 1.7), board = group(0, 0, 0, all);
    rbox(0.24, 0.035, 0.62, 0.015, '#8f5bff', 0, 0.12, 0, board); for (const s of [-1, 1]) { const n = rbox(0.24, 0.035, 0.18, 0.015, '#8f5bff', 0, 0.15, s * 0.36, board); n.rotation.x = -s * 0.4; for (const x of [-0.1, 0.1]) { const w = cyl(0.045, 0.045, 0.05, '#ffe04a', x, 0.05, s * 0.22, board, 12); w.rotation.z = Math.PI / 2; } }
    rbox(0.2, 0.01, 0.5, 0.004, '#33343f', 0, 0.142, 0, board); bake(THREE, board, toon, outline); quiet(board);
    const k = kid({ skin: SKIN[1], hair: '#1f1a17', shirt: '#ff8a1f', trim: '#ffffff', shorts: '#2f6fd6', cap: '#e8344f', shoes: '#2c3140', pads: true });
    all.add(k.root); k.root.rotation.y = -Math.PI / 2; k.shadow.visible = false; const under = shade(all, 0.02); under.scale.set(0.26, 1, 0.46);
    ticks.push((t) => {
      const p = loop(REDUCED ? 5.9 : t * 0.36 + 2, 4, 18.3, 10, 0.55); all.position.set(p.x, Y.road, p.z); all.rotation.y = p.turn;
      const beat = REDUCED ? 0.3 : (t % 4.4) / 4.4, u = Math.min(1, Math.max(0, (beat - 0.2) / 0.17)), air = u > 0 && u < 1 && Math.abs(p.straight) > 0.35, up = air ? Math.sin(u * Math.PI) * 0.85 : 0, flip = Math.floor(t / 4.4) % 2;
      const crouch = beat > 0.13 && beat < 0.2 ? 1 : beat > 0.37 && beat < 0.45 ? 0.8 : air ? 0.9 * Math.sin(u * Math.PI) : 0.25;
      board.position.y = up; board.rotation.set(air && !flip ? Math.sin(u * Math.PI * 2) * -0.5 : 0, 0, air && flip ? u * Math.PI * 2 : 0);
      k.root.position.y = 0.14 + up * 1.12 - (air ? 0 : crouch * 0.08);
      pose(k, { hip: [crouch * 0.75, crouch * 0.75], knee: [crouch * 1.25, crouch * 1.25], open: 0.3, out: [0.75 + up * 0.6, 0.75 + up * 0.6], elbow: [0.35, 0.35] });
      k.body.position.y = -crouch * 0.1; k.body.rotation.x = crouch * 0.2; k.head.rotation.y = 0.9;
    });
  }

  // inline skates, on the same loop, at the other end
  {
    const k = kid({ skin: SKIN[3], hair: '#e0b04a', shirt: '#ff5fb0', trim: '#7be0ff', shorts: '#7be04a', tails: true, shoes: '#7a4fd6', skates: true, pads: true });
    watch(k.root);
    ticks.push((t) => {
      const p = loop(REDUCED ? 0.9 : t * 0.36 + 2 + Math.PI, 4, 18.3, 10, 0.55), s = REDUCED ? 0.6 : Math.sin(t * 3.4);
      k.root.position.set(p.x, Y.road + 0.07, p.z); k.root.rotation.set(0, p.turn + s * 0.14, 0);
      pose(k, { hip: [0.35 + s * 0.45, 0.35 - s * 0.45], knee: [0.45 - s * 0.25, 0.45 + s * 0.25], open: 0.12, arm: [-s * 0.9, s * 0.9], out: [0.35, 0.35], elbow: [0.7, 0.7] }); k.body.rotation.x = 0.22;
    });
  }

  // hopscotch on the pavement
  {
    const FIELDS = [[0, 0], [1, 0], [2, -1], [2, 1], [3, 0], [4, -1], [4, 1], [5, 0]], S = 0.58, X0 = -0.6, Z0 = 12.15;
    const tex = canvasTexture(768, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.lineWidth = 7; g.font = '700 62px "Comic Sans MS", "Chalkboard SE", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; FIELDS.forEach(([c, s], i) => { g.strokeStyle = g.fillStyle = ['#ff7fae', '#4f9fe8', '#e8a72e', '#5fb85a'][i % 4]; const y = h / 2 + s * 60; g.strokeRect(c * 124 + 8, y - 56, 116, 112); g.fillText(i + 1, c * 124 + 66, y + 4); }); });
    const m = add(new THREE.PlaneGeometry(S * 6.2, S * 2.07).rotateX(-Math.PI / 2), paint(tex, { transparent: true, depthWrite: false }), X0 + S * 2.6, Y.walk + 0.012, Z0, scene, false); m.raycast = () => {}; m.renderOrder = 1;
    const k = kid({ skin: SKIN[4], hair: '#1f1a17', shirt: '#ffe04a', trim: '#ff5a3c', shorts: '#3f7fd6', tails: true, shoes: '#ff5fb0' });
    watch(k.root, 1.3);
    ticks.push((t) => {
      const n = REDUCED ? 2.5 : (t * 1.7) % 16, i = Math.floor(n), u = n - i, there = i < 7, at = (j) => (j < 0 ? -1 : j > 6 ? 6 : j) - 0.5 + 0.03;
      const a = there ? i - 1 : 14 - i, b = there ? i : 13 - i, rest = i === 7 || i === 15, x0 = at(rest ? (i === 7 ? 6 : -1) : a), x1 = at(rest ? (i === 7 ? 6 : -1) : b), go = Math.min(1, u / 0.62);
      const hop = rest ? 0 : Math.sin(go * Math.PI) * 0.42, both = [2, 4].includes(b), one = !rest && !both;
      k.root.position.set(X0 + (x0 + (x1 - x0) * go) * S + S * 0.5, Y.walk + 0.01 + hop, Z0); const face = there ? Math.PI / 2 : -Math.PI / 2; k.root.rotation.y = rest ? face + (REDUCED ? 0 : u * Math.PI) : face;
      pose(k, { hip: [0.1, one ? 0.35 : 0.1], knee: [hop * 0.5, one ? 1.5 : hop * 0.5], out: [0.5 + hop * 1.6, 0.5 + hop * 1.6], elbow: [0.3, 0.3] });
      k.shadow.position.y = 0.015 - hop / 0.8;
    });
  }

  // skipping rope: two turn it, one jumps
  {
    const X = 11.6, Z = 12.15, R = 1.35, looks = [{ skin: SKIN[2], hair: '#5a3a22', shirt: '#7be04a', trim: '#5b3fc4', shorts: '#e8344f', bowl: true }, { skin: SKIN[5], hair: '#2b1d16', shirt: '#5cb6ff', trim: '#ffe04a', shorts: '#ff8a1f', cap: '#2fae6a' }, { skin: SKIN[0], hair: '#b5502c', shirt: '#b04fe0', trim: '#ffffff', shorts: '#22c3b8', tails: true }];
    const [a, b, j] = looks.map(kid);
    a.root.position.set(X - R, Y.walk, Z); a.root.rotation.y = Math.PI / 2; b.root.position.set(X + R, Y.walk, Z); b.root.rotation.y = -Math.PI / 2; j.root.position.set(X, Y.walk, Z);
    for (const k of [a, b, j]) watch(k.root, 1.3);
    const N = 22, geo = new THREE.BufferGeometry(), rope = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ff3f8f', toneMapped: false })); const pts = new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3); geo.setAttribute('position', pts); rope.frustumCulled = false; rope.raycast = () => {};
    const ropeAt = watch(group(X, 0, Z), 1.3); ropeAt.add(rope);
    ticks.push((t) => {
      const w = REDUCED ? 1 : t * 5.2, c = Math.cos(w), s = Math.sin(w);
      for (let i = 0; i <= N; i++) { const u = i / N, belly = Math.sin(u * Math.PI) ** 0.8; pts.setXYZ(i, (u - 0.5) * 2 * (R - 0.3), Y.walk + 0.74 - c * belly * 0.72, s * belly * 0.72); }
      pts.needsUpdate = true;
      for (const k of [a, b]) pose(k, { arm: [0.1, 1.05 - c * 0.28], out: [0.15, 0.1 + s * 0.2], elbow: [0.1, 0.55] });
      const jump = Math.max(0, Math.cos(w)) * 0.32; j.root.position.y = Y.walk + jump; j.shadow.position.y = 0.015 - jump / 0.8;
      pose(j, { hip: [0.2 + jump, 0.2 + jump], knee: [0.4 + jump * 1.5, 0.4 + jump * 1.5], out: [0.5, 0.5], elbow: [0.6, 0.6] });
    });
  }

  // on the kerb with a handheld console, a boombox beside
  {
    const k = kid({ skin: SKIN[2], hair: '#3b2a20', shirt: '#e8344f', trim: '#24262f', shorts: '#8a93a8', cap: '#24262f', shoes: '#f4f4f4' });
    k.root.position.set(7.3, Y.walk - 0.47, 13.06); watch(k.root, 1.1); k.shadow.visible = false;
    const toy = group(0, 0, 0, k.root); rbox(0.17, 0.27, 0.05, 0.02, '#c9c7bf', 0, 0, 0, toy); box(0.12, 0.09, 0.01, '#8fa83a', 0, 0.06, 0.028, toy); for (const x of [0.03, 0.06]) ball(0.014, '#b0305a', x, -0.05, 0.028, toy); bake(THREE, toy, toon, outline); quiet(toy); toy.position.set(0, 1.0, 0.42); toy.rotation.x = -0.9 + Math.PI;
    ticks.push((t) => { pose(k, { hip: [1.45, 1.45], knee: [1.3, 1.3], arm: [0.75, 0.75], out: [-0.22, -0.22], elbow: [0.95, 0.95], open: 0.1 }); k.head.rotation.x = 0.38 + (REDUCED ? 0 : Math.sin(t * 5) * 0.04); });
    const b = group(8.65, Y.walk, 12.75, scene, 0.15);
    rbox(1.05, 0.52, 0.27, 0.06, '#3a3d4a', 0, 0.28, 0, b); rbox(0.99, 0.13, 0.02, 0.01, '#c9ccd6', 0, 0.46, 0.135, b); box(0.3, 0.17, 0.02, '#8a8fa3', 0, 0.23, 0.14, b); for (let i = 0; i < 5; i++) box(0.05, 0.05, 0.03, ['#ff5a3c', '#ffe04a', '#5fd38a'][i % 3], -0.14 + i * 0.07, 0.46, 0.15, b); torus(0.42, 0.025, Math.PI, '#c9ccd6', 0, 0.5, 0, b).scale.y = 0.5; cyl(0.01, 0.01, 0.6, '#c9ccd6', 0.42, 0.82, -0.05, b, 5).rotation.z = -0.35;
    bake(THREE, b, toon, outline); const cones = [-0.34, 0.34].map((x) => { const c = group(x, 0.23, 0.14, b); cyl(0.17, 0.17, 0.03, '#c9ccd6', 0, 0, 0, c).rotation.x = Math.PI / 2; cyl(0.13, 0.13, 0.05, '#24262f', 0, 0, 0, c).rotation.x = Math.PI / 2; ball(0.05, '#ffe04a', 0, 0, 0.02, c); bake(THREE, c, toon); return c; });
    quiet(b); watch(b, 0.7);
    const notes = ['♪', '♫', '♪'].map((ch, i) => { const tex = canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.font = '700 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ['#ff3f8f', '#5b3fc4', '#ff8a1f'][i]; g.fillText(ch, 32, 34); }); const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); n.raycast = () => {}; b.add(n); return n; });
    ticks.push((t) => {
      const bump = REDUCED ? 0 : Math.max(0, Math.sin(t * 9)) * 0.12; for (const c of cones) c.scale.setScalar(1 + bump); b.scale.y = 1 + bump * 0.18;
      notes.forEach((n, i) => { const u = REDUCED ? 0.3 + i * 0.2 : (t * 0.45 + i / 3) % 1; n.position.set((i - 1) * 0.35 + Math.sin(u * 7 + i) * 0.13, 0.7 + u * 1.1, 0.2); n.scale.setScalar(0.42); n.material.opacity = Math.min(1, (1 - u) * 2.2); });
    });
  }

  // an open hydrant, and somebody who enjoys it
  {
    const X = -4.4, Z = 12.7, h = watch(group(X, Y.walk, Z), 1), red = '#e8402f';
    cyl(0.22, 0.24, 0.08, red, 0, 0.04, 0, h); cyl(0.16, 0.17, 0.5, red, 0, 0.3, 0, h); ball(0.18, red, 0, 0.56, 0, h); cyl(0.045, 0.045, 0.1, '#ffe04a', 0, 0.76, 0, h, 6); for (const s of [-1, 1]) { const n = cyl(0.07, 0.07, 0.14, '#ffe04a', s * 0.2, 0.4, 0, h, 10); n.rotation.z = Math.PI / 2; } cyl(0.09, 0.09, 0.16, '#ffe04a', 0, 0.4, 0.2, h, 12).rotation.x = Math.PI / 2;
    bake(THREE, h, toon, outline); quiet(h);
    const N = 130, p = new Float32Array(N * 3), attr = new THREE.BufferAttribute(p, 3), geo = new THREE.BufferGeometry(), seeds = Array.from({ length: N }, () => [rnd(), rnd() - 0.5, rnd()]); geo.setAttribute('position', attr);
    const water = new THREE.Points(geo, new THREE.PointsMaterial({ map: canvasTexture(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, 32, 32); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }), color: '#d6f0ff', size: 4.5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); water.frustumCulled = false; water.raycast = () => {}; h.add(water);
    const pool = add(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a9d8f2', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), 0.1, Y.road - Y.walk + 0.02, 2.5, h, false); pool.scale.set(1.25, 1, 0.9); pool.raycast = () => {};
    const k = kid({ skin: SKIN[5], hair: '#3b2a20', shirt: '#ffffff', trim: '#22c3b8', shorts: '#ff5fb0', bowl: true, shoes: '#22c3b8' }); k.root.position.set(X + 0.15, Y.road, Z + 2.35); k.root.rotation.y = Math.PI; watch(k.root, 1.4);
    ticks.push((t) => {
      seeds.forEach(([a, side, v], i) => { const u = REDUCED ? a : (a + t * 1.15) % 1, reach = 2.5 + v * 0.7; p[i * 3] = side * (0.08 + u * 0.95); p[i * 3 + 1] = 0.4 + u * (1.9 + v * 0.5) - u * u * (2.42 + v * 0.5); p[i * 3 + 2] = 0.28 + u * reach; }); attr.needsUpdate = true;
      const j = REDUCED ? 0.1 : Math.abs(Math.sin(t * 5)) * 0.24, s = REDUCED ? 0 : Math.sin(t * 5); k.root.position.y = Y.road + j; k.shadow.position.y = 0.02 - j / 0.8; k.root.rotation.y = Math.PI + (REDUCED ? 0 : Math.sin(t * 0.8) * 0.7);
      pose(k, { hip: [Math.max(0, s) * 0.7, Math.max(0, -s) * 0.7], knee: [Math.max(0, s) * 1.1, Math.max(0, -s) * 1.1], out: [2.3 + s * 0.3, 2.3 - s * 0.3], elbow: [0.2, 0.2] });
    });
  }

  // the ice cream truck
  {
    const c = watch(group(19.6, Y.road, 14.7), 3), W = '#fff7ea', P = '#ff9ac2';
    rbox(3.4, 1.9, 1.7, 0.16, W, -0.3, 1.45, 0, c); rbox(1.1, 1.15, 1.62, 0.16, P, 1.75, 1.02, 0, c); rbox(4.5, 0.42, 1.74, 0.08, P, 0.1, 0.55, 0, c); box(0.1, 0.62, 1.3, '#9fd8f2', 1.88, 1.42, 0, c).rotation.z = 0.25;
    box(1.7, 0.85, 0.06, '#6d4a52', -0.5, 1.62, 0.84, c); box(1.9, 0.08, 0.36, '#d9dbe4', -0.5, 1.16, 1, c); for (let i = 0; i < 8; i++) { const a = box(0.25, 0.05, 0.62, i % 2 ? '#ffffff' : '#ff5f8f', -1.37 + i * 0.25, 2.2, 1.1, c); a.rotation.x = 0.4; }
    for (const [x, col] of [[-1.05, '#ff9ac2'], [-0.6, '#fff0b8'], [-0.15, '#a5e8b0']]) { const cone = add(cached('waffle', () => new THREE.ConeGeometry(0.09, 0.24, 12).rotateX(Math.PI)), '#e0a55a', x, 1.4, 0.9, c); cone.castShadow = false; ball(0.1, col, x, 1.55, 0.9, c); }
    // a big cone on the roof
    add(cached('waffleBig', () => new THREE.ConeGeometry(0.4, 1, 18).rotateX(Math.PI)), '#e0a55a', -1.1, 2.85, 0, c); ball(0.44, P, -1.1, 3.45, 0, c); ball(0.34, W, -1.1, 3.85, 0, c); ball(0.09, '#e8344f', -1.1, 4.2, 0, c);
    for (const x of [-1.4, 1.45]) for (const z of [-0.8, 0.8]) { cyl(0.36, 0.36, 0.24, '#24262f', x, 0.36, z, c).rotation.x = Math.PI / 2; cyl(0.17, 0.17, 0.26, '#e8eaf2', x, 0.36, z, c).rotation.x = Math.PI / 2; } ball(0.13, '#ffe9a0', 2.27, 0.78, 0.52, c); ball(0.13, '#ffe9a0', 2.27, 0.78, -0.52, c);
    bake(THREE, c, toon, outline); quiet(c);
    const label = canvasTexture(512, 96, (g, w, h) => { g.clearRect(0, 0, w, h); g.font = '800 70px "Comic Sans MS", "Chalkboard SE", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#ffffff'; g.fillText('ICE CREAM', w / 2, h / 2 + 4); });
    const l = add(new THREE.PlaneGeometry(2, 0.375), paint(label, { transparent: true }), -0.4, 0.56, 0.885, c, false); l.raycast = () => {};
    const s = shade(c, 0.02); s.scale.set(2.6, 1, 1.15);
    const k = kid({ skin: SKIN[3], hair: '#8a5a30', shirt: '#5fd38a', trim: '#ff5a3c', shorts: '#e0a02e', shoes: '#5cb6ff' }); k.root.position.set(17.6, Y.road, 16.5); k.root.rotation.y = 0.5; watch(k.root, 1.4);
    const ice = group(0.03, -0.24, 0.05, k.elbowR); add(cached('waffle', () => new THREE.ConeGeometry(0.09, 0.24, 12).rotateX(Math.PI)), '#e0a55a', 0, 0, 0.03, ice); ball(0.1, '#ff9ac2', 0, 0.15, 0.03, ice); bake(THREE, ice, toon, outline); quiet(ice); ice.rotation.x = 1.9;
    ticks.push((t) => { const n = REDUCED ? 0 : Math.max(0, Math.sin(t * 1.3)) * 0.22; pose(k, { arm: [0.05, 0.75 + n], out: [0.15, -0.12], elbow: [0.1, 1.15] }); k.head.rotation.x = n * 0.7; });
  }

  // ---------- a blue sky in the windows ----------
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height, gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#46a9ee'); gr.addColorStop(1, '#c9ecff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#ffe36a'; g.beginPath(); g.arc(200, 54, 26, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,.95)'; for (const [x, y, r] of [[52, 66, 17], [76, 58, 22], [102, 68, 16]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#f6e7c8'; g.fillRect(140, 150, 76, 60); g.fillStyle = '#b5563f'; g.beginPath(); g.moveTo(128, 152); g.lineTo(178, 112); g.lineTo(228, 152); g.fill(); g.fillStyle = '#7fbfe6'; g.fillRect(152, 164, 20, 20); g.fillRect(186, 164, 20, 20);
    g.fillStyle = '#5aa84c'; for (const [x, y, r] of [[40, 168, 34], [74, 178, 28], [12, 184, 26]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    g.fillStyle = '#86c95c'; g.fillRect(0, h * 0.79, w, h); sky.needsUpdate = true;
  }

  // ---------- a paddling pool in the corner of the break room ----------
  for (const m of cornerPlant) m.visible = false;
  {
    const c = group(10.85, 0, -7.55);
    ['#ff6b8f', '#ffe04a', '#4ab4f0'].forEach((col, i) => { torus(0.98, 0.13, Math.PI * 2, col, 0, 0.12 + i * 0.17, 0, c).rotation.x = Math.PI / 2; });
    const water = cyl(0.94, 0.94, 0.02, new THREE.MeshStandardMaterial({ color: '#6fd0f5', roughness: 0.15 }), 0, 0.4, 0, c, 32); water.castShadow = false;
    const duck = group(0.3, 0.44, 0.3, c); ball(0.17, '#ffd84a', 0, 0.06, 0, duck).scale.set(0.9, 0.75, 1.2); ball(0.115, '#ffd84a', 0, 0.24, 0.12, duck); const beak = add(cached('beak', () => new THREE.ConeGeometry(0.05, 0.11, 10)), '#f28a2e', 0, 0.23, 0.26, duck); beak.rotation.x = Math.PI / 2; for (const s of [-1, 1]) ball(0.018, '#241d2a', s * 0.055, 0.28, 0.21, duck);
    if (!REDUCED) ticks.push((t) => { duck.position.y = 0.44 + Math.sin(t * 2) * 0.015; duck.rotation.set(0, t * 0.25, Math.sin(t * 1.6) * 0.06); });
    const pole = group(0.75, 0, -0.75, c); cyl(0.035, 0.035, 2.5, '#f4f4f4', 0, 1.25, 0, pole, 10); const top = group(0, 2.45, 0, pole); top.rotation.set(0.12, 0, 0.14);
    for (let i = 0; i < 8; i++) add(cached('panel' + i, () => new THREE.ConeGeometry(1.15, 0.5, 3, 1, true, i / 8 * Math.PI * 2, Math.PI / 4)), mat(i % 2 ? '#ffffff' : '#ff6b5a', { side: THREE.DoubleSide }), 0, 0, 0, top); ball(0.05, '#ffe04a', 0, 0.27, 0, top);
    const beach = group(-1.05, 0.27, 0.95, c); [['#ff6b5a', 0], ['#ffffff', 1], ['#4ab4f0', 2], ['#ffffff', 3], ['#ffe04a', 4], ['#ffffff', 5]].forEach(([col, i]) => add(cached('beach' + i, () => new THREE.SphereGeometry(0.27, 8, 18, i / 6 * Math.PI * 2, Math.PI / 3)), col, 0, 0, 0, beach)); beach.rotation.set(0.5, 0.4, 0.5);
  }

  // ---------- shades and sun hats ----------
  function shades(head, color) {
    for (const s of [-1, 1]) { const l = rbox(0.165, 0.105, 0.03, 0.03, '#1c1d28', s * 0.1, 0.03, 0.29, head); l.userData.noOutline = true; const f = rbox(0.185, 0.125, 0.02, 0.03, color, s * 0.1, 0.03, 0.281, head); f.userData.noOutline = true; const a = box(0.014, 0.03, 0.26, color, s * 0.255, 0.05, 0.14, head); a.rotation.y = s * 0.12; a.userData.noOutline = true; }
    rbox(0.07, 0.025, 0.02, 0.008, color, 0, 0.055, 0.288, head).userData.noOutline = true;
  }
  const NEON = ['#ff3f8f', '#7be04a', '#ff8a1f', '#22c3b8'];
  const hats = {
    cap(head, n) {
      const c = ['#e8344f', '#5b3fc4', '#22a88f'][n % 3], d = o.ball(0.308, c, 0, 0.075, -0.03, head); d.scale.set(1, 0.82, 1.02);
      const b = rbox(0.34, 0.03, 0.24, 0.015, '#ffe04a', 0, 0.1, -0.38, head); b.rotation.x = -0.1; o.ball(0.03, '#ffe04a', 0, 0.33, -0.03, head);
    },
    shades(head, n) { shades(head, NEON[n % 4]); },
    straw(head, n) {
      cyl(0.52, 0.55, 0.03, '#f0d394', 0, 0.15, -0.03, head, 36); const d = o.ball(0.29, '#f0d394', 0, 0.15, -0.03, head); d.scale.set(1, 0.85, 1); cyl(0.296, 0.3, 0.08, NEON[n % 4], 0, 0.2, -0.03, head, 32);
    },
    band(head, n) {
      o.torus(0.292, 0.03, Math.PI * 2, NEON[(n + 1) % 4], 0, 0.12, -0.02, head).rotation.x = Math.PI / 2 - 0.12; const s = o.torus(0.294, 0.011, Math.PI * 2, '#ffffff', 0, 0.12, -0.018, head); s.scale.setScalar(1.05); s.rotation.x = Math.PI / 2 - 0.12; s.userData.noOutline = true; shades(head, '#ffffff');
    },
  };
  const ORDER = ['cap', 'shades', 'straw', 'band'];
  const kind = (p) => ORDER[p.i % ORDER.length];
  return { hat: (p) => hats[kind(p)](p.head, p.i >> 2), covers: (p) => ['cap', 'straw'].includes(kind(p)), tick(t, dt) { for (const f of ticks) f(t, dt); } };
}
