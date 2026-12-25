// The office's summer edition: summer holidays like in the 90s. A street in front of the office with kids on a
// BMX, a skateboard and inline skates, hopscotch, skipping rope, an open hydrant, a boombox and an ice cream truck;
// houses and gardens behind it; shades and sun hats for everyone.
// Loaded by office.html only while the edition is on (Settings → Look, or ?summer to preview it).
import { scenery, pageCss, bake, plainer, dice, GROUND } from './scenery.js';
import { town, plan, Y } from './street.js';
import { life, between } from './life.js';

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
  const land = scenery(o, rnd, {
    name: '☀️ Summer Edition',
    css: pageCss('linear-gradient(#3fa4e8 0%, #8fd0f5 55%, #ffe9b8 100%)', '18, 42, 62', '#fff0b8', '255, 214, 90'),
    trees: (merged) => [leafyTree(merged, 2, '#7cc35a', '#3f8a48'), leafyTree(merged, 6, '#94cf5e', '#4f9a4a'), leafyTree(merged, 9, '#63b05a', '#35784a')], kinds: 3,
    haze: '#a8d6e0', ground: { near: '#8ccb62', far: '#62ac78', shade: '#569a4e', warm: '#ffefae' },
    lights: ['#ff6b5a', '#ffd84a', '#5fd38a', '#5cb6ff'],
    ...plan, mid: '07-21',
  });
  const { ticks, height, leaves, day } = land;

  const dot = new THREE.Shape(); for (let i = 0; i <= 30; i++) { const a = i / 30 * Math.PI * 2, r = 0.06 + 0.035 * Math.abs(Math.sin(a * 2.5)); dot[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
  leaves(new THREE.ShapeGeometry(dot, 1).rotateX(-Math.PI / 2), ['#ffffff', '#ffe04a', '#ffffff'], 420, 0.85);

  const T = town(o, land, {});
  const { kid, pose, shade, quiet, toon, paint, SKIN, watch } = T, L = life(o, land, T), { act, plan: comes, visit, reset } = L;
  const light = () => day.out;  // the kids go home when the street lamps come on
  {
    // chalk on the road
    const chalk = canvasTexture(1024, 256, (g, w, h) => {
      g.clearRect(0, 0, w, h); g.lineCap = 'round'; g.lineWidth = 7;
      g.strokeStyle = 'rgba(255,240,140,.85)'; g.beginPath(); g.arc(120, 120, 46, 0, 7); g.stroke(); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.28; g.beginPath(); g.moveTo(120 + Math.cos(a) * 62, 120 + Math.sin(a) * 62); g.lineTo(120 + Math.cos(a) * 88, 120 + Math.sin(a) * 88); g.stroke(); }
      ['rgba(255,140,170,.85)', 'rgba(255,220,120,.85)', 'rgba(140,220,170,.85)', 'rgba(130,190,255,.85)'].forEach((c, i) => { g.strokeStyle = c; g.beginPath(); g.arc(400, 210, 150 - i * 20, Math.PI, 0); g.stroke(); });
      g.font = '700 92px "Comic Sans MS", "Chalkboard SE", cursive'; g.fillStyle = 'rgba(255,255,255,.85)'; g.fillText("SUMMER", 600, 128); g.fillStyle = 'rgba(255,170,210,.85)'; g.fillText("'94 ♥", 680, 226);
    });
    const art = add(new THREE.PlaneGeometry(6, 1.5).rotateX(-Math.PI / 2), paint(chalk, { transparent: true, depthWrite: false }), 11, Y.road + 0.015, 17, scene, false); land.outdoor(art); art.raycast = () => {}; art.renderOrder = 1;
  }

  // ---------- kids ----------
  // the BMX, and a ramp to jump
  {
    const RAMP = { x: 5, z: 15.6, w: 2, h: 0.62 };
    const ramp = group(RAMP.x, Y.road, RAMP.z);
    const board = box(Math.hypot(RAMP.w, RAMP.h), 0.06, 1.3, '#d9a866', -RAMP.w / 2, RAMP.h / 2, 0, ramp); board.rotation.z = Math.atan2(RAMP.h, RAMP.w);
    for (const z of [-0.5, 0.5]) box(0.1, RAMP.h, 0.1, '#a87440', -0.08, RAMP.h / 2, z, ramp); for (let i = 0; i < 3; i++) box(0.42, 0.19, 0.24, '#b5563f', -0.35, 0.1 + i * 0.2, i % 2 ? 0.12 : -0.12, ramp);
    bake(THREE, ramp, toon, outline); quiet(ramp);
    const all = group(0, 0, 0), { bike, wheels } = L.bicycle(all, '#ff3f8f');
    const k = kid({ skin: SKIN[0], hair: '#6b4024', shirt: '#22c3b8', trim: '#ffe04a', shorts: '#5b3fc4', helmet: '#ff5a3c', shoes: '#f4f4f4' });
    all.add(k.root); k.root.position.set(0, 0.17, -0.2); k.shadow.visible = false; const under = shade(all, 0.02, 0.3, 1); under.scale.set(0.2, 1, 0.7);
    // a friend brings the ramp, cheers, and takes it home again
    const pal = kid({ skin: SKIN[5], hair: '#2b1d16', shirt: '#ffffff', trim: '#ff3f8f', shorts: '#22a88f', cap: '#ff8a1f', shoes: '#24262f' }), LOOP = { cx: RAMP.x, cz: 14.9, ax: 7.6, az: 0.7, w: 0.5 };
    const bmx = act({ needs: ['lane0:play'], when: light, rest: [35, 120], stay: [45, 120], fit: L.laps(LOOP.w), open: 0.75, still: 0.2,
      begin(a) { reset(a); comes(pal, a, { x: 3.2, z: 12.9 }); const r = L.rideTimes(LOOP); LOOP.lag = Math.max(0, a.in - r.in + 1); a.in = r.in + LOOP.lag; a.out = Math.max(a.out + 5, r.out); },
      run(a, t, dt) {
        const left = a.u - a.in - a.length, there = left < 5 ? visit(pal, { ...a, u: Math.min(a.u, a.in + a.length - 0.01) }) : visit(pal, { ...a, u: a.u - 5 }), q = pal.root.position, r = pal.root.rotation.y;
        if (there || (left < 5 && a.u > pal.trip.t1 + 0.8)) {
          const back = Math.min(1, (a.u - pal.trip.t1 - 0.8) / 0.7); ramp.position.set(q.x + (RAMP.x - q.x) * back, Y.road, q.z + (RAMP.z - q.z) * back); ramp.rotation.y = 0;
          pal.root.rotation.y = 0.35; const joy = p0 > 0 ? 1 : 0; pose(pal, { out: [0.3 + 2.2 * joy, 0.3 + 2.2 * joy + Math.sin(t * 9) * 0.2 * joy], elbow: [0.4, 0.4], knee: [joy * 0.3, joy * 0.3], hip: [joy * 0.15, joy * 0.15] });
        } else {  // behind the friend; picked up gently on the way home
          const f = left < 5 ? 1 : Math.min(1, (left - 5) / 1.2), k = f * f * (3 - 2 * f); ramp.position.set(RAMP.x + (q.x - Math.sin(r) * 1.3 - RAMP.x) * k, Y.road + (q.y + 0.12 - Y.road) * k, RAMP.z + (q.z - RAMP.z) * k); ramp.rotation.y = (r - Math.PI / 2) * k; pose(pal, { hip: [Math.sin(t * 7) * 0.5, -Math.sin(t * 7) * 0.5], knee: [0.2, 0.2], arm: [-0.5, -0.5] }); }
        p0 = Math.max(0, p0 - dt); ridden(a, t, dt);
      } });
    let p0 = 0;
    watch(ramp, 0.8, () => bmx.on); watch(all, 1.6, () => bmx.on); watch(pal.root, 1.2, () => bmx.on);
    const ridden = (a, t, dt) => {
      const p = L.ride(a, LOOP), speed = REDUCED ? 0 : 3.8 * Math.max(0.25, Math.abs(p.straight));
      let y = 0, tip = 0;
      if (p.straight > 0 && Math.abs(ramp.position.x - RAMP.x) < 0.01) {  // on the near side of the loop: up the ramp, and a jump
        const d = p.x - RAMP.x + 0.1, AIR = 3.1;
        if (d > -RAMP.w && d <= 0) { y = (d + RAMP.w) / RAMP.w * RAMP.h; tip = Math.atan2(RAMP.h, RAMP.w); }
        else if (d > 0 && d < AIR) { const u = d / AIR; y = RAMP.h * (1 - u) + 4 * 0.95 * u * (1 - u); tip = 0.42 - u * 0.75; p0 = 1.2; }
      }
      all.position.set(p.x, Y.road, p.z + (p.straight > 0 ? (RAMP.z - p.z) * Math.min(1, p.straight * 1.4) : 0)); all.rotation.y = p.turn;
      bike.position.y = y; k.root.position.y = 0.17 + y; bike.rotation.x = -tip; k.root.rotation.x = -tip; under.position.y = 0.02; under.visible = y < 0.3 || p.x > RAMP.x;
      for (const w of wheels) w.rotation.x += speed * dt / 0.3;
      const air = y > 0.05, c = air ? 0.6 : (REDUCED ? 0 : t * 7);
      pose(k, { hip: [0.75 + Math.sin(c) * 0.42, 0.75 - Math.sin(c) * 0.42], knee: [0.95 + Math.sin(c) * 0.35, 0.95 - Math.sin(c) * 0.35], arm: [1.15, 1.15], out: [0.12, 0.12], elbow: [0.25, 0.25] });
      k.body.position.y = 0.06; k.body.rotation.x = 0.16;
    };
  }

  // a skateboarder who ollies and kickflips, and a friend on inline skates at the other end of the same loop
  {
    const all = group(0, 0, 0), board = group(0, 0, 0, all);
    rbox(0.24, 0.035, 0.62, 0.015, '#8f5bff', 0, 0.12, 0, board); for (const s of [-1, 1]) { const n = rbox(0.24, 0.035, 0.18, 0.015, '#8f5bff', 0, 0.15, s * 0.36, board); n.rotation.x = -s * 0.4; for (const x of [-0.1, 0.1]) { const w = cyl(0.045, 0.045, 0.05, '#ffe04a', x, 0.05, s * 0.22, board, 12); w.rotation.z = Math.PI / 2; } }
    rbox(0.2, 0.01, 0.5, 0.004, '#33343f', 0, 0.142, 0, board); bake(THREE, board, toon, outline); quiet(board);
    const k = kid({ skin: SKIN[1], hair: '#1f1a17', shirt: '#ff8a1f', trim: '#ffffff', shorts: '#2f6fd6', cap: '#e8344f', shoes: '#2c3140', pads: true });
    all.add(k.root); k.root.rotation.y = -Math.PI / 2; k.shadow.visible = false; const under = shade(all, 0.02); under.scale.set(0.26, 1, 0.46);
    const LOOP = { cx: 4, cz: 18.3, ax: 10, az: 0.55, w: 0.36 };
    const board1 = (a, t) => {
      const p = L.ride(a, LOOP); all.position.set(p.x, Y.road, p.z); all.rotation.y = p.turn;
      const beat = REDUCED ? 0.3 : (t % 4.4) / 4.4, u = Math.min(1, Math.max(0, (beat - 0.2) / 0.17)), air = u > 0 && u < 1 && Math.abs(p.straight) > 0.35, up = air ? Math.sin(u * Math.PI) * 0.85 : 0, flip = Math.floor(t / 4.4) % 2;
      const crouch = beat > 0.13 && beat < 0.2 ? 1 : beat > 0.37 && beat < 0.45 ? 0.8 : air ? 0.9 * Math.sin(u * Math.PI) : 0.25;
      board.position.y = up; board.rotation.set(air && !flip ? Math.sin(u * Math.PI * 2) * -0.5 : 0, 0, air && flip ? u * Math.PI * 2 : 0);
      k.root.position.y = 0.14 + up * 1.12 - (air ? 0 : crouch * 0.08);
      pose(k, { hip: [crouch * 0.75, crouch * 0.75], knee: [crouch * 1.25, crouch * 1.25], open: 0.3, out: [0.75 + up * 0.6, 0.75 + up * 0.6], elbow: [0.35, 0.35] });
      k.body.position.y = -crouch * 0.1; k.body.rotation.x = crouch * 0.2; k.head.rotation.y = 0.9;
    };
    const k2 = kid({ skin: SKIN[3], hair: '#e0b04a', shirt: '#ff5fb0', trim: '#7be0ff', shorts: '#7be04a', tails: true, shoes: '#7a4fd6', skates: true, pads: true });
    const SECOND = { ...LOOP, lag: Math.PI / LOOP.w }, skate = act({ needs: ['lane1'], when: light, rest: [25, 110], stay: [40, 110], fit: L.laps(LOOP.w), open: 0.6, still: 16.4,
      begin(a) { const r = L.rideTimes(LOOP); a.in = r.in; a.out = r.out + SECOND.lag; a.both = Math.random() < 0.7 || REDUCED; },
      run(a, t) {
        board1(a, t); k2.root.visible = a.both; if (!a.both) return;
        const p = L.ride(a, SECOND), s = REDUCED ? 0.6 : Math.sin(t * 3.4);
        k2.root.position.set(p.x, Y.road + 0.07, p.z); k2.root.rotation.set(0, p.turn + s * 0.14, 0);
        pose(k2, { hip: [0.35 + s * 0.45, 0.35 - s * 0.45], knee: [0.45 - s * 0.25, 0.45 + s * 0.25], open: 0.12, arm: [-s * 0.9, s * 0.9], out: [0.35, 0.35], elbow: [0.7, 0.7] }); k2.body.rotation.x = 0.22;
      } });
    watch(all, 1.7, () => skate.on); watch(k2.root, 1.5, () => skate.on && skate.both);
  }

  // hopscotch on the pavement
  {
    const FIELDS = [[0, 0], [1, 0], [2, -1], [2, 1], [3, 0], [4, -1], [4, 1], [5, 0]], S = 0.58, X0 = -0.6, Z0 = 12.15;
    const tex = canvasTexture(768, 256, (g, w, h) => { g.clearRect(0, 0, w, h); g.lineWidth = 7; g.font = '700 62px "Comic Sans MS", "Chalkboard SE", cursive'; g.textAlign = 'center'; g.textBaseline = 'middle'; FIELDS.forEach(([c, s], i) => { g.strokeStyle = g.fillStyle = ['#ff7fae', '#4f9fe8', '#e8a72e', '#5fb85a'][i % 4]; const y = h / 2 + s * 60; g.strokeRect(c * 124 + 8, y - 56, 116, 112); g.fillText(i + 1, c * 124 + 66, y + 4); }); });
    const m = add(new THREE.PlaneGeometry(S * 6.2, S * 2.07).rotateX(-Math.PI / 2), paint(tex, { transparent: true, depthWrite: false }), X0 + S * 2.6, Y.walk + 0.012, Z0, scene, false); land.outdoor(m); m.raycast = () => {}; m.renderOrder = 1;
    const k = kid({ skin: SKIN[4], hair: '#1f1a17', shirt: '#ffe04a', trim: '#ff5a3c', shorts: '#3f7fd6', tails: true, shoes: '#ff5fb0' });
    const ROUND = 16 / 1.7, hop1 = act({ needs: ['walk:play'], when: light, rest: [40, 150], stay: [28, 80], fit: (s) => Math.ceil(Math.max(s, 0.01) / ROUND) * ROUND, open: 0.6, still: 2.5 / 1.7,
      begin(a) { reset(a); comes(k, a, { x: X0 - 0.56, z: Z0 }); }, run(a) { if (visit(k, a)) hopping(Math.max(0, a.u - a.in)); } });
    watch(k.root, 1.2, () => hop1.on);
    const hopping = (t) => {
      const n = (t * 1.7) % 16, i = Math.floor(n), u = n - i, there = i < 7, at = (j) => (j < 0 ? -1 : j > 6 ? 6 : j) - 0.5 + 0.03;
      const a = there ? i - 1 : 14 - i, b = there ? i : 13 - i, rest = i === 7 || i === 15, x0 = at(rest ? (i === 7 ? 6 : -1) : a), x1 = at(rest ? (i === 7 ? 6 : -1) : b), go = Math.min(1, u / 0.62);
      const hop = rest ? 0 : Math.sin(go * Math.PI) * 0.42, both = [2, 4].includes(b), one = !rest && !both;
      k.root.position.set(X0 + (x0 + (x1 - x0) * go) * S + S * 0.5, Y.walk + 0.01 + hop, Z0); const face = there ? Math.PI / 2 : -Math.PI / 2; k.root.rotation.y = rest ? face + (REDUCED ? 0 : u * Math.PI) : face;
      pose(k, { hip: [0.1, one ? 0.35 : 0.1], knee: [hop * 0.5, one ? 1.5 : hop * 0.5], out: [0.5 + hop * 1.6, 0.5 + hop * 1.6], elbow: [0.3, 0.3] });
      k.shadow.position.y = 0.015 - hop / 0.8;
    };
  }

  // skipping rope: two turn it, one jumps
  {
    const X = 11.6, Z = 12.15, R = 1.35, looks = [{ skin: SKIN[2], hair: '#5a3a22', shirt: '#7be04a', trim: '#5b3fc4', shorts: '#e8344f', bowl: true }, { skin: SKIN[5], hair: '#2b1d16', shirt: '#5cb6ff', trim: '#ffe04a', shorts: '#ff8a1f', cap: '#2fae6a' }, { skin: SKIN[0], hair: '#b5502c', shirt: '#b04fe0', trim: '#ffffff', shorts: '#22c3b8', tails: true }];
    const [a, b, j] = looks.map(kid);
    const skip = act({ needs: ['walk:play'], when: light, rest: [35, 140], stay: [35, 100], open: 0.6, still: 5,
      begin(s) { reset(s); comes(a, s, { x: X - R, z: Z }); comes(b, s, { x: X + R, z: Z, late: between(0, 4) }); comes(j, s, { x: X, z: Z, late: between(1, 6) }); },
      run(s, t) { const all = [a, b, j].map((k) => visit(k, s)); ropeAt.userData.on = all[0] && all[1]; if (all[0]) a.root.rotation.y = Math.PI / 2; if (all[1]) b.root.rotation.y = -Math.PI / 2; if (all[2]) j.root.rotation.y = 0; if (ropeAt.userData.on) turning(t, all[2]); } });
    for (const k of [a, b, j]) watch(k.root, 1.2, () => skip.on);
    const N = 22, geo = new THREE.BufferGeometry(), rope = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: '#ff3f8f', toneMapped: false })); const pts = new THREE.BufferAttribute(new Float32Array((N + 1) * 3), 3); geo.setAttribute('position', pts); rope.frustumCulled = false; rope.raycast = () => {};
    const ropeAt = group(X, 0, Z); watch(ropeAt, 1.3, () => skip.on && ropeAt.userData.on); ropeAt.add(rope);
    const turning = (t, jumps) => {
      const w = REDUCED ? 1 : t * 5.2, c = Math.cos(w), s = Math.sin(w);
      for (let i = 0; i <= N; i++) { const u = i / N, belly = Math.sin(u * Math.PI) ** 0.8; pts.setXYZ(i, (u - 0.5) * 2 * (R - 0.3), Y.walk + 0.74 - c * belly * 0.72, s * belly * 0.72); }
      pts.needsUpdate = true;
      for (const k of [a, b]) pose(k, { arm: [0.1, 1.05 - c * 0.28], out: [0.15, 0.1 + s * 0.2], elbow: [0.1, 0.55] });
      if (!jumps) return;
      const jump = Math.max(0, Math.cos(w)) * 0.32; j.root.position.y = Y.walk + jump; j.shadow.position.y = 0.015 - jump / 0.8;
      pose(j, { hip: [0.2 + jump, 0.2 + jump], knee: [0.4 + jump * 1.5, 0.4 + jump * 1.5], out: [0.5, 0.5], elbow: [0.6, 0.6] });
    };
  }

  // on the kerb with a handheld console, a boombox beside
  {
    const k = kid({ skin: SKIN[2], hair: '#3b2a20', shirt: '#e8344f', trim: '#24262f', shorts: '#8a93a8', cap: '#24262f', shoes: '#f4f4f4' });
    
    const toy = group(0, 0, 0, k.root); rbox(0.17, 0.27, 0.05, 0.02, '#c9c7bf', 0, 0, 0, toy); box(0.12, 0.09, 0.01, '#8fa83a', 0, 0.06, 0.028, toy); for (const x of [0.03, 0.06]) ball(0.014, '#b0305a', x, -0.05, 0.028, toy); bake(THREE, toy, toon, outline); quiet(toy); toy.position.set(0, 1.0, 0.42); toy.rotation.x = -0.9 + Math.PI;
    const sit = (t) => { k.root.position.y = Y.walk - 0.47; k.root.rotation.y = 0; pose(k, { hip: [1.45, 1.45], knee: [1.3, 1.3], arm: [0.75, 0.75], out: [-0.22, -0.22], elbow: [0.95, 0.95], open: 0.1 }); k.head.rotation.x = 0.38 + (REDUCED ? 0 : Math.sin(t * 5) * 0.04); };
    const b = group(8.65, Y.walk, 12.75, scene, 0.15);
    rbox(1.05, 0.52, 0.27, 0.06, '#3a3d4a', 0, 0.28, 0, b); rbox(0.99, 0.13, 0.02, 0.01, '#c9ccd6', 0, 0.46, 0.135, b); box(0.3, 0.17, 0.02, '#8a8fa3', 0, 0.23, 0.14, b); for (let i = 0; i < 5; i++) box(0.05, 0.05, 0.03, ['#ff5a3c', '#ffe04a', '#5fd38a'][i % 3], -0.14 + i * 0.07, 0.46, 0.15, b); torus(0.42, 0.025, Math.PI, '#c9ccd6', 0, 0.5, 0, b).scale.y = 0.5; cyl(0.01, 0.01, 0.6, '#c9ccd6', 0.42, 0.82, -0.05, b, 5).rotation.z = -0.35;
    bake(THREE, b, toon, outline); const cones = [-0.34, 0.34].map((x) => { const c = group(x, 0.23, 0.14, b); cyl(0.17, 0.17, 0.03, '#c9ccd6', 0, 0, 0, c).rotation.x = Math.PI / 2; cyl(0.13, 0.13, 0.05, '#24262f', 0, 0, 0, c).rotation.x = Math.PI / 2; ball(0.05, '#ffe04a', 0, 0, 0.02, c); bake(THREE, c, toon); return c; });
    quiet(b);
    const music = act({ needs: ['walk:play'], when: light, rest: [50, 170], stay: [50, 160], open: 0.6, still: 5, begin(a) { reset(a); comes(k, a, { x: 7.3, z: 13.06 }); },
      run(a, t) {
        const there = visit(k, a), p = k.root.position; k.shadow.visible = !there; toy.visible = there;
        if (there) { sit(t); b.position.set(8.65, Y.walk, 12.75); b.rotation.y = 0.15; } else { b.position.set(p.x + 0.05, p.y + 0.42, p.z + 0.42); b.rotation.y = 0; k.shoulderL.rotation.x = -0.35; }
      } });
    watch(k.root, 1.1, () => music.on); watch(b, 0.7, () => music.on);
    const notes = ['♪', '♫', '♪'].map((ch, i) => { const tex = canvasTexture(64, 64, (g) => { g.clearRect(0, 0, 64, 64); g.font = '700 52px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = ['#ff3f8f', '#5b3fc4', '#ff8a1f'][i]; g.fillText(ch, 32, 34); }); const n = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false })); n.raycast = () => {}; b.add(n); return n; });
    ticks.push((t) => {
      const bump = REDUCED ? 0 : Math.max(0, Math.sin(t * 9)) * 0.12; for (const c of cones) c.scale.setScalar(1 + bump); b.scale.y = 1 + bump * 0.18;
      notes.forEach((n, i) => { const u = REDUCED ? 0.3 + i * 0.2 : (t * 0.45 + i / 3) % 1; n.position.set((i - 1) * 0.35 + Math.sin(u * 7 + i) * 0.13, 0.7 + u * 1.1, 0.2); n.scale.setScalar(0.42); n.material.opacity = Math.min(1, (1 - u) * 2.2); });
    });
  }

  // an open hydrant, and somebody who enjoys it
  {
    const X = -4.4, Z = 12.7, h = group(X, Y.walk, Z), red = '#e8402f';
    cyl(0.22, 0.24, 0.08, red, 0, 0.04, 0, h); cyl(0.16, 0.17, 0.5, red, 0, 0.3, 0, h); ball(0.18, red, 0, 0.56, 0, h); cyl(0.045, 0.045, 0.1, '#ffe04a', 0, 0.76, 0, h, 6); for (const s of [-1, 1]) { const n = cyl(0.07, 0.07, 0.14, '#ffe04a', s * 0.2, 0.4, 0, h, 10); n.rotation.z = Math.PI / 2; } cyl(0.09, 0.09, 0.16, '#ffe04a', 0, 0.4, 0.2, h, 12).rotation.x = Math.PI / 2;
    bake(THREE, h, toon, outline); quiet(h);
    const N = 130, p = new Float32Array(N * 3), attr = new THREE.BufferAttribute(p, 3), geo = new THREE.BufferGeometry(), seeds = Array.from({ length: N }, () => [rnd(), rnd() - 0.5, rnd()]); geo.setAttribute('position', attr);
    const water = new THREE.Points(geo, new THREE.PointsMaterial({ map: canvasTexture(32, 32, (g) => { const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(0.5, 'rgba(255,255,255,.8)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.clearRect(0, 0, 32, 32); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }), color: '#d6f0ff', size: 4.5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.85, depthWrite: false, toneMapped: false })); water.frustumCulled = false; water.raycast = () => {}; h.add(water);
    const pool = add(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#a9d8f2', transparent: true, opacity: 0.55, depthWrite: false, toneMapped: false }), 0.1, Y.road - Y.walk + 0.02, 2.5, h, false); pool.scale.set(1.25, 1, 0.9); pool.raycast = () => {};
    T.watch(h, 1);
    const k = kid({ skin: SKIN[5], hair: '#3b2a20', shirt: '#ffffff', trim: '#22c3b8', shorts: '#ff5fb0', bowl: true, shoes: '#22c3b8' }); 
    const wet = act({ needs: ['lane0:play'], when: light, rest: [45, 160], stay: [30, 90], open: 0.6, still: 5, begin(a) { reset(a); comes(k, a, { x: X + 0.15, z: Z + 2.35 }); }, run(a, t) { if ((wet.there = visit(k, a))) splash(t); } });
    watch(k.root, 1.2, () => wet.on);
    let puddle = 0;
    ticks.push((t, dt) => { const on = wet.on && wet.there; puddle = Math.min(1, Math.max(0, puddle + (on ? dt : -dt / 14))); if (REDUCED && on) puddle = 1; water.visible = !!on; pool.visible = puddle > 0; pool.scale.set(1.25 * Math.sqrt(puddle), 1, 0.9 * Math.sqrt(puddle)); });
    const splash = (t) => {
      seeds.forEach(([a, side, v], i) => { const u = REDUCED ? a : (a + t * 1.15) % 1, reach = 2.5 + v * 0.7; p[i * 3] = side * (0.08 + u * 0.95); p[i * 3 + 1] = 0.4 + u * (1.9 + v * 0.5) - u * u * (2.42 + v * 0.5); p[i * 3 + 2] = 0.28 + u * reach; }); attr.needsUpdate = true;
      const j = REDUCED ? 0.1 : Math.abs(Math.sin(t * 5)) * 0.24, s = REDUCED ? 0 : Math.sin(t * 5); k.root.position.y = Y.road + j; k.shadow.position.y = 0.02 - j / 0.8; k.root.rotation.y = Math.PI + (REDUCED ? 0 : Math.sin(t * 0.8) * 0.7);
      pose(k, { hip: [Math.max(0, s) * 0.7, Math.max(0, -s) * 0.7], knee: [Math.max(0, s) * 1.1, Math.max(0, -s) * 1.1], out: [2.3 + s * 0.3, 2.3 - s * 0.3], elbow: [0.2, 0.2] });
    };
  }

  // the ice cream truck
  {
    const c = group(0, Y.road, 18.85), W = '#fff7ea', P = '#ff9ac2';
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
    const k = kid({ skin: SKIN[3], hair: '#8a5a30', shirt: '#5fd38a', trim: '#ff5a3c', shorts: '#e0a02e', shoes: '#5cb6ff' }); 
    const ice = group(0.03, -0.24, 0.05, k.elbowR); add(cached('waffle', () => new THREE.ConeGeometry(0.09, 0.24, 12).rotateX(Math.PI)), '#e0a55a', 0, 0, 0.03, ice); ball(0.1, '#ff9ac2', 0, 0.15, 0.03, ice); bake(THREE, ice, toon, outline); quiet(ice); ice.rotation.x = 1.9;
    const next = kid({ skin: SKIN[1], hair: '#1f1a17', shirt: '#ff5fb0', trim: '#ffffff', shorts: '#5cb6ff', tails: true, shoes: '#ffe04a' }), V = 5.5, AT = 13.4, ways = L.parked(V, AT);
    const van = act({ needs: ['lane1'], when: light, rest: [70, 200], stay: [25, 60], open: 0.35,
      begin(a) { reset(a); comes(k, a, { x: AT - 1.2, z: 20.75, lane: 21.1, late: Math.max(0, ways.in - 24) }); comes(next, a, { x: AT + 0.1, z: 20.75, lane: 21.1, late: Math.max(0, ways.in - 19) }); a.in = Math.max(a.in, ways.in + 4); a.out = Math.max(a.out, ways.out + 4); },
      run(a, t) {
        const [x] = L.drive(a.u, V, AT, a.in + a.length + 3 - ways.in); c.position.set(x, Y.road, 18.8);
        const got = a.u > a.in + 5; ice.visible = got; if (visit(k, a)) { k.root.rotation.y = got ? 0.5 : Math.PI; const n = Math.max(0, Math.sin(t * 1.3)) * 0.22; pose(k, { arm: [0.05, 0.75 + n], out: [0.15, -0.12], elbow: [0.1, 1.15] }); k.head.rotation.x = n * 0.7; }
        if (visit(next, a)) { next.root.rotation.y = Math.PI; const j = Math.max(0, Math.sin(t * 6)) * 0.12; next.body.position.y = j; pose(next, { arm: [0.3, 1.9], elbow: [0.6, 0.2] }); }
      } });
    watch(c, 3, () => van.on); watch(k.root, 1.4, () => van.on); watch(next.root, 1.4, () => van.on);
  }

  // ---------- whoever comes by ----------
  L.traffic();
  L.passersBy({ adults: [{ skin: SKIN[0], hair: '#6b4024', shirt: '#f4efe4', trim: '#d8343f', shorts: '#4f6fb8', cap: '#2f8a5a' }, { skin: SKIN[4], hair: '#1f1a17', shirt: '#ffd84a', trim: '#ffffff', shorts: '#c8a06a', tails: true, shoes: '#d8343f' }, { skin: SKIN[3], hair: '#c9ccd6', shirt: '#8fb8d8', trim: '#ffffff', shorts: '#8a7a5f', bowl: true }],
    kids: [{ skin: SKIN[2], hair: '#3b2a20', shirt: '#5cb6ff', trim: '#ffe04a', shorts: '#ff5a3c', cap: '#5b3fc4' }, { skin: SKIN[5], hair: '#2b1d16', shirt: '#7be04a', trim: '#ffffff', shorts: '#24262f', bowl: true }] });
  L.cyclist({ skin: SKIN[2], hair: '#8a5a30', shirt: '#ffffff', trim: '#5b3fc4', shorts: '#ff8a1f', cap: '#22c3b8' }, '#2f6fd6', [60, 190]);

  // ---------- fireflies, once it is dark ----------
  {
    const N = 34, p = new Float32Array(N * 3), c = new Float32Array(N * 3), geo = new THREE.BufferGeometry(), pos = new THREE.BufferAttribute(p, 3), col = new THREE.BufferAttribute(c, 3);
    geo.setAttribute('position', pos); geo.setAttribute('color', col);
    const flies = new THREE.Points(geo, new THREE.PointsMaterial({ map: T.halo, vertexColors: true, size: 9 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending })); flies.frustumCulled = false; flies.raycast = () => {}; scene.add(flies);
    const homes = Array.from({ length: N }, (_, i) => (i % 3 ? [14.5 + rnd() * 14, -6 + rnd() * 15] : [-16 + rnd() * 26, -11.5 - rnd() * 5]));
    ticks.push((t) => {
      flies.visible = day.dark > 0.5; if (!flies.visible) return;
      homes.forEach(([x, z], i) => { const u = (REDUCED ? 3 : t) * 0.3 + i * 1.7, k = REDUCED ? 0.8 : Math.max(0, Math.sin(t * 1.1 + i * 2.4)) ** 2; p[i * 3] = x + Math.sin(u) * 1.2; p[i * 3 + 1] = GROUND + 1 + Math.sin(u * 1.7) * 0.5; p[i * 3 + 2] = z + Math.cos(u * 0.8) * 1.2; c[i * 3] = 0.85 * k; c[i * 3 + 1] = k; c[i * 3 + 2] = 0.3 * k; });
      pos.needsUpdate = col.needsUpdate = true;
    });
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
