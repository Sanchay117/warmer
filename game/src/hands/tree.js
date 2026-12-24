// A bare tree. Light climbs it, it blossoms, and some of the blossom goes up and stays on the sky.
import * as THREE from 'three';
import { V, TAU, worn, makeLantern, HANG, clamp, lerp, smooth } from './stuff.js';
import { U } from '../glsl.js';
import { seeded } from './sky.js';

const SIZE = 1.42;
export const makeTree = (scene, land, [x, z], sky) => {
  const y = land.H(x, z) - 0.15, rnd = seeded(77), runs = [], buds = [];
  // Every branch wanders a little, turns up towards the light, and splits
  const branch = (p, d, len, r, path, depth) => {
    const n = depth === 0 ? 9 : Math.max(3, Math.round(len / 0.45)), nodes = [{ p: p.clone(), r, path }], v = d.clone(); let q = p.clone();
    for (let i = 1; i <= n; i++) { v.add(V(rnd() - 0.5, (rnd() - 0.5) * 0.7 + (depth ? 0.16 : 0.25), rnd() - 0.5).multiplyScalar(depth === 0 ? 0.2 : 0.42)).normalize(); q = q.clone().addScaledVector(v, len / n); nodes.push({ p: q, r: r * lerp(1, depth > 4 ? 0.3 : 0.66, i / n), path: path + len * i / n });
      if (depth >= 3) for (let k = 0; k < (depth > 4 ? 5 : 3); k++) if (rnd() < 0.8) { const o = V(rnd() - 0.5, rnd() - 0.35, rnd() - 0.5).normalize().multiplyScalar(0.06 + rnd() * 0.3); buds.push({ p: q.clone().add(o), path: path + len * i / n + 0.4 + rnd() * 0.8 }); }
      if (depth >= 1 && depth < 5 && i > 1 && i < n && rnd() < 0.34) { const s = V(rnd() - 0.5, rnd() * 0.5, rnd() - 0.5).cross(v).normalize(); branch(q, v.clone().addScaledVector(s, 0.9).normalize(), len * 0.5, r * 0.42, path + len * i / n, depth + 2); } }
    runs.push({ nodes, depth }); if (depth >= 6) return; const kids = depth === 0 ? 5 : rnd() < 0.42 ? 3 : 2, a0 = rnd() * TAU, end = nodes[n];
    for (let k = 0; k < kids; k++) { const a = a0 + k / kids * TAU + (rnd() - 0.5) * 0.7, ax = Math.abs(v.y) < 0.9 ? V(0, 1, 0).cross(v).normalize() : V(1, 0, 0), s = ax.applyAxisAngle(v, a), open = depth === 0 ? 0.95 + rnd() * 0.35 : 0.42 + rnd() * 0.34; branch(end.p, v.clone().multiplyScalar(Math.cos(open)).addScaledVector(s, Math.sin(open)).normalize(), len * (depth === 0 ? 0.76 : 0.70 + rnd() * 0.14), end.r * (kids > 2 ? 0.66 : 0.76), end.path, depth + 1); }
  };
  branch(V(), V(0.05, 1, 0.03).normalize(), 4.3, 0.6, 0, 0);
  const pos = [], nor = [], pa = [], idx = []; for (const { nodes, depth } of runs) {
    const m = depth === 0 ? 16 : depth < 3 ? 8 : depth < 5 ? 5 : 4, o0 = pos.length / 3; let s = V(1, 0, 0);
    nodes.forEach((q, i) => { const a = nodes[Math.max(0, i - 1)].p, b = nodes[Math.min(nodes.length - 1, i + 1)].p, t = b.clone().sub(a).normalize(); s.addScaledVector(t, -s.dot(t)); if (s.lengthSq() < 1e-4) s = V(0, 0, 1).cross(t); s.normalize(); const u = t.clone().cross(s); for (let k = 0; k < m; k++) { const f = k / m * TAU, flare = depth === 0 ? 1 + (0.95 + 0.4 * Math.sin(f * 5 + 1)) * Math.exp(-q.path * 1.7) + 0.08 * Math.sin(f * 3 + q.path * 1.4) : 1, n = s.clone().multiplyScalar(Math.cos(f)).addScaledVector(u, Math.sin(f)); pos.push(...q.p.clone().addScaledVector(n, q.r * flare).toArray()); nor.push(n.x, n.y, n.z); pa.push(q.path); } });
    for (let i = 0; i < nodes.length - 1; i++) for (let k = 0; k < m; k++) { const a = o0 + i * m + k, b = o0 + i * m + (k + 1) % m; idx.push(a, b, a + m, b, b + m, a + m); }
  }
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); geo.setAttribute('aPath', new THREE.Float32BufferAttribute(pa, 1)); geo.setIndex(idx);
  const own = { uClimb: { value: -5 }, uWarmth: { value: 0 } }, glow = { value: [new THREE.Vector4(0, -99, 0, 0)] }, bark = worn(0x3a3029, { glow, drift: 0.55, snow: 1, grain: [4, 0.7, 4], more: { key: 'bark', uniforms: own, vary: 'varying float vPath;', vertex: 'vPath = aPath;', head: 'varying float vPath; uniform float uClimb, uWarmth;',
    light: `float f = uClimb - vPath, vein = pow(max(0., 1. - abs(N1(vP * vec3(2.6, .55, 2.6) + 2.) - .47) * 7.), 3.); outgoingLight += (vec3(1.,.50,.16) * (smoothstep(0., .25, f) * exp(-max(f, 0.) * .85) * (.8 + 4.5 * vein) + smoothstep(0., 1., f) * vein * .5) + diffuseColor.rgb * vec3(1.,.62,.40) * uWarmth * smoothstep(0., 2., f) * (.35 + .1 * vPath));` } });
  bark.onBeforeCompile = (was => s => { was(s); s.vertexShader = s.vertexShader.replace('varying float vPath;', 'attribute float aPath; varying float vPath;'); })(bark.onBeforeCompile);
  const wood = new THREE.Mesh(geo, bark); wood.position.set(x, y, z); wood.scale.setScalar(SIZE); wood.castShadow = wood.receiveShadow = true; wood.frustumCulled = false; scene.add(wood);

  const NB = buds.length, ends = sky.edges, NL = ends.length, far = Math.max(...buds.map(b => b.path)), data = { position: [], aB: [], aTo: [] }; // aB: when it opens, a number of its own, its colour, whether it leaves
  const push = (b, to) => { data.position.push(x + b.p.x * SIZE, y + b.p.y * SIZE, z + b.p.z * SIZE); data.aB.push(b.path, rnd(), rnd(), to ? 1 : 0); data.aTo.push(...(to ? to.home.toArray() : [0, 0, 0])); };
  buds.forEach(b => push(b)); ends.forEach(to => push(buds[Math.floor(rnd() * NB)], to)); const bg = new THREE.BufferGeometry(); for (const n in data) bg.setAttribute(n, new THREE.Float32BufferAttribute(data[n], n === 'aB' ? 4 : 3));
  const uniforms = { uTime: U.uTime, uClimb: own.uClimb, uFly: { value: -1 }, uH: { value: 720 } };
  const petals = new THREE.Points(bg, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 aB; attribute vec3 aTo; uniform float uTime, uClimb, uFly, uH; varying vec3 vC;
    void main(){ vec3 p = position; float on = smoothstep(0., .8, uClimb - aB.x), size = (.13 + .13 * aB.y) * on, tw = .78 + .22 * sin(uTime * (1. + 2. * aB.y) + aB.z * 40.); vC = mix(vec3(1.,.50,.36), vec3(1.,.80,.56), aB.z) * .62 * on * tw;
      if (aB.w > .5) { float t = clamp((uFly - aB.y * 6.5) / (7.5 + 3.5 * aB.z), 0., 1.), e = t * t * (3. - 2. * t); vec3 mid = position + vec3(0., 26. + 40. * aB.z, 0.); p = mix(mix(position, mid, e), mix(mid, aTo, e), e) + vec3(sin(t * 8. + aB.y * 20.), 0., cos(t * 7. + aB.y * 20.)) * 6. * sin(t * 3.14159) * aB.z; float a = smoothstep(0., .04, t) * smoothstep(1., .93, t); size = (.30 + 1.5 * e) * a; vC = mix(vec3(1.,.62,.34), vec3(1.,.86,.62), aB.z) * 1.5 * a; }
      vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float s = size * uH / max(-v.z, .2); gl_PointSize = min(max(s, 2.2 * step(.001, size)), 60.); vC *= min(1., .35 + s / 3.); if (size < .001) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vC * (exp(-r * r * 7.) * 1.1 + .16 * exp(-r * 2.6)) * smoothstep(1., .75, r), 1.); }' })); petals.frustumCulled = false; petals.renderOrder = 4; petals.visible = false; scene.add(petals);
  const away = Math.atan2(4 - x, 24 - z), P = (a, b, c) => V(x + Math.cos(away) * a + Math.sin(away) * c, y + b, z - Math.sin(away) * a + Math.cos(away) * c), spot = P(1.9, 0, 3.1), lamp = V(spot.x, land.H(spot.x, spot.z) + HANG * 1.25, spot.z), lantern = makeLantern(scene, lamp, { size: 1.25, turn: away + Math.PI });
  const w = { name: 'tree', lantern, at: lamp, lit: 0, crown: V(x, y + 9.5, z), triangles: idx.length / 3, count: NB, block: [{ x, z, r: 1.5 }],
    shots: () => [[0, P(2.6, 1.0, 7.6), P(0, 3, 0), 58], [1.2, P(2.6, 1.0, 7.6), P(0, 3.4, 0), 58], [5.4, P(3.6, 1.2, 11), P(0, 9.5, 0), 62], [9.5, P(6.5, 2.4, 24), P(0, 9.2, 0), 56], [11, P(6.8, 2.4, 25), P(0, 10, 0), 57], [17.5, P(7.6, 2.0, 29), P(-3, 30, -20), 74], [21, P(7.8, 2.0, 30), P(-3, 33, -20), 74]],
    stand: P(3.4, 0, 4.3), gaze: V(x, y + 8, z), least: 8.5,
    light(sound) { [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86].forEach((m, i) => sound.note(m, { v: 0.10, warm: 0.5, long: 2.2, at: 0.9 + i * 0.42 + Math.random() * 0.06 })); for (const [m, a] of [[43, 5.6], [55, 5.6], [62, 5.7], [66, 5.8], [71, 5.9], [78, 6.1]]) sound.note(m, { v: 0.17, warm: 1, long: 3.6, at: a }); },
    update(dt, T, cam) { const t = w.lit; own.uClimb.value = t ? (t - 0.8) * far / 5.4 : -5; own.uWarmth.value = smooth(3, 7, t) * 0.9; uniforms.uFly.value = t ? t - 8.2 : -1; uniforms.uH.value = innerHeight; petals.visible = t > 0; w.risen = smooth(8.2 + 9, 8.2 + 16, t); const L = P(1.9, 1.7, 3.1); glow.value[0].set((L.x - x) / SIZE, 1.3, (L.z - z) / SIZE, lantern.power * 2.6); } };
  return w;
};
