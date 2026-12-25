// The office's Halloween edition: a moonlit autumn forest with bare trees, bats and ghosts around the room,
// a small graveyard, glowing pumpkins, a bubbling cauldron, paper bats and cobwebs on the walls, and a costume
// for everyone.
// Loaded by office.html only while the edition is on (Settings → Look, or ?halloween to preview it).
import { scenery, dice, ROOM_X, ROOM_Z, GROUND } from './scenery.js';

export function start(o) {
  const { THREE, scene, sky, cornerPlant, add, mat, cached, rbox, cyl, ball, torus, group, REDUCED } = o;
  const rnd = dice(1031);

  // ---------- trees, one unit high ----------
  function bareTree(merged, seed) {
    const r = dice(seed), bark = new THREE.Color('#3a2b40'), parts = [];
    const up = new THREE.Vector3(0, 1, 0), turn = new THREE.Quaternion();
    const limb = (from, dir, len, thick, depth) => {
      const to = from.clone().addScaledVector(dir, len);
      const geo = new THREE.CylinderGeometry(thick * 0.6, thick, len, 5).translate(0, len / 2, 0).applyQuaternion(turn.setFromUnitVectors(up, dir)).translate(from.x, from.y, from.z);
      parts.push({ geo, color: () => bark });
      if (!depth) return;
      const n = depth > 2 ? 3 : 2, spin = r() * 6.3;
      for (let i = 0; i < n; i++) {
        const a = spin + i / n * Math.PI * 2, lean = 0.55 + r() * 0.45;
        limb(to, dir.clone().multiplyScalar(0.75).add(new THREE.Vector3(Math.cos(a) * lean, 0.1 + r() * 0.3, Math.sin(a) * lean)).normalize(), len * (0.58 + r() * 0.16), thick * 0.58, depth - 1);
      }
    };
    limb(new THREE.Vector3(0, -0.03, 0), new THREE.Vector3((r() - 0.5) * 0.24, 1, (r() - 0.5) * 0.24).normalize(), 0.36, 0.045, 3);
    return merged(parts);
  }
  function autumnTree(merged, seed, top, low) {
    const r = dice(seed), a = new THREE.Color(top), b = new THREE.Color(low), bark = new THREE.Color('#3a2b36');
    const parts = [{ geo: new THREE.CylinderGeometry(0.03, 0.05, 0.5, 6).translate(0, 0.22, 0), color: () => bark }];
    for (let i = 0; i < 6; i++) {
      const g = i / 6 * Math.PI * 2, s = i ? 0.17 + r() * 0.06 : 0.25;
      const geo = new THREE.IcosahedronGeometry(s, 1).translate(i ? Math.cos(g) * 0.17 : 0, i ? 0.52 + r() * 0.17 : 0.74, i ? Math.sin(g) * 0.17 : 0);
      parts.push({ geo, color: (ny, y) => b.clone().lerp(a, Math.min(1, Math.max(0, (y - 0.4) / 0.5))) });
    }
    return merged(parts);
  }

  const { ticks, props, height } = scenery(o, rnd, {
    name: '🎃 Halloween Edition',
    css: `
      #scene { border-radius: 20px; overflow: hidden; background:
        radial-gradient(circle at 78% 11%, #fff3cf 0 34px, rgba(255, 226, 160, .32) 36px, transparent 190px), linear-gradient(#170f30 0%, #38204f 45%, #7a3a3a 100%); }
      #feed { background: rgba(26, 16, 42, .78); }
      @media (min-width: 701px) { .hint { left: 50%; right: auto; transform: translateX(-50%); width: max-content; max-width: 94%; padding: 3px 14px; border-radius: 999px; background: rgba(26, 16, 42, .7); color: rgba(255, 240, 224, .92); } }
      .edition { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; color: #ffd9b0; background: rgba(255, 140, 40, .16); border: 1px solid rgba(255, 165, 80, .36); }
      @media (max-width: 700px) { #scene { overflow: visible; } #scene > canvas { border-radius: 16px; } }`,
    trees: (merged) => [bareTree(merged, 7), autumnTree(merged, 3, '#d9772c', '#8a3a2a'), bareTree(merged, 21), autumnTree(merged, 5, '#c79a35', '#8f4a26'), bareTree(merged, 40)], kinds: 5,
    haze: '#4d3a70', ground: { near: '#66507a', far: '#2f2450', shade: '#3a2a52', warm: '#ffab5c' },
    lights: ['#ff8a1f', '#a45cff', '#ff8a1f', '#7be04a'],
  });
  const quiet = (obj) => obj.traverse((m) => { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; });
  const outside = (x, z) => Math.abs(x) > ROOM_X + 0.4 || Math.abs(z) > ROOM_Z + 0.4;

  // ---------- pumpkins ----------
  const ribs = (geo) => {
    const a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) {
      const x = a.getX(i), y = a.getY(i), z = a.getZ(i), k = 1 - 0.1 * Math.pow(Math.abs(Math.cos(Math.atan2(z, x) * 5)), 6), dip = 1 - 0.16 * Math.exp(-(x * x + z * z) * 9);
      a.setXYZ(i, x * k, y * 0.8 * dip, z * k);
    }
    geo.computeVertexNormals();
    return geo;
  };
  // faces are cut from the same shape, a touch larger, so they follow the pumpkin
  const FACES = [0, 1, 2].map((kind) => {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 192;
    const g = cv.getContext('2d');
    const poly = (pts) => { g.beginPath(); pts.forEach(([x, y], i) => g[i ? 'lineTo' : 'moveTo'](x, y)); g.closePath(); g.fill(); };
    const glow = g.createRadialGradient(128, 110, 10, 128, 110, 130); glow.addColorStop(0, '#fff2a8'); glow.addColorStop(1, '#ffab2e');
    g.fillStyle = glow;
    if (kind === 0) { poly([[52, 78], [82, 26], [110, 78]]); poly([[146, 78], [174, 26], [204, 78]]); poly([[116, 104], [128, 84], [140, 104]]); }
    if (kind === 1) { poly([[46, 34], [112, 66], [66, 82]]); poly([[210, 34], [144, 66], [190, 82]]); poly([[118, 104], [128, 88], [138, 104]]); }
    if (kind === 2) for (const x of [82, 174]) { g.beginPath(); g.ellipse(x, 56, 20, 27, 0, 0, 7); g.fill(); }
    poly([[36, 112], [70, 128], [84, 118], [98, 133], [116, 136], [128, 124], [140, 136], [158, 133], [172, 118], [186, 128], [220, 112], [196, 152], [164, 168], [150, 156], [136, 172], [104, 170], [92, 156], [80, 164], [58, 150]]);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false });
  });
  const skin = mat('#e8731c', { roughness: 0.6 }), skinDark = mat('#c9581a', { roughness: 0.6 });
  function pumpkin(x, y, z, r, face, turn, parent = scene) {
    const p = group(x, y + r * 0.72, z, parent, turn); p.scale.setScalar(r);
    add(cached('pumpkin', () => ribs(new THREE.SphereGeometry(1, 60, 24))), face % 2 ? skinDark : skin, 0, 0, 0, p);
    const stem = cyl(0.09, 0.15, 0.4, '#5a6b2c', 0.03, 0.78, 0, p, 7); stem.rotation.z = -0.25;
    if (face >= 0) add(cached('pumpkinFace', () => ribs(new THREE.SphereGeometry(1.025, 40, 20, Math.PI / 2 - 0.95, 1.9, 0.8, 1.35))), FACES[face % 3], 0, 0, 0, p, false);
    return p;
  }
  if (!REDUCED) ticks.push((t) => FACES.forEach((m, i) => m.color.setScalar(0.86 + 0.1 * Math.sin(t * 7 + i * 2) + 0.06 * Math.sin(t * 17.3 + i))));  // candlelight

  // lanterns along the two open sides of the room
  for (const [x, z, r, f, turn] of [[-9.6, 11.2, 0.78, 0, 0.3], [-8, 11.6, 0.52, 1, 0.1], [2.2, 11.4, 0.66, 2, 0.45], [9.4, 11.6, 0.9, 1, 0.6], [11, 11.4, 0.58, 0, 0.9], [14.2, 5.8, 0.76, 2, 1.1], [14.5, 4.2, 0.5, 0, 1.3], [14.2, -4.8, 0.66, 1, 1.1]]) {
    const p = pumpkin(x, height(x, z) - 0.05, z, r, f, turn);
    quiet(p);
    props.push({ obj: p, h: r * 1.6 });
    const halo = add(cached('halo', () => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2)), haloMat(), 0, -0.68, 0.75, p, false);
    halo.scale.setScalar(1.7); halo.raycast = () => {};
  }
  function haloMat() {
    if (haloMat.m) return haloMat.m;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,180,70,.75)'); gr.addColorStop(1, 'rgba(255,150,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
    return (haloMat.m = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), transparent: true, depthWrite: false, toneMapped: false }));
  }

  // ---------- a small graveyard ----------
  const stone = mat('#8d8aa3', { roughness: 1 });
  const STONES = [['R.I.P.', 'BUFFERING'], ['HERE LIES', 'THE DVD'], ['404', 'NOT FOUND'], ['R.I.P.', 'VHS'], ['HERE LIES', 'FREE SPACE']];
  function gravestone(lines, x, z, turn, lean) {
    const s = group(x, height(x, z) - 0.06, z, scene, turn);
    const slab = add(cached('slab', () => {
      const sh = new THREE.Shape(); sh.moveTo(-0.62, 0); sh.lineTo(0.62, 0); sh.lineTo(0.62, 1.05); sh.absarc(0, 1.05, 0.62, 0, Math.PI, false); sh.lineTo(-0.62, 0);
      return new THREE.ExtrudeGeometry(sh, { depth: 0.2, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 18 }).translate(0, 0, -0.1);
    }), stone, 0, 0, 0, s);
    const cv = document.createElement('canvas'); cv.width = cv.height = 256;
    const g = cv.getContext('2d'); g.fillStyle = '#322c48'; g.textAlign = 'center';
    lines.forEach((line, i) => {
      let px = 46;
      do g.font = `700 ${px--}px Georgia, serif`; while (g.measureText(line).width > 214);
      g.fillText(line, 128, 92 + i * 56);
    });
    g.fillRect(74, 174, 108, 5);
    const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
    add(cached('epitaph', () => new THREE.PlaneGeometry(1.2, 1.2)), new THREE.MeshBasicMaterial({ map: t, transparent: true }), 0, 0.98, 0.136, s, false);
    const mound = ball(0.62, mat('#6a5472', { roughness: 1 }), 0, 0, 0.95, s); mound.scale.set(1, 0.3, 1.6);
    slab.rotation.z = lean;
    quiet(s);
    props.push({ obj: s, h: 1.9 });
  }
  gravestone(STONES[0], -4.6, 14.2, 0.25, 0.05); gravestone(STONES[1], -2.2, 15.4, 0.35, -0.06); gravestone(STONES[2], 0.6, 14.4, 0.45, 0.03);
  gravestone(STONES[3], 16.4, 1.6, 1.1, -0.05); gravestone(STONES[4], 16.8, -1.4, 1.2, 0.06);

  // ---------- ghosts: they keep behind the room, so they never cover the staff ----------
  const sheet = new THREE.MeshBasicMaterial({ color: '#efeaff', transparent: true, opacity: 0.82, toneMapped: false }), dark = new THREE.MeshBasicMaterial({ color: '#241a3a', toneMapped: false });
  const ghosts = [0, 1, 2].map((i) => {
    const g = group(0, 0, 0);
    const body = add(cached('sheet', () => {
      const geo = new THREE.LatheGeometry([[0, 1.5], [0.2, 1.47], [0.38, 1.33], [0.47, 1.1], [0.5, 0.8], [0.54, 0.4], [0.62, 0]].map(([r, y]) => new THREE.Vector2(r, y)), 40), a = geo.attributes.position;
      for (let k = 0; k < a.count; k++) { const y = a.getY(k), w = Math.max(0, 0.6 - y), ang = Math.atan2(a.getZ(k), a.getX(k)); a.setXYZ(k, a.getX(k) * (1 + 0.12 * w * Math.cos(ang * 7)), y - 0.22 * w * Math.cos(ang * 7), a.getZ(k) * (1 + 0.12 * w * Math.cos(ang * 7))); }
      return geo;
    }), sheet, 0, 0, 0, g, false);
    body.renderOrder = 2;
    for (const x of [-0.16, 0.16]) ball(0.075, dark, x, 1.12, 0.43, g).scale.set(1, 1.5, 0.5);
    ball(0.08, dark, 0, 0.86, 0.48, g).scale.set(1, 1.35, 0.5);
    for (const x of [-1, 1]) { const arm = ball(0.15, sheet, x * 0.55, 0.85, 0.2, g); arm.scale.set(1.3, 0.7, 0.9); arm.rotation.z = x * 0.5; }
    quiet(g);
    g.scale.setScalar(1.25);
    return { g, i };
  });
  ticks.push((t) => ghosts.forEach(({ g, i }) => {
    const u = REDUCED ? i * 2.1 : t * 0.045 + i * 2.1, along = 0.5 + 0.5 * Math.sin(u);  // from the left end of the back to the right end, and back
    const side = along * (2 * ROOM_X + 2 * ROOM_Z), bend = 2 * ROOM_Z;
    if (side < bend) g.position.set(-ROOM_X - 2.4, 0, ROOM_Z - side); else g.position.set(-ROOM_X + side - bend, 0, -ROOM_Z - 2.4);
    g.position.y = 3.1 + i * 0.5 + (REDUCED ? 0 : Math.sin(t * 0.9 + i * 2) * 0.35);
    g.rotation.set(0, Math.PI / 4 + (REDUCED ? 0 : Math.sin(t * 0.5 + i) * 0.4), REDUCED ? 0 : Math.sin(t * 0.7 + i) * 0.08);
  }));

  // ---------- bats ----------
  const batMat = new THREE.MeshBasicMaterial({ color: '#120b20', side: THREE.DoubleSide, toneMapped: false });
  const wing = () => cached('wing', () => { const s = new THREE.Shape(); s.moveTo(0, 0.1); s.quadraticCurveTo(0.35, 0.34, 0.95, 0.2); s.quadraticCurveTo(0.74, 0.02, 0.7, -0.16); s.quadraticCurveTo(0.52, -0.02, 0.42, -0.2); s.quadraticCurveTo(0.24, -0.04, 0, -0.16); return new THREE.ShapeGeometry(s, 6).rotateX(-Math.PI / 2); });
  function bat(parent, size) {
    const b = group(0, 0, 0, parent), wings = [];
    b.scale.setScalar(size);
    const body = ball(0.12, batMat, 0, 0, 0, b); body.scale.set(0.9, 0.9, 1.8);
    for (const x of [-0.06, 0.06]) add(cached('batEar', () => new THREE.ConeGeometry(0.04, 0.12, 5)), batMat, x, 0.12, -0.16, b, false);
    for (const side of [1, -1]) { const w = group(0, 0, 0, b); add(wing(), batMat, 0, 0, 0, w, false); w.scale.x = side; wings.push([w, side]); }
    return { b, wings };
  }
  const bats = Array.from({ length: 9 }, (_, i) => {
    const x = bat(scene, 0.75 + rnd() * 0.5);
    quiet(x.b);
    return { ...x, cx: -13 + (i % 5) * 5.5, cz: -13 - (i % 3) * 2, r: 3 + rnd() * 4, y: 5.4 + rnd() * 3.2, v: (0.35 + rnd() * 0.3) * (i % 2 ? 1 : -1), at: rnd() * 6.3 };
  });
  ticks.push((t) => bats.forEach((k) => {
    const a = k.at + (REDUCED ? 0 : t * k.v);
    k.b.position.set(k.cx + Math.cos(a) * k.r, k.y + (REDUCED ? 0 : Math.sin(t * 1.3 + k.at) * 0.5), k.cz + Math.sin(a) * k.r * 0.6);
    k.b.rotation.y = -a + (k.v > 0 ? Math.PI : 0);
    const flap = REDUCED ? 0.25 : Math.sin(t * 13 + k.at * 5) * 0.65 + 0.15;
    for (const [w, side] of k.wings) w.rotation.z = flap * side;
  }));

  // ---------- leaves: on the ground, and a few still falling ----------
  const LEAVES = ['#e0852f', '#c9502a', '#d9a63a', '#a8452f'];
  {
    const shape = new THREE.Shape(); shape.moveTo(0, -0.16); shape.quadraticCurveTo(0.13, 0, 0, 0.16); shape.quadraticCurveTo(-0.13, 0, 0, -0.16);
    const N = 700, geo = new THREE.ShapeGeometry(shape, 3).rotateX(-Math.PI / 2), m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), N);
    const at = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < N; i++) {
      let x, z;
      do { x = (rnd() - 0.5) * 66; z = (rnd() - 0.5) * 60; } while (!outside(x, z));
      at.position.set(x, height(x, z) + 0.05, z); at.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.3, (rnd() - 0.5) * 0.5); at.scale.setScalar(0.8 + rnd() * 0.9); at.updateMatrix();
      m.setMatrixAt(i, at.matrix); m.setColorAt(i, c.set(LEAVES[i % 4]).multiplyScalar(0.62 + rnd() * 0.3));
    }
    m.raycast = () => {}; m.frustumCulled = false; scene.add(m);

    const F = 90, falling = new THREE.InstancedMesh(geo, m.material, F), list = [];
    const put = (l, y) => { do { l.x = (rnd() - 0.5) * 70; l.z = (rnd() - 0.5) * 60; } while (!outside(l.x, l.z)); l.y = y; };
    for (let i = 0; i < F; i++) { const l = { fall: 0.5 + rnd() * 0.6, sway: rnd() * 6.3 }; put(l, GROUND + rnd() * 14); list.push(l); falling.setColorAt(i, c.set(LEAVES[i % 4])); }
    falling.raycast = () => {}; falling.frustumCulled = false; scene.add(falling);
    let first = true;
    ticks.push((t, dt) => {
      if (REDUCED && !first) return;
      first = false;
      list.forEach((l, i) => {
        if (!REDUCED) { l.y -= l.fall * dt; l.x += Math.sin(t * 0.9 + l.sway) * dt * 0.7; }
        if (l.y < GROUND) put(l, 14);
        if (!outside(l.x, l.z)) put(l, l.y);
        at.position.set(l.x, l.y, l.z); at.rotation.set(t * l.fall + l.sway, l.sway, Math.sin(t + l.sway)); at.scale.setScalar(1.2); at.updateMatrix();
        falling.setMatrixAt(i, at.matrix);
      });
      falling.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- night in the windows ----------
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#1d1440'); gr.addColorStop(0.65, '#5b2f62'); gr.addColorStop(1, '#c9683a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ffeec2'; g.beginPath(); g.arc(w * 0.7, h * 0.3, 28, 0, 7); g.fill();
    g.fillStyle = '#160e24'; g.strokeStyle = '#160e24'; g.lineCap = 'round';
    g.beginPath(); g.moveTo(0, h * 0.84); g.quadraticCurveTo(w * 0.4, h * 0.74, w, h * 0.86); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    const branch = (x, y, a, len, thick) => { const x2 = x + Math.cos(a) * len, y2 = y + Math.sin(a) * len; g.lineWidth = thick; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (len > 10) { branch(x2, y2, a - 0.45 - rnd() * 0.2, len * 0.7, thick * 0.65); branch(x2, y2, a + 0.4 + rnd() * 0.2, len * 0.68, thick * 0.65); } };
    branch(w * 0.2, h * 0.86, -1.5, 46, 8); branch(w * 0.9, h * 0.86, -1.7, 38, 7);
    sky.needsUpdate = true;
  }

  // ---------- paper bats and cobwebs on the walls ----------
  const paper = () => cached('paperBat', () => { const s = new THREE.Shape(); s.moveTo(0, 0.1); s.lineTo(0.05, 0.17); s.lineTo(0.08, 0.08); s.quadraticCurveTo(0.24, 0.24, 0.5, 0.12); s.quadraticCurveTo(0.38, 0.02, 0.36, -0.1); s.quadraticCurveTo(0.26, -0.02, 0.2, -0.12); s.quadraticCurveTo(0.1, -0.04, 0, -0.17);
    s.quadraticCurveTo(-0.1, -0.04, -0.2, -0.12); s.quadraticCurveTo(-0.26, -0.02, -0.36, -0.1); s.quadraticCurveTo(-0.38, 0.02, -0.5, 0.12); s.quadraticCurveTo(-0.24, 0.24, -0.08, 0.08); s.lineTo(-0.05, 0.17); s.closePath(); return new THREE.ShapeGeometry(s, 5); });
  for (const [x, y, s, turn] of [[2.9, 2.95, 0.5, 0.2], [3.35, 2.6, 0.38, -0.25], [2.85, 2.2, 0.32, 0.35], [6.3, 3, 0.5, -0.15], [8.65, 3.05, 0.42, 0.25], [11.7, 2.9, 0.34, -0.3]]) {
    const b = add(paper(), batMat, x, y, -8.93, scene, false); b.scale.setScalar(s * 1.5); b.rotation.z = turn; b.raycast = () => {};
  }
  const web = cached('web', () => {
    const p = [], S = 5, R = 5, pt = (i, r) => { const a = i / S * Math.PI / 2; return [Math.cos(a) * r, -Math.sin(a) * r, 0]; };
    for (let i = 0; i <= S; i++) p.push(0, 0, 0, ...pt(i, 1.12));
    for (let k = 1; k <= R; k++) for (let i = 0; i < S; i++) {  // threads that sag towards the corner
      const r = k / R, a = pt(i, r), b = pt(i + 1, r), m = [(a[0] + b[0]) / 2 * 0.9, (a[1] + b[1]) / 2 * 0.9, 0];
      p.push(...a, ...m, ...m, ...b);
    }
    return new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  });
  const thread = new THREE.LineBasicMaterial({ color: '#8f86a8', transparent: true, opacity: 0.85 });
  for (const [x, y, z, ry, s] of [[-11.94, 3.36, -8.92, 0, 1.15], [-11.93, 3.36, -8.92, -Math.PI / 2, 1.15], [12.05, 3.36, -8.92, Math.PI, 0.9]]) {
    const w = new THREE.LineSegments(web, thread); w.position.set(x, y, z); w.rotation.y = ry; w.scale.setScalar(s); w.raycast = () => {}; scene.add(w);
  }
  {
    const s = group(-11.3, 0, -8.3), silk = cyl(0.008, 0.008, 1, '#cfc8e0', 0, 0, 0, s, 4);
    const spider = group(0, 0, 0, s);
    ball(0.13, '#1b1526', 0, 0, 0, spider); ball(0.08, '#1b1526', 0, -0.13, 0.05, spider);
    for (const x of [-0.03, 0.03]) ball(0.02, '#ff5a3c', x, -0.16, 0.12, spider);
    for (const side of [-1, 1]) for (let i = 0; i < 4; i++) { const leg = torus(0.12, 0.012, Math.PI * 0.8, '#1b1526', side * 0.16, 0.02, 0, spider); leg.rotation.set(0, (i - 1.5) * 0.45 + (side < 0 ? Math.PI : 0), -0.3); }
    quiet(s);
    ticks.push((t) => { const y = 2.5 + (REDUCED ? 0 : Math.sin(t * 0.5) * 0.4); spider.position.y = y; silk.position.y = (y + 3.4) / 2; silk.scale.y = 3.4 - y; });
  }

  // ---------- a cauldron in the corner of the break room ----------
  for (const m of cornerPlant) m.visible = false;
  {
    const c = group(11, 0, -7.7), iron = mat('#2a2733', { roughness: 0.5, metalness: 0.4 });
    const pot = add(cached('cauldron', () => new THREE.LatheGeometry([[0, 0.2], [0.34, 0.24], [0.6, 0.42], [0.7, 0.72], [0.62, 1], [0.56, 1.08], [0.66, 1.16], [0.62, 1.2], [0.5, 1.1]].map(([r, y]) => new THREE.Vector2(r, y)), 36)), iron, 0, 0, 0, c);
    pot.material.side = THREE.DoubleSide;
    for (const a of [0.5, 2.6, 4.7]) cyl(0.07, 0.05, 0.36, iron, Math.cos(a) * 0.42, 0.16, Math.sin(a) * 0.42, c, 8);
    for (const s of [-1, 1]) torus(0.13, 0.03, Math.PI * 2, iron, s * 0.74, 0.86, 0, c).rotation.y = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.3, log = cyl(0.06, 0.06, 0.7, '#6b4528', Math.cos(a) * 0.42, 0.06, Math.sin(a) * 0.42, c, 7); log.rotation.set(Math.PI / 2, 0, a); }
    const brew = new THREE.MeshStandardMaterial({ color: '#4fbf2a', emissive: '#5fe02e', emissiveIntensity: 0.75, roughness: 0.3 });
    cyl(0.56, 0.56, 0.03, brew, 0, 1.08, 0, c);
    const bubbles = Array.from({ length: 9 }, (_, i) => ({ b: ball(0.09, brew, 0, 1.1, 0, c), a: i * 2.4, r: 0.12 + (i % 4) * 0.11, at: i / 9 }));
    bubbles.forEach(({ b }) => { b.castShadow = false; b.userData.noOutline = true; });
    ticks.push((t) => bubbles.forEach(({ b, a, r, at }) => {
      const u = REDUCED ? at : (t * 0.42 + at) % 1;
      b.position.set(Math.cos(a) * r, 1.08 + u * u * 0.85, Math.sin(a) * r); b.scale.setScalar(Math.max(0.01, 1.15 * Math.sin(u * Math.PI)));
    }));
    const glow = new THREE.PointLight(0x7dff4a, 5, 5, 1.6); glow.position.set(-0.4, 1.9, 0.6); c.add(glow);
    pumpkin(-1.1, 0, 0.55, 0.34, 0, 0.5, c); pumpkin(-0.55, 0, 1.15, 0.26, 2, 0.7, c); pumpkin(0.45, 0, 1.3, 0.4, 1, 0.6, c);
  }
  pumpkin(-3.9, 0, 8.3, 0.3, 1, 0.8);

  // ---------- costumes ----------
  const pointed = (key, bend) => cached(key, () => {  // a tall cone whose tip hangs over
    const geo = new THREE.ConeGeometry(0.265, 0.72, 28, 10), a = geo.attributes.position;
    for (let i = 0; i < a.count; i++) { const u = Math.max(0, (a.getY(i) + 0.1) / 0.46); a.setX(i, a.getX(i) + u * u * bend); a.setY(i, a.getY(i) - u * u * 0.06); }
    geo.computeVertexNormals();
    return geo;
  });
  function witchHat(head, [cloth, band]) {
    cyl(0.5, 0.52, 0.035, cloth, 0, 0.17, -0.03, head, 36);
    add(pointed('witch', 0.2), cloth, 0, 0.53, -0.03, head);
    cyl(0.262, 0.275, 0.09, band, 0, 0.225, -0.03, head, 30);
    const buckle = rbox(0.11, 0.1, 0.03, 0.01, '#f0c24b', 0, 0.23, 0.245, head); buckle.userData.noOutline = true;
  }
  function wizardHat(head) {
    cyl(0.43, 0.46, 0.035, '#33408f', 0, 0.17, -0.03, head, 36);
    add(pointed('wizard', -0.16), '#33408f', 0, 0.53, -0.03, head);
    for (const [a, y, r] of [[0.1, 0.3, 0.225], [1.2, 0.4, 0.185], [-0.9, 0.44, 0.175], [0.35, 0.56, 0.13], [2.6, 0.32, 0.22], [-2.2, 0.42, 0.18]]) ball(0.032, '#ffd75e', Math.sin(a) * r, y, Math.cos(a) * r - 0.03, head).userData.noOutline = true;
  }
  function pumpkinHat(head) {
    const p = add(cached('pumpkin', () => null), skin, 0, 0.2, -0.03, head); p.scale.set(0.37, 0.32, 0.37);
    const stem = cyl(0.035, 0.05, 0.14, '#5a6b2c', 0.01, 0.47, -0.03, head, 7); stem.rotation.z = -0.25;
    const leaf = ball(0.08, '#6f9a3a', 0.1, 0.44, 0, head); leaf.scale.set(1.3, 0.25, 0.8); leaf.rotation.z = -0.25;
  }
  function bandage(head) {
    const cloth = '#ece4d0';
    const dome = ball(0.312, cloth, 0, 0.07, -0.03, head); dome.scale.set(1, 0.95, 1.02);
    for (const [y, tilt, r] of [[0.09, 0.14, 0.315], [0.17, -0.18, 0.295], [0.25, 0.12, 0.245], [0.32, -0.1, 0.18]]) { const w = torus(r, 0.022, Math.PI * 2, '#d8cdb2', 0, y, -0.03, head); w.rotation.set(Math.PI / 2, tilt, 0); w.userData.noOutline = true; }
    const end = rbox(0.09, 0.34, 0.03, 0.012, cloth, 0.25, -0.1, -0.2, head); end.rotation.z = 0.25;
  }
  function horns(head) {
    for (const s of [-1, 1]) { const h = add(cached('horn', () => new THREE.ConeGeometry(0.07, 0.26, 14)), '#d92b2b', s * 0.17, 0.37, 0.02, head); h.rotation.z = -s * 0.35; const tip = add(cached('hornTip', () => new THREE.ConeGeometry(0.035, 0.12, 12)), '#d92b2b', s * 0.2, 0.52, 0.02, head); tip.rotation.z = s * 0.2; }
  }
  function catEars(head) {
    for (const s of [-1, 1]) {
      const ear = add(cached('catEar', () => new THREE.ConeGeometry(0.11, 0.22, 4)), '#221c2c', s * 0.18, 0.36, 0, head); ear.rotation.set(0, Math.PI / 4, -s * 0.22);
      const inner = add(cached('catEarIn', () => new THREE.ConeGeometry(0.06, 0.14, 3)), '#ef8fb5', s * 0.18, 0.34, 0.06, head); inner.rotation.z = -s * 0.22; inner.userData.noOutline = true;
      for (const y of [-0.09, -0.06]) { const w = rbox(0.13, 0.008, 0.008, 0.003, '#221c2c', s * 0.17, y, 0.265, head); w.rotation.set(0, s * 0.5, s * (y + 0.075) * 9); w.userData.noOutline = true; }
    }
  }
  const CLOTH = [['#2a2138', '#8a45d6'], ['#2a2138', '#ff8a1f'], ['#3d2158', '#7be04a']];
  // the same costume on every visit: by the order the staff came in. With ears or horns the hair stays visible.
  const COSTUMES = ['witch', 'pumpkin', 'cat', 'wizard', 'mummy', 'horns'];
  const costume = (p) => COSTUMES[p.i % COSTUMES.length];
  function hat(p) {
    const c = costume(p);
    if (c === 'witch') witchHat(p.head, CLOTH[Math.floor(p.i / COSTUMES.length) % CLOTH.length]);
    else ({ pumpkin: pumpkinHat, cat: catEars, wizard: wizardHat, mummy: bandage, horns })[c](p.head);
  }

  return { hat, covers: (p) => !['cat', 'horns'].includes(costume(p)), tick(t, dt) { for (const f of ticks) f(t, dt); } };
}
