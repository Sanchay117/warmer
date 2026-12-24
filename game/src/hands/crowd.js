// A crowd of yetis somebody built out of snow, all looking up at the same empty place in the sky. Light their lantern and they hand the
// flame on, from one pair of hands to the next. Then they turn round to look at you, and then they show you where to look.
import * as THREE from 'three';
import { V, TAU, put, lump, rod, makeLantern, HANG, clamp, lerp, smooth, noise } from './stuff.js';
import { snowBody, NECK, SHOULDER, BOWL } from './shape.js';
import { loadYeti } from '../lofi.js';
import { U, NOISE } from '../glsl.js';
import { TUNE } from '../sound.js';
import { GROUND } from './ground.js';
import { seeded } from './sky.js';
import { flow, angle } from './rig.js';
import { SUM, GATE, only } from './summer.js';

export const loadCrowd = () => loadYeti('snowman');

// Coal, twigs, a scarf, a hat, a bucket. part: 0 snow, 1 coal and twigs, 2 scarf, 3 hat, 4 bucket. The last three can be left off.
const parts = snow => {
  const ball = (r, x, y, z, sx = 1, sy = 1, sz = 1) => put(new THREE.SphereGeometry(r, 9, 7).scale(sx, sy, sz), x, y, z), coal = [];
  for (const s of [-1, 1]) coal.push(ball(0.048 + s * 0.004, s * 0.112, 1.738, -0.262, 1, 1.12, 0.7), rod(V(s * 0.135, 1.9, -0.06), V(s * 0.178, 2.05, -0.08), 0.042, 0.028, 7), rod(V(s * 0.178, 2.05, -0.08), V(s * 0.162, 2.16, -0.115), 0.028, 0.004, 7));
  coal.push(ball(0.036, 0, 1.672, -0.318, 1.35, 0.9, 1)); for (let i = -2; i <= 2; i++) coal.push(ball(0.0165, i * 0.044, 1.572 + 0.007 * i * i, -0.316 + 0.0085 * i * i));
  const knit = []; { const ring = new THREE.TorusGeometry(0.245, 0.068, 7, 26).rotateX(Math.PI / 2), p = ring.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 1.15 + 0.03 * noise(p.getX(i) * 6, 1, p.getZ(i) * 6)); ring.computeVertexNormals(); knit.push(put(ring, 0, NECK + 0.01, 0));
    for (const [x0, l, out] of [[0.13, 0.52, 0.05], [0.24, 0.36, 0.02]]) { const n = 7, g = new THREE.BoxGeometry(0.135, l, 0.032, 1, n, 1), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const u = 0.5 - q.getY(i) / l; q.setZ(i, q.getZ(i) + 0.285 + out + 0.09 * Math.sin(u * 2.4)); q.setX(i, q.getX(i) + x0 + 0.03 * Math.sin(u * 4 + x0 * 9)); } g.computeVertexNormals(); knit.push(put(g, 0, NECK - l / 2 + 0.02, 0)); } }
  const hat = [put(new THREE.SphereGeometry(0.322, 18, 9, 0, TAU, 0, Math.PI * 0.42).scale(1, 0.98, 0.95), 0, 1.72, 0.012, 0.12), put(new THREE.TorusGeometry(0.287, 0.05, 7, 26).rotateX(Math.PI / 2), 0, 1.83, -0.005, 0.12), ball(0.085, 0, 2.08, 0.045)], bucket = [put(new THREE.CylinderGeometry(0.215, 0.27, 0.34, 18, 1, true), 0.03, 2.04, 0.02, 0.10, 0, -0.16), put(new THREE.CircleGeometry(0.215, 18).rotateX(-Math.PI / 2), 0.058, 2.208, 0.037, 0.10, 0, -0.16), put(new THREE.TorusGeometry(0.272, 0.014, 5, 20).rotateX(Math.PI / 2), 0.002, 1.872, 0.003, 0.10, 0, -0.16)];
  const list = [snow.toNonIndexed(), lump(coal), lump(knit), lump(hat), lump(bucket)], pos = [], nor = [], tag = []; list.forEach((g, part) => { const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); pos.push(x, y, z); nor.push(n.getX(i), n.getY(i), n.getZ(i)); tag.push(part, part ? 0 : smooth(0.0, 0.09, snowBody(x, y, z)) * smooth(NECK + 0.02, NECK - 0.06, y) * smooth(0.7, 0.85, y), part === 2 ? 0.2 : part ? 1 : smooth(NECK - 0.03, NECK + 0.07, y)); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 3)); return g;
};

// aWho: seed, colour, has a scarf, 1 hat or 2 bucket. aDo: how far his head is turned, how far up, how bright his light is, how high he holds it. aSee: 0 when he stands in the way of the camera.
const POSE = { head: `attribute vec3 aTag; attribute vec4 aWho, aDo; attribute float aSee; mat3 yMat(float a){ float c = cos(a), s = sin(a); return mat3(c, 0., -s, 0., 1., 0., s, 0., c); } mat3 xMat(float a){ float c = cos(a), s = sin(a); return mat3(1., 0., 0., 0., c, s, 0., -s, c); }`,
  normal: 'mat3 hd = yMat(aDo.x * aTag.z) * xMat(aDo.y * aTag.z), ar = xMat(aDo.w * aTag.y); objectNormal = hd * ar * objectNormal;',
  place: `const vec3 NK = vec3(0., ${NECK}, 0.), SH = vec3(0., ${SHOULDER}, 0.); transformed = ar * (transformed - SH) + SH; transformed = hd * (transformed - NK) + NK; if (aTag.z + aTag.y == 0. && aTag.x > 1.5) transformed = position; if ((aTag.x > 1.5 && aTag.x < 2.5 && aWho.z < .5) || (aTag.x > 2.5 && aTag.x < 3.5 && aWho.w != 1.) || (aTag.x > 3.5 && aWho.w != 2.)) transformed = vec3(0., .6, 0.);` };
const skin = own => {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { tN: U.tN, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSE.head} varying vec3 vP, vNo, vCup, vWN, vBase; varying vec4 vWho; varying float vPart, vLit, vSee;`).replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n${POSE.normal}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${POSE.place} vBase = position; vP = transformed; vNo = objectNormal; vPart = aTag.x; vWho = aWho; vLit = aDo.z; vSee = aSee; vCup = xMat(aDo.w) * (vec3(${BOWL[0].toFixed(3)}, ${BOWL[1]}, ${BOWL[2]}) - SH) + SH;`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vNo, vCup, vWN, vBase; varying vec4 vWho; varying float vPart, vLit, vSee; uniform float uAll; float gSnow, gCoal;\n${NOISE}
      vec3 wool(float k){ return k < .5 ? vec3(.46,.055,.045) : k < 1.5 ? vec3(.50,.27,.045) : k < 2.5 ? vec3(.045,.20,.23) : k < 3.5 ? vec3(.42,.38,.31) : vec3(.20,.07,.19); }`)
      .replace('#include <color_fragment>', `if (vSee < fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))))) discard;
        float lumps = N1(vBase * 7. + vWho.x * 40.), grain = N1(vBase * 31.); vec3 wn = normalize(vWN); gCoal = 0.; gSnow = 1.; diffuseColor.rgb = vec3(.79,.85,.95) * (.80 + .22 * lumps + .16 * grain);
        if (vPart > .5) { gSnow = smoothstep(.42, .75, wn.y + (lumps - .47) * .9);
          if (vPart < 1.5) { gCoal = 1.; gSnow *= .55; diffuseColor.rgb = vec3(.018,.017,.02) * (.7 + .6 * grain); }
          else if (vPart < 3.5) { float a = atan(vBase.x, vBase.z), band = vPart < 2.5 ? (vBase.y < 1.33 ? vBase.y * 9.5 : a * 2.55) : vBase.y * 9.; vec3 c = wool(vWho.y), c2 = wool(mod(vWho.y + 3., 5.)); diffuseColor.rgb = mix(c, c2, step(.55, fract(band)) * step(.35, fract(vWho.x * 7.))) * (.55 + .5 * fract(vBase.y * 46. + .35 * sin(a * 60.)) + .4 * grain); }
          else diffuseColor.rgb = mix(vec3(.16,.18,.20), vec3(.23,.10,.05), smoothstep(.45, .7, lumps)) * (.8 + .4 * grain);
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.86,.95), gSnow); }`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float ht = (N1(vBase * 13. + vWho.x * 9.) - .47) * .034 + (N1(vBase * 44.) - .47) * .0075, dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(ht) * r1 + dFdy(ht) * r2) * step(vPart, .5)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.9, .34, gCoal * (1. - gSnow));')
      .replace('#include <opaque_fragment>', `vec3 q = vCup - vP, nb = normalize(vNo); float r2 = dot(q, q), k = max(dot(nb, q / sqrt(r2 + 1e-4)), 0.); vec3 warm = vec3(1., .47, .17) * vLit;
        outgoingLight += diffuseColor.rgb * warm * (.10 + .90 * k) * .50 / (.05 + r2 * 2.1) + step(vPart, .5) * vec3(1., .36, .10) * vLit * exp(-r2 * 34.) * 1.5; // his hands glow through, the way snow does
        outgoingLight += diffuseColor.rgb * vec3(1., .47, .18) * uAll * (.09 + .10 * (1. - abs(wn.y))) * smoothstep(-.1, .9, vP.y);
        if (gCoal > .5) { vec3 v = normalize(vViewPosition), h = reflect(-v, normal), l = normalize((viewMatrix * vec4(0., -.75, 0., 0.)).xyz + v * .9); outgoingLight += warm * pow(max(dot(h, l), 0.), 14.) * 2.6 * (1. - gSnow) * step(vBase.y, 1.84) + vec3(.16,.22,.34) * pow(max(dot(h, normalize(v + (viewMatrix * vec4(0., 1.1, 0., 0.)).xyz)), 0.), 40.); }
        outgoingLight += step(vPart, .5) * step(.9975, h31(floor(vBase * 95.))) * exp(-length(vViewPosition) * .22) * (reflectedLight.directDiffuse * 6. + warm * .3 / (.1 + r2));
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'crowd'; return mat;
};
const shadow = () => { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${POSE.head}`).replace('#include <begin_vertex>', `vec3 objectNormal = vec3(0.);\n${POSE.normal}\n#include <begin_vertex>\n${POSE.place}`); }; m.customProgramCacheKey = () => 'crowd-shadow'; return m; };

export const makeCrowd = (scene, land, geo, [x, z], sky) => {
  const rnd = seeded(29), lx = x, lz = z, list = []; // the lantern stands in the middle of them, at the end of a way through
  for (let r = -5; r <= 5; r++) for (let c = -5; c <= 5; c++) {
    const a = (c + (r & 1) * 0.5) * 2.25 + (rnd() - 0.5) * 0.62, b = r * 1.98 + (rnd() - 0.5) * 0.55, d = Math.hypot(a * 0.92, b), p = rnd(), q = rnd(), s = rnd(), h = rnd(), k = rnd(); if (d < 2.0 || d > 9.2 || (d > 6.4 && p < (d - 6.4) * 0.3) || (b > 0 && Math.abs(a - 0.35 * Math.sin(b * 0.5)) < 1.25)) continue;
    const small = b < -2 && q < 0.26, px = lx + a, pz = lz + b, at = V(px, land.H(px, pz) - 0.06, pz), size = small ? 0.60 + s * 0.1 : 0.86 + s * 0.2, up = sky.clone().sub(at), yaw = Math.atan2(-up.x, -up.z) + (s - 0.5) * 0.5;
    list.push({ at, size, yaw, seed: h, tilt: V((q - 0.5) * 0.10, 0, (k - 0.5) * 0.12), scarf: h < 0.62, top: k < 0.34 ? 1 : k < 0.45 ? 2 : 0, col: Math.floor(((h * 13.7) % 1) * 5), lit: 1e9, from: -1, turn: 0, up: 0, see: 1, upYaw: 0, upPitch: 0, m: new THREE.Matrix4(), cup: V(), lag: rnd() });
  }
  const n = list.length, own = { uAll: { value: 0 } }, mesh = new THREE.InstancedMesh(parts(geo), only(skin(own), 'here'), n); mesh.customDepthMaterial = shadow(); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  const who = new Float32Array(n * 4), act = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4), see = new THREE.InstancedBufferAttribute(new Float32Array(n).fill(1), 1); mesh.geometry.setAttribute('aWho', new THREE.InstancedBufferAttribute(who, 4)); mesh.geometry.setAttribute('aDo', act); mesh.geometry.setAttribute('aSee', see);
  const eye = V(), t0 = V(), t1 = V(), lofiHead = V(), bowl = (f, raise, out) => { const b = V(...BOWL), c = Math.cos(raise), s = Math.sin(raise), y = b.y - SHOULDER, q = b.z; return out.set(0, y * c - q * s + SHOULDER, y * s + q * c).applyMatrix4(f.m); };
  // Which way a head has to turn to look at a point. yaw, pitch: from where the body faces.
  const toward = (f, p, out) => { t0.copy(p).sub(eye.set(f.at.x, f.at.y + 1.7 * f.size, f.at.z)); out[0] = angle(Math.atan2(-t0.x, -t0.z) - f.yaw); out[1] = Math.atan2(t0.y, Math.hypot(t0.x, t0.z)); return out; };
  list.forEach((f, i) => { f.m.compose(f.at, new THREE.Quaternion().setFromEuler(new THREE.Euler(f.tilt.x, f.yaw, f.tilt.z, 'YXZ')), V(f.size, f.size, f.size)); mesh.setMatrixAt(i, f.m); who.set([f.seed, f.col, f.scarf ? 1 : 0, f.top], i * 4); [f.upYaw, f.upPitch] = toward(f, sky, []); f.turn = f.upYaw; f.up = f.upPitch * 0.92; bowl(f, 0, f.cup); });

  // Who hands the flame to whom, and when. Slowly at first, then all at once, and the smallest one in the front row gets it last.
  const lamp = V(lx, land.H(lx, lz) + HANG * 1.25, lz), order = [], N0 = [1.15, 2.05, 2.8, 3.4, 3.88, 4.28, 4.6], last = list.reduce((a, f, i) => f.size < 0.8 && (a < 0 || f.at.z < list[a].at.z) ? i : a, -1);
  { const left = new Set(list.keys()), first = [...left].sort((a, b) => list[a].cup.distanceToSquared(V(lx + 1.3, lamp.y, lz - 2.2)) - list[b].cup.distanceToSquared(V(lx + 1.3, lamp.y, lz - 2.2)))[0]; left.delete(first); left.delete(last); order.push(first);
    while (left.size) { let best = -1, least = 1e9; for (const i of left) { let d = 1e9; for (const j of order) d = Math.min(d, list[j].cup.distanceTo(list[i].cup)); d += 0.45 * Math.hypot(list[i].at.x - lx, list[i].at.z - lz) + 1.2 * list[i].lag; if (d < least) { least = d; best = i; } } left.delete(best); order.push(best); } order.push(last);
    order.forEach((i, j) => { const f = list[i]; f.lit = j < N0.length ? N0[j] : j === n - 1 ? 8.6 : 4.6 + 2.9 * ((j - N0.length + 1) / (n - 1 - N0.length)) ** 0.85; if (!j) return; const had = order.slice(0, j).filter(q => list[q].lit < f.lit - 0.32); f.from = (had.length ? had : [order[0]]).sort((a, b) => list[a].cup.distanceToSquared(f.cup) - list[b].cup.distanceToSquared(f.cup))[0]; }); }
  const DONE = 8.6, TURN = DONE + 1.3, UP = TURN + 2.2;

  // Beyond the door it has been too warm for them. What they wore lies in the grass, each where its owner stood.
  { const all = mesh.geometry.attributes, wool = only(skin(own), 'beyond'), of = [];
    for (const [part, up, has] of [[2, NECK, f => f.scarf], [3, 1.83, f => f.top === 1], [4, 2.04, f => f.top === 2]]) {
      const pos = [], nor = [], tag = []; for (let i = 0; i < all.position.count; i++) if (all.aTag.getX(i) === part) { pos.push(all.position.getX(i), all.position.getY(i) - up, all.position.getZ(i)); nor.push(all.normal.getX(i), all.normal.getY(i), all.normal.getZ(i)); tag.push(part, 0, 0); }
      const g = new THREE.BufferGeometry(), who1 = list.filter(has), m = who1.length, o = new THREE.InstancedMesh(g, wool, m), n1 = V(), q = new THREE.Quaternion(), lean = new THREE.Quaternion(), a4 = (name, fn, k = 4) => g.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(who1.flatMap(fn)), k)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aTag', new THREE.Float32BufferAttribute(tag, 3));
      a4('aWho', f => [f.seed, f.col, f.scarf ? 1 : 0, f.top]); a4('aDo', () => [0, 0, 0, 0]); a4('aSee', () => [1.01], 1);
      who1.forEach((f, i) => { const a = f.seed * 40, r = part === 2 ? 0.1 : 0.45, x1 = f.at.x + Math.sin(a) * r, z1 = f.at.z + Math.cos(a) * r; land.N(x1, z1, 0.4, n1); q.setFromUnitVectors(V(0, 1, 0), n1).multiply(lean.setFromEuler(new THREE.Euler((part === 2 ? 0.16 : 0.25) * Math.sin(a * 3), a, part === 4 ? 1.38 : 0.3 * Math.cos(a * 5), 'YXZ'))); o.setMatrixAt(i, new THREE.Matrix4().compose(V(x1, land.H(x1, z1) + [0.12, 0.05, 0.25][part - 2] * f.size, z1), q, V(f.size, f.size * (part === 2 ? 0.55 : 1), f.size))); });
      o.receiveShadow = true; o.frustumCulled = false; scene.add(o); of.push(o); }
    mesh.userData.left = of; }

  // The small lights in their hands
  const lg = new THREE.BufferGeometry(), lp = new THREE.BufferAttribute(new Float32Array(n * 3), 3), lk = new THREE.BufferAttribute(new Float32Array(n), 1), dots = { uH: { value: 720 }, uTime: U.uTime, ...SUM }; lg.setAttribute('position', lp); lg.setAttribute('aK', lk);
  const lights = new THREE.Points(lg, new THREE.ShaderMaterial({ uniforms: dots, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute float aK; uniform float uH; varying float vK; ${GATE} void main(){ vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vK = aK * (1. - beyond(position)) * mix(.35, 1., smoothstep(420., 60., -v.z)); gl_PointSize = max(.95 * uH / -v.z, 2.5) * step(.001, vK); }`, fragmentShader: 'varying float vK; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4((vec3(1., .84, .56) * exp(-r * r * 90.) * 6. + vec3(1., .5, .18) * exp(-r * 6.) * .38) * vK * smoothstep(1., .7, r), 1.); }' })); lights.frustumCulled = false; lights.renderOrder = 4; scene.add(lights);
  // What they throw on the snow, painted from above
  const PX = 128, WIDE = 27, paint = new Uint8Array(PX * PX), sum = new Float32Array(PX * PX), tex = new THREE.DataTexture(paint, PX, PX, THREE.RedFormat, THREE.UnsignedByteType); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true; GROUND.tCrowd.value = tex; let painted = -1;
  const pools = () => { sum.fill(0); for (const f of list) { if (f.k <= 0.001) continue; const cx = (f.cup.x - lx) / WIDE * PX + PX / 2, cz = (f.cup.z - lz) / WIDE * PX + PX / 2, fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw), R = 11; for (let j = Math.max(0, Math.floor(cz - R)); j < Math.min(PX, cz + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i < Math.min(PX, cx + R); i++) { const u = (i + 0.5 - cx) * WIDE / PX, w = (j + 0.5 - cz) * WIDE / PX, d2 = u * u + w * w, ahead = (u * fx + w * fz) / Math.sqrt(d2 + 0.02); sum[j * PX + i] += f.k * (0.30 + 0.70 * smooth(-0.75, 0.15, ahead + Math.exp(-d2 * 6))) * Math.max(0, 1 / (0.75 + d2 * 1.5) - 0.12); } } for (let i = 0; i < sum.length; i++) paint[i] = Math.min(255, sum[i] * 78); tex.needsUpdate = true; };

  const P = (a, b, c) => V(lx + a, lamp.y - HANG * 1.25 + b, lz + c), look = [0, 0], gaze = V(), lantern = makeLantern(scene, lamp, { size: 1.25, turn: -0.5 });
  const w = { name: 'yetis', lantern, at: lamp, lit: 0, mesh, list, sky, DONE, TURN, UP, raise: 0, soft: 1, // raise: 0 to 1, how high they hold their lights up to somebody. soft: the lantern itself burns lower once they have its flame
    block: list.map(f => ({ x: f.at.x, z: f.at.z, r: 0.44 * f.size })), stand: P(-1.0, 0, 1.45), least: UP + 5.2, long: UP + 6.0,
    get gaze() { const t = w.lit; if (t > UP) return gaze.copy(lofiHead).add(t1.copy(sky).sub(lofiHead).setLength(20)); if (t > TURN - 0.2) return P(-0.3, 1.5, -4); return gaze; },
    shots: () => flow([[0, P(1.25, 1.55, 3.9), P(0.1, 1.2, -1), 56], [1.7, P(1.2, 1.55, 3.7), P(0.3, 1.15, -1.4), 54], [DONE - 1.2, P(0.75, 2.7, 6.9), P(0, 0.8, -2), 62], [TURN - 0.5, P(0.55, 2.05, 6.0), P(0.1, 1.2, -2), 56], [UP, P(0.5, 1.9, 5.3), P(0.1, 1.3, -2), 47], [UP + 1.9, P(11.5, 7.5, 4), P(0, 0.8, -0.8), 55], [UP + 4.2, P(12, 14.5, -10), P(0, 0.6, 0), 50], [UP + 6.0, P(5.6, 16.1, -15.6), P(0, 0.45, 0.35), 42.5]]),
    light(sound) {
      const tune = TUNE.filter(m => m); order.forEach((i, j) => { const m = tune[j % tune.length]; sound.note(m, { v: 0.17 - 0.07 * smooth(4, 20, j), warm: 0.35 + 0.5 * smooth(0, 20, j), long: 1.7, at: list[i].lit + 0.02 }); });
      for (let i = 0; i < 9; i++) sound.tone({ f: 170 + 40 * (i % 3) + Math.random() * 30, slideTo: 90, v: 0.10, a: 0.01, d: 0.16, type: 'triangle', at: TURN + i * 0.022, wet: 0.35 }); // all those heads at once
      sound.tone({ f: 58, slideTo: 40, v: 0.32, a: 0.02, d: 1.1, at: TURN, wet: 0.5 });
      for (const [m, a] of [[38, 0], [50, 0.05], [57, 0.12], [62, 0.2], [69, 0.3], [74, 0.42]]) sound.note(m, { v: 0.17, warm: 0.9, long: 3.6, at: UP + 0.35 + a });
    },
    update(dt, T, cam, sparks, sound, lofi) {
      const t = w.lit, him = lofiHead.copy(lofi.pos); him.y += 1.75; dots.uH.value = innerHeight; let all = 0; const raise = 1.15 * w.raise, cx = cam.position.x, cz = cam.position.z, hx = lofi.pos.x - cx, hz = lofi.pos.z - cz, hh = hx * hx + hz * hz || 1;
      if (t > 0 && !w.cracked && t > TURN) { w.cracked = true; for (let i = 0; i < 4; i++) sound.step('snow', 1); }
      if (t > UP + 2.6 && !w.sighed && t < UP + 4) { w.sighed = true; sound.breathe(0.5, 3); }
      const sigh = t > UP + 2.6 && t < UP + 7 ? t - UP - 2.6 : -1; // his breath goes over them, and every flame bends
      list.forEach((f, i) => {
        const on = t > 0 ? smooth(f.lit, f.lit + 0.4, t) : 0, low = sigh > 0 ? 0.62 * Math.exp(-(((sigh - 0.9 - (f.at.z - lz) * 0.06) / 0.5) ** 2)) : 0; f.k = on * (1 - low) * (0.93 + 0.07 * Math.sin(T * (7 + 3 * f.seed) + f.seed * 50)); all += on;
        // Up at the sky. Down at the light he has just been given. All at you. And up again.
        let yaw = f.upYaw, pitch = f.upPitch * 0.92, quick = 1.6; const lag = 0.10 * f.lag;
        if (w.raise > 0.01) { toward(f, w.toward ?? sky, look); yaw = look[0]; pitch = clamp(look[1], -0.3, 1.0); quick = 2; }
        else if (t > 0 && t < TURN + lag) { if (on > 0.3) { yaw = 0; pitch = -0.50; quick = 4; } }
        else if (t > 0 && t < UP + lag * 2) { toward(f, him, look); yaw = look[0]; pitch = clamp(look[1], -0.35, 0.3); quick = 11; }
        else if (t > UP + 9) { const d = Math.hypot(f.at.x - him.x, f.at.z - him.z), k = smooth(15, 10, d); if (k > 0) { toward(f, him, look); yaw = f.upYaw + angle(look[0] - f.upYaw) * k; pitch = lerp(pitch, clamp(look[1], -0.35, 0.4), k); } }
        else if (t > UP) quick = 3.2;
        if (dt > 0) { const e = 1 - Math.exp(-dt * quick); f.turn += angle(yaw - f.turn) * e; f.up += (pitch - f.up) * e; const a = clamp(((f.at.x - cx) * hx + (f.at.z - cz) * hz) / hh, 0, 0.93), off = Math.hypot(f.at.x - cx - hx * a, f.at.z - cz - hz * a), over = smooth(-0.1, 0.25, f.at.y + 2.1 * f.size - lerp(cam.position.y, lofi.pos.y + 1.2, a)), hide = t > 0 && t < w.long ? smooth(1.15, 1.9, Math.hypot(f.at.x - cx, f.at.z - cz) + Math.max(0, cam.position.y - f.at.y - 2.2)) : hh < 60 ? 1 - over * smooth(0.95, 0.5, off) : 1; f.off = hide < (f.off ? 0.7 : 0.4); f.see += ((f.off ? 0 : 1) - f.see) * (1 - Math.exp(-dt * 10)); } // there or not there: anything in between is a cloud of dots
        const shown = Math.hypot(f.at.x - cx, f.at.y + 1 - cam.position.y, f.at.z - cz) < 1.15 ? 0 : f.see > 0.97 ? 1.01 : f.see < 0.03 ? 0 : f.see; // his light goes when he does, or it would hang there on its own
        act.array.set([f.turn, f.up, f.k, raise], i * 4); see.array[i] = shown; if (raise > 0 || f.raised) { bowl(f, raise, f.cup); f.raised = raise > 0; } f.cup.toArray(lp.array, i * 3); lk.array[i] = f.k * smooth(0.3, 0.9, shown);
        if (dt > 0 && t > f.lit - 0.34 && t < f.lit) { const a = f.from < 0 ? lamp : list[f.from].cup, u = (t - f.lit + 0.34) / 0.34, p = V().lerpVectors(a, f.cup, u); p.y += Math.sin(u * Math.PI) * 0.35; sparks.spawn(p, V(0, 0.15, 0), 0.34, 0.16, [7, 2.6, 0.6], 0); sparks.spawn(p, V((Math.random() - 0.5) * 0.6, 0.3, (Math.random() - 0.5) * 0.6), 0.6, 0.05, [5, 1.7, 0.4], -0.8); }
        if (dt > 0 && on > 0 && on < 0.3) for (let q = 0; q < 2; q++) sparks.spawn(f.cup, V((Math.random() - 0.5) * 0.9, 0.7 + Math.random(), (Math.random() - 0.5) * 0.9), 0.7, 0.045, [6, 2, 0.45], -1);
      });
      act.needsUpdate = see.needsUpdate = lp.needsUpdate = lk.needsUpdate = true; own.uAll.value = all / n; const sum = Math.round(all * 50); if (sum !== painted) { painted = sum; pools(); } GROUND.uCrowd.value.set(lx, lz, 1 / WIDE, all > 0 ? 1.15 * (sigh > 0 ? 1 - 0.35 * Math.exp(-(((sigh - 0.9) / 0.6) ** 2)) : 1) : 0); w.soft = lerp(1, 0.4, smooth(1.1, 4.5, t));
      { const j = order.findLast(i => t > list[i].lit && list[i].at.z < lz - 1) ?? order[0]; if (t > 0 && t < TURN - 0.2) gaze.lerp(list[t < 3 ? order[0] : j].cup, 1 - Math.exp(-dt * 2.5)); else if (!t) gaze.copy(list[order[0]].cup); } // his eyes go after the flame
    }, reset() { w.cracked = w.sighed = false; } };
  return w;
};
