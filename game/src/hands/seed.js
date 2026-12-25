// A seed with a parachute that the wind left in the snow. To the one who holds all of this it is as long as a grain of rice is thick. Down here that is ten metres.
// Its tip is frozen in. His light thaws it, he holds on, and the next breath of the wind carries both of them over the valley.
import * as THREE from 'three';
import { V, TAU, put, lump, rod, worn, solid, boulder, clamp, lerp, smooth, noise } from './stuff.js';
import { U, NOISE } from '../glsl.js';
import { SKY } from './sky.js';
import { SUM, GATE, only, cut } from './summer.js';
import { makeBank } from './ground.js';
import { SPOT, ODD } from './plan.js';
import { HANG } from './lofi.js';

const HUB = 6.9, RAY = 4.3, HAIRS = 168, DEEP = 0.34, HELD = 0.15; // how high its hairs begin and how long they are, how deep its tip is in the snow, and how far above the tip he holds it
const MELTS = 1.5, RISES = 1.7, NEAR = 1.9;           // seconds, and how close his light has to be
const rand = k => { const f = Math.sin(k * 127.1 + 11.7) * 43758.5453; return f - Math.floor(f); }, Q = () => new THREE.Quaternion(), UP = V(0, 1, 0);
// Turns up towards x, z. How far to the side: about the angle
const leaning = (x, z) => { const a = Math.hypot(x, z); return a < 1e-5 ? Q() : Q().setFromAxisAngle(V(z / a, 0, -x / a), a); };

// The three places it takes him to, one after the other. at: where it stands. land: where he gets off, and what he sees from there. way: how it gets there, x, z and how high above the ground
export const STOPS = [
  { name: 'home', at: ODD.seed, land: [15, -38], see: [9, -28], way: [[-30, 52, 17], [-54, 26, 31], [-46, -16, 37], [-28, -48, 33], [2, -60, 22], [17, -50, 8]] },
  { name: 'phone', at: [-44, -84], land: [-54, -78], see: SPOT.phone, way: [[27, -8, 17], [32, 28, 30], [2, 50, 37], [-36, 30, 38], [-52, -8, 36], [-60, -48, 21], [-57, -68, 6]] },
  { name: 'town', at: [-3, 57], land: [-3, 74], see: SPOT.town, way: [[-22, -74, 20], [8, -62, 36], [44, -34, 38], [54, 8, 38], [44, 44, 30], [24, 70, 15], [8, 77, 5]] },
];

// ---------- the seed ----------
const body = () => { // turned on a lathe, with ribs along the part that is the seed itself
  const line = [[0, 0.030], [0.10, 0.040], [0.4, 0.075], [0.8, 0.17], [1.3, 0.29], [1.75, 0.345], [2.1, 0.32], [2.4, 0.22], [2.62, 0.115], [2.85, 0.072], [3.4, 0.056], [4.6, 0.047], [5.8, 0.046], [6.5, 0.056], [6.75, 0.085], [6.86, 0.135], [6.94, 0.13], [7.0, 0.07], [7.02, 0]], rows = [];
  for (let i = 1; i < line.length; i++) for (let k = 0; k < 3; k++) { const t = k / 3, a = line[i - 1], b = line[i]; rows.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); } rows.push(line.at(-1));
  const n = 54, pos = [], idx = []; rows.forEach(([y, r], i) => { for (let k = 0; k <= n; k++) { const a = k / n * TAU, rib = 1 + 0.16 * Math.cos(a * 9) * smooth(0.3, 1, y) * smooth(2.7, 2.3, y); pos.push(Math.cos(a) * r * rib, y, Math.sin(a) * r * rib); if (i && k) { const o = i * (n + 1) + k; idx.push(o, o - 1, o - n - 2, o, o - n - 2, o - n - 1); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const thorns = []; for (let j = 0; j < 4; j++) for (let k = 0; k < 9; k++) { const a = (k + (j % 2) * 0.5) / 9 * TAU, y = 1.72 + j * 0.2, r = 0.33 - 0.05 * j, l = 0.2 - 0.02 * j; thorns.push(rod(V(Math.cos(a) * r, y, Math.sin(a) * r), V(Math.cos(a) * (r + l * 0.55), y + l, Math.sin(a) * (r + l * 0.55)), 0.034, 0.002, 5)); }
  return lump([g, ...thorns]);
};
// Its hairs, and the finer ones on them. Each is a ribbon that always shows its flat side. aT: which way it runs. aS: which edge, how wide (half), a number of its own, how far out (1 at the end of a long hair)
const fluff = () => {
  const pos = [], dir = [], own = [], idx = [], strip = (pts, w0, w1, seed, far) => { const n = pts.length; pts.forEach((p, i) => { const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(), o = pos.length / 3; for (const s of [-1, 1]) { pos.push(p.x, p.y, p.z); dir.push(d.x, d.y, d.z); own.push(s, lerp(w0, w1, i / (n - 1)), seed, far(i / (n - 1))); } if (i) idx.push(o - 2, o - 1, o, o - 1, o + 1, o); }); };
  for (let k = 0; k < HAIRS; k++) {
    const a = k * 2.39996 + 0.3 * rand(k), e = lerp(0.03, 1.12, Math.pow((k + 0.5) / HAIRS, 1.15)), L = (0.94 + 0.10 * rand(k + 200)) / Math.hypot(Math.cos(e) / 4.5, Math.sin(e) / 2.75), d = V(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)), at = t => d.clone().multiplyScalar(L * t).add(V(0, HUB + 0.55 * Math.cos(e) * t * (1 - t), 0)); strip(Array.from({ length: 9 }, (_, i) => at(i / 8)), 0.017, 0.007, rand(k + 50), t => t);
    const side = V().crossVectors(d, UP).normalize(), top = V().crossVectors(side, d); for (let j = 0; j < 16; j++) { const t = 0.16 + 0.83 * (j + rand(k * 31 + j)) / 16, b = j * 2.4 + 6 * rand(k * 17 + j), l = lerp(0.24, 0.15, t) * (0.7 + 0.6 * rand(k * 7 + j)), h = d.clone().multiplyScalar(0.9).addScaledVector(side, Math.cos(b) * 0.7).addScaledVector(top, Math.sin(b) * 0.7).normalize(), p = at(t); strip([p, p.clone().addScaledVector(h, l * 0.5).addScaledVector(d, 0.02), p.clone().addScaledVector(h, l).addScaledVector(d, 0.07)], 0.0065, 0.003, rand(k + 50), () => t); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(dir, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(own, 4)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(V(0, HUB + 1.5, 0), RAY + 2); return g;
};

// ---------- what becomes of it ----------
// Its first two leaves
const leaf = (long, wide, turn, rise, fall) => {
  const nu = 26, nv = 12, g = new THREE.PlaneGeometry(1, 1, nu, nv), p = g.attributes.position; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const u = i / nu, v = j / nv * 2 - 1, w = wide * (0.10 * smooth(0.22, 0.05, u) + Math.pow(Math.sin(Math.PI * clamp((u - 0.14) / 0.86, 0, 1) ** 0.86), 0.62) * smooth(0.12, 0.26, u)) + 0.001; const x = long * u, y = long * (rise * u - fall * u * u) + 0.24 * w * v * v - 0.05 * wide * Math.exp(-v * v * 60) * smooth(1, 0.7, u) + 0.05 * wide * noise(u * 3 + turn, v * 2, 1), z = v * w; p.setXYZ(j * (nu + 1) + i, x, y, z); }
  g.computeVertexNormals(); return g.rotateY(turn);
};
const makeSprout = scene => {
  const g = new THREE.Group(), H = 3.1, bend = new THREE.CatmullRomCurve3([V(0, -0.5, 0), V(0.05, 0.6, 0.02), V(0.16, 1.7, -0.03), V(0.02, H, 0)]); scene.add(g);
  const green = (key, color, more) => { const m = only(new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide }), 'summer'); m.onBeforeCompile = s => { Object.assign(s.uniforms, { tN: U.tN }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vWN; varying vec2 vL; attribute vec2 aL;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvP = position; vL = aL; vWN = normalize(mat3(modelMatrix) * objectNormal);'); s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vWN; varying vec2 vL;\n${NOISE}`).replace('#include <color_fragment>', more).replace('#include <opaque_fragment>', `{ vec3 wn = normalize(vWN) * (gl_FrontFacing ? 1. : -1.), Ld = inverseTransformDirection(directionalLights[0].direction, viewMatrix); outgoingLight += diffuseColor.rgb * vec3(1.1,1.25,.35) * directionalLights[0].color * max(-dot(wn, Ld), 0.) * .34; }\n#include <opaque_fragment>`); }; m.customProgramCacheKey = () => key; return m; }; // light comes through it from behind
  const flat = (q, f) => { const n = q.attributes.position.count, a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const [u, v] = f(i); a[i * 2] = u; a[i * 2 + 1] = v; } q.setAttribute('aL', new THREE.BufferAttribute(a, 2)); return q; };
  const leaves = green('sprout-leaf', 0xffffff, `float side = abs(vL.y), rib = exp(-side * side * 900.) + .45 * smoothstep(.16, .0, abs(fract(vL.x * 7. - side * 2.1) - .5)) * smoothstep(.02, .2, side), n = N1(vP * 1.4), m = N1(vP * 6.); diffuseColor.rgb = mix(vec3(.10,.30,.025), vec3(.30,.52,.07), clamp(n * .8 + .25 * m + .25 * side, 0., 1.)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42,.62,.16), rib * .55);`), stem = green('sprout-stem', 0xffffff, 'float n = N1(vP * vec3(6., .8, 6.)); diffuseColor.rgb = mix(mix(vec3(.46,.30,.26), vec3(.34,.50,.12), smoothstep(-.2, 1.8, vP.y)), vec3(.52,.66,.24), n * .5);');
  for (const [L, W, a, r, f] of [[5.6, 1.75, 0.35, 0.46, 0.40], [5.3, 1.65, 0.35 + Math.PI, 0.50, 0.46]]) { const q = leaf(L, W, a, r, f), n = 27; const m = solid(g, flat(q, i => [(i % n) / (n - 1), Math.floor(i / n) / 6 - 1]), leaves); m.position.y = H - 0.06; }
  for (const [L, W, a, r, f] of [[1.5, 0.42, 1.9, 1.25, 0.35], [1.3, 0.36, 1.9 + Math.PI, 1.5, 0.35]]) { const m = solid(g, flat(leaf(L, W, a, r, f), i => [(i % 27) / 26, Math.floor(i / 27) / 6 - 1]), leaves); m.position.y = H - 0.02; } // and between them the next two
  const tube = new THREE.TubeGeometry(bend, 24, 0.17, 12); solid(g, flat(tube, () => [0, 0]), stem); return g;
};

export const makeSeed = (scene, land) => {
  const g = new THREE.Group(); scene.add(g); let spot = 0, mode = 'stuck', t = 0, melt = 0, fly = null, was = 0, cool = 0;
  const own = { uGlow: { value: 0 }, uRun: { value: 0 }, uLift: { value: 0 }, uBlow: { value: V() }, uH: { value: 800 }, uCup: { value: SKY.uLamp.value[0] }, uMelt: { value: 0 } }; // uGlow, uRun: his light in it, and how far up it has come
  const husk = only(worn(0x77583a, { rough: 0.72, snow: 0.55, drift: 0.12, grain: [5, 0.6, 5], more: { key: 'seed', uniforms: own, head: 'uniform float uGlow, uRun;', color: 'float up1 = smoothstep(2.45, 2.95, vP.y); diffuseColor.rgb *= mix(.75 + .45 * cos(atan(vP.z, vP.x) * 9.), 1., up1) * mix(vec3(1.), vec3(2.3,2.7,3.3), up1);', light: 'outgoingLight += diffuseColor.rgb * (1. - gSnow) * directionalLights[0].color * (.10 + .55 * pow(1. - max(dot(normalize(normal), normalize(vViewPosition)), 0.), 2.)) * mix(.5, 1.4, up1); outgoingLight += vec3(1.,.46,.15) * uGlow * (smoothstep(uRun, uRun - 1.2, vP.y) * mix(.05, .42, up1) + 1.6 * exp(-abs(vP.y - uRun) * 2.6));' } }), 'snow');
  const mesh = solid(g, body(), husk), ice = only(new THREE.MeshStandardMaterial({ color: 0x9cc2ee, roughness: 0.16, transparent: true, opacity: 0.86 }), 'snow'); ice.onBeforeCompile = s => { Object.assign(s.uniforms, own); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uMelt;').replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.,.44,.14) * uMelt * (1.2 - .7 * max(dot(normal, normalize(vViewPosition)), 0.));\n#include <opaque_fragment>'); }; ice.customProgramCacheKey = () => 'seed-ice'; const lumps = solid(scene, lump([boulder(0.30, 3), boulder(0.17, 5).translate(0.30, -0.06, 0.12), boulder(0.14, 8).translate(-0.24, -0.07, 0.2)]), ice);
  const hairs = new THREE.Mesh(fluff(), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { ...own, uMoon: U.uMoon, uTime: U.uTime, tN: U.tN, uOut: SKY.uOut, uOpen: SKY.uOpen, uMoonK: SKY.uMoonK, uLid: SKY.uLid, ...SUM },
    vertexShader: `attribute vec3 aT; attribute vec4 aS; varying vec3 vWorld, vT, vO; varying vec4 vS; uniform float uLift, uTime, uH; uniform vec3 uBlow;
      void main(){
        float w = aS.w; vec3 h = position - vec3(0., ${HUB.toFixed(2)}, 0.), t = aT; float r = length(h.xz); h.y += uLift * r; h.xz *= 1. - .35 * uLift; t = normalize(t + vec3(0., uLift * length(t.xz), 0.)); // it closes a little when it is pulled at, like an umbrella
        h += uBlow * w * w + .05 * w * w * vec3(sin(uTime * 1.7 + aS.z * 40.), sin(uTime * 2.1 + aS.z * 70.), cos(uTime * 1.3 + aS.z * 60.)); vO = h;
        vec3 p = (modelMatrix * vec4(h + vec3(0., ${HUB.toFixed(2)}, 0.), 1.)).xyz, T = normalize(mat3(modelMatrix) * t), I = p - cameraPosition; float far = length(I), px = 2. * far / (projectionMatrix[1][1] * uH), wide = max(aS.y, px * .62); vec3 s = cross(T, I); float l = length(s); s = l > 1e-4 ? s / l : vec3(1.,0.,0.);
        vS = vec4(aS.x, aS.y / wide * smoothstep(.25, 1.4, far) * (aS.y < .0068 ? smoothstep(15., 5., far) : 1.), aS.z, w); /* the finest ones only from close by */ vWorld = p + s * aS.x * wide; vT = T; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }`,
    fragmentShader: `varying vec3 vWorld, vT, vO; varying vec4 vS; uniform vec3 uMoon; uniform vec4 uCup; uniform float uTime, uOut, uOpen, uMoonK, uLid, uGlow, uRun;\n${NOISE}${GATE}
      void main(){
        ${cut('snow')} vec3 I = normalize(vWorld - cameraPosition), T = normalize(vT), L = normalize(uMoon); float tl = dot(T, L), dif = sqrt(max(0., 1. - tl * tl)), to = max(dot(I, L), 0.), night = uMoonK * (1. - .93 * uLid) * (1. - uOut);
        vec3 c = plainly(0., uOut * (.10 + .55 * uOpen)) * .62 + vec3(.40,.56,.92) * night * dif * (.26 + .5 * pow(to, 5.) + 1.3 * pow(to, 40.));
        vec3 q = uCup.xyz - vWorld; c += vec3(1.,.47,.17) * uCup.w * 3. / (1. + dot(q, q) * .10);
        float along = ${HUB.toFixed(2)} + vS.w * ${RAY.toFixed(2)}, lit = smoothstep(uRun, uRun - 1.6, along); c += vec3(1.,.46,.15) * uGlow * (lit * (.40 + 1.5 * smoothstep(.93, 1., vS.w)) + 2. * exp(-abs(along - uRun) * 2.2));
        float ice = step(.93, h31(floor(vO * 9.))) * pow(max(sin(h31(floor(vO * 9.) + 3.) * 90. + dot(I, vec3(31., 47., 23.)) * 1.6 + uTime * .7), 0.), 22.); c += vec3(.75,.88,1.) * ice * (1.6 * night + 1.2 * uOut);
        gl_FragColor = vec4(c, clamp(vS.y * (1. - .55 * vS.x * vS.x) * (.80 + ice), 0., 1.)); if (gl_FragColor.a < .004) discard; }` })); hairs.renderOrder = 3; g.add(hairs);
  const banks = STOPS.map(({ at: [x, z] }) => makeBank(scene, land, (q, a) => { const s = Math.sin(a), c = Math.cos(a), r = 0.09 + q * (1.5 + 0.4 * noise(s * 1.4 + x, 3, c * 1.4)); return [x + s * r, z + c * r, (0.34 + 0.12 * noise(s * 2.2 + 3, x, c * 2.2)) * (1 - q * q) ** 2.2]; }, { only: 'snow', ns: 56, nr: 14 })), sprout = makeSprout(scene); for (const m of sprout.children) m.userData.casts = true; // a shadow, in summer (warm.js)
  const foot = V(), tip = V(), lean = { x: 0, z: 0 }, block = [{ x: 0, z: 0, r: 0.2 }], summer = [{ x: 0, z: 0, r: 0.42 }];
  const settle = () => { const [x, z] = ODD.seed = STOPS[spot].at; foot.set(x, land.winterH(x, z), z); tip.copy(foot).y -= DEEP; block[0].x = summer[0].x = x; block[0].z = summer[0].z = z; banks.forEach((b, k) => { b.visible = k === spot; }); lumps.position.copy(foot).y += 0.02; lumps.visible = true; lumps.scale.setScalar(1); sprout.position.set(x, land.summerH(x, z), z); sprout.rotation.y = 0.9 * spot; mode = 'stuck'; t = melt = 0; }; settle();
  // Where it goes from here: round and round, but past a place where he has already found what is there. known: names of the lanterns that burn
  const next = known => { for (let k = 1; k <= 3; k++) { const n = (spot + k) % 3; if (n === 0 || !known.includes(STOPS[n].name)) return n; } return 0; };
  const me = { name: 'seed', group: g, own, sprout, hairs, held: false, air: 0, tip, STOPS, get mode() { return mode; }, get spot() { return spot; }, get u() { return fly?.u ?? 0; }, get block() { return mode === 'stuck' ? block : []; }, get summer() { return summer; }, get at() { return foot; },
    move(k) { spot = k; me.held = false; me.air = 0; settle(); },
    route(n, from) { // the way there, as a line in the air for his feet
      const to = STOPS[n], h = (x, z, y) => V(x, land.winterH(x, z) + y, z), [a, b] = to.way[0], d = Math.hypot(a - from.x, b - from.z), pts = [from.clone(), from.clone().add(V((a - from.x) / d * 2.2, 3.4, (b - from.z) / d * 2.2)), ...to.way.map(p => h(...p)), h(...to.land, 0)]; const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal'); c.arcLengthDivisions = 600; return c;
    },
    // While he walks in winter. may: nothing else is going on. Gives back true while he can't do anything but hold on.
    carry(dt, i, { lofi, pose, sound, sparks, breath, may, known }) {
      const p = lofi.pos, hand = () => HANG.clone().applyQuaternion(Q().setFromAxisAngle(UP, lofi.yaw)).add(p), wrist = grip => ({ k: 1, at: grip.clone().add(V(0, -0.115, 0)), to: V(-Math.sin(lofi.yaw) * 0.25, 1, -Math.cos(lofi.yaw) * 0.25).normalize(), palm: V(-Math.cos(lofi.yaw), 0, Math.sin(lofi.yaw)) });
      if (mode === 'stuck') {
        const d = Math.hypot(p.x - foot.x, p.z - foot.z), had = melt; if (d > 3.2) cool = 0; if (may && d < NEAR && !cool) { melt = Math.min(1, melt + dt / MELTS); pose.lift = 0.5; if (!had) sound.ping?.(); if (Math.random() < dt * 14) sparks.spawn(lumps.position.clone().add(V((Math.random() - 0.5) * 0.5, 0.12, (Math.random() - 0.5) * 0.5)), V((Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.5, (Math.random() - 0.5) * 0.4), 0.9, 0.10, [0.16, 0.18, 0.22], 0.2); } else melt = Math.max(0, melt - dt / 2.5);
        if (melt < 1) return false; mode = 'loose'; t = 0; me.from = tip.clone(); lumps.visible = false; banks[spot].visible = false; sound.crack(0.5); sound.breathe(0.4, 2.6); [62, 69, 74].forEach((m, k) => sound.note(m, { v: 0.08, warm: 0.5, long: 2, at: 0.1 + k * 0.22 })); for (let k = 0; k < 40; k++) { const a = Math.random() * TAU, v = 0.6 + Math.random() * 1.8; sparks.spawn(foot.clone().add(V(Math.cos(a) * 0.25, 0.1, Math.sin(a) * 0.25)), V(Math.cos(a) * v, 1 + Math.random() * 2.2, Math.sin(a) * v), 0.9 + Math.random() * 0.6, 0.07 + 0.1 * Math.random(), [0.35, 0.42, 0.55], -3); }
      }
      t += dt;
      if (mode === 'loose') { // it comes free, and up to his hand
        me.held = true; pose.want.set(0, 0, 0); pose.lift = 0.35; const e = smooth(0, RISES, t), k = smooth(0.35, RISES - 0.25, t), grip = hand(); if (e < 0.3) pose.face = Math.atan2(p.x - foot.x, p.z - foot.z); pose.tel = { ...wrist(grip), k }; tip.lerpVectors(me.from, grip.clone().add(V(0, -HELD, 0)), e); tip.y += 0.25 * Math.sin(Math.PI * e); own.uRun.value = 9 * smooth(RISES - 0.5, RISES + 1.6, t); own.uGlow.value = smooth(RISES - 0.6, RISES, t);
        if (t >= RISES) { const n = next(known), from = grip.clone().add(V(0, -HANG.y, 0)); fly = { n, u: 0, c: me.route(n, from), v: 0.4, t: 0, side: 0, run: own.uRun.value, last: from.clone(), vel: V(), acc: V(), body: V(), yaw: lofi.yaw }; fly.long = fly.c.getLength(); mode = 'fly'; t = 0; sound.whoosh(0.4, 2.6); }
        return true;
      }
      if (mode === 'fly') {
        const F = fly, left = (1 - F.u) * F.long, want = 14.6 * lerp(0.12, 1, smooth(0, 4.2, t)) * (0.86 + 0.24 * breath) * (1 + 0.3 * clamp(i.y, -1, 1)); F.v = lerp(F.v, Math.min(want, 2.0 + left * 0.42), 1 - Math.exp(-dt * 1.8)); F.u = Math.min(1, F.u + F.v * dt / F.long);
        const o = F.c.getPointAt(F.u), T = F.c.getTangentAt(F.u), flat = Math.hypot(T.x, T.z) || 1, rx = -T.z / flat, rz = T.x / flat; F.side = lerp(F.side, clamp(i.x, -1, 1) * 8, 1 - Math.exp(-dt * 0.6)); const aside = F.side * smooth(0.08, 0.22, F.u) * smooth(1, 0.80, F.u); o.x += rx * aside; o.z += rz * aside; o.y += 0.35 * Math.sin(t * 1.1) * smooth(0.04, 0.12, F.u) * smooth(1, 0.9, F.u); // with the wind it bobs up and down, and he can steer a little
        const high = o.y - land.winterH(o.x, o.z); if (dt > 0) { const v = o.clone().sub(F.last).divideScalar(dt); F.acc.lerp(v.clone().sub(F.vel).divideScalar(dt).clampLength(0, 12), 1 - Math.exp(-dt * 2.2)); F.vel.lerp(v, 1 - Math.exp(-dt * 6)); F.last.copy(o); }
        if (flat > 0.25) F.yaw += Math.atan2(Math.sin(Math.atan2(-F.vel.x, -F.vel.z) - F.yaw), Math.cos(Math.atan2(-F.vel.x, -F.vel.z) - F.yaw)) * (1 - Math.exp(-dt * 1.6)) * smooth(0.5, 3, t);
        const k = smooth(0, 0.35, high) , s1 = 0.05 * Math.sin(t * 1.25), s2 = 0.05 * Math.sin(t * 0.93 + 1), grip = V(o.x, Math.max(o.y, land.winterH(o.x, o.z)) + HANG.y, o.z), slow = 1 - Math.exp(-dt * 3), fx = -Math.sin(F.yaw), fz = -Math.cos(F.yaw), push = Math.min(F.v, 13); lean.x = lerp(lean.x, clamp(F.vel.x * 0.010 + F.acc.x * 0.020, -0.2, 0.2) + s1, slow); lean.z = lerp(lean.z, clamp(F.vel.z * 0.010 + F.acc.z * 0.020, -0.2, 0.2) + s2, slow); F.body.lerp(V(fx * push * 0.022 + F.acc.x * 0.03 - s1 * 1.6 + fz * 0.17, 0, fz * push * 0.022 + F.acc.z * 0.03 - s2 * 1.6 - fx * 0.17).clampLength(0, 0.5), slow);
        g.quaternion.copy(leaning(lean.x, lean.z)); tip.copy(grip).add(V(0, -HELD, 0).applyQuaternion(g.quaternion)); own.uRun.value = Math.min(14, F.run + 5.2 * t); own.uGlow.value = lerp(1, 0.42, smooth(3, 7, t)); own.uLift.value = lerp(own.uLift.value, 0.10 * smooth(2.5, 0, t) - 0.10 * breath * 0.5 + 0.05, slow); own.uBlow.value.set(-F.vel.x * 0.02, 0.02 * F.vel.y, -F.vel.z * 0.02);
        me.air = Math.min(smooth(0, 2.4, t), smooth(3, 26, left)); pose.want.set(0, 0, 0); pose.face = F.yaw; pose.lift = 0.15; pose.tel = wrist(grip); pose.air = { grip, lean: F.body.clone().multiplyScalar(k), k, v: F.vel, kick: 0.5 * Math.sin(t * 8.5) * smooth(0, 0.3, t) * smooth(3.4, 1.2, t), swing: -F.acc.dot(V(fx, 0, fz)) * 0.03 + 0.10 * Math.sin(t * 1.25 + 0.6) };
        if (Math.random() < dt * 9) { const a = Math.random() * TAU, r = RAY * (0.6 + 0.4 * Math.random()); sparks.spawn(V(Math.cos(a) * r, HUB + 2 + Math.random(), Math.sin(a) * r).applyQuaternion(g.quaternion).add(tip), F.vel.clone().multiplyScalar(0.55).add(V(0, -0.6, 0)), 2.2 + Math.random() * 1.6, 0.06, Math.random() < 0.4 ? [2.2, 1.2, 0.45] : [0.7, 0.85, 1.1], -0.35); }
        if (F.u >= 1 || (F.u > 0.97 && high < 0.03)) { mode = 'off'; t = 0; me.held = false; me.air = 0; me.from = tip.clone(); lofi.vel.set(F.vel.x, 0, F.vel.z).clampLength(0, 2.6); spot = F.n; sound.step('snow', 1); }
        return true;
      }
      return false; // off: he has let go, and it goes on by itself (update)
    },
    update(dt, T, { cam, sparks, sound, breath, warm, tall, sprouts = 1 }) {
      own.uH.value = tall; const far = cam.position.distanceTo(foot); sprout.scale.setScalar(Math.max(1e-3, sprouts)); mesh.castShadow = lumps.castShadow = !warm; for (const m of sprout.children) m.castShadow = warm; if (dt <= 0) return;
      if (mode === 'stuck') { const e = 1 - Math.exp(-dt * 2.5), pull = 1 - 0.55 * melt; lean.x = lerp(lean.x, (0.012 * Math.sin(T * 0.9) + 0.010 * breath) * pull, e); lean.z = lerp(lean.z, (0.055 * breath + 0.010 * Math.sin(T * 1.3)) * pull, e); own.uLift.value = lerp(own.uLift.value, 0.05 + 0.07 * breath, e); own.uBlow.value.lerp(V(0, 0.05 * breath, 0.22 * breath), e); own.uMelt.value = melt; lumps.scale.setScalar(1 - 0.75 * melt); tip.copy(foot).y += lerp(-DEEP, -DEEP * 0.4, melt); g.quaternion.copy(leaning(lean.x, lean.z)); own.uGlow.value = Math.max(0, own.uGlow.value - dt / 5);
        if (!warm && was < 0.4 && breath >= 0.4 && far < 60) { const k = (1 - far / 60) ** 2; [93, 98, 102].forEach((m, j) => sound.note(m, { v: 0.022 * k, long: 1.8, at: j * 0.13 + 0.05 * Math.random() })); } } // when the wind breathes out it pulls at the ice, and rings a little
      else if (mode === 'off') { // without him it is light again: up, on for a while, and down, where it freezes fast
        t += dt; const to = STOPS[spot].at, end = V(to[0], land.winterH(...to) - DEEP, to[1]), e = smooth(0, 1, clamp(t / 5.2, 0, 1)), slow = 1 - Math.exp(-dt * 2); tip.lerpVectors(me.from, end, e); tip.y += 5.2 * Math.sin(Math.PI * Math.pow(clamp(t / 5.2, 0, 1), 0.8)); lean.x = lerp(lean.x, 0.12 * Math.sin(t * 1.2) * (1 - e) + (end.x - me.from.x) * 0.012 * (1 - e), slow); lean.z = lerp(lean.z, 0.10 * Math.cos(t) * (1 - e) + (end.z - me.from.z) * 0.012 * (1 - e), slow); g.quaternion.copy(leaning(lean.x, lean.z)); own.uGlow.value = Math.max(0, own.uGlow.value - dt / 6);
        if (t > 5.2) { settle(); cool = 1; sound.step('snow', 0.7); for (let k = 0; k < 26; k++) { const a = Math.random() * TAU, v = 0.5 + Math.random() * 1.2; sparks.spawn(foot.clone().add(V(Math.cos(a) * 0.2, 0.05, Math.sin(a) * 0.2)), V(Math.cos(a) * v, 0.6 + Math.random(), Math.sin(a) * v), 0.8, 0.14, [0.10, 0.12, 0.16], -2); } } }
      was = breath; g.position.copy(tip);
    } };
  return me;
};
