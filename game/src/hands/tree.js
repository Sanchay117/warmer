// A bare tree, full of birds asleep. Light climbs it, it blossoms, and all of them go up at once.
import * as THREE from 'three';
import { V, TAU, worn, makeLantern, HANG, clamp, lerp, smooth, noise } from './stuff.js';
import { U } from '../glsl.js';
import { SKY, seeded } from './sky.js';
import { makeBank } from './ground.js';
import { makeBirds, BURST } from './birds.js';
import { flow } from './rig.js';
import { SUM, GATE, only } from './summer.js';

const SIZE = 1.42, FLOCK = 190, BLINK = [16.9, 18.9]; // when the moon shuts for a moment, with birds sitting on it
// In summer. Every point is a handful of leaves. list: where they are. mid, R: the middle of the crown and how far it reaches, because deep inside it is darker. when: see summer.js
const leaves = (scene, list, mid, R, size, seed) => {
  const rnd = seeded(seed), pos = [], al = [], n = V(); for (const p of list) { n.copy(p).sub(mid).divideScalar(R); const far = n.length(); n.normalize().add(V(rnd() - 0.5, rnd() - 0.2, rnd() - 0.5)).normalize(); pos.push(p.x, p.y, p.z); al.push(n.x * (0.5 + far), n.y * (0.5 + far), n.z * (0.5 + far), rnd()); } // how long the normal is says how far out it is
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(al, 4)); const uniforms = { uTime: U.uTime, uH: { value: 720 }, uSize: { value: size }, uOut: SKY.uOut, uMoon: U.uMoon, ...SUM };
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms, vertexShader: `attribute vec4 aL; uniform float uTime, uH, uSize; varying vec3 vN, vWorld; varying float vS, vFar; ${GATE}
    void main(){ vec3 p = position + .06 * vec3(sin(uTime * 1.7 + position.x * 1.3 + aL.w * 6.), .6 * sin(uTime * 2.3 + aL.w * 9.), cos(uTime * 1.4 + position.z * 1.1)); vFar = length(aL.xyz) - .5; vN = normalize(aL.xyz); vS = aL.w; vWorld = position; float k = thawed(position, beyond(position)); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min(uSize * (.75 + .5 * aL.w) * k * uH * projectionMatrix[1][1] * .5 / max(-v.z, .3), 260.); if (k < .02) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vN, vWorld; varying float vS, vFar; uniform float uOut; uniform vec3 uMoon; ${GATE}
    void main(){ vec2 q = gl_PointCoord * 2. - 1.; float tone = -1.; vec2 to = vec2(0.); for (int i = 0; i < 7; i++) { float f = float(i), h1 = fract(sin(f * 12.9 + vS * 78.2) * 4375.85), h2 = fract(h1 * 57.3 + f * .37), a = f * .898 + h1 * 1.1 + vS * 40., b1 = a + h2 * 1.8 - .9; vec2 u = vec2(cos(b1), sin(b1)), e = q - vec2(cos(a), sin(a)) * (.22 + .40 * h2); float l = dot(e, u) / .42, w = abs(dot(e, vec2(-u.y, u.x))) / .20; if (abs(l) < 1. && w < (1. - l * l) * (1.1 - .3 * l)) { tone = h1; to = u; } }
      if (tone < 0.) discard; float b = beyond(vWorld), deep = smoothstep(.15, 1., vFar); vec3 view = normalize(vWorld - cameraPosition), n = normalize(vN + .45 * vec3(to.x, to.y, to.x - to.y) * (tone - .3)), sun = mix(uOut * vec3(.86,.69,.48), SUNLIGHT * .318, b), dir = mix(uMoon, uSunny, b), air = mix(vec3(.02,.04,.08) + uOut * vec3(.10,.15,.25), SKYLIGHT * .30, b), c = mix(vec3(.060,.150,.024), vec3(.20,.31,.052), tone * .65 + .35 * vS);
      float face = dot(n, dir) * .5 + .5; gl_FragColor = vec4(c * (sun * (face * face * 1.5 + .85 * pow(max(dot(view, dir), 0.), 3.) * (.3 + .7 * deep)) * mix(.22, 1., deep) + air * (.7 + .5 * n.y) * mix(.35, 1., deep)), 1.); }` }));
  m.frustumCulled = false; m.visible = false; scene.add(m); return m;
};
// The same tree once more, only beyond the door, for somebody to sit under
export const makeShadeTree = (scene, land, tree, [x, z], size, turn) => {
  const y = land.H(x, z) - 0.2, M = new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), turn), V(size, size, size)), wood = new THREE.Mesh(tree.wood, only(worn(0x4a3828, { drift: 0, snow: 0, grain: [4, 0.7, 4] }), 'beyond')); wood.applyMatrix4(M); wood.receiveShadow = true; wood.frustumCulled = wood.visible = false; scene.add(wood);
  const m = leaves(scene, tree.buds.map(b => b.p.clone().applyMatrix4(M)), V(0, 5.6, 0).applyMatrix4(M), 5.4 * size, 0.78, 5); return { wood, leaves: m, block: { x, z, r: 0.95 * size } };
};
export const wink = (t, a, k = 1) => smooth(a, a + 0.22 * k, t) * smooth(a + 0.62 * k, a + 0.36 * k, t); // k: how many times slower
export const makeTree = (scene, land, [x, z]) => {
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
  makeBank(scene, land, (q, a) => { const r = lerp(0.7, 5.6, q), px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; return [px, pz, (0.34 + 0.10 * Math.sin(a * 5 + 2.2) + 0.30 * noise(px * 0.6, 4, pz * 0.6)) * Math.exp(-((Math.max(r - 1.2, 0) / 1.5) ** 2))]; }, { nr: 18, ns: 90 }); // the snow has drifted up round its roots

  // Blossom. Some of it is shaken loose when the birds go up, and lies glowing on the snow afterwards.
  const NB = buds.length, LOOSE = 1100, far = Math.max(...buds.map(b => b.path)), data = { position: [], aB: [], aTo: [] }; // aB: when it opens, a number of its own, its colour, whether it comes loose. aTo: which way it is thrown
  const push = (b, loose) => { const a = Math.atan2(b.p.x, b.p.z) + (rnd() - 0.5) * 2, k = 0.4 + rnd(); data.position.push(x + b.p.x * SIZE, y + b.p.y * SIZE, z + b.p.z * SIZE); data.aB.push(b.path, rnd(), rnd(), loose ? 1 : 0); data.aTo.push(Math.sin(a) * k, 0, Math.cos(a) * k); };
  buds.forEach(b => push(b)); for (let i = 0; i < LOOSE; i++) push(buds[Math.floor(rnd() * NB)], true); const bg = new THREE.BufferGeometry(); for (const n in data) bg.setAttribute(n, new THREE.Float32BufferAttribute(data[n], n === 'aB' ? 4 : 3));
  const uniforms = { uTime: U.uTime, uClimb: own.uClimb, uFly: { value: -1 }, uFloor: { value: y + 0.24 }, uH: { value: 720 } };
  const petals = new THREE.Points(bg, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 aB; attribute vec3 aTo; uniform float uTime, uClimb, uFly, uFloor, uH; varying vec3 vC;
    void main(){ vec3 p = position; float on = smoothstep(0., .8, uClimb - aB.x), size = (.13 + .13 * aB.y) * on, tw = .78 + .22 * sin(uTime * (1. + 2. * aB.y) + aB.z * 40.); vC = mix(vec3(1.,.50,.36), vec3(1.,.80,.56), aB.z) * .62 * on * tw;
      if (aB.w > .5) { float t = uFly - aB.y * 1.3, fall = .8 + .7 * aB.z, down = max(position.y - uFloor, 0.) / fall, q = clamp(t, 0., down), a = smoothstep(0., .12, t); p += aTo * (3.4 * (1. - exp(-q * 1.4)) + .22 * q) + vec3(sin(q * 1.1 + aB.z * 30.) - sin(aB.z * 30.), 0., cos(q * .9 + aB.y * 30.) - cos(aB.y * 30.)) * .6; p.y = max(position.y + 1.3 * (1. - exp(-q * 2.2)) * smoothstep(down, down * .4, q) - fall * q, uFloor); size = .17 * a; vC *= a * mix(1.5, .5, smoothstep(down, down + 5., t)); }
      vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float s = size * uH / max(-v.z, .2); gl_PointSize = min(max(s, 2.2 * step(.001, size)), 60.); vC *= min(1., .35 + s / 3.) * mix(.13, 1., smoothstep(430., 190., -v.z)); /* from very high up there are many of them in one point of the picture */ if (size < .001) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vC * (exp(-r * r * 7.) * 1.1 + .16 * exp(-r * 2.6)) * smoothstep(1., .75, r), 1.); }' })); petals.frustumCulled = false; petals.renderOrder = 4; petals.visible = false; scene.add(petals);

  const green = leaves(scene, buds.map(b => b.p.clone().multiplyScalar(SIZE).add(V(x, y, z))), V(x, y + 5.6 * SIZE, z), 5.4 * SIZE, 0.78, 3);

  // Birds sleep on top of the branches, none too close to the next
  const nests = []; { const all = runs.filter(r => r.depth > 0).flatMap(({ nodes }) => nodes.slice(1, -1).map((q, i) => ({ q, d: nodes[i + 2].p.clone().sub(nodes[i].p).normalize() }))).filter(e => Math.abs(e.d.y) < 0.82 && e.q.r > 0.018).map(e => ({ ...e, k: rnd() })).sort((a, b) => a.k - b.k); for (const { q } of all) { const p = V(x + q.p.x * SIZE, y + (q.p.y + q.r * 0.9) * SIZE, z + q.p.z * SIZE); if (nests.length < FLOCK && nests.every(n => n.p.distanceTo(p) > 0.66)) nests.push({ p, path: q.path }); } }

  // Everything is seen from the south, so the moon stands behind the tree
  const moon = SKY.uMoonAt.value, away = Math.atan2(x - moon.x, z - moon.z), P = (a, b, c) => V(x + Math.cos(away) * a + Math.sin(away) * c, y + b, z - Math.sin(away) * a + Math.cos(away) * c), spot = P(1.9, 0, 3.1), lamp = V(spot.x, land.H(spot.x, spot.z) + HANG * 1.25, spot.z), lantern = makeLantern(scene, lamp, { size: 1.25, turn: away + Math.PI }), crown = V(x, y + 9.5, z), up = V(), EYE = P(14, 1.8, 22.6), birds = makeBirds(scene, nests, far, { x, y, z }, P, EYE);
  const w = { name: 'tree', lantern, at: lamp, lit: 0, crown, birds, green, wood: geo, buds, triangles: idx.length / 3, count: NB, block: [{ x, z, r: 1.5 }], winks: 0,
    long: 20.6, shots: () => flow([[0, P(2.6, 1.0, 7.6), P(0, 3, 0), 58], [1.3, P(2.7, 1.0, 7.8), P(0, 3.6, 0), 58], [5.2, P(4.4, 1.2, 11.6), P(0, 8.8, 0), 62], [7.7, P(6.4, 1.5, 15), P(0.6, 9.6, 0), 64], [9.6, P(10.4, 1.7, 19.6), P(4, 13, 2), 72], [11.4, P(13.2, 1.8, 22), P(13.6, 13.4, 0), 70], [13.0, P(13.8, 1.8, 22.5), moon.clone().add(V(0, -20, 0)), 48], [15.4, EYE, moon.clone().add(V(0, 2, 0)), 12], [20.6, EYE, moon.clone().add(V(0, 2, 0)), 9.6]]),
    stand: P(3.4, 0, 4.3), gaze: V(x, y + 8, z), least: 18.7, // the moon blinks before anyone walks off
    light(sound) { [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86].forEach((m, i) => sound.note(m, { v: 0.10, warm: 0.5, long: 2.2, at: 0.9 + i * 0.42 + Math.random() * 0.06 })); for (const [m, a] of [[43, 5.6], [55, 5.6], [62, 5.7], [66, 5.8], [71, 5.9], [78, 6.1]]) sound.note(m, { v: 0.17, warm: 1, long: 3.6, at: a }); },
    update(dt, T, cam, sparks, sound, lofi) { const t = w.lit; own.uClimb.value = t ? (t - 0.8) * far / 5.4 : -5; own.uWarmth.value = smooth(3, 7, t) * 0.9; uniforms.uFly.value = t ? t - BURST : -1; uniforms.uH.value = innerHeight; petals.visible = t > 0; const L = P(1.9, 1.7, 3.1); glow.value[0].set((L.x - x) / SIZE, 1.3, (L.z - z) / SIZE, lantern.power * 2.6); w.gaze.set(x, y + 8, z).lerp(up.copy(moon).sub(lofi.pos).setLength(30).add(lofi.pos), smooth(8.6, 11, t)); if (t > 16 && t < 21) { SKY.uLid.value = Math.max(wink(t, BLINK[0]), wink(t, BLINK[1])); BLINK.forEach((at, i) => { if (t > at + 0.05 && w.winks <= i) { w.winks = i + 1; sound.tone({ f: 62 + 4 * i, slideTo: 41, v: 0.3 - 0.05 * i, a: 0.02, d: 0.6, wet: 0.7 }); } }); } if (dt > 0) birds.update(dt, t, cam, sound, lofi.pos); },
    reset() { w.winks = 0; birds.reset(); } };
  return w;
};
