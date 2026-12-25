// What the seasonal editions of the office share: a landscape around the room (forest, ground, whatever stands
// in front of the room steps aside), light strings on its walls, the time of day and a few helpers. The editions
// bring the look; what stands around the office all year is in street.js.

export const ROOM_X = 12.45, ROOM_Z = 9.45;  // half the room's floor slab
export const GROUND = -0.86;

// The same forest on every visit: a small seeded random number generator.
export function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The page around the scene: a sky (CSS backgrounds), the panels' colour and the badge beside the heading. */
export const pageCss = (sky, panel, text, accent) => `
  #scene { border-radius: 20px; overflow: hidden; background: ${sky}; }
  #feed { background: rgba(${panel}, .78); }
  @media (min-width: 701px) { .hint { left: 50%; right: auto; transform: translateX(-50%); width: max-content; max-width: 94%; padding: 3px 14px; border-radius: 999px; background: rgba(${panel}, .7); color: rgba(246, 246, 255, .92); } }
  .edition { font-size: 12px; font-weight: 600; padding: 3px 10px; border-radius: 999px; color: ${text}; background: rgba(${accent}, .16); border: 1px solid rgba(${accent}, .34); }
  @media (max-width: 700px) { #scene { overflow: visible; } #scene > canvas { border-radius: 16px; } }`;

/** Round shapes with fewer triangles, for things that are never seen large. */
export function plainer({ THREE, add, cached }) {
  return {
    ball: (r, c, x, y, z, p) => add(cached(`ls${r}`, () => new THREE.SphereGeometry(r, 16, 11)), c, x, y, z, p),
    capsule: (r, len, c, x, y, z, p) => add(cached(`lk${r},${len}`, () => new THREE.CapsuleGeometry(r, Math.max(0.001, len - 2 * r), 4, 12)), c, x, y, z, p),
    torus: (r, t, arc, c, x, y, z, p) => add(cached(`lt${r},${t},${arc}`, () => new THREE.TorusGeometry(r, t, 6, 20, arc)), c, x, y, z, p),
  };
}

/** Everything below `root` as one mesh with its colours baked in: one draw call instead of dozens.
    Groups marked userData.joint keep moving on their own and are left out. */
export function bake(THREE, root, material, ink) {
  root.updateMatrixWorld(true);
  const back = root.matrixWorld.clone().invert(), m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3();
  const p = [], n = [], c = [], gone = [];
  (function walk(o) {
    for (const k of o.children) {
      if (k.userData.joint) continue;
      if (k.isMesh) {
        const g = k.geometry.index ? k.geometry.toNonIndexed() : k.geometry, a = g.attributes.position, b = g.attributes.normal, col = k.material.color;
        m.multiplyMatrices(back, k.matrixWorld); nm.getNormalMatrix(m);
        for (let i = 0; i < a.count; i++) {
          v.fromBufferAttribute(a, i).applyMatrix4(m); p.push(v.x, v.y, v.z);
          v.fromBufferAttribute(b, i).applyMatrix3(nm).normalize(); n.push(v.x, v.y, v.z);
          c.push(col.r, col.g, col.b);
        }
      }
      gone.push(k);
      walk(k);
    }
  })(root);
  for (const k of gone) if (k.parent === root) root.remove(k);
  const geo = new THREE.BufferGeometry();
  for (const [name, list] of [['position', p], ['normal', n], ['color', c]]) geo.setAttribute(name, new THREE.Float32BufferAttribute(list, 3));
  const mesh = new THREE.Mesh(geo, material);
  mesh.raycast = () => {};
  root.add(mesh);
  if (ink) { const line = new THREE.Mesh(geo, ink); line.raycast = () => {}; mesh.add(line); }
  return mesh;
}

// ---------- the time of day ----------
// Colours to multiply the landscape with, and the sky (above, at the horizon). room: how much of the daylight reaches it.
const PHASES = {
  night: { tint: '#5d6bad', sky: ['#080c24', '#27315f'], room: 0 },
  dawn: { tint: '#c8a9b4', sky: ['#5f78b4', '#f7c1a0'], room: 0.55 },
  day: { tint: '#ffffff', sky: ['#4ba3e6', '#cdeaf8'], room: 1 },
  gold: { tint: '#ffe0c0', sky: ['#5f86c4', '#ffc37a'], room: 0.62 },
  dusk: { tint: '#9a83b8', sky: ['#2b2f66', '#e58a78'], room: 0.22 },
};
/** When the sun rises and sets, roughly as in the middle of Europe or North America, on the clock of the viewer. */
export function sunTimes(date) {
  const day = (Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) - Date.UTC(date.getFullYear(), 0, 0)) / 864e5, y = date.getFullYear();
  const summerTime = date.getTimezoneOffset() < Math.max(new Date(y, 0, 1).getTimezoneOffset(), new Date(y, 6, 1).getTimezoneOffset());
  const noon = summerTime ? 13.2 : 12.2, half = 6.1 + 1.95 * Math.sin((day - 80) / 365.25 * Math.PI * 2);
  return { rise: noon - half, set: noon + half };
}

/** look: { css, name, trees(merged) -> geometries one unit high, kinds, haze, ground: {near, far, shade, warm}, lights,
    and if wanted tint (of the trees), bulb (its proportions), clear(x, z) -> no tree here, street(x, z) -> no leaves
    either, level(x, z) -> 0..1 how flat, above(x, z) -> how far the pavement is above the ground, cover(x, z) -> 0..1 how
    much snow, day: how bright daylight is, mid: "MM-DD" for previews, night: always night, and the colour of the town then } */
export function scenery(o, rnd, look) {
  const { THREE, scene, camera, controls, add, REDUCED } = o;
  const ticks = [];
  const props = [];  // { obj, h }: single things in front of the room, hidden while they would cover it

  const css = document.createElement('style');
  css.textContent = look.css;
  document.head.append(css);
  const chip = document.createElement('span');
  chip.className = 'edition';
  chip.textContent = look.name;
  document.querySelector('header h1').after(chip);

  // ---------- day and night ----------
  // Everything outside gets its own copy of its material, so it can go dark without the room.
  const mats = new Map();
  function outdoor(obj) {
    obj.traverse((m) => {
      const own = m.material;
      if (!own || !own.color || own.isShaderMaterial || own.blending === THREE.AdditiveBlending) return;
      let e = mats.get(own);
      if (!e) { const copy = own.clone(); e = { mat: copy, base: copy.color.clone() }; mats.set(own, e); mats.set(copy, e); if (day.tint) shine(e); }
      m.material = e.mat;
    });
    return obj;
  }
  // What is shaded by the scene's lamps (which are turned down and warm in the evening) is evened out against that.
  const shine = ({ mat, base }) => { mat.color.copy(base).multiply(day.tint); if (mat.lights || mat.isMeshToonMaterial || mat.isMeshStandardMaterial) mat.color.multiply(day.even); };
  const asked = (new URLSearchParams(location.search).get('time') || '').match(/^(\d{1,2})(?::?(\d\d))?$/);  // ?summer&time=21:30
  const day = { tint: null, even: new THREE.Color(1, 1, 1), dark: 0, lamps: false, shop: true, out: true, cold: !!look.cold, awake: () => true };
  const mix = (a, b, u) => new THREE.Color(a).lerp(new THREE.Color(b), u), bright = new THREE.Color(look.day || '#ffffff').multiplyScalar(look.boost || 1);
  const { hemi, sun, lamp, window: glass } = o.lights, usual = { hemi: hemi.intensity, sun: sun.intensity, lamp: lamp.intensity, sky: hemi.color.clone(), light: sun.color.clone(), glass: glass.emissiveIntensity };
  function setDay() {
    const now = new Date(); let hour = asked ? Math.min(23.99, +asked[1] + (+asked[2] || 0) / 60) : now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    let from = PHASES.night, to = PHASES.night, u = 0;
    if (look.night) hour = 22;
    else {
      const date = o.preview && look.mid ? new Date(now.getFullYear(), +look.mid.slice(0, 2) - 1, +look.mid.slice(3), 12) : now, { rise, set } = sunTimes(date);
      const keys = [[-9, 'night'], [rise - 0.9, 'night'], [rise - 0.1, 'dawn'], [rise + 1, 'day'], [set - 1.7, 'day'], [set - 0.35, 'gold'], [set + 0.4, 'dusk'], [set + 1.25, 'night'], [40, 'night']];
      let i = 0; while (hour >= keys[i + 1][0]) i++;
      from = PHASES[keys[i][1]]; to = PHASES[keys[i + 1][1]]; u = smooth(0, 1, (hour - keys[i][0]) / (keys[i + 1][0] - keys[i][0]));
      day.lamps = hour < rise - 0.15 || hour > set + 0.1;
      day.out = hour > 7.5 && hour < Math.max(20, set + 0.6);  // when the street lamps are on, it is time to go home
      day.shop = hour >= 10 && hour < 22;
      day.awake = (n) => hour > 5.8 + (n % 3) * 0.4 && hour < 22.6 + (n % 4) * 0.4;
    }
    if (look.night) { day.lamps = true; day.tint = new THREE.Color(look.night); } else day.tint = mix(from.tint, to.tint, u).multiply(bright);
    const room = from.room + (to.room - from.room) * u;
    day.dark = 1 - smooth(0.1, 0.8, room);
    // In the evening the room is lit like it used to be: by bulbs, warm and a little dimmer.
    hemi.intensity = usual.hemi * (0.74 + 0.26 * room); sun.intensity = usual.sun * (0.56 + 0.44 * room); lamp.intensity = usual.lamp * (1 + 2.2 * (1 - room));
    hemi.color.copy(usual.sky).lerp(new THREE.Color('#ffe2be'), 1 - room); sun.color.copy(usual.light).lerp(new THREE.Color('#ffcd94'), 1 - room);
    for (const k of ['r', 'g', 'b']) day.even[k] = 1.12 * (usual.hemi * usual.sky[k] + usual.sun * usual.light[k]) / (hemi.intensity * hemi.color[k] + sun.intensity * sun.color[k]);
    if (day.dark < 0.01) day.even.setScalar(1);
    new Set(mats.values()).forEach(shine);
    if (!look.night) {
      const top = mix(from.sky[0], to.sky[0], u), low = mix(from.sky[1], to.sky[1], u);
      document.getElementById('scene').style.background = `linear-gradient(#${top.getHexString()}, #${low.getHexString()})`;
      glass.color.set('#ffffff').multiply(day.tint); glass.emissive.set('#ffffff').multiply(day.tint); glass.emissiveIntensity = usual.glass;
    }
  }

  // An orthographic camera may also see what is "behind" it: the ground in front of the room in low views.
  camera.near = -120;
  camera.updateProjectionMatrix();

  // The landscape has its own light (dusk), baked into its colours, so the room stays the bright spot.
  const flatMat = (extra) => new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, ...extra });
  const distOut = (x, z) => Math.hypot(Math.max(0, Math.abs(x) - ROOM_X), Math.max(0, Math.abs(z) - ROOM_Z));  // from the room's edge
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const height = (x, z) => {
    const d = distOut(x, z);
    const hills = Math.sin(x * 0.11 + 1.3) * Math.cos(z * 0.09) * 1.1 + Math.sin(x * 0.05 - z * 0.07) * 1.4 + 0.5;
    const drifts = Math.sin(x * 0.7) * Math.sin(z * 0.55 + 1) * 0.09;
    // flat around the room, hills beyond; lower on the viewer's side so nothing hides the room
    const front = smooth(-6, 14, x + z);
    const y = smooth(5, 26, d) * hills * (1 - front * 0.85) + smooth(1, 5, d) * drifts + 0.16 * (1 - smooth(0, 1.6, d));
    return GROUND + (look.level ? y * (1 - look.level(x, z)) : y);
  };

  // ---------- the forest ----------
  // One tree is one geometry with its colours baked in, drawn many times over (instanced).
  function merged(parts) {
    const p = [], c = [];
    for (const { geo, color } of parts) {
      const g = geo.index ? geo.toNonIndexed() : geo;
      g.computeVertexNormals();
      const a = g.attributes.position, n = g.attributes.normal;
      for (let i = 0; i < a.count; i++) {
        p.push(a.getX(i), a.getY(i), a.getZ(i));
        const light = 0.8 + 0.3 * (n.getX(i) * 0.7 + n.getY(i) * 0.5 + n.getZ(i) * 0.3);
        const k = color(n.getY(i), a.getY(i));
        c.push(k.r * light, k.g * light, k.b * light);
      }
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
    out.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    return out;
  }
  const spots = [];
  const place = (x, z, h, kind) => {
    if (spots.some((s) => Math.hypot(s.x - x, s.z - z) < (s.h + h) * 0.2)) return;
    spots.push({ x, z, h, kind, y: height(x, z) - 0.05, turn: rnd() * 6.3, k: 1, front: x > ROOM_X || z > ROOM_Z });
  };
  for (let i = 0; i < 900 && spots.length < 330; i++) {
    const a = rnd() * Math.PI * 2, r = 15 + Math.pow(rnd(), 0.8) * 58, x = Math.cos(a) * r, z = Math.sin(a) * r, d = distOut(x, z);
    if (d < 2.6) continue;
    const behind = x < -ROOM_X || z < -ROOM_Z;
    if (!behind && rnd() < 0.72) continue;  // a clearing on the viewer's side
    if (look.clear && look.clear(x, z)) continue;
    place(x, z, (behind ? 3.4 : 2.4) + rnd() * 3.6, i % look.kinds);
  }
  const forest = look.trees(merged).map((geo, kind) => {
    const list = spots.filter((s) => s.kind === kind);
    const mesh = new THREE.InstancedMesh(geo, flatMat(), list.length);
    mesh.frustumCulled = false;
    mesh.raycast = () => {};
    const tint = new THREE.Color(), haze = new THREE.Color(look.haze);
    list.forEach((s, i) => mesh.setColorAt(i, tint.set(look.tint || '#ffffff').lerp(haze, smooth(10, 60, distOut(s.x, s.z)) * 0.7)));
    if (!look.night) outdoor(mesh);
    scene.add(mesh);
    return { mesh, list };
  });
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), at = new THREE.Vector3(), size = new THREE.Vector3();
  function setTree({ mesh }, i, s) {
    m4.compose(at.set(s.x, s.y, s.z), q.setFromAxisAngle(up, s.turn), size.setScalar(Math.max(0.0001, s.h * s.k)));
    mesh.setMatrixAt(i, m4);
    mesh.instanceMatrix.needsUpdate = true;
  }
  forest.forEach((f) => f.list.forEach((s, i) => setTree(f, i, s)));

  // ---------- the ground ----------
  {
    const geo = new THREE.PlaneGeometry(190, 190, 190, 190);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
    geo.computeVertexNormals();
    const n = geo.attributes.normal, near = new THREE.Color(look.ground.near), far = new THREE.Color(look.ground.far), shade = new THREE.Color(look.ground.shade), warm = new THREE.Color(look.ground.warm), c = new THREE.Color(), SNOW = new THREE.Color('#dde7f8');
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), d = distOut(x, z);
      c.copy(near).lerp(far, smooth(4, 60, d) * (1 - 0.7 * smooth(-6, 14, x + z)));
      c.multiplyScalar(0.86 + 0.5 * (n.getX(i) * 0.6 + n.getZ(i) * 0.35 + (n.getY(i) - 0.85)));  // slopes catch the last light or not
      let under = 0;  // soft shade below the trees (not those in front: they come and go)
      for (const t of spots) { if (t.front) continue; const dx = x - t.x, dz = z - t.z, r = t.h * 0.42; if (dx * dx + dz * dz < r * r) under = Math.max(under, 1 - Math.hypot(dx, dz) / r); }
      c.lerp(shade, Math.min(0.6, under * 0.9));
      if (look.cover) c.lerp(SNOW, look.cover(x, z) * (1 - under * 0.35));
      c.lerp(warm, 0.38 * (1 - smooth(0, 4.5, d)));  // the room's light on the snow
      c.toArray(col, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const ground = new THREE.Mesh(geo, flatMat());
    ground.raycast = () => {};
    if (!look.night) outdoor(ground);
    scene.add(ground);
  }

  // Whatever stands between the viewer and the room sinks into the ground while it would hide the room.
  const eye = new THREE.Vector3();
  function hidesRoom(x, z, h) {
    eye.copy(camera.position).sub(controls.target).normalize();
    const flatLen = Math.hypot(eye.x, eye.z) || 1, dx = -eye.x / flatLen, dz = -eye.z / flatLen, w = h * 0.3;
    // the way from here away from the viewer: where does it meet the room (made wider by the tree itself)?
    let t0 = 0, t1 = Infinity;
    for (const [p, dir, half] of [[x, dx, ROOM_X + w], [z, dz, ROOM_Z + w]]) {
      if (Math.abs(dir) < 1e-5) { if (Math.abs(p) > half) return false; continue; }
      const a = (-half - p) / dir, b = (half - p) / dir;
      t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    }
    return t0 < t1 && h * flatLen / Math.max(0.05, eye.y) > t0;  // its top reaches the room's edge on the screen
  }
  const lastEye = new THREE.Vector3(9, 9, 9);
  let settling = true;
  ticks.push((t, dt) => {
    eye.copy(camera.position).sub(controls.target);
    if (!settling && eye.distanceToSquared(lastEye) < 0.01) return;
    lastEye.copy(eye);
    settling = false;
    for (const f of forest) f.list.forEach((s, i) => {
      if (!s.front) return;
      const want = hidesRoom(s.x, s.z, s.h) ? 0 : 1;
      if (s.k === want) return;
      s.k = REDUCED ? want : Math.abs(want - s.k) < 0.03 ? want : s.k + (want - s.k) * Math.min(1, dt * 7);
      if (s.k !== want) settling = true;
      setTree(f, i, s);
    });
  });
  // some of these move, so they are looked at every time
  ticks.push(() => { for (const p of props) p.obj.visible = (!p.on || !!p.on()) && !hidesRoom(p.obj.position.x, p.obj.position.z, p.h); });

  // ---------- lights that take turns ----------
  const bulbMats = look.lights.map((c) => new THREE.MeshStandardMaterial({ color: new THREE.Color(c).multiplyScalar(0.45), emissive: c, emissiveIntensity: 1 }));
  ticks.push((t) => bulbMats.forEach((m, i) => { m.emissiveIntensity = REDUCED ? 0.9 : 0.2 + 0.95 * Math.pow(0.5 + 0.5 * Math.sin(t * 1.5 + i * Math.PI * 2 / bulbMats.length), 2); }));
  const bulbGeo = new THREE.SphereGeometry(0.055, 10, 8).scale(...(look.bulb || [1, 1, 1]));
  const bulb = (i, x, y, z, parent = scene) => { const b = add(bulbGeo, bulbMats[i % bulbMats.length], x, y, z, parent, false); b.raycast = () => {}; return b; };

  // light strings under the tops of both walls, in shallow arcs
  const wire = new THREE.MeshStandardMaterial({ color: '#27382f' });
  function string(from, to, arcs, turn) {
    const len = to - from, steps = arcs * 6, pts = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, sag = Math.abs(Math.sin(u * arcs * Math.PI)) * 0.13, y = 3.34 - sag;
      pts.push(turn ? new THREE.Vector3(-11.88, y, from + u * len) : new THREE.Vector3(from + u * len, y, -8.86));
      if (i % 2) bulb((i - 1) / 2, pts[i].x, y - 0.05, pts[i].z);
    }
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), steps * 2, 0.012, 5), wire, 0, 0, 0, scene, false);
  }
  string(-11.8, 12.1, 12, false);
  string(-8.7, 9.1, 9, true);

  // ---------- small flat things: on the ground, and a few still falling ----------
  const outside = (x, z) => Math.abs(x) > ROOM_X + 0.4 || Math.abs(z) > ROOM_Z + 0.4;
  function leaves(geo, colors, count, dim, falling = 0) {
    const m = new THREE.InstancedMesh(geo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), count);
    if (!look.night) outdoor(m);
    const at = new THREE.Object3D(), c = new THREE.Color(), still = (mesh) => { mesh.raycast = () => {}; mesh.frustumCulled = false; scene.add(mesh); };
    for (let i = 0; i < count; i++) {
      let x, z;
      do { x = (rnd() - 0.5) * 66; z = (rnd() - 0.5) * 60; } while (!outside(x, z) || (look.street && look.street(x, z)));
      at.position.set(x, height(x, z) + 0.05, z); at.rotation.set((rnd() - 0.5) * 0.5, rnd() * 6.3, (rnd() - 0.5) * 0.5); at.scale.setScalar(0.8 + rnd() * 0.9); at.updateMatrix();
      m.setMatrixAt(i, at.matrix); m.setColorAt(i, c.set(colors[i % colors.length]).multiplyScalar(dim + rnd() * 0.3));
    }
    still(m);
    if (!falling) return;
    const f = new THREE.InstancedMesh(geo, m.material, falling), list = [];
    const put = (l, y) => { do { l.x = (rnd() - 0.5) * 70; l.z = (rnd() - 0.5) * 60; } while (!outside(l.x, l.z)); l.y = y; };
    for (let i = 0; i < falling; i++) { const l = { fall: 0.5 + rnd() * 0.6, sway: rnd() * 6.3 }; put(l, GROUND + rnd() * 14); list.push(l); f.setColorAt(i, c.set(colors[i % colors.length])); }
    still(f);
    let first = true;
    ticks.push((t, dt) => {
      if (REDUCED && !first) return;
      first = false;
      list.forEach((l, i) => {
        if (!REDUCED) { l.y -= l.fall * dt; l.x += Math.sin(t * 0.9 + l.sway) * dt * 0.7; }
        if (l.y < GROUND) put(l, 14);
        if (!outside(l.x, l.z)) put(l, l.y);
        at.position.set(l.x, l.y, l.z); at.rotation.set(t * l.fall + l.sway, l.sway, Math.sin(t + l.sway)); at.scale.setScalar(1.2); at.updateMatrix();
        f.setMatrixAt(i, at.matrix);
      });
      f.instanceMatrix.needsUpdate = true;
    });
  }

  // ---------- slowly falling snow: everywhere but inside the room ----------
  function snowfall(N) {
    const SPAN = 46, TOP = 22, p = new Float32Array(N * 3), v = [];
    const put = (i, y) => {
      let x, z;
      do { x = (rnd() - 0.5) * 2 * SPAN; z = (rnd() - 0.5) * 2 * SPAN; } while (!outside(x, z));
      p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
    };
    for (let i = 0; i < N; i++) { put(i, GROUND + rnd() * (TOP - GROUND)); v.push({ fall: 0.32 + rnd() * 0.42, sway: rnd() * 6.3 }); }
    const geo = new THREE.BufferGeometry(), attr = new THREE.BufferAttribute(p, 3);
    geo.setAttribute('position', attr);
    const cv = document.createElement('canvas'); cv.width = cv.height = 32;
    const g = cv.getContext('2d'), gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.45, 'rgba(255,255,255,.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 32, 32);
    const flakes = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(cv), color: '#eef4ff', size: 5 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, transparent: true, opacity: 0.8, depthWrite: false, toneMapped: false }));
    flakes.frustumCulled = false; flakes.raycast = () => {};
    scene.add(flakes);
    if (!REDUCED) ticks.push((t, dt) => {
      for (let i = 0; i < N; i++) {
        p[i * 3 + 1] -= v[i].fall * dt;
        p[i * 3] += Math.sin(t * 0.45 + v[i].sway) * dt * 0.32; p[i * 3 + 2] += Math.cos(t * 0.3 + v[i].sway * 2) * dt * 0.16;
        const inside = !outside(p[i * 3], p[i * 3 + 2]);
        if (inside || p[i * 3 + 1] < GROUND) put(i, inside ? p[i * 3 + 1] : TOP);
      }
      attr.needsUpdate = true;
    });
  }

  setDay();
  let checked = 0;
  ticks.push((t) => { if (t - checked > 5) { checked = t; setDay(); } });
  const floor = (x, z) => height(x, z) + (look.above ? look.above(x, z) : 0);  // to stand on: the pavement, too
  return { ticks, props, height: floor, bulb, leaves, snowfall, day, outdoor, setDay };
}
