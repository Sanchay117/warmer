// A white cable that comes out of the snow, goes over your head and back in again. It is a hair of the one who holds all of this, two centimetres long.
import * as THREE from 'three';
import { V, TAU, solid, clamp, lerp, smooth, noise } from './stuff.js';
import { U, NOISE } from '../glsl.js';
import { SKY } from './sky.js';
import { makeBank } from './ground.js';

const R = 0.22, RUN = 13; // half as thick as it is, and how fast light goes along it
// From its root to its tip: x, z, and how high above the snow. It arches over the way from the ship to the waterfall.
const LINE = [[-0.9, -57.4, 0.20], [2.0, -57.0, 0.17], [5.4, -56.7, -0.46], [9.6, -57.9, 0.9], [12.6, -61.0, 5.4], [16.8, -65.6, 8.3], [21.2, -70.0, 6.0], [24.6, -73.6, 1.0], [28.0, -76.6, -0.5], [33, -79.4, -0.13], [39, -81.4, -0.10], [45, -81.6, -0.12], [50, -79.4, 1.2], [54, -74.8, 4.8], [56, -69, 9.2], [55, -63.4, 12.4]];

export const makeHair = (scene, land) => {
  const curve = new THREE.CatmullRomCurve3(LINE.map(([x, z, h]) => V(x, land.H(x, z) + h, z)), false, 'centripetal'); curve.arcLengthDivisions = 800; const L = curve.getLength(), N = 520, M = 16, F = curve.computeFrenetFrames(N, false), pts = Array.from({ length: N + 1 }, (_, i) => curve.getPointAt(i / N));
  const thick = s => s < 1.1 ? 0.60 * Math.sqrt(Math.max(0, 1 - ((s - 1.1) / 1.1) ** 2)) : lerp(lerp(0.60, R, smooth(1.4, 4.6, s)), 0.010, smooth(L - 30, L + 4, s)); // a club at its root, and thinner and thinner towards the tip
  const g = new THREE.BufferGeometry(), pos = [], nor = [], own = [], idx = []; for (let i = 0; i <= N; i++) { const s = i / N * L, r = thick(s), flat = clamp((thick(s + 0.05) - thick(Math.max(0, s - 0.05))) / 0.1, -3, 3); for (let k = 0; k <= M; k++) { const a = k / M * TAU, n = F.normals[i].clone().multiplyScalar(Math.cos(a)).addScaledVector(F.binormals[i], Math.sin(a)), p = pts[i].clone().addScaledVector(n, r * (1 + 0.05 * noise(s * 0.7, Math.cos(a) * 1.5, Math.sin(a) * 1.5) * smooth(0, 3, r * 10))); pos.push(p.x, p.y, p.z); n.addScaledVector(F.tangents[i], -flat).normalize(); nor.push(n.x, n.y, n.z); own.push(s, a); if (i && k) { const o = i * (M + 1) + k; idx.push(o, o - M - 2, o - 1, o, o - M - 1, o - M - 2); } } }
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(own, 2)); g.setIndex(idx);
  // where it stands clear of the snow: from there to there it can swing
  const high = pts.map(p => p.y - land.H(p.x, p.z)), top = high.indexOf(Math.max(...high.slice(0, N * 0.55 | 0))); let i0 = top, i1 = top; while (high[i0] > 0.2) i0--; while (high[i1] > 0.2) i1++; const A = i0 / N * L, B = i1 / N * L, side = pts[i1].clone().sub(pts[i0]).setY(0).normalize().cross(V(0, 1, 0));
  const uni = { uHit: { value: V(0, 99, 0) }, uSway: { value: 0 }, uShake: { value: 0 }, uCup: { value: SKY.uLamp.value[0] } }, mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.36 }); mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, { tN: U.tN, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aS; varying vec2 vS; varying vec3 vP, vWN; uniform float uSway, uShake, uTime;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; { float w = smoothstep(${(L - 34).toFixed(1)}, ${L.toFixed(1)}, aS.x), m = sin(3.14159 * clamp((aS.x - ${A.toFixed(2)}) / ${(B - A).toFixed(2)}, 0., 1.)); transformed += vec3(.35, -.12, 1.) * w * w * (uSway * 1.1 + .12 * sin(uTime * 1.1)) + vec3(${side.x.toFixed(3)}, 0., ${side.z.toFixed(3)}) * m * (uSway * .10 + uShake * .11 * sin(uTime * 41.)); }`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvP = position; vS = aS; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vS; varying vec3 vP, vWN; uniform vec3 uHit; uniform vec4 uCup; float gSnow, gFace;\n${NOISE}`)
      .replace('#include <color_fragment>', `vec3 wn = normalize(vWN); gFace = max(dot(normalize(vNormal), normalize(vViewPosition)), 0.); float n2 = N1(vP * 1.7 + 5.);
        // the scales it is covered with, one over the edge of the next, up to its tip
        float q = vS.x * 11. + 2.6 * N1(vec3(cos(vS.y) * 1.3, sin(vS.y) * 1.3, vS.x * 1.7)) + .8 * N1(vec3(vS.y * 5., vS.x * 6., 2.)), f = fract(q), fine = smoothstep(.55, .12, fwidth(q)), scale = smoothstep(.0, .10, f) * mix(1., .80, f);
        diffuseColor.rgb = mix(vec3(.80,.85,.95), vec3(.52,.60,.78), .55 * pow(gFace, 2.5)) * mix(.93, scale, fine * .55) * (.90 + .2 * n2); gSnow = smoothstep(.62, .84, wn.y + (n2 - .47) * .5) * (1. - gW); diffuseColor.rgb = mix(diffuseColor.rgb * mix(vec3(1.), vec3(.74,.73,.70), gW), vec3(.80,.86,.95), gSnow);`)
      .replace('#include <opaque_fragment>', `{ vec3 Lc = directionalLights[0].color, q3 = uCup.xyz - vSun; float edge = pow(1. - gFace, 2.), his = uCup.w / (.5 + dot(q3, q3) * .14); outgoingLight += diffuseColor.rgb * Lc * (.05 + .26 * edge) * (1. - gSnow) + vec3(1.,.47,.17) * his * (.16 + .5 * edge) * (1. - .6 * gSnow);
        float a = uHit.y * ${RUN.toFixed(1)} - abs(vS.x - uHit.x), go = uHit.z * (step(0., a) * exp(-a * .16) * .55 + 1.2 * exp(-a * a * .35)); outgoingLight += mix(vec3(1.,.40,.11), vec3(1.,.70,.36), clamp(go, 0., 1.)) * go * (.55 + .6 * edge) * (1. - .7 * gSnow); } // his light, when it goes in: along it both ways\n#include <opaque_fragment>`);
  }; mat.customProgramCacheKey = () => 'hair'; const mesh = solid(scene, g, mat);
  const feet = [i0, i1].map(i => pts[i]); let j0 = i0, j1 = i1; while (high[j0] > -0.03) j0--; while (high[j1] > -0.03) j1++;
  for (const p of [pts[j0], pts[j1]]) makeBank(scene, land, (q, a) => { const s = Math.sin(a), c = Math.cos(a), r = 0.14 + q * (1.5 + 0.4 * noise(s * 1.4 + p.x, 3, c * 1.4)); return [p.x + s * r, p.z + c * r, (0.34 + 0.08 * noise(s * 2.2 + 3, p.x, c * 2.2)) * (1 - q * q) ** 1.8]; }, { only: 'snow', ns: 48, nr: 12 });
  const block = []; let last = null; pts.forEach((p, i) => { const s = i / N * L, r = thick(s); if (high[i] + r < 0.24 || high[i] > 2.1 + r || (last && last.distanceTo(p) < 0.55)) return; last = p; block.push({ x: p.x, z: p.z, r: r + 0.03, s }); });
  let away = 9, was = 0; const me = { name: 'hair', mesh, block, summer: block, uni, L, feet, pts,
    // Like a string: he only has to run into it
    touch(sound, s, v = 1) { uni.uHit.value.set(s, 0, v); uni.uShake.value = v; for (const [f, k, d] of [[73.42, 0.16, 4.2], [146.83, 0.07, 3.4], [220.2, 0.035, 2.4], [293.9, 0.02, 1.6]]) sound.tone({ f, v: k * v, a: 0.006, d, type: 'triangle', wet: 0.6 }); },
    update(dt, cam, sound, lofi, breath) {
      const h = uni.uHit.value; h.y += dt; if (h.y > 14) h.z = 0; uni.uShake.value *= Math.exp(-dt * 1.3); uni.uSway.value = lerp(uni.uSway.value, breath, 1 - Math.exp(-dt * 1.5)); if (dt <= 0) return;
      let near = null, d = 9; for (const b of block) { const e = Math.hypot(b.x - lofi.pos.x, b.z - lofi.pos.z) - b.r; if (e < d) { d = e; near = b; } } if (d < 0.42 && away > 0.8) { away = 0; me.touch(sound, near.s); } else if (d > 0.7) away += dt;
      if (was < 0.15 && breath >= 0.15) { const far = Math.min(...feet.map(p => p.distanceTo(cam.position))), k = clamp(1 - far / 34, 0, 1) ** 2; if (k > 0.01) for (const [f, v] of [[110, 0.030], [146.83, 0.022], [220, 0.010]]) sound.tone({ f, v: v * k, a: 1.5, d: 3.2, type: 'triangle', wet: 0.7 }); } was = breath; // each time the wind breathes out it hums
    } };
  return me;
};
