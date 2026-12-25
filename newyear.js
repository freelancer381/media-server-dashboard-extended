// The office's New Year edition: the winter edition at night, with fireworks over the forest, the new year in
// lights on the wall, balloons, confetti and party hats. The office clock counts down the last hour of the year.
// Loaded by office.html only while the edition is on (Settings → Look, or ?newyear to preview it).
import { start as winter } from './winter.js';
import { pageCss, dice } from './scenery.js';

export function start(o) {
  const { THREE, scene, sky, add, mat, cached, rbox, cyl, ball, torus, group, canvasTexture, REDUCED } = o;
  const rnd = dice(2359);
  const base = winter(o, {
    name: '🎆 New Year Edition',
    css: pageCss('linear-gradient(#070a1f 0%, #141b42 50%, #26306a 100%)', '10, 14, 36', '#ffe9b0', '255, 205, 90'),
    haze: '#1c2558', tint: '#7f8cc4', night: '#7684c6', ground: { near: '#48559a', far: '#161d47', shade: '#27316a', warm: '#ffc98a' },
    lights: ['#ffd15c', '#ff6fb0', '#ffd15c', '#6fd0ff'],
  });
  const { ticks } = base;
  const newYear = (now) => now.getFullYear() + (now.getMonth() > 5 ? 1 : 0);  // the one that is about to begin, or has just begun
  // The first quarter of an hour of the year is the big show.
  const midnight = (now) => now.getMonth() === 0 && now.getDate() === 1 && now.getHours() === 0 && now.getMinutes() < 15;

  // ---------- fireworks behind the room ----------
  const COLORS = ['#ffd15c', '#ff5f7e', '#6fd0ff', '#9dff7a', '#d58bff', '#ff9a4a', '#ffffff'];
  const spark = (() => {
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.3, 'rgba(255,255,255,.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    return new THREE.CanvasTexture(cv);
  })();
  const N = 110, RISE = 0.9, LIFE = 2.6;
  const rockets = Array.from({ length: 12 }, () => {
    const geo = new THREE.BufferGeometry(), attr = new THREE.BufferAttribute(new Float32Array(N * 3), 3), dirs = [];
    geo.setAttribute('position', attr);
    const mat = new THREE.PointsMaterial({ map: spark, size: 7 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, depthWrite: false, toneMapped: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false; points.visible = false; points.raycast = () => {};
    scene.add(points);
    return { points, attr, mat, dirs, age: -1, x: 0, y: 0, z: 0 };
  });
  function launch(r) {
    const along = rnd() * 44;  // behind the left wall or behind the back wall
    if (along < 18) { r.x = -16 - rnd() * 8; r.z = 8 - along * 1.2; } else { r.x = -14 + (along - 18) * 1.1; r.z = -14 - rnd() * 8; }
    r.y = 2.5 + rnd() * 4; r.age = 0; r.size = 3 + rnd() * 2.4;
    const ring = rnd() < 0.3, tilt = rnd() * 3;
    for (let i = 0; i < N; i++) {
      const a = i * 2.39996, y = ring ? 0 : 1 - 2 * (i + 0.5) / N, s = Math.sqrt(1 - y * y), k = 0.85 + rnd() * 0.15;
      const v = new THREE.Vector3(Math.cos(a) * s * k, y * k, Math.sin(a) * s * k);
      r.dirs[i] = ring ? v.applyAxisAngle(new THREE.Vector3(1, 0, 0), 0.6 + tilt * 0.3) : v;
    }
    r.mat.color.set(COLORS[Math.floor(rnd() * COLORS.length)]);
    r.points.visible = true;
  }
  function draw(r) {
    const p = r.attr.array, up = Math.min(1, r.age / RISE), u = Math.max(0, r.age - RISE);
    const open = r.size * (1 - Math.exp(-3.2 * u)), drop = u * u * 0.45;
    for (let i = 0; i < N; i++) {
      const d = r.dirs[i], tail = u ? 0 : (i / N) * 1.4 * up;  // on its way up: a short tail
      p[i * 3] = r.x + d.x * open; p[i * 3 + 1] = r.y * up * (2 - up) - tail + d.y * open - drop; p[i * 3 + 2] = r.z + d.z * open;
    }
    r.attr.needsUpdate = true;
    r.mat.opacity = u ? Math.max(0, 1 - Math.pow(u / LIFE, 2)) : 0.45;
  }
  if (REDUCED) rockets.slice(0, 5).forEach((r) => { launch(r); r.age = RISE + 0.75; draw(r); });
  else {
    let next = 0;
    ticks.push((t, dt) => {
      for (const r of rockets) if (r.points.visible) { r.age += dt; if (r.age > RISE + LIFE) r.points.visible = false; else draw(r); }
      if (t < next) return;
      const free = rockets.find((r) => !r.points.visible);
      if (free) launch(free);
      next = t + (midnight(new Date()) ? 0.12 + rnd() * 0.3 : 0.9 + rnd() * 2.2);
    });
  }

  // ---------- the year in lights, on top of the back wall ----------
  const sign = canvasTexture(1024, 320, (g, w, h, text) => {
    g.clearRect(0, 0, w, h);
    g.font = '800 300px Inter, "Segoe UI", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 34; g.strokeStyle = '#7a4a12'; g.strokeText(text || '', w / 2, h / 2 + 12);
    const gr = g.createLinearGradient(0, 30, 0, h - 30); gr.addColorStop(0, '#fff6cf'); gr.addColorStop(0.5, '#ffd15c'); gr.addColorStop(1, '#f29a2e');
    g.lineWidth = 12; g.strokeStyle = '#ffeeb0'; g.strokeText(text || '', w / 2, h / 2 + 12); g.fillStyle = gr; g.fillText(text || '', w / 2, h / 2 + 12);
  });
  const signMat = new THREE.MeshBasicMaterial({ map: sign, transparent: true, side: THREE.DoubleSide, toneMapped: false });
  const board = add(new THREE.PlaneGeometry(5.4, 1.69), signMat, 5.9, 4.46, -9.1, scene, false);
  board.raycast = () => {};
  for (const x of [4.1, 7.7]) cyl(0.04, 0.04, 0.5, '#5b5f78', x, 3.75, -9.14);
  ticks.push((t) => {
    const y = String(newYear(new Date()));
    if (sign.shown !== y) { sign.shown = y; sign.redraw(y); }
    signMat.color.setScalar(REDUCED ? 1 : 0.92 + 0.08 * Math.sin(t * 2.4));
  });

  // ---------- night in the windows ----------
  {
    const cv = sky.image, g = cv.getContext('2d'), w = cv.width, h = cv.height;
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1030'); gr.addColorStop(1, '#2f3a7a');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (const [x, y, r, c] of [[70, 80, 46, '#ffd15c'], [180, 58, 36, '#ff6f9a'], [150, 140, 28, '#7fd6ff']]) for (let i = 0; i < 18; i++) {
      const a = i / 18 * Math.PI * 2; g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath(); g.moveTo(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); g.stroke();
    }
    g.fillStyle = '#8f9ed0'; g.beginPath(); g.moveTo(0, h * 0.86); g.quadraticCurveTo(w * 0.4, h * 0.76, w, h * 0.88); g.lineTo(w, h); g.lineTo(0, h); g.fill();
    sky.needsUpdate = true;
  }

  // ---------- balloons and confetti ----------
  const BALLOONS = ['#ffcf4a', '#ff6fa3', '#5fb8ff', '#b98cff', '#f4f4fa'];
  const bunches = [[-11.2, -7.9, 0], [0.5, -8.2, 2], [11.3, 6.6, 1]].map(([x, z, k]) => {
    const g = group(x, 0, z); rbox(0.22, 0.16, 0.22, 0.04, '#d8343f', 0, 0.08, 0, g);
    const float = group(0, 0, 0, g);
    [[0, 2.65, 0], [-0.3, 2.3, 0.12], [0.3, 2.25, 0.1], [0.05, 1.95, 0.26]].forEach(([bx, by, bz], i) => {
      const b = ball(0.25, BALLOONS[(i + k) % 5], bx, by, bz, float); b.scale.set(1, 1.18, 1);
      add(cached('knot', () => new THREE.ConeGeometry(0.04, 0.07, 8)), BALLOONS[(i + k) % 5], bx, by - 0.32, bz, float);
      const from = new THREE.Vector3(0, 0.16, 0), to = new THREE.Vector3(bx, by - 0.34, bz), len = from.distanceTo(to);
      const cord = cyl(0.006, 0.006, 1, '#d8dcf0', 0, 0, 0, float, 4); cord.scale.y = len; cord.position.copy(from).lerp(to, 0.5); cord.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), to.sub(from).normalize()); cord.castShadow = false;
    });
    return { float, k };
  });
  if (!REDUCED) ticks.push((t) => bunches.forEach(({ float, k }) => { float.rotation.set(Math.sin(t * 0.7 + k) * 0.035, 0, Math.cos(t * 0.6 + k * 2) * 0.035); }));
  {
    const M = 420, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.05).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), M);
    const at = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < M; i++) { at.position.set(1.2 + rnd() * 10.6, 0.02, -8.6 + rnd() * 17.2); at.rotation.set((rnd() - 0.5) * 0.4, rnd() * 6.3, 0); at.updateMatrix(); m.setMatrixAt(i, at.matrix); m.setColorAt(i, c.set(COLORS[i % 6])); }
    m.raycast = () => {}; scene.add(m);
  }

  // ---------- party hats ----------
  const cone = (key, a, b) => cached(key, () => {  // striped round and round
    const geo = new THREE.ConeGeometry(0.2, 0.46, 28, 12).toNonIndexed(), p = geo.attributes.position, c = [], ca = new THREE.Color(a), cb = new THREE.Color(b);
    for (let i = 0; i < p.count; i += 3) {
      const x = (p.getX(i) + p.getX(i + 1) + p.getX(i + 2)) / 3, y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, z = (p.getZ(i) + p.getZ(i + 1) + p.getZ(i + 2)) / 3;
      const k = Math.floor((Math.atan2(z, x) / Math.PI * 2 + y * 9)) & 1 ? ca : cb;
      for (let j = 0; j < 3; j++) c.push(k.r, k.g, k.b);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return geo;
  });
  const PARTY = [['#ff5f8f', '#ffd15c'], ['#4aa8ff', '#f4f4fa'], ['#8f6bff', '#7be0c0'], ['#ff8a3c', '#4aa8ff']];
  const striped = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  const hats = {
    party(head, n) {
      const [a, b] = PARTY[n % PARTY.length];
      const h = group(0.05, 0.24, -0.02, head); h.rotation.z = -0.16;
      add(cone('party' + n % PARTY.length, a, b), striped, 0, 0.22, 0, h);
      ball(0.065, '#ffffff', 0, 0.46, 0, h);
    },
    top(head) {
      cyl(0.4, 0.4, 0.035, '#262a44', 0, 0.2, -0.03, head, 32); cyl(0.27, 0.25, 0.4, '#262a44', 0, 0.41, -0.03, head, 32);
      cyl(0.257, 0.257, 0.09, '#ffcf4a', 0, 0.27, -0.03, head, 32);
    },
    stars(head) {
      torus(0.296, 0.016, Math.PI, '#ffcf4a', 0, 0.03, -0.02, head);
      const star = () => cached('partyStar', () => { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 0.05 : 0.115, a = Math.PI / 2 + i * Math.PI / 5; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ExtrudeGeometry(s, { depth: 0.03, bevelEnabled: false }); });
      for (const x of [-1, 1]) { const c = cyl(0.009, 0.009, 0.2, '#d8dcf0', x * 0.15, 0.4, -0.02, head, 5); c.rotation.z = -x * 0.25; add(star(), x < 0 ? '#ff6fa3' : '#ffcf4a', x * 0.18, 0.55, -0.03, head); }
    },
  };
  const ORDER = ['party', 'stars', 'party', 'top'];
  const kind = (p) => ORDER[p.i % ORDER.length];

  return {
    tick: base.tick,
    hat: (p) => hats[kind(p)](p.head, p.i >> 1),
    covers: (p) => kind(p) === 'top',
    // the last hour of the year counts down, then the new year shows for a quarter of an hour
    clock(now) {
      if (midnight(now)) return String(now.getFullYear());
      if (now.getMonth() !== 11 || now.getDate() !== 31 || now.getHours() !== 23) return '';
      const left = 3600 - now.getMinutes() * 60 - now.getSeconds();
      return `-${String(Math.floor(left / 60)).padStart(2, '0')}:${String(left % 60).padStart(2, '0')}`;
    },
  };
}
