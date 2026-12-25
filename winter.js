// The office's winter edition: a snowy forest at dusk around the room, falling snow, a Christmas tree with
// ornaments and lights, light strings on the walls and a winter hat for everyone.
// Loaded by office.html only while the edition is on (Settings → Look, or ?winter to preview it).

import { scenery, dice, ROOM_X, ROOM_Z, GROUND } from './scenery.js';

const SNOW = '#f4f8ff';

export function start(o) {
  const { THREE, scene, sky, cornerPlant, add, mat, cached, rbox, cyl, ball, torus, group, REDUCED } = o;
  const rnd = dice(1224);

  function firGeometry(merged, tiers, slim) {
    const green = new THREE.Color('#2f5a58'), dark = new THREE.Color('#1f3b44'), white = new THREE.Color('#d3e0f8'), bark = new THREE.Color('#33293a');
    const parts = [{ geo: new THREE.CylinderGeometry(0.035, 0.05, 0.2, 6).translate(0, 0.08, 0), color: () => bark }];
    for (let i = 0; i < tiers; i++) {
      const u = i / tiers, r = (0.3 - 0.21 * u) * slim, h = 0.42 - 0.12 * u, y = 0.14 + u * 0.66;
      parts.push({ geo: new THREE.ConeGeometry(r, h, 9).rotateY(i * 0.7).translate(0, y + h / 2, 0), color: (ny) => (ny < -0.5 ? dark : green) });
      // snow on the upper part of each tier
      parts.push({ geo: new THREE.ConeGeometry(r * 0.72, h * 0.72, 9).rotateY(i * 0.7).translate(0, y + h * 0.655, 0), color: () => white });
    }
    return merged(parts);
  }
  const { ticks, props, height, bulb } = scenery(o, rnd, {
    name: '❄ Winter Edition',
    // an evening sky behind the scene
    css: `
    #scene { border-radius: 20px; overflow: hidden; background:
      radial-gradient(60% 40% at 72% 0%, rgba(190, 150, 210, .35), transparent 70%), linear-gradient(#131c3d 0%, #2c3d6b 45%, #4a5f92 100%); }
    #feed { background: rgba(16, 24, 48, .74); }
    @media (min-width: 701px) { .hint { left: 50%; right: auto; transform: translateX(-50%); width: max-content; max-width: 94%; padding: 3px 14px; border-radius: 999px; background: rgba(16, 24, 48, .66); color: rgba(240, 244, 255, .9); } }
    .edition { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; color: #dcebff; background: rgba(140, 190, 255, .16); border: 1px solid rgba(170, 210, 255, .32); }
    @media (max-width: 700px) { #scene { overflow: visible; } #scene > canvas { border-radius: 16px; } }`,
    trees: (merged) => [firGeometry(merged, 4, 1), firGeometry(merged, 5, 0.82), firGeometry(merged, 3, 1.12)], kinds: 3,
    haze: '#7f94c8', ground: { near: '#c2d2ef', far: '#5b70a6', shade: '#5a70a8', warm: '#ffd9a0' },
    lights: ['#ff5a4f', '#ffd15c', '#5fd37a', '#5cb6ff'],
  });

  // ---------- a snowman in front of the room ----------
  const man = group(5.4, height(5.4, 15.6), 15.6, scene, 0.6);
  {
    const s = new THREE.MeshStandardMaterial({ color: '#a9bce0', roughness: 1 });
    ball(0.72, s, 0, 0.6, 0, man); ball(0.52, s, 0, 1.5, 0, man); ball(0.36, s, 0, 2.15, 0, man);
    for (const y of [1.35, 1.6]) ball(0.05, '#1c2130', 0, y, 0.5, man);
    for (const x of [-0.12, 0.12]) ball(0.045, '#1c2130', x, 2.24, 0.32, man);
    const nose = add(new THREE.ConeGeometry(0.06, 0.36, 10), '#d9782f', 0, 2.13, 0.5, man); nose.rotation.x = Math.PI / 2;
    torus(0.36, 0.09, Math.PI * 2, '#a8323c', 0, 1.88, 0, man).rotation.x = Math.PI / 2;
    rbox(0.16, 0.5, 0.08, 0.03, '#a8323c', 0.22, 1.62, 0.44, man).rotation.z = 0.15;
    cyl(0.4, 0.4, 0.05, '#20232f', 0, 2.42, 0, man); cyl(0.26, 0.27, 0.4, '#20232f', 0, 2.63, 0, man);
    for (const side of [-1, 1]) { const arm = cyl(0.025, 0.035, 0.85, '#4a3426', side * 0.78, 1.75, 0, man, 6); arm.rotation.z = -side * 1.05; }
    man.traverse((m) => { m.castShadow = m.receiveShadow = false; m.raycast = () => {}; });
    props.push({ obj: man, h: 2.4 });
  }

  // ---------- snow on the building, winter in the windows ----------
  const snow = new THREE.MeshStandardMaterial({ color: SNOW, roughness: 1 });
  rbox(24.9, 0.14, 0.5, 0.06, snow, 0, 3.64, -9.12);
  rbox(0.5, 0.14, 18.9, 0.06, snow, -12.12, 3.64, 0);
  for (let i = 0; i < 26; i++) {  // uneven, not a plank
    const along = rnd(), r = 0.16 + rnd() * 0.16;
    const lump = i % 2 ? ball(1, snow, -12 + along * 24, 3.68, -9.12) : ball(1, snow, -12.12, 3.68, -9 + along * 18);
    lump.scale.set(i % 2 ? r * 3 : 0.24, r * 0.5, i % 2 ? 0.24 : r * 3);
  }
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#3a4d86'); gr.addColorStop(0.7, '#a8a6d2'); gr.addColorStop(1, '#eac7c6');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (const [row, color, base] of [[0, '#7486b4', 0.72], [1, '#3d5273', 0.84]]) for (let i = 0; i < 9; i++) {
      const x = (i + rnd() * 0.7) / 8.5 * w, th = 50 + rnd() * 45;
      g.fillStyle = color;
      for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x, h * base - th + k * th * 0.24); g.lineTo(x - 9 - k * 6, h * base - th * 0.5 + k * th * 0.25); g.lineTo(x + 9 + k * 6, h * base - th * 0.5 + k * th * 0.25); g.fill(); }
      g.fillRect(x - 3, h * base - 4, 6, 40 + row);
    }
    g.fillStyle = '#e8effc'; g.beginPath(); g.moveTo(0, h * 0.86); g.quadraticCurveTo(w * 0.4, h * 0.76, w, h * 0.88); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    g.fillStyle = 'rgba(255,255,255,.9)';
    for (let i = 0; i < 60; i++) { g.beginPath(); g.arc(rnd() * w, rnd() * h, 0.8 + rnd() * 1.7, 0, 7); g.fill(); }
    sky.needsUpdate = true;
  }

  // ---------- falling snow: everywhere but inside the room ----------
  {
    const N = 1100, SPAN = 46, TOP = 22, p = new Float32Array(N * 3), v = [];
    const put = (i, y) => {
      let x, z;
      do { x = (rnd() - 0.5) * 2 * SPAN; z = (rnd() - 0.5) * 2 * SPAN; } while (Math.abs(x) < ROOM_X + 0.6 && Math.abs(z) < ROOM_Z + 0.6);
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    };
    for (let i = 0; i < N; i++) { put(i, GROUND + rnd() * (TOP - GROUND)); v.push({ fall: 0.7 + rnd() * 0.9, sway: rnd() * 6.3 }); }
    const geo = new THREE.BufferGeometry(), attr = new THREE.BufferAttribute(p, 3);
    geo.setAttribute('position', attr);
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const flakes = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), color: '#eef4ff', size: 5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    flakes.frustumCulled = false;
    flakes.raycast = () => {};
    scene.add(flakes);
    if (!REDUCED) ticks.push((t, dt) => {
      for (let i = 0; i < N; i++) {
        p[i * 3 + 1] -= v[i].fall * dt;
        p[i * 3] += Math.sin(t * 0.6 + v[i].sway) * dt * 0.25;
        const inside = Math.abs(p[i * 3]) < ROOM_X + 0.3 && Math.abs(p[i * 3 + 2]) < ROOM_Z + 0.3;
        if (inside || p[i * 3 + 1] < GROUND) put(i, inside ? p[i * 3 + 1] : TOP);
      }
      attr.needsUpdate = true;
    });
  }

  // ---------- the Christmas tree in the corner of the break room ----------
  for (const m of cornerPlant) m.visible = false;
  {
    const tree = group(11.05, 0, -7.75), needles = ['#2f7d4f', '#2a7348'];
    cyl(0.42, 0.34, 0.36, '#a8323c', 0, 0.18, 0, tree); torus(0.42, 0.035, Math.PI * 2, '#e8c15a', 0, 0.36, 0, tree).rotation.x = Math.PI / 2;
    cyl(0.1, 0.12, 0.4, '#6b4a2f', 0, 0.45, 0, tree);
    const TIERS = 5, base = 0.52, tierAt = (i) => ({ y: base + i * 0.43, r: 1.12 - i * 0.2, h: 0.86 - i * 0.05 });
    for (let i = 0; i < TIERS; i++) {
      const { y, r, h } = tierAt(i);
      // a cone whose edge goes up and down a little, like branches
      const geo = new THREE.ConeGeometry(r, h, 40, 4), a = geo.attributes.position;
      for (let k = 0; k < a.count; k++) {
        const x = a.getX(k), z = a.getZ(k), low = Math.max(0, 0.5 - (a.getY(k) / h)), ang = Math.atan2(z, x), wave = Math.cos(ang * 10 + i);
        a.setXYZ(k, x * (1 + wave * 0.07 * low), a.getY(k) - (0.06 + wave * 0.05) * low * low, z * (1 + wave * 0.07 * low));
      }
      geo.computeVertexNormals();
      add(geo, needles[i % 2], 0, y + h / 2, 0, tree);
    }
    // where the tree's surface is at a height, so things hang on it and not in it
    const surface = (tier, u) => { const { y, r, h } = tierAt(tier); return { y: y + h * u, r: r * (1 - u) }; };
    const gold = new THREE.MeshStandardMaterial({ color: '#f0c24b', roughness: 0.25, metalness: 0.35 });
    const shiny = ['#d8343f', '#f0c24b', '#3f7fd0', '#f3f3f7', '#b04fc0'].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.22, metalness: 0.25 }));
    let n = 0;
    for (let i = 0; i < TIERS; i++) {
      const count = 11 - i * 2;
      for (let k = 0; k < count; k++) {
        const ang = k / count * Math.PI * 2 + i * 0.6, s = surface(i, 0.1);
        const b = ball(0.075, shiny[n++ % shiny.length], Math.cos(ang) * (s.r + 0.02), s.y - 0.05, Math.sin(ang) * (s.r + 0.02), tree);
        const cap = cyl(0.02, 0.02, 0.03, gold, 0, 0.08, 0, b, 8); cap.castShadow = false;
      }
      for (let k = 0; k < count + 2; k++) {
        const ang = (k + 0.5) / (count + 2) * Math.PI * 2 + i, s = surface(i, 0.3);
        bulb(k + i, Math.cos(ang) * (s.r + 0.03), s.y, Math.sin(ang) * (s.r + 0.03), tree);
      }
    }
    // the star
    const star = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.1 : 0.24, a = Math.PI / 2 + i * Math.PI / 5; star[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); }
    const starMat = new THREE.MeshStandardMaterial({ color: '#ffd75e', emissive: '#ffb52e', emissiveIntensity: 0.9 });
    add(new THREE.ExtrudeGeometry(star, { depth: 0.06, bevelEnabled: true, bevelSize: 0.015, bevelThickness: 0.015, bevelSegments: 2 }).translate(0, 0, -0.03), starMat, 0, 3.13, 0, tree).rotation.y = Math.PI / 4;
    // presents
    for (const [x, z, w, h, c, r, turn] of [[-0.95, 0.75, 0.5, 0.34, '#3f7fd0', '#f3f3f7', 0.3], [-0.35, 1.15, 0.38, 0.46, '#d8343f', '#f0c24b', -0.2], [0.35, 1.2, 0.56, 0.26, '#4f9f63', '#f3f3f7', 0.15]]) {
      const b = group(x, 0, z, tree, turn);
      rbox(w, h, w, 0.03, c, 0, h / 2, 0, b); rbox(w + 0.02, h + 0.015, 0.07, 0.01, r, 0, h / 2, 0, b); rbox(0.07, h + 0.015, w + 0.02, 0.01, r, 0, h / 2, 0, b);
      for (const side of [-1, 1]) { const loop = torus(0.07, 0.02, Math.PI * 2, r, side * 0.07, h + 0.06, 0, b); loop.rotation.y = side * 0.5; }
    }
    const glow = new THREE.PointLight(0xffc27a, 5, 5, 1.6);
    glow.position.set(-0.7, 1.6, 1.3);
    tree.add(glow);
  }

  // ---------- winter hats ----------
  const WOOL = [['#c8353f', '#f4f1ea'], ['#2f6fb8', '#f4f1ea'], ['#2f8a5a', '#f0c24b'], ['#e0a02e', '#7a3b1e'], ['#7a4fb5', '#e9ddf7'], ['#e06a8b', '#f4f1ea']];
  function bobbleHat(head, [wool, trim]) {
    const dome = ball(0.318, wool, 0, 0.1, -0.03, head); dome.scale.set(1, 0.98, 1.02);
    // a knitted band round the middle, a folded brim with ribs, a bobble
    add(cached('knitBand', () => new THREE.CylinderGeometry(0.29, 0.314, 0.07, 36, 1, true)), trim, 0, 0.215, -0.03, head).userData.noOutline = true;
    add(cached('knitBrim', () => new THREE.CylinderGeometry(0.325, 0.33, 0.12, 36)), trim, 0, 0.08, -0.03, head);
    for (let i = 0; i < 20; i++) { const a = i / 20 * Math.PI * 2; rbox(0.014, 0.1, 0.014, 0.005, wool, Math.sin(a) * 0.33, 0.08, Math.cos(a) * 0.33 - 0.03, head).userData.noOutline = true; }
    ball(0.1, trim, 0, 0.46, -0.03, head);
  }
  function santaHat(head) {
    add(cached('santaBrim', () => new THREE.TorusGeometry(0.29, 0.07, 12, 30)), '#fbfbfb', 0, 0.1, -0.03, head).rotation.x = Math.PI / 2;
    const dome = ball(0.29, '#c8202d', 0, 0.13, -0.03, head); dome.scale.set(1, 0.95, 1);
    const tip = add(cached('santaTip', () => new THREE.ConeGeometry(0.215, 0.44, 24)), '#c8202d', 0.1, 0.42, -0.05, head); tip.rotation.z = -0.55;
    const end = add(cached('santaEnd', () => new THREE.ConeGeometry(0.085, 0.26, 16)), '#c8202d', 0.29, 0.49, -0.06, head); end.rotation.z = -1.9;
    ball(0.075, '#fbfbfb', 0.4, 0.42, -0.06, head);
  }
  function furHat(head) {
    const crown = ball(0.31, '#7b5236', 0, 0.12, -0.03, head); crown.scale.set(1, 0.9, 1.02);
    const front = rbox(0.42, 0.17, 0.09, 0.045, '#e9d8bd', 0, 0.2, 0.25, head); front.rotation.x = -0.28;
    for (const side of [-1, 1]) { const flap = rbox(0.09, 0.36, 0.24, 0.045, '#e9d8bd', side * 0.3, -0.04, -0.03, head); flap.rotation.z = side * 0.12; }
    rbox(0.42, 0.3, 0.09, 0.045, '#e9d8bd', 0, -0.02, -0.31, head);
  }
  function hat(p) {
    // the same hat on every visit: by the order the staff came in
    if (p.i % 4 === 1) santaHat(p.head);
    else if (p.i % 4 === 3) furHat(p.head);
    else bobbleHat(p.head, WOOL[(p.i >> 1) % WOOL.length]);
  }

  return { hat, covers: () => true, tick(t, dt) { for (const f of ticks) f(t, dt); } };
}
