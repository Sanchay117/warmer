// A snowflake that came down with him and stuck in the snow. To the one who holds all of this it is three millimetres across. Down here that is thirteen metres.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, smooth, noise, solid } from './stuff.js';
import { U, NOISE } from '../glsl.js';
import { SKY } from './sky.js';
import { SUM, GATE, SUMMER, only, cut } from './summer.js';
import { makeBank } from './ground.js';

const R = 6.5, UP = 6.05, SPEED = 8.5, LATER = 1.1; // how long an arm is, how high its middle, how fast light runs through it, and how much further it has to the next arm round
const NOTES = [74, 78, 81, 86, 90, 93], DOWN = 3; // one for each arm, and which arm stands in the snow
const SIDE = [[1.55, 0.42], [2.25, 1.12], [3.05, 1.95], [3.9, 1.62], [4.65, 1.10], [5.28, 0.66], [5.78, 0.34]]; // the side branches of an arm: how far out, how long

// Needles of ice, joined into one shape. Each has a ridge along its middle on both faces, a thin side, and a point at its end. edge: 0 at the rim of a needle, 1 on its ridge
const crystal = () => {
  const pos = [], edge = [], tri = (a, b, c, i, j, k) => { pos.push(...a, ...b, ...c); edge.push(i, j, k); };
  const needle = (ax, ay, bx, by, w0, w1, h0, h1, tip = w1 * 1.8) => {
    const l = Math.hypot(bx - ax, by - ay), ux = (bx - ax) / l, uy = (by - ay) / l, at = (x, y, s, w, z) => [x - uy * s * w, y + ux * s * w, z], e0 = h0 * 0.34, e1 = h1 * 0.34, side = [];
    for (const z of [1, -1]) {
      const f = (a, b, c, i, j, k) => z > 0 ? tri(a, b, c, i, j, k) : tri(a, c, b, i, k, j), L0 = at(ax, ay, 1, w0, z * e0), R0 = at(ax, ay, -1, w0, z * e0), M0 = [ax, ay, z * h0], L1 = at(bx, by, 1, w1, z * e1), R1 = at(bx, by, -1, w1, z * e1), M1 = [bx, by, z * h1], P = [bx + ux * tip, by + uy * tip, z * 0.012];
      f(L0, M0, M1, 0, 1, 1); f(L0, M1, L1, 0, 1, 0); f(M0, R0, R1, 1, 0, 0); f(M0, R1, M1, 1, 0, 1); f(L1, M1, P, 0, 1, 0); f(M1, R1, P, 1, 0, 0); side.push({ L0, L1, R0, R1, P });
    }
    const [a, b] = side, wall = (A, B, C, D, turn) => turn ? (tri(A, D, C, 0, 0, 0), tri(A, C, B, 0, 0, 0)) : (tri(A, C, D, 0, 0, 0), tri(A, B, C, 0, 0, 0)); wall(a.L0, a.L1, b.L1, b.L0); wall(a.L1, a.P, b.P, b.L1); wall(a.R0, a.R1, b.R1, b.R0, true); wall(a.R1, a.P, b.P, b.R1, true);
  };
  for (let k = 0; k < 6; k++) {
    const go = (from, a, l) => [from[0] + Math.sin(a) * l, from[1] + Math.cos(a) * l], a = k / 6 * TAU, O = [0, 0], odd = j => 1 + 0.07 * noise(k * 3.7 + j, j * 2.1, 4), arm = R * (1 + 0.02 * noise(k * 5.1, 2, 8));
    needle(...go(O, a, 0.05), ...go(O, a, arm - 0.75), 0.21, 0.10, 0.20, 0.10, 0); needle(...go(O, a, arm - 0.80), ...go(O, a, arm - 0.42), 0.09, 0.25, 0.09, 0.11, 0.42); // it ends in a small plate
    SIDE.forEach(([r, l], j) => { for (const s of [-1, 1]) {
      const from = go(O, a, r), b = a + s * TAU / 6, L = l * odd(j + s * 0.5), w = 0.075 + 0.030 * L; needle(...from, ...go(from, b, L * 0.88), w, w * 0.62, 0.075 + 0.028 * L, 0.05, L * 0.12);
      if (L > 0.9) for (const f of [0.40, 0.62, 0.80]) for (const q of [-1, 1]) { const m = go(from, b, L * f), e = (0.52 - 0.42 * f) * L * (q === s ? 0.8 : 1); needle(...m, ...go(m, b + q * TAU / 6, e * 0.82), 0.052, 0.036, 0.055, 0.036, e * 0.18); }
    } });
    // the plate in the middle, and a smaller one on top of it, with their corners on the arms
    for (const [r, h, z0] of [[1.42, 0.055, 0.115], [0.80, 0.125, 0.165]]) { const c0 = go(O, a, r), c1 = go(O, a + TAU / 6, r); for (const z of [1, -1]) { const A = [0, 0, z * z0], B = [...c1, z * h], C = [...c0, z * h]; if (z > 0) tri(A, B, C, 1, 0, 0); else tri(A, C, B, 1, 0, 0); } tri([...c0, h], [...c1, h], [...c1, -h], 0, 0, 0); tri([...c0, h], [...c1, -h], [...c0, -h], 0, 0, 0); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aE', new THREE.Float32BufferAttribute(edge, 1)); g.computeVertexNormals(); return g;
};

// Where it is summer it has melted, and what is left is a pool with six arms. star: how far x, z is from its shore, less than 0 in the water. The same again for the page and for the picture.
const smin = (a, b, k) => { const h = clamp(0.5 + 0.5 * (b - a) / k, 0, 1); return lerp(b, a, h) - k * h * (1 - h); }, BAYS = [[1.7, 1.5], [2.9, 0.95]], LONG = 4.3;
export const star = (x, z) => { const k = Math.round(Math.atan2(x, z) / TAU * 6) / 6 * TAU, u = Math.abs(x * Math.cos(k) - z * Math.sin(k)), v = x * Math.sin(k) + z * Math.cos(k), t = clamp(v / LONG, 0, 1); let d = smin(Math.hypot(u, v - t * LONG) - lerp(0.62, 0.30, t), Math.hypot(u, v) - 1.25, 0.5); for (const [r, l] of BAYS) { const w = clamp(u * 0.866 + (v - r) * 0.5, 0, l); d = smin(d, Math.hypot(u - 0.866 * w, v - r - 0.5 * w) - 0.24, 0.4); } return d; };
export const POOL = ([x, z]) => [x, z + 4.3];
const makePool = (scene, land, at) => {
  const [x, z] = POOL(at); let y = 0; for (let k = 0; k < 24; k++) y += land.summerH(x + Math.sin(k * 2.4) * 2.6, z + Math.cos(k * 2.4) * 2.6) / 24; const own = { uAt: { value: V(x, y + 0.05, z) }, uDay: { value: 0 }, uTime: U.uTime, tN: U.tN, ...SUM };
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 11).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: own, vertexShader: 'varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }', fragmentShader: `varying vec3 vWorld; uniform vec3 uAt; uniform float uTime, uDay;\n${NOISE}${GATE}${SUMMER}
    float smin(float a, float b, float k){ float h = clamp(.5 + .5 * (b - a) / k, 0., 1.); return mix(b, a, h) - k * h * (1. - h); }
    float star(vec2 p){ float k = floor(atan(p.x, p.y) / 1.0471976 + .5) * 1.0471976; p = vec2(abs(p.x * cos(k) - p.y * sin(k)), p.x * sin(k) + p.y * cos(k)); float t = clamp(p.y / ${LONG.toFixed(2)}, 0., 1.), d = smin(length(p - vec2(0., t * ${LONG.toFixed(2)})) - mix(.62, .30, t), length(p) - 1.25, .5);
      ${BAYS.map(([r, l]) => `{ vec2 q = p - vec2(0., ${r.toFixed(2)}), e = vec2(.866, .5); d = smin(d, length(q - e * clamp(dot(q, e), 0., ${l.toFixed(2)})) - .24, .4); }`).join(' ')} return d; }
    void main(){
      ${cut('summer')} float b = beyond(vWorld), d = star(vWorld.xz - uAt.xz) + (N1(vec3(vWorld.xz * 1.1, 2.)) - .47) * .30; if (d > .03) discard;
      vec3 I = normalize(vWorld - cameraPosition), g = NG(vec3(vWorld.x * .9 + uTime * .22, vWorld.z * .9, uTime * .15)) * .6 + NG(vec3(vWorld.x * 2.6, vWorld.z * 2.6 + uTime * .4, uTime * .3 + 5.)) * .4, N = normalize(vec3(g.x * .035, 1., g.z * .035)), R = reflect(I, N); R.y = abs(R.y);
      vec3 sun = mix(vec3(2.7,2.1,1.5) * uDay, SUNLIGHT, b), air = mix(vec3(.30,.46,.80) * uDay, SKYLIGHT, b), sky = b > .5 ? summerSky(R) : mix(vec3(.80,.62,.50), vec3(.20,.36,.70), smoothstep(0., .7, R.y)) * uDay; float deep = min(-d * .55, .55), web = pow(max(0., 1. - abs(N1(vec3(vWorld.x * 1.5 + uTime * .16, vWorld.z * 1.5, uTime * .2)) - .47) * 8.), 2.);
      vec3 sand = mix(vec3(.050,.085,.022), vec3(.21,.22,.10), N1(vec3(vWorld.xz * 1.3, 3.))), col = sand * (sun * (.20 + .55 * web * smoothstep(0., .25, deep)) + air * .3) * exp(-deep * 2. * vec3(1.3,.35,.26)) + vec3(.012,.075,.088) * (dot(sun, vec3(.13)) + dot(air, vec3(.12))) * smoothstep(0., .34, deep);
      col = mix(col, sky, .03 + .97 * pow(1. - max(dot(-I, N), 0.), 5.)) + sun * pow(max(dot(R, uSunny), 0.), 1400.) * 6. * b; col *= mix(.5, 1., smoothstep(.03, -.05, d)); gl_FragColor = vec4(col, 1.); }` })); m.position.copy(own.uAt.value); scene.add(m); return { m, own };
};

export const makeFlake = (scene, land, [x, z]) => {
  const y = land.H(x, z), yaw = -0.44, g = new THREE.Group(); g.position.set(x, y + UP, z); g.rotation.set(-0.12, yaw, 0.085, 'YXZ'); scene.add(g); g.updateMatrixWorld(true);
  const own = { uHit: { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] }, uCup: { value: SKY.uLamp.value[0] }, uSoft: { value: 0 } }, mat = only(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, transparent: true }), 'snow');
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { tN: U.tN, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aE; varying float vE; varying vec3 vP, vWN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvP = position; vE = aE; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying float vE; varying vec3 vP, vWN; uniform vec4 uCup, uHit[2]; uniform float uTime, uSoft; float gSnow;\n${NOISE}
      // The light that went in at h (which arm, how far out, seconds ago, how strong): along that arm, through the middle, and into the others one after the other
      float run(vec4 h){ if (h.w <= 0.) return 0.; float r = length(vP.xy), arm = floor(atan(vP.x, vP.y) / 1.0471976 + .5), k = mod(arm - h.x + 12., 6.), a = h.z * ${SPEED.toFixed(1)} - (k < .5 ? abs(r - h.y) : h.y + r + (k - 1.) * ${LATER.toFixed(1)}); return h.w * (step(0., a) * exp(-a * .24) * .8 + exp(-a * a * 4.)); }`)
      .replace('#include <color_fragment>', `vec3 wn = normalize(vWN); float n1 = N1(vP * 1.1), n2 = N1(vP * 4.3 + 5.); gSnow = smoothstep(.50, .74, wn.y + (n2 - .47) * .5); diffuseColor.rgb = mix(vec3(.10,.19,.33) * (.6 + .8 * n1), vec3(.80,.86,.95), gSnow);`)
      .replace('#include <opaque_fragment>', `{
        vec3 I = normalize(vSun - cameraPosition), n = dot(I, wn) > 0. ? -wn : wn, Ld = inverseTransformDirection(directionalLights[0].direction, viewMatrix), Lc = directionalLights[0].color, T = refract(I, n, .76); float c = max(dot(-I, n), 0.), F = .03 + .97 * pow(1. - c, 4.), far = length(vSun - cameraPosition);
        float in1 = N1(vP * 1.9 + T * 1.3), in2 = N1(vP * 5.7 + T * 2.2 + 3.), cloud = smoothstep(.40, .75, in1 * .6 + in2 * .45), aa = max(fwidth(vE) * 1.5, .03), thin = min(1., .05 / aa), rim = smoothstep(.10 + aa, 0., vE) * min(1., .12 / (.04 + aa)), rib = (smoothstep(aa, 0., abs(vE - .46)) * .5 + smoothstep(1. - aa * 1.4, 1., vE) * .8) * thin; // what is uneven inside it, and the lines it grew in
        float toL = max(dot(T, Ld), 0.), on = max(dot(reflect(I, n), Ld), 0.); vec3 hue = .5 + .5 * cos(6.2832 * (vec3(.0, .33, .67) + c * 1.7 + vP.x * .13 + vP.y * .09 + in1));
        vec3 ice = vec3(.012,.034,.080) * (.6 + 1.5 * cloud) + Lc * (vec3(.30,.55,.95) * (.05 + .12 * cloud + .20 * pow(toL, 3.) + .75 * pow(toL, 60.)) + vec3(.70,.86,1.) * (rim * (.24 + .36 * pow(toL, 3.)) + rib * .20 + F * .40) + hue * (.025 + .07 * F + .11 * pow(toL, 10.)) + 14. * pow(on, 340.) + .7 * pow(on, 22.) * (.4 + in2));
        ice += Lc * 26. * step(.9965, h31(floor(vP * 34.))) * pow(max(sin(h31(floor(vP * 34.) + 7.) * 90. + dot(I, vec3(37., 53., 29.)) * 2.), 0.), 18.) * exp(-far * .035);
        vec3 q = uCup.xyz - vSun; float r2 = dot(q, q), his = uCup.w / (.5 + r2 * .10); ice += vec3(1.,.47,.17) * his * (.18 + .55 * cloud + .5 * abs(dot(n, q)) / sqrt(r2) + .9 * rim + .8 * rib); // his light, near by
        float go = run(uHit[0]) + run(uHit[1]) + uSoft * (.35 + .65 * in1); ice += mix(vec3(1.,.40,.11), vec3(1.,.66,.30), clamp(go * .7, 0., 1.)) * go * (.10 + .42 * cloud + .62 * rim + .62 * rib);
        outgoingLight = mix(ice + outgoingLight * .22, outgoingLight + vec3(1.,.5,.2) * his * .5, gSnow); diffuseColor.a = clamp(.50 + .30 * cloud + F * .5 + rim * .4 + rib * .3 + gSnow + go * .4, 0., 1.) * smoothstep(.5, 2.4, far); if (diffuseColor.a < .02) discard; }\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'flake'; const mesh = solid(g, crystal(), mat);
  // the snow it fell into, thrown up a little round its foot
  const c0 = Math.cos(yaw), s0 = Math.sin(yaw), foot = V(0, -UP / Math.cos(0.12), 0).applyMatrix4(g.matrixWorld), bank = makeBank(scene, land, (q, a) => { const s = Math.sin(a), c = Math.cos(a), r = 0.12 + q * (2.6 + 0.5 * noise(s * 1.4, 3, c * 1.4)), u = s * r * 1.3, v = c * r; return [foot.x + u * c0 + v * s0, foot.z - u * s0 + v * c0, (0.46 + 0.14 * noise(s * 2.2 + 3, 1, c * 2.2)) * (1 - q * q) ** 2.4]; }, { only: 'snow', ns: 72, nr: 20 });

  const pool = makePool(scene, land, [x, z]);
  const tip = (k, r = R) => V(Math.sin(k / 6 * TAU) * r, Math.cos(k / 6 * TAU) * r, 0).applyMatrix4(g.matrixWorld), block = [{ x: foot.x, z: foot.z, w: 2.7, d: 0.5, yaw, r: 0.9 }]; let away = 9, slot = 0, was = 0; const due = [];
  const me = { name: 'flake', group: g, mesh, bank, pool, block, own, tip,
    // Light goes in where he touches it. Every arm rings when it gets to its end.
    touch(sound, much = 1, r = UP - 1.1) { const h = own.uHit.value[slot = 1 - slot]; h.set(DOWN, r, 0, much); sound.note(NOTES[DOWN] - 12, { v: 0.10 * much, warm: 0.35, long: 3 }); for (let k = 0; k < 6; k++) { const n = (k - DOWN + 6) % 6; due.push({ k, t: (n ? r + R + (n - 1) * LATER : R - r) / SPEED, v: much }); } },
    update(dt, cam, sparks, sound, lofi, breath, warm) {
      pool.own.uDay.value = SKY.uOut.value * (0.10 + 0.9 * SKY.uOpen.value); if (warm) return;
      for (const h of own.uHit.value) if (h.w > 0 && (h.z += dt) > 9) h.w = 0;
      for (let i = due.length; i--;) if ((due[i].t -= dt) <= 0) { const { k, v } = due.splice(i, 1)[0]; sound.note(NOTES[k], { v: 0.075 * v, warm: 0.12, long: 3.2 }); if (k !== DOWN) { const p = tip(k); for (let j = 0; j < 9; j++) sparks.spawn(p.clone().add(V((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3)), V((Math.random() - 0.5) * 0.7, -0.2 - Math.random() * 0.6, (Math.random() - 0.5) * 0.7), 1.2 + Math.random() * 1.2, 0.05, [2.6, 1.7, 0.9], -0.5); } }
      const p = lofi.pos, e = p.x - foot.x, f = p.z - foot.z, u = Math.abs(e * c0 - f * s0) - 1.35, v = Math.abs(e * s0 + f * c0) - 0.25, d = Math.hypot(Math.max(0, u), Math.max(0, v)); me.near = d;
      if (d < 0.46 && away > 0.9) { away = 0; me.touch(sound); } else if (d > 0.75) away += dt;
      // each breath of the wind makes it hum, very quietly
      const far = cam.position.distanceTo(g.position); if (was < 0.93 && breath >= 0.93 && far < 70 && !due.length) { const k0 = Math.floor(Math.random() * 6), k = (1 - far / 70) ** 2; [0, 2, 4].forEach((n, i) => sound.note(NOTES[(k0 + n) % 6], { v: 0.030 * k * (1 - i * 0.2), long: 2.6, at: i * 0.17 + Math.random() * 0.06 })); } was = breath;
    } };
  return me;
};
