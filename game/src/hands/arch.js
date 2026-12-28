// What the door is made of: a round arch of old stones, planks with iron on them, and a climbing rose that has been waiting. What it does is in door.js.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, TAU, worn, solid, white, clamp, lerp, smooth, noise } from './stuff.js';
import { U } from '../glsl.js';
import { seeded } from './sky.js';

// In its own space x goes to the right, seen from the front, and z comes out of it. The opening is as wide as W and as high as H, and its top is half a circle.
export const W = 1.9, H = 3.3;
const R = W / 2, S = H - R, TOP = Math.PI * R, ALL = 2 * S + TOP, FRONT = 0.16, BACK = -0.42;
// A point on the arch. t: how many metres along its inner edge, from the foot of the right side over the top to the foot of the left one. q: outwards from that edge
const on = (t, q, z, o = V()) => { if (t <= S) return o.set(R + q, t, z); if (t >= S + TOP) return o.set(-R - q, ALL - t, z); const a = (t - S) / R; return o.set((R + q) * Math.cos(a), S + (R + q) * Math.sin(a), z); };

// ---------- one heap of everything, so that it is drawn at once ----------
const STONE = 0, PAINT = 1, IRON = 2, BRASS = 3, BARK = 4, HIP = 5;
const heap = () => {
  const P = [], N = [], T = [], I = [];
  return {
    // shade: how much light gets there, 0 to 1, for all of it or for each point
    add(g, kind, [r, b, c], shade = 1) { const p = g.attributes.position, n = g.attributes.normal, o = P.length / 3, m = g.index?.count ?? p.count; for (let i = 0; i < p.count; i++) { P.push(p.getX(i), p.getY(i), p.getZ(i)); N.push(n.getX(i), n.getY(i), n.getZ(i)); T.push(r, b, c, kind + 0.9 * clamp(typeof shade === 'function' ? shade(i, n) : shade, 0.05, 1)); } for (let i = 0; i < m; i++) I.push(o + (g.index ? g.index.getX(i) : i)); },
    done() { const g = new THREE.BufferGeometry(); for (const [n, a, k] of [['position', P, 3], ['normal', N, 3], ['aT', T, 4]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, k)); g.setIndex(I); return g; },
  };
};
// Whichever way round a shape was made, its outside is outside
const outside = g => { const p = g.attributes.position, ix = g.index, a = V(), b = V(), c = V(), m = V(); for (let i = 0; i < p.count; i++) m.add(a.fromBufferAttribute(p, i)); m.divideScalar(p.count); let v = 0; for (let i = 0; i < ix.count; i += 3) { a.fromBufferAttribute(p, ix.getX(i)).sub(m); b.fromBufferAttribute(p, ix.getX(i + 1)).sub(m); c.fromBufferAttribute(p, ix.getX(i + 2)).sub(m); v += a.dot(b.cross(c)); } if (v < 0) for (let i = 0; i < ix.count; i += 3) { const k = ix.getX(i); ix.setX(i, ix.getX(i + 1)); ix.setX(i + 1, k); } g.computeVertexNormals(); return g; };
const CUBE = (() => { const g = new THREE.BoxGeometry(1, 1, 1, 6, 6, 6); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return mergeVertices(g, 1e-4); })();
// A stone with its corners worn off. a, b, c: from where to where, along three directions, and at() says where that is
const stone = (into, rnd, at, [a0, a1], [b0, b1], [c0, c1], color, { r = 0.05, rough = 0.013, joints = 1 } = {}) => {
  const q = CUBE.clone(), p = q.attributes.position, seed = rnd() * 60, h = [(a1 - a0) / 2, (b1 - b0) / 2, (c1 - c0) / 2], m = [(a0 + a1) / 2, (b0 + b1) / 2, (c0 + c1) / 2], e = Math.min(r, 0.7 * Math.min(...h)), lines = h.map(k => [-k, -k + e * 0.3, -k + e, 0, k - e, k - e * 0.3, k]), shade = [], o = V();
  for (let i = 0; i < p.count; i++) { const c = [p.getX(i), p.getY(i), p.getZ(i)].map((v, j) => lines[j][Math.round((v + 0.5) * 6)]), d = c.map((v, j) => v - clamp(v, e - h[j], h[j] - e)), l = Math.hypot(...d) || 1, k = (e + rough * (noise(c[0] * 4 + seed, c[1] * 4, c[2] * 4) + 0.6 * noise(c[0] * 11 + seed, c[1] * 11, c[2] * 11 + 7))) / l, w = c.map((v, j) => m[j] + v - d[j] + d[j] * k); at(...w, o); p.setXYZ(i, o.x, o.y, o.z); shade.push(1 - 0.78 * joints * smooth(h[0] - e * 1.1, h[0], Math.abs(c[0]))); }
  into.add(outside(q), STONE, color.map(v => v * (0.84 + 0.32 * rnd())), i => shade[i]);
};
const GREY = [[0.262, 0.262, 0.212], [0.222, 0.230, 0.192], [0.300, 0.288, 0.226], [0.200, 0.212, 0.184], [0.250, 0.247, 0.200]], some = (rnd, list) => list[Math.floor(rnd() * list.length)];
// A tube through some points, each with a thickness of its own
const tube = (nodes, sides) => { const pos = [], idx = [], n = nodes.length - 1, t = V(), u = V(), s = V(1, 0, 0), w = V(); nodes.forEach(({ p, r }, i) => { t.copy(nodes[Math.min(n, i + 1)].p).sub(nodes[Math.max(0, i - 1)].p).normalize(); s.addScaledVector(t, -s.dot(t)); if (s.lengthSq() < 1e-4) s.set(0, 0, 1).cross(t); s.normalize(); u.crossVectors(t, s); for (let k = 0; k < sides; k++) { const f = k / sides * TAU; w.copy(p).addScaledVector(s, Math.cos(f) * r).addScaledVector(u, Math.sin(f) * r); pos.push(w.x, w.y, w.z); if (i < n) { const a = i * sides + k, b = i * sides + (k + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); } } }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; };

// ---------- what it looks like ----------
// The light that falls out of the open doorway, on both sides of it. w: where, n: which way that place looks
const DAY = /* glsl */`
uniform float uDay;
vec3 inDoor(vec3 w){ vec2 e = w.xz - uGate.xy; return vec3(e.x * uGate.w - e.y * uGate.z, w.y - uGateBox.x, dot(e, uGate.zw)); }
vec3 dayOut(vec3 w, vec3 n){ if (uDay < .001) return vec3(0.); vec3 q = inDoor(w), m = vec3(n.x * uGate.w - n.z * uGate.z, n.y, dot(n.xz, uGate.zw)), c = vec3(clamp(q.x, -.8, .8), clamp(q.y, .2, 2.9), 0.) - q; float r = sqrt(dot(c, c) + 1e-4); return vec3(1.18,1.,.62) * uDay * (1. - gB) * (1. - .45 * max(m.y, 0.)) * max(dot(m, c) / r + .12, 0.) * mix(.18, 1., abs(c.z) / r) / (.62 + r * r * .8); }`;
const skin = own => ({ key: 'door', uniforms: own, vary: 'attribute vec4 aT; varying vec4 vT;', vertex: 'vT = aT;', head: `varying vec4 vT; uniform float uLeak; uniform vec3 uHole; float gKind, gAo, gRough;\n${DAY}`,
  color: `gKind = floor(vT.w + .01); gAo = (vT.w - gKind) / .9; gRough = .92; if (gKind > .5 && gKind < 1.5 && length(vP.xy - uHole.xy) < uHole.z) discard; vec3 c = vT.rgb; float f1 = vn(vP * 13.), f2 = vn(vP * 37.);
    if (gKind < .5) { // stone: spots of lichen, and in summer moss, first of all in the joints and near the ground
      c *= (.62 + .70 * n2) * (.72 + .56 * N1(vP * 5.3 + 2.)) * (.90 + .20 * f2); c = mix(c, vec3(.40,.39,.31), .5 * smoothstep(.56, .66, N1(vP * 2.1 + 9.) + .10 * (f1 - .5)) * smoothstep(.25, .60, vn(vP * 24.)));
      c = mix(c, vec3(.050,.095,.016) * (.6 + .9 * f2), gW * .88 * smoothstep(.60, .74, n2 * .62 + .30 * (1. - gAo) + .16 * wn.y + .30 * exp(-max(vP.y, 0.) * 2.2) + .20 * f1)); c *= mix(.26, 1., gAo) * (1. + .5 * gW); }
    else if (gKind < 1.5) { // paint on wood that has had many winters: along the grain, at the edges and at the foot it has come off
      float grain = vn(vec3(vP.x * 58., vP.y * 1.9, vP.z * 58.)), broad = N1(vec3(vP.x * 5., vP.y * .55, vP.z * 5.) + vT.r * 90.), off = smoothstep(.70, .78, broad * .55 + grain * .34 + .26 * (1. - gAo) + .34 * exp(-max(vP.y, 0.) * 2.6) + .10 * f1);
      c = mix(c * (.72 + .5 * broad) * (.86 + .28 * grain), vec3(.150,.112,.080) * (.45 + 1.0 * grain), off); c *= mix(.16, 1., gAo); gRough = mix(.55, .92, off); }
    else if (gKind < 2.5) { c = mix(c, vec3(.140,.052,.020), .55 * smoothstep(.46, .66, n2 * .7 + .3 * f1)) * (.7 + .6 * f1) * mix(.4, 1., gAo); gRough = .58; } else if (gKind < 3.5) { c *= .45 + .9 * n2 * (.7 + .6 * f1); gRough = .36; } else if (gKind < 4.5) c *= (.55 + .8 * f1) * mix(.5, 1., gAo); else gRough = .25;
    diffuseColor.rgb = c;`, melt: 'if (gKind > .5 && gKind < 1.5) gSnow *= .45; gSnow *= 1. - smoothstep(1.9, .7, length(inDoor(vSun) - vec3(0., .6, 0.))) * min(uDay, 1.);',
  normal: `roughnessFactor = mix(gRough, .92, gSnow); metalnessFactor = (1. - gSnow) * (gKind > 1.5 && gKind < 3.5 ? .7 : 0.);
    { float near = exp(-length(vSun - cameraPosition) * .06); vec3 g = gKind < .5 ? NG(vP * 2.6) * .15 + NG(vP * 9.) * .24 * near + NG(vP * 31.) * .20 * near * near : gKind < 1.5 ? NG(vP * vec3(17., .8, 17.)) * .075 * near : gKind < 2.5 ? NG(vP * 9.) * .16 * near : vec3(0.); normal = normalize(normal + (viewMatrix * vec4(g * (1. - .7 * gSnow), 0.)).xyz); }`,
  light: `{ vec3 nn = inverseTransformDirection(normal, viewMatrix); outgoingLight += diffuseColor.rgb * (dayOut(vSun, nn) + vec3(.46,.45,.40) * (gKind < .5 ? .5 : 1.) * gW * (1. - gB)); // and once there is grass all round it, its dark side isn't black
    if (uLeak > .001) { vec3 q = inDoor(vSun); float e = q.y < ${S.toFixed(2)} ? abs(q.x) - ${R.toFixed(2)} : length(vec2(q.x, q.y - ${S.toFixed(2)})) - ${R.toFixed(2)}, side = exp(-abs(e) * (e > 0. ? 24. : 70.)) * exp(-abs(q.z - .03) * 13.) * smoothstep(-.02, .05, q.y), low = exp(-max(q.y, 0.) * 42.) * smoothstep(1.02, .80, abs(q.x)) * exp(-abs(q.z - .03) * 4.2) * (.2 + .8 * max(nn.y, 0.));
      outgoingLight += vec3(1.,.78,.36) * uLeak * (side * .50 + low * .50) * (.35 + 2.2 * dot(diffuseColor.rgb, vec3(.33))); } } // while it is shut a little of the summer gets out all the same, round the edges and under it` });

// ---------- the rose ----------
// One sprig of five leaves, and one flower. aC: how far along a leaf or petal, how far across, how deep inside, and 1 for a petal. aBud: where that point is while the flower is still shut
const sprig = () => {
  const P = [], B = [], C = [], I = [], leaf = (x, y, a, s) => { const o = P.length / 3, c = Math.cos(a), q = Math.sin(a), add = (u, v, w) => { const px = u * s, py = v * s; P.push(x + px * c + py * q, y - px * q + py * c, w * s - 0.10 * v * v * s); C.push(v, u, 0, 0); }; add(0, 0, 0); add(0, 0.5, 0); add(0, 1, 0); for (const k of [-1, 1]) for (const [u, v] of [[0.27, 0.20], [0.36, 0.48], [0.22, 0.80]]) add(k * u, v, 0.11); I.push(o, o + 1, o + 3, o + 3, o + 1, o + 4, o + 4, o + 1, o + 5, o + 5, o + 1, o + 2, o, o + 6, o + 1, o + 6, o + 7, o + 1, o + 7, o + 8, o + 1, o + 8, o + 2, o + 1); };
  leaf(0, 0.50, 0, 0.50); for (const k of [-1, 1]) { leaf(k * 0.03, 0.42, k * 0.95, 0.42); leaf(k * 0.02, 0.16, k * 1.15, 0.34); } B.push(...P); return [P, B, C, I];
};
const flower = () => {
  const P = [], B = [], C = [], I = [], nv = 4, nu = 3;
  [[3, 0.10, 0.02, 0.46, 0.50, -0.5], [4, 0.34, 0.05, 0.60, 0.66, -0.25], [5, 0.72, 0.08, 0.74, 0.84, 0.15], [6, 1.14, 0.10, 0.80, 1.00, 0.55]].forEach(([n, tilt, r0, wide, long, curl], ring) => { for (let j = 0; j < n; j++) { const a0 = (j + ring * 0.37) / n * TAU + ring, o = P.length / 3;
    const lay = (to, tl, cu) => { let r = r0, h = 0; for (let i = 0; i <= nv; i++) { const v = i / nv, a = tl + cu * v * v; if (i) { r += Math.sin(a) * long / nv; h += Math.cos(a) * long / nv; } const w = wide * Math.sqrt(Math.max(0, 1 - (1.25 * v - 0.55) ** 4 * 1.7)) * smooth(-0.35, 0.45, v); for (let k = 0; k <= nu; k++) { const u = k / nu * 2 - 1, az = a0 + u * w / (r + 0.42), d = r * (1 - 0.10 * u * u) + 0.02 * ring; to.push(Math.cos(az) * d, Math.sin(az) * d, h + 0.13 * u * u * wide - 0.16 * ring); } } };
    lay(P, tilt, curl); lay(B, tilt * 0.16, -0.32); for (let i = 0; i <= nv; i++) for (let k = 0; k <= nu; k++) { C.push(i / nv, k / nu * 2 - 1, ring / 3, 1); if (i < nv && k < nu) { const q = o + i * (nu + 1) + k; I.push(q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1); } } } });
  return [P, B, C, I];
};
const growing = own => {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.62, side: THREE.DoubleSide });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aC, aG; attribute vec3 aBud; varying vec4 vC, vG; varying float vOpen; uniform float uBloom, uTime;')
      .replace('#include <begin_vertex>', `float t = uBloom * 1.3 - aG.x, k = smoothstep(0., .14, t), o = aC.w > .5 ? smoothstep(.09, .30, t) : 1.; k *= 1. + .22 * sin(3.1416 * min(t / .24, 1.)); vC = aC; vG = aG; vOpen = o; vec3 transformed = mix(aBud, position, o) * k; transformed.x += .035 * sin(uTime * 1.9 + aG.y * 40.) * transformed.y; transformed.z += .030 * sin(uTime * 1.5 + aG.y * 70.);`); // aG: when it comes, a number of its own, how deep in the leaves it is, and its colour
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec4 vC, vG; varying float vOpen; uniform vec4 uNear;\n${DAY}`)
      .replace('#include <color_fragment>', `vec3 c; if (vC.w > .5) { vec3 a = mix(vec3(.60,.050,.060), vec3(.56,.27,.14), smoothstep(.66, .90, vG.w)), b = mix(vec3(.78,.21,.19), vec3(.60,.43,.28), smoothstep(.66, .90, vG.w)); c = mix(a, b, smoothstep(.15, 1., vC.x) * (.35 + .65 * vC.z)) * mix(.42, 1., smoothstep(0., .75, vC.x + .35 * vC.z)) * (.86 + .28 * vG.y); }
        else { float rib = min(abs(vC.y), abs(fract(vC.x * 5. - abs(vC.y) * 2.2) - .5) * .16 + .02); c = mix(vec3(.040,.115,.022), vec3(.125,.230,.042), vG.y * .75 + .25 * vC.x); c = mix(c * 1.35, c, smoothstep(.0, .035, rib)); c = mix(vec3(.145,.085,.030), c, smoothstep(.0, .5, vOpen * vG.w * 3.)); }
        diffuseColor.rgb = c * vG.z * 1.18;`)
      .replace('#include <opaque_fragment>', `{ vec3 nn = inverseTransformDirection(normal, viewMatrix), q = uNear.xyz - vSun; outgoingLight += diffuseColor.rgb * (.40 * dayOut(vSun, nn) + .22 * dayOut(vSun, -nn) + vec3(1.,.50,.19) * uNear.w * .34 / (.6 + dot(q, q) * .9)); }
        #if NUM_DIR_LIGHTS > 0
        outgoingLight += diffuseColor.rgb * mix(vec3(.9,1.15,.35), vec3(1.,.75,.6), vC.w) * mix(directionalLights[0].color, SUNLIGHT, gB) * max(dot(-normal, directionalLights[0].direction), 0.) * .15; // the sun comes through them
        #endif
        #include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'growing'; return m;
};

// g: the door's own space. hinge: the space of the leaf, which turns round its left edge. Returns what has to be told every frame
export const makeArch = (g, hinge, glow, leafGlow) => {
  const rnd = seeded(29), still = heap(), leaf = heap(), own = { uDay: { value: 0 }, uLeak: { value: 0 }, uHole: { value: V() } }, bloom = { uBloom: { value: 0 }, uDay: own.uDay, uNear: { value: new THREE.Vector4(0, -99, 0, 0) } }, plain = (a, b, c, o) => o.set(a, b, c);

  // ---------- stones ----------
  const block = (t0, t1, w, key = 0) => stone(still, rnd, on, [t0 + 0.007, t1 - 0.007], [-0.012, w + 0.04 * rnd()], [BACK - 0.05 * key - 0.02 * rnd(), FRONT + 0.07 * key + 0.022 * rnd()], some(rnd, GREY));
  for (const [side, at] of [[0, [-0.34, 0.40, 0.80, 1.26, 1.62, 2.02, S]], [1, [-0.34, 0.34, 0.80, 1.14, 1.58, 1.94, S]]]) for (let i = 0; i < 6; i++) { const w = (i + side) % 2 ? 0.42 : 0.60; if (side) block(ALL - at[i + 1], ALL - at[i], w); else block(at[i], at[i + 1], w); }
  for (let i = 0; i < 11; i++) block(S + TOP * i / 11, S + TOP * (i + 1) / 11, i === 5 ? 0.62 : i % 2 ? 0.52 : 0.44, i === 5 ? 1 : 0);
  { // the mortar in between, which keeps the light out
    const pos = [], idx = [], n = 60, o = V(), ring = [[0.02, BACK + 0.04], [0.02, FRONT - 0.045], [0.40, FRONT - 0.045], [0.40, BACK + 0.04]]; for (let i = 0; i <= n; i++) for (let k = 0; k < 4; k++) { on(lerp(-0.3, ALL + 0.3, i / n), ...ring[k], o); pos.push(o.x, o.y, o.z); if (i < n) { const a = i * 4 + k, b = i * 4 + (k + 1) % 4; idx.push(a, b, a + 4, b, b + 4, a + 4); } }
    const m = new THREE.BufferGeometry(); m.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); m.setIndex(idx); still.add(outside(m), STONE, [0.16, 0.145, 0.125], 0.3); }
  stone(still, rnd, plain, [-1.02, 0.30], [-0.34, 0.012], [-0.66, 0.40], GREY[1]); stone(still, rnd, plain, [0.31, 1.03], [-0.34, 0.010], [-0.66, 0.40], GREY[0]); for (const s of [-1, 1]) stone(still, rnd, plain, s < 0 ? [-1.72, -1.03] : [1.04, 1.70], [-0.36, 0.006], [-0.60, 0.42], GREY[s < 0 ? 2 : 4]);
  const round = (a, r, y, o) => o.set(Math.cos(a) * r, y, 0.40 + Math.sin(a) * r); for (const [r0, r1, n] of [[0.05, 0.70, 3], [0.72, 1.32, 5]]) for (let i = 0; i < n; i++) stone(still, rnd, (a, r, y, o) => round(a / 1.1, r, y, o), [Math.PI * 1.1 * i / n + 0.012, Math.PI * 1.1 * (i + 1) / n - 0.012], [r0, r1], [-0.34, -0.035 - 0.012 * rnd()], some(rnd, GREY), { r: 0.035 });
  for (const [x, z, a, w, h, d] of [[-2.02, 0.42, 0.5, 0.25, 0.17, 0.19], [-2.28, 0.02, 1.4, 0.17, 0.12, 0.14], [1.98, -0.62, -0.4, 0.23, 0.16, 0.18], [-1.86, -0.72, 2.2, 0.19, 0.15, 0.15]]) { const c = Math.cos(a), s = Math.sin(a), lean = 0.25 * (rnd() - 0.5); stone(still, rnd, (p, q, r, o) => o.set(x + p * c + r * s, -0.16 + h * 0.6 + q + p * lean, z - p * s + r * c), [-w, w], [-h, h], [-d, d], some(rnd, GREY), { joints: 0, r: 0.10, rough: 0.05 }); } // a few have come down

  // ---------- planks ----------
  const TEAL = [0.030, 0.120, 0.142], ZF = -0.040, ZB = -0.112, over = x => S + Math.sqrt(Math.max(0, 0.941 ** 2 - (x - R) ** 2)), sides = (dark = 0.12) => (i, n) => Math.abs(n.getZ(i)) > 0.95 ? 1 : dark, tint = k => TEAL.map(v => v * k);
  const cut = (shape, depth, z, bevel = 0.012, seg = 2) => new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: seg, curveSegments: 10, steps: 1 }).translate(0, 0, z + bevel);
  { let x = 0.009; for (const w of [0.262, 0.274, 0.258, 0.286, 0.268, 0.276, 0.258]) { const a = x, b = x += w, s = new THREE.Shape(); s.moveTo(a, 0.036); s.lineTo(b, 0.036); for (let k = 0; k <= 6; k++) { const q = lerp(b, a, k / 6); s.lineTo(q, over(q)); } s.closePath(); leaf.add(cut(s, ZF - ZB, ZB + 0.004 * (rnd() - 0.5)), PAINT, tint(0.86 + 0.3 * rnd()), sides()); } }
  const board = (w, h, d, z) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath(); return cut(s, d, z, 0.010); }, LOW = 0.52, HIGH = 1.93;
  leaf.add(board(1.86, 0.15, 0.034, ZB - 0.034).rotateZ(Math.atan2(HIGH - LOW - 0.14, 1.42)).translate(R, (LOW + HIGH) / 2, 0), PAINT, tint(0.95), sides(0.3)); for (const y of [LOW, HIGH]) leaf.add(board(1.72, 0.19, 0.046, ZB - 0.046).translate(R, y, 0), PAINT, tint(1.08), sides(0.3)); // its back: two boards across, and one from corner to corner

  // ---------- iron ----------
  const DARK = [0.030, 0.031, 0.035], RED = [0.40, 0.29, 0.13], nail = (x, y, z, back, r = 0.021) => leaf.add(new THREE.SphereGeometry(r, 8, 4, 0, TAU, 0, Math.PI / 2).scale(1, 0.7, 1).rotateX(back ? -Math.PI / 2 : Math.PI / 2).translate(x, y, z), IRON, DARK);
  for (const y of [LOW, HIGH]) {
    const s = new THREE.Shape(); s.moveTo(-0.01, -0.056); s.lineTo(0.30, -0.050); s.bezierCurveTo(0.70, -0.042, 1.0, -0.034, 1.20, -0.026); s.bezierCurveTo(1.27, -0.095, 1.40, -0.070, 1.58, 0); s.bezierCurveTo(1.40, 0.070, 1.27, 0.095, 1.20, 0.026); s.bezierCurveTo(1.0, 0.034, 0.70, 0.042, 0.30, 0.050); s.lineTo(-0.01, 0.056); s.closePath(); leaf.add(cut(s, 0.022, ZF - 0.004, 0.006, 1).translate(0, y, 0), IRON, DARK, sides(0.6));
    for (const k of [-1, 1]) leaf.add(new THREE.TorusGeometry(0.105, 0.017, 6, 20, 4.1).scale(1, 1, 0.7).rotateZ(k > 0 ? -1.75 : -2.35).translate(0.42, y + k * 0.142, ZF + 0.008), IRON, DARK);
    for (const x of [0.10, 0.27, 0.62, 0.90, 1.14, 1.36]) nail(x, y, ZF + 0.016, false); for (const x of [0.16, 0.42, 0.68, 0.96, 1.23, 1.50, 1.73]) for (const k of [-0.045, 0.045]) nail(x, y + k, ZB - 0.045, true, 0.016);
    leaf.add(new THREE.CylinderGeometry(0.030, 0.030, 0.17, 10).translate(0, y, -0.012), IRON, DARK); }
  own.uHole.value.set(R, S + 0.02, 0.180); { const r = [[0.160, -0.030], [0.170, -0.016], [0.206, -0.014], [0.222, -0.030], [0.222, -0.124], [0.206, -0.138], [0.170, -0.136], [0.160, -0.122], [0.160, -0.030]].map(([a, z]) => new THREE.Vector2(a, z)); leaf.add(outside(new THREE.LatheGeometry(r, 36).rotateX(Math.PI / 2).translate(R, S + 0.02, 0)), IRON, DARK); for (const a of [0, Math.PI / 2]) leaf.add(new THREE.BoxGeometry(0.34, 0.020, 0.024).rotateZ(a).translate(R, S + 0.02, -0.076), IRON, DARK); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * TAU; nail(R + Math.cos(a) * 0.191, S + 0.02 + Math.sin(a) * 0.191, -0.016, false, 0.013); } }
  for (const [z, k] of [[ZF, 1], [ZB, -1]]) { const x = 1.665, y = 1.27; leaf.add(new THREE.CylinderGeometry(0.074, 0.082, 0.020, 18).rotateX(Math.PI / 2 * k).translate(x, y, z + 0.009 * k), IRON, DARK); leaf.add(new THREE.SphereGeometry(0.030, 12, 8).translate(x, y + 0.008, z + 0.030 * k), BRASS, RED); leaf.add(new THREE.TorusGeometry(0.088, 0.0135, 8, 28).translate(0, -0.084, 0).rotateX(-0.10 * k).translate(x, y, z + 0.036 * k), BRASS, RED); leaf.add(board(0.075, 0.125, 0.014, z + (k > 0 ? -0.004 : -0.010)).translate(x, 1.035, 0), IRON, DARK, sides(0.6)); }

  // ---------- the rose ----------
  const leaves = [], roses = [], foot = V(), out = V(), up = V(), M = new THREE.Matrix4(), X = V(), Y = V(), Z = V();
  // face: 1 on the front, -1 on the back. far: how many metres along the inner edge it has climbed
  const climb = (seed, left, face, far, many, thick) => {
    const r = seeded(seed), n = Math.round(far * 15), nodes = [], place = i => { const s = i / n, y = s * far, t = left ? ALL - y : y, q = 0.33 + 0.17 * Math.sin(y * 2.5 + seed) + 0.07 * Math.sin(y * 6.3 + seed * 2), p = on(t, q, face > 0 ? FRONT + 0.045 : BACK - 0.045), b = smooth(0.55, 0, y); out.copy(on(t, q + 0.1, p.z)).sub(p).normalize(); foot.set((left ? -1 : 1) * (1.62 + 0.12 * Math.sin(seed)), -0.25, p.z + face * 0.14); p.lerp(foot, b * b); return p; };
    for (let i = 0; i <= n; i++) nodes.push({ p: place(i), r: lerp(thick, 0.011, i / n) }); still.add(tube(nodes, 7), BARK, [0.135, 0.090, 0.055], 0.8);
    const put = (p, dir, normal, size, when, deep, isRose) => { Z.copy(normal).normalize(); Y.copy(dir).addScaledVector(Z, -dir.dot(Z)).normalize(); X.crossVectors(Y, Z); M.makeBasis(X.multiplyScalar(size), Y.multiplyScalar(size), Z.multiplyScalar(size)).setPosition(p); (isRose ? roses : leaves).push({ m: M.clone(), g: [when, r(), deep, r()] }); };
    const any = k => V(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(k), dress = (p, along, o, when, k) => { for (let j = 0; j < k; j++) { const nrm = V(0, 0, face).addScaledVector(o, 0.5 * r()).add(V(0, 0.35, 0)).add(any(1.3)), dir = o.clone().multiplyScalar(0.7).addScaledVector(along, r() - 0.3).add(any(1.6)).add(V(0, -0.25, 0)), lift = 0.02 + 0.09 * r(); put(p.clone().add(V(0, 0, face * lift)).add(any(0.07)), dir, nrm, 0.17 + 0.09 * r(), when + 0.05 * r(), 0.58 + 0.42 * smooth(0.02, 0.09, lift), false); } };
    for (let i = 3; i <= n; i++) { const s = i / n, { p } = nodes[i]; place(i); const o = out.clone(), along = p.clone().sub(nodes[i - 1].p).normalize(), when = 0.02 + 0.72 * s; dress(p, along, o, when, r() < many ? 2 : 1); if (i < 6 || r() > 0.42 * many + 0.1) continue;
      const d = o.clone().multiplyScalar(0.25 + r()).addScaledVector(along, 0.9 * (r() - 0.25)).add(V(0, 0.25, face * (0.25 + 0.5 * r()))).add(any(0.8)).normalize(), long = 0.15 + 0.24 * r(), tw = [{ p: p.clone(), r: 0.011 }], m = 5; for (let j = 1; j <= m; j++) { d.y -= 0.10; d.normalize(); tw.push({ p: tw[j - 1].p.clone().addScaledVector(d, long / m), r: lerp(0.011, 0.0065, j / m) }); dress(tw[j].p, d, o, when + 0.10 + 0.02 * j, j > 1 ? 1 : 0); } still.add(tube(tw, 5), BARK, [0.120, 0.085, 0.050], 0.9);
      const end = tw[m].p; if (r() < 0.62) { const axis = V(0, 0.12, face * 0.9).addScaledVector(o, 0.55 * r()).addScaledVector(d, 0.6).add(any(0.7)); put(end, up.set(0.3, 1, 0.1), axis, 0.082 + 0.052 * r(), when + 0.20 + 0.12 * r(), 1, true); if (r() < 0.6) still.add(new THREE.SphereGeometry(0.021 + 0.008 * r(), 8, 6).scale(1, 1.25, 1).translate(end.x, end.y, end.z), HIP, [0.42, 0.022, 0.012]); } } // in winter there are only the hips on it, where the flowers will be
  };
  climb(3, false, 1, S + TOP * 0.62, 0.85, 0.040); climb(8, true, 1, S + TOP * 0.56, 0.9, 0.044); climb(12, false, 1, S * 0.80, 0.5, 0.026); climb(21, true, 1, S + TOP * 0.22, 0.75, 0.032); climb(33, false, -1, S + TOP * 0.44, 0.8, 0.036); climb(47, true, -1, S + TOP * 0.50, 0.8, 0.036);

  const old = worn(0xffffff, { glow, drift: 0.32, snow: 0.95, more: skin({ ...own, uHole: { value: V() } }) }), painted = worn(0xffffff, { glow: leafGlow, drift: 0.10, snow: 0.55, more: skin(own) }), body = solid(g, still.done(), old), door = solid(hinge, leaf.done(), painted);
  const live = growing(bloom), grown = ([P, B, C, I], list) => { const q = new THREE.InstancedBufferGeometry(); for (const [k, a, n] of [['position', P, 3], ['aBud', B, 3], ['aC', C, 4]]) q.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); q.setIndex(I); q.computeVertexNormals(); q.setAttribute('aG', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(e => e.g)), 4)); const m = new THREE.InstancedMesh(q, live, list.length); list.forEach((e, i) => m.setMatrixAt(i, e.m)); m.receiveShadow = true; m.visible = false; g.add(m); return m; }; for (let i = leaves.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [leaves[i], leaves[j]] = [leaves[j], leaves[i]]; } const foliage = grown(sprig(), leaves), blossom = grown(flower(), roses);

  // ---------- the snow on top of it ----------
  { const n = 54, m = 10, pos = [], idx = [], o = V(); for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { const s = i / n, a = lerp(0.10, 0.90, s), v = k / m * 2 - 1, end = Math.sin(Math.PI * s) ** 0.45, lumpy = 0.75 + 0.45 * noise(s * 9, v * 1.3, 2) + 0.25 * noise(s * 23, v * 3, 5), th = (0.06 + 0.13 * Math.sin(Math.PI * a) ** 1.4) * lumpy * end, key = Math.exp(-(((a - 0.5) / 0.075) ** 2)), full = smooth(0, 0.16, Math.min(s, 1 - s)); on(S + TOP * a, lerp(0.30, 0.41, full) + 0.19 * key + 0.04 * noise(s * 17, v * 2, 3) + (0.10 + th) * (1 - Math.abs(v) ** 4) ** 0.5 * end - 0.05 * Math.abs(v) ** 8, lerp(BACK - 0.08 - 0.05 * key, FRONT + 0.085 + 0.06 * key, 0.5 + 0.5 * v * lerp(0.45, 1, full)) + 0.035 * noise(s * 14, v, 9), o); pos.push(o.x, o.y, o.z); if (i < n && k < m) { const q = i * (m + 1) + k; idx.push(q, q + 1, q + m + 1, q + 1, q + m + 2, q + m + 1); } }
    const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); c.setIndex(idx); c.computeVertexNormals(); if (c.attributes.normal.getY(Math.floor((n + 1) * (m + 1) / 2)) < 0) { for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]]; c.setIndex(idx); c.computeVertexNormals(); } solid(g, c, white); }

  // ---------- what can be seen of the other side while it is shut ----------
  // Through the little window, the keyhole and the crack at the bottom: a meadow under a bright sky, out of focus. One picture for each side of the door, and neither can be seen from the other.
  const spy = (() => { const q = [], face = (list, z, k) => { for (const t of list) for (const [x, y] of k > 0 ? t : [t[0], t[2], t[1]]) q.push(x, y, z); }, disc = (x, y, r, n) => Array.from({ length: n }, (_, i) => [[x, y], [x + r * Math.cos(i / n * TAU), y + r * Math.sin(i / n * TAU)], [x + r * Math.cos((i + 1) / n * TAU), y + r * Math.sin((i + 1) / n * TAU)]]), rect = (x0, y0, x1, y1) => [[[x0, y0], [x1, y0], [x1, y1]], [[x0, y0], [x1, y1], [x0, y1]]], hole = [...disc(0.715, 1.045, 0.0135, 10), ...rect(0.708, 1.005, 0.722, 1.040)];
    face([...disc(0, S + 0.02, 0.19, 24), ...rect(-0.94, 0.004, 0.94, 0.05)], -0.02, 1); face(hole, 0.075, 1); face([...disc(0, S + 0.02, 0.19, 24), ...rect(-0.94, 0.004, 0.94, 0.05)], 0.07, -1); face(hole, -0.045, -1);
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); const m = new THREE.Mesh(b, new THREE.ShaderMaterial({ uniforms: { uLeak: own.uLeak }, vertexShader: 'varying vec3 vWorld; varying float vAt; void main(){ vAt = position.y; vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }', fragmentShader: `varying vec3 vWorld; varying float vAt; uniform float uLeak;
      void main(){ vec3 d = normalize(vWorld - cameraPosition); float a = atan(d.x, d.z), h = d.y * .55 - .03 + .17 * clamp((vAt - ${(S + 0.02).toFixed(2)}) / .19, -1., 1.) + .014 * sin(a * 7.) + .009 * sin(a * 19. + 1.); vec3 c = mix(vec3(.36,.52,.07), vec3(.15,.27,.06), smoothstep(-.16, .0, h)); c = mix(c, vec3(1.02,.80,.40), smoothstep(-.015, .035, h)); c = mix(c, vec3(.62,.72,.80), smoothstep(.05, .30, h)); gl_FragColor = vec4(c * uLeak * .95, 1.); }` })); m.frustumCulled = false; g.add(m); return m; })();
  // d: how far away the camera is
  const seen = d => { foliage.count = Math.round(leaves.length * lerp(1, 0.4, smooth(22, 70, d))); };
  return { own, bloom, body, door, foliage, blossom, spy, seen };
};
