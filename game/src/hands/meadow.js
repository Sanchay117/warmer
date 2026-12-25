// What grows in summer: grass and flowers round the camera, wherever that is. One square of tufts, repeated over the whole valley, and a small one with much finer grass for what is right in front of you.
import * as THREE from 'three';
import { V, lump, clamp, lerp, smooth, noise } from './stuff.js';
import { U, NOISE } from '../glsl.js';
import { SUM, GATE, SUMMER, only } from './summer.js';
import { SPOT, GROUND } from './ground.js';
import { SKY, seeded } from './sky.js';
import { toTown, HOUSES, CHAPEL, hollow, ODD } from './plan.js';
import { star, POOL } from './flake.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const WIDE = 46, CLOSE = 10, E = 156, N = E * 2 + 1, BLADES = 7;
// Where grass can't grow, as circles: x, z, how far. The ship's hull is a row of them.
const [SX, SZ] = SPOT.ship, BARE = [[...SPOT.whale, 22.5], [...SPOT.light, 6.4], [...SPOT.carousel, 6.6], [...SPOT.water, 6.6], [...SPOT.phone, 1.1], ...[-14, -10, -6, -2, 2, 6, 10, 14].map(q => [SX - q * 0.56, SZ - q * 0.83, 4.4])];
const [PX, PZ] = POOL(ODD.flake); export const grows = (x, z) => { let k = Math.abs(x - PX) < 7 && Math.abs(z - PZ) < 7 ? smooth(0, 0.8, star(x - PX, z - PZ)) : 1; for (const [a, b, r] of BARE) k = Math.min(k, smooth(r, r + 1.6, Math.hypot(x - a, z - b))); if (hollow(x, z) > 0) { const [u, v] = toTown(x, z), street = Math.min(Math.max(Math.abs(v) - 1.7, (Math.abs(u) - 14.5) * -1 < 0 ? 1 : -1), 9); if (Math.abs(u) < 14.5) k = Math.min(k, smooth(0, 0.8, street)); if (Math.abs(u - 0.6) < 1.5 && v > -8.4 && v < 12) k = 0; for (const h of [...HOUSES, CHAPEL]) { const a = Math.abs(u - h.u), b = Math.abs(v - h.v), [p, q] = h.turn ? [b, a] : [a, b]; if (p < h.w / 2 + 0.25 && q < h.d / 2 + 0.25) k = 0; } } return k; };

const PLACE = /* glsl */`
uniform sampler2D tLand; uniform vec3 uAt, uFoot, uPatch; uniform float uH; uniform vec4 uCup; // uPatch: how wide the square is, how much of that its edge takes, how tall the grass is in it
vec4 onLand(vec2 w){ return texture2D(tLand, (w + ${E}.5) / ${N}.); } // how high, how much grows, which way the ground leans
vec2 spot(vec2 a){ vec2 p = a * uPatch.x; return p + floor((uAt.xz - p) / uPatch.x + .5) * uPatch.x; }
float wave(vec2 w){ return smoothstep(.46, .74, N1(vec3(w.x * .055 - uTime * .16, uTime * .03, w.y * .055 - uTime * .10))); }
vec2 lean(vec2 w, float k){ return vec2(-.85, -.52) * (.10 + .55 * wave(w)) + vec2(sin(uTime * 2.1 + w.x * .9 + k * 6.), cos(uTime * 1.7 + w.y * .8 + k * 9.)) * .07; }
vec3 his(vec3 p){ vec3 q = uCup.xyz - p; float r2 = dot(q, q); return vec3(1.,.72,.24) * uCup.w * (.40 + .60 * max(q.y, 0.) / sqrt(r2)) / (.9 + r2 * .062); } // the light in his hands, as the ground has it (ground.js), only less red: on leaves that would be brown
float seen(vec3 w){ return max(thawed(w, beyond(w)), thawed(w + vec3(0., .45, 0.), beyond(w + vec3(0., .45, 0.)))); }`;

export const makeMeadow = (scene, land) => {
  const data = new Float32Array(N * N * 4), half = new Uint16Array(N * N * 4), at = { value: V() }; for (let k = 0; k < N; k++) for (let i = 0; i < N; i++) { const x = i - E, z = k - E, o = (k * N + i) * 4, y = land.summerH(x, z), dx = land.summerH(x + 1, z) - land.summerH(x - 1, z), dz = land.summerH(x, z + 1) - land.summerH(x, z - 1), n = 1 / Math.hypot(dx / 2, 1, dz / 2); data.set([y, grows(x, z) * smooth(0.72, 0.84, n), -dx / 2 * n, -dz / 2 * n], o); }
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(data[i]); const tex = new THREE.DataTexture(half, N, N, THREE.RGBAFormat, THREE.HalfFloatType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
  const own = { tLand: { value: tex }, uAt: at, uFoot: GROUND.uFoot, uH: { value: 720 }, uTime: U.uTime, tN: U.tN, uCup: { value: SKY.uLamp.value[0] }, uPatch: { value: V(WIDE, 9, 1) } }, rnd = seeded(77);

  // ---------- grass ----------
  // side: how many tufts in a row. rows: how wide a blade is, and where along it, from the root up to the point
  const tufts = (side, rows, own) => {
    const MOST = side * side, geo = new THREE.InstancedBufferGeometry(), pos = [], idx = []; // position: across the blade, along it, which blade
    for (let b = 0; b < BLADES; b++) { const o = pos.length / 3, n = rows.length; rows.forEach(([q, t], i) => { pos.push(-q, t, b, q, t, b); if (i < n - 1) idx.push(o + i * 2, o + i * 2 + 1, o + i * 2 + 2, o + i * 2 + 1, o + i * 2 + 3, o + i * 2 + 2); }); pos.push(0, 1, b); idx.push(o + n * 2 - 2, o + n * 2 - 1, o + n * 2); }
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => i % 3 === 1 ? 1 : 0), 3)); geo.setIndex(idx);
    const cell = new Float32Array(MOST * 4), order = Array.from({ length: MOST }, (_, i) => i); for (let i = MOST - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; } // in no order, so that drawing fewer of them leaves no holes
    order.forEach((c, i) => cell.set([(c % side + rnd()) / side, (Math.floor(c / side) + rnd()) / side, rnd(), rnd()], i * 4)); geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 4));
    const mat = only(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), 'summer');
    mat.onBeforeCompile = s => {
      Object.assign(s.uniforms, own, SUM);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 aCell; uniform float uTime; varying vec3 vC, vUp, vHis; varying float vT;\n${NOISE}${GATE}${SUMMER}${PLACE}`)
        .replace('#include <begin_vertex>', `vec3 transformed;
          { vec2 w = spot(aCell.xy), off = abs(w - uAt.xz); vec4 l = onLand(w); float b = position.z, t = position.y, r1 = fract(aCell.z * 7.13 + b * .618), r2 = fract(aCell.w * 5.31 + b * .754), r3 = fract(aCell.z * 3.7 + b * .377), edge = smoothstep(uPatch.x * .5, uPatch.x * .5 - uPatch.y, max(off.x, off.y)), k = l.y * edge * smoothstep(.0, .5, l.y - .3 * aCell.w + .2) * smoothstep(.5, .95, seen(vec3(w.x, l.x, w.y)));
          float far = distance(vec3(w.x, l.x, w.y), cameraPosition), a = 6.2832 * r1, tall = (.17 + .27 * r2) * (.75 + .5 * N1(vec3(w * .14, 3.))) * uPatch.z * k, wide = (.0045 + .0045 * r3) * (1. + far * .28) * (.3 + .7 * smoothstep(0., .6, k)); vec2 dir = vec2(cos(a), sin(a)), out1 = vec2(cos(a * 3. + aCell.w * 6.), sin(a * 3. + aCell.w * 6.)), foot = w - uFoot.xz;
          vec2 le = lean(w, r3) + out1 * (.15 + .5 * r3) + normalize(foot + 1e-4) * 1.5 * exp(-dot(foot, foot) * 3.4); vec3 root = vec3(w.x, l.x - .02, w.y) + vec3(out1.x, 0., out1.y) * .20 * sqrt(r2);
          transformed = root + vec3(dir.x, 0., dir.y) * position.x * wide * (1. - .3 * t) + vec3(le.x, 0., le.y) * t * t * tall; transformed.y += t * tall * (1. - .25 * dot(le, le) * t);
          float fl; vC = meadow(root, 1., fl) * mix(vec3(.42,.46,.40), mix(vec3(1.30,1.22,.95), vec3(1.62,1.42,.72), r2 * r2), t); vUp = normalize(vec3(l.z, .9, l.w) + vec3(dir.y, 0., -dir.x) * .35 * (r1 > .5 ? 1. : -1.)); vT = t; vHis = his(transformed); if (k < .04) transformed = vec3(0., -99., 0.); }`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vC, vUp, vHis; varying float vT;').replace('#include <color_fragment>', 'diffuseColor.rgb = vC;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(vUp, 0.)).xyz);')
        .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vT * vT * pow(max(dot(normalize(vSun - cameraPosition), uSunny), 0.), 3.) * vec3(.78, .68, .28) * gB + diffuseColor.rgb * vHis * (1. - .8 * gB);\n#include <opaque_fragment>'); // the light comes through the blades
    };
    mat.customProgramCacheKey = () => 'meadow'; const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.visible = false; scene.add(m); return { m, draw(on, much) { m.visible = on; geo.instanceCount = Math.round(MOST * much); } };
  };
  const by = { value: V() }, grass = tufts(104, [[1, 0], [0.8, 0.5]], own), fine = tufts(46, [[1, 0], [0.94, 0.33], [0.72, 0.68]], { ...own, uAt: by, uPatch: { value: V(CLOSE, 2.4, 0.86) } });

  // ---------- flowers ----------
  const many = 3400, fg = new THREE.BufferGeometry(), seed = new Float32Array(many * 4).map(() => rnd()); fg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(many * 3), 3)); fg.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  const flowers = new THREE.Points(fg, new THREE.ShaderMaterial({ uniforms: { ...own, ...SUM, uDay: { value: 0 } }, vertexShader: `attribute vec4 aSeed; uniform float uTime; varying vec3 vC, vWorld, vHis; varying float vA;\n${NOISE}${GATE}${PLACE}
    void main(){ vec2 w = spot(aSeed.xy), off = abs(w - uAt.xz); vec4 l = onLand(w); float bed = smoothstep(.40, .58, N1(vec3(w * .085, 9.))), k = step(aSeed.z, .10 + .9 * bed) * step(.5, l.y) * smoothstep(${WIDE / 2}., ${WIDE / 2 - 8}., max(off.x, off.y)), tall = .18 + .22 * aSeed.w; k *= smoothstep(.7, 1., seen(vec3(w.x, l.x + .2, w.y))) * smoothstep(1.1, 2.4, distance(vec3(w.x, l.x + tall, w.y), cameraPosition)); vec2 le = lean(w, aSeed.w) * tall, foot = w - uFoot.xz; le += normalize(foot + 1e-4) * .5 * exp(-dot(foot, foot) * 3.4);
      vec3 p = vec3(w.x + le.x, l.x + tall * k * (1. - .8 * exp(-dot(foot, foot) * 5.)), w.y + le.y); vWorld = p; vHis = his(p); vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float h = fract(aSeed.w * 13.7 + floor(N1(vec3(w * .06, 4.)) * 9.) * .31); vA = aSeed.w * 40.; vC = h < .5 ? vec3(1.,.97,.93) : h < .72 ? vec3(1.,.74,.10) : h < .88 ? vec3(.95,.17,.10) : vec3(.42,.46,1.);
      gl_PointSize = (.085 + .05 * aSeed.z) * k * uH * projectionMatrix[1][1] * .5 / max(-v.z, .2); if (k < .05) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec3 vC, vWorld, vHis; varying float vA; uniform float uDay;\n${GATE} void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), a = atan(q.y, q.x) + vA, p = .58 + .38 * abs(cos(a * 2.5)), b = beyond(vWorld); if (r > p || thawed(vWorld, b) < .5) discard; vec3 c = mix(vec3(.80,.50,.04) * 1.1, vC * (.70 + .42 * r), smoothstep(.20, .28, r)); gl_FragColor = vec4(c * mix(vec3(.05,.075,.13) + uDay * vec3(1.05,.95,.80) + vHis * .8, vec3(1.0,.92,.80), b), 1.); }` })); flowers.frustumCulled = false; flowers.visible = false; scene.add(flowers);

  return { grass: grass.m, fine: fine.m, flowers, own,
    // on: whether any summer is in the picture. where: the middle of what should be covered. much: 0 to 1, how much of it this machine can take. day: how much daylight there is on this side. eye, ahead: where the camera is, and which way it looks
    update(on, where, much, day, high, eye, ahead) { grass.draw(on, much); fine.draw(on, much); flowers.visible = on; if (!on) return; at.value.copy(where); by.value.copy(eye).addScaledVector(ahead, CLOSE * 0.42); own.uH.value = high; flowers.material.uniforms.uDay.value = day; } };
};

// ---------- woods ----------
// The noise the shaders use, read here: the trees have to stand exactly where the ground is painted dark (ground.js)
const n1 = (x, y, z) => { const d = U.tN.value.image.data, at = (i, j, k) => d[((i & 63) + 64 * ((j & 63) + 64 * (k & 63))) * 4] / 255, [a, b, c] = [x, y, z].map(q => q * 8 - 0.5), [i, j, k] = [a, b, c].map(Math.floor), [u, v, w] = [a - i, b - j, c - k]; let s = 0; for (let q = 0; q < 8; q++) s += at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2)) * (q & 1 ? u : 1 - u) * (q >> 1 & 1 ? v : 1 - v) * (q >> 2 ? w : 1 - w); return s; };
export const makeWoods = (scene, land) => {
  const rnd = seeded(91), firs = [], round = []; for (let gx = -470; gx <= 470; gx += 7.6) for (let gz = -470; gz <= 470; gz += 7.6) {
    const x = gx + (rnd() - 0.5) * 7, z = gz + (rnd() - 0.5) * 7, r = Math.hypot(x, z), a = rnd(), b = rnd(); if (r < 133 || r > 465) continue; const y = land.H(x, z), high = y + (n1(x * 0.09, y * 0.09, z * 0.09) - 0.47) * 34;
    const k = smooth(0.47, 0.55, n1(x * 0.0145, z * 0.0145, 4) * 0.62 + n1(x * 0.05, z * 0.05, 6) * 0.38 + 0.10 * smooth(8, 30, y)) * smooth(3, 13, y) * smooth(74, 48, high); if (k < 0.35 + 0.5 * a) continue; (y + 12 * (b - 0.5) > 17 ? firs : round).push([x, y, z, 0.75 + 0.6 * rnd(), rnd()]);
  }
  const cone = (r, h, y) => { const g = new THREE.ConeGeometry(r, h, 8, 1, true).translate(0, y + h / 2, 0), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < y + 0.1) { const s = 1 + 0.22 * Math.sin(i * 2.4 + y * 3); p.setX(i, p.getX(i) * s); p.setZ(i, p.getZ(i) * s); } return g; }, fir = lump([cone(2.0, 3.6, 0.5), cone(1.55, 3.1, 2.6), cone(1.05, 2.7, 4.6)]);
  const ball = mergeVertices((() => { const g = new THREE.IcosahedronGeometry(1, 2); g.deleteAttribute('normal'); g.deleteAttribute('uv'); return g; })()), p = ball.attributes.position; for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 1 + 0.34 * noise(x * 1.7 + 4, y * 1.7, z * 1.7) + 0.14 * noise(x * 4, y * 4 + 7, z * 4); p.setXYZ(i, x * k * 2.9, y * k * 2.5 + 2.6, z * k * 2.9); } ball.computeVertexNormals();
  const mat = (key, dark, light) => { const m = only(new THREE.MeshLambertMaterial(), 'summer'); m.onBeforeCompile = s => { Object.assign(s.uniforms, { tN: U.tN }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP; varying float vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = (instanceMatrix * vec4(position, 1.)).xyz; vUp = position.y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP; varying float vUp; ${NOISE}`).replace('#include <color_fragment>', `float a = N1(vP * 1.1), b = N1(vP * 3.7 + 5.); diffuseColor.rgb = mix(vec3(${dark}), vec3(${light}), clamp(a * .8 + (b - .4) * 1.1 + .10 * vUp - .2, 0., 1.)) * mix(.45, 1., smoothstep(.2, 3., vUp));`).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (viewMatrix * vec4(NG(vP * 1.7), 0.)).xyz * .55);'); }; m.customProgramCacheKey = () => 'woods' + key; return m; };
  const make = (g, m, list, tall) => { const o = new THREE.InstancedMesh(g, m, list.length), M = new THREE.Matrix4(), q = new THREE.Quaternion(); list.sort((a, b) => a[4] - b[4]).forEach(([x, y, z, s, t], i) => o.setMatrixAt(i, M.compose(V(x, y - 0.4, z), q.setFromAxisAngle(V(0, 1, 0), t * 50), V(s, s * (tall + 0.4 * ((t * 13.7) % 1)), s)))); o.frustumCulled = o.visible = false; scene.add(o); return o; };
  const all = [make(fir, mat('fir', '.012,.045,.022', '.070,.135,.045'), firs, 1.0), make(ball, mat('ball', '.026,.075,.014', '.15,.25,.045'), round, 0.9)], most = all.map(o => o.count); return { all, most, update(on, much) { all.forEach((o, i) => { o.visible = on; o.count = Math.round(most[i] * much); }); } };
};
