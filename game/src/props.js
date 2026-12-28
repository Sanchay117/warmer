// Things in the valley: footprints, fires, the ones who sit, the ice, the hut, the sled, the snow in the air
import * as THREE from 'three';
import { PLACE, MARK, way, nearest, clamp, lerp, smooth, noise } from './shape.js';
import { U, NOISE, FLAME, snowRock } from './glsl.js';
import { coat } from './lofi.js';
import { SUM, GATE, cut } from './hands/summer.js';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export const seeded = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const flat = (color, more = {}) => new THREE.MeshStandardMaterial({ color, roughness: 1, ...more });
const box = (parent, m, w, h, d, x, y, z, rx = 0, ry = 0, rz = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); b.rotation.set(rx, ry, rz); b.castShadow = b.receiveShadow = true; parent.add(b); return b; };

// Join the still pieces of a thing that share a material, so a hut is a handful of draws and not eighty
const join = (group, keep = []) => {
  const sets = new Map(); for (const m of [...group.children]) if (m.isMesh && !keep.includes(m)) { const k = m.material.uuid + m.castShadow; (sets.get(k) ?? sets.set(k, []).get(k)).push(m); }
  for (const list of sets.values()) { if (list.length < 2) continue; const g = mergeGeometries(list.map(m => { m.updateMatrix(); return (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); })), o = new THREE.Mesh(g, list[0].material); o.castShadow = list[0].castShadow; o.receiveShadow = list[0].receiveShadow; list.forEach(m => m.removeFromParent()); group.add(o); }
};

// ---------- footprints ----------
const PW = 0.5, PL = 0.76;
const footMap = blur => { // a foot pressed into snow, drawn once. red and green: slope. blue: depth. alpha: the rim it pushed up.
  const w = 96, h = 144, D = new Float32Array(w * h), R = new Float32Array(w * h), out = new Uint8Array(w * h * 4), toes = 1 - smooth(0.25, 0.75, blur);
  const pit = (u, v, cu, cv, ru, rv) => 1 - smooth(0.5 - blur * 0.35, 1.15 + blur * 0.35, Math.hypot((u - cu) / (ru + blur * 0.05), (v - cv) / (rv + blur * 0.05)));
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) {
    const u = ((i + 0.5) / w - 0.5) * PW, v = ((k + 0.5) / h - 0.5) * PL, o = i + w * k; let clear = (1 - pit(u, v, 0, -0.165, 0.084, 0.105)) * (1 - 0.8 * pit(u, v, 0.004, -0.05, 0.076, 0.17)) * (1 - pit(u, v, 0, 0.065, 0.116, 0.112));
    if (toes > 0) for (let t = 0; t < 4; t++) clear *= 1 - toes * 0.9 * pit(u, v, -0.085 + t * 0.057, 0.212 - (t - 1.1) ** 2 * 0.0095, 0.025 - Math.abs(t - 1) * 0.0015, 0.036);
    D[o] = (1 - clear) * (1 - blur * 0.3); R[o] = Math.exp(-(((Math.hypot(u / 0.158, (v - 0.005) / 0.285) - 1.02) / 0.30) ** 2)) * 0.15 * clear * (0.75 + 0.5 * noise(u * 14, v * 14, 2)); // soft and uneven, or it looks drawn
  }
  const H = (a, b) => { const o = clamp(a, 0, w - 1) + w * clamp(b, 0, h - 1); return R[o] - D[o]; };
  for (let k = 0; k < h; k++) for (let i = 0; i < w; i++) { const a = (H(i - 1, k) - H(i + 1, k)) * DEEP / (2 * PW / w), b = (H(i, k - 1) - H(i, k + 1)) * DEEP / (2 * PL / h), l = 127 / Math.hypot(a, b, 1), o = i + w * k; out.set([128 + a * l, 128 + b * l, 255 * D[o], 255 * R[o] * 3], o * 4); }
  const t = new THREE.DataTexture(out, w, h); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
};
const DEEP = 0.12; // metres
export const makePrints = (scene, land, { max = 400, blur = 0, ice = [0.46, 0.54, 0.69], rough = 0.85, lamps = null, feet = { value: new THREE.Vector4(1e5, 1e5, 1e5, 1e5) } } = {}) => { // feet: where the two of them are, x and z
  const g = new THREE.PlaneGeometry(PW, PL, 2, 3).rotateX(-Math.PI / 2), show = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('aShow', show);
  const mat = new THREE.MeshStandardMaterial({ roughness: rough, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -8 }), own = { tFoot: { value: footMap(blur) }, uIce: { value: V(...ice) }, uMoon: U.uMoon, uFeet: feet };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, own); const both = 'varying vec2 vShow, vQ; varying vec3 vE, vL, vT, vF, vU;';
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec2 aShow; uniform vec3 uMoon; uniform vec4 uFeet; ${both}`).replace('#include <begin_vertex>', `#include <begin_vertex>
      vShow = aShow; vQ = uv; mat3 fm = mat3(instanceMatrix), vm = mat3(viewMatrix); vE = transpose(fm) * (cameraPosition - (instanceMatrix * vec4(position, 1.)).xyz); vL = transpose(fm) * uMoon; vT = vm * fm[0]; vU = vm * fm[1]; vF = vm * -fm[2];`)
      // A print is flat and the snow isn't, so the snow came up through it and cut pieces off. It is drawn a little nearer to the eye, along the line of sight, which moves nothing on the screen. But not while a foot stands in it, or it covers the foot.
      .replace('#include <project_vertex>', '#include <project_vertex>\n{ float l = length(mvPosition.xyz); vec2 at = instanceMatrix[3].xz; mvPosition.xyz *= 1. - min(.4, (.05 + .018 * l) * smoothstep(.1, .28, min(distance(at, uFeet.xy), distance(at, uFeet.zw))) / l); gl_Position = projectionMatrix * mvPosition; }');
    // Follow the line of sight down into the hole, so its near edge hides the inside
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tFoot; uniform vec3 uIce; ${both}`).replace('#include <map_fragment>', `
      vec3 e = normalize(vE); vec2 dir = vec2(-e.x / ${PW}, e.z / ${PL}) / max(e.y, .14) * ${DEEP}, gx = dFdx(vQ), gy = dFdy(vQ), q = vQ; float dp = 0., in0 = textureGrad(tFoot, q, gx, gy).b, over = in0;
      if (in0 > .004) for (int i = 0; i < 18; i++) { dp += 1. / 18.; q = vQ + dir * dp; float a = textureGrad(tFoot, q, gx, gy).b - dp; if (a <= 0.) { dp -= (1. / 18.) * a / (a - over); q = vQ + dir * dp; break; } over = a; }
      vec4 foot = textureGrad(tFoot, q, gx, gy); vec2 ld = vec2(vL.x / ${PW}, -vL.z / ${PL}) / max(vL.y, .2) * ${DEEP}; float lit = 1.;
      for (int i = 1; i < 6; i++) { float up = float(i) * dp / 6.; if (textureGrad(tFoot, q + ld * up, gx, gy).b < dp - up - .05) lit -= .13; }
      diffuseColor.rgb = mix(vec3(.80, .86, .95), uIce, smoothstep(.05, .75, foot.b)) * (1. - .5 * dp) * lit;
      diffuseColor.a = max(smoothstep(.03, .2, in0), foot.a * .8);`)
      .replace('#include <normal_fragment_maps>', 'vec2 nn = foot.rg * 2. - 1.; normal = normalize(vT * nn.x + vF * nn.y + vU * sqrt(max(.05, 1. - dot(nn, nn))));')
      .replace('#include <opaque_fragment>', 'outgoingLight += vShow.y * vec3(1., .46, .13) * smoothstep(.1, .8, foot.b) * diffuseColor.a; diffuseColor.a *= vShow.x;\n#include <opaque_fragment>');
  };
  if (lamps) { mat.onBeforeCompile = (was => s => { // lit by the same lanterns as the snow around them
    was(s); s.uniforms.uLamp = lamps; s.fragmentShader = s.fragmentShader.replace('if (textureGrad(tFoot, q + ld * up, gx, gy).b < dp - up - .05) lit -= .13;', 'lit -= .13 * smoothstep(-.02, .14, dp - up - .04 - textureGrad(tFoot, q + ld * up, gx, gy).b);').replace('foot.a * .8);', 'foot.a * .8) * smoothstep(0., .1, min(vQ.x, 1. - vQ.x)) * smoothstep(0., .1, min(vQ.y, 1. - vQ.y));'); s.vertexShader = s.vertexShader.replace('attribute vec2 aShow;', 'attribute vec2 aShow; varying vec3 vWp;').replace('vShow = aShow;', 'vShow = aShow; vWp = (instanceMatrix * vec4(position, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('uniform sampler2D tFoot;', 'uniform sampler2D tFoot; varying vec3 vWp; uniform vec4 uLamp[' + lamps.value.length + '];').replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('( NUM_POINT_LIGHTS > 0 )', '0'))
      .replace('outgoingLight += vShow.y', 'for (int i = 0; i < ' + lamps.value.length + '; i++) if (uLamp[i].w > .001) { vec3 q = uLamp[i].xyz - vWp; float r2 = dot(q, q); outgoingLight += diffuseColor.rgb * vec3(1., .45, .15) * uLamp[i].w * (.16 + .84 * max(q.y / sqrt(r2), 0.)) / (.9 + r2 * .062) * smoothstep(2600., 200., r2) * .9; }\noutgoingLight += vShow.y');
  })(mat.onBeforeCompile); mat.customProgramCacheKey = () => 'prints|lamps'; }
  const mesh = new THREE.InstancedMesh(g, mat, max); mesh.count = 0; mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.renderOrder = 1; scene.add(mesh);
  const list = [], M = new THREE.Matrix4(); let next = 0;
  return {
    mesh, list,
    add(x, z, yaw, side = 0, strength = 1) {
      const i = next % max, n = land.N(x, z, 0.3), f = V(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V().crossVectors(f, n).normalize(); f.crossVectors(n, r); next++; mesh.count = Math.min(max, next);
      M.makeBasis(r, n, f.negate()).setPosition(x + n.x * 0.025, land.H(x, z) + n.y * 0.025, z + n.z * 0.025); mesh.setMatrixAt(i, M); mesh.instanceMatrix.needsUpdate = true;
      const p = list[i] = { x, z, yaw, side, i, show: strength, glint: 0, born: U.uTime.value }; show.setXY(i, strength, 0); show.needsUpdate = true; return p;
    },
    set(p, s = p.show, glint = p.glint) { p.show = s; p.glint = glint; show.setXY(p.i, s, glint); show.needsUpdate = true; },
    clear() { next = 0; mesh.count = 0; list.length = 0; },
  };
};
// Two grooves left by a sled
export const makeSledLines = (scene, land, a, b) => {
  const w = 64, col = new Uint8Array(w * 4), nor = new Uint8Array(w * 4), pos = [], uv = [], idx = [], H = i => { const u = Math.abs((i + 0.5) / w - 0.5) * 1.1 - 0.29; return -Math.exp(-((u / 0.055) ** 2)) + 0.25 * Math.exp(-(((Math.abs(u) - 0.1) / 0.03) ** 2)); };
  for (let i = 0; i < w; i++) { const s = (H(i - 1) - H(i + 1)) * 0.07 / (2.2 / w), l = 127 / Math.hypot(s, 1), d = clamp(-H(i), 0, 1); nor.set([128 + s * l, 128, 128 + l, 255], i * 4); col.set([240 - 130 * d, 246 - 125 * d, 255 - 110 * d, 235 * smooth(0.04, 0.4, Math.abs(H(i)))], i * 4); }
  const tex = d => { const t = new THREE.DataTexture(d, w, 1); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const line = way.filter(p => p.s >= a && p.s <= b);
  line.forEach((p, i) => { const q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)], L = Math.hypot(q.x - o.x, q.z - o.z), nx = -(q.z - o.z) / L, nz = (q.x - o.x) / L, end = i < 3 || i > line.length - 4 ? 0.05 : 0.035;
    for (let k = 0; k <= 4; k++) { const t = (k / 4 - 0.5) * 1.1, x = p.x + nx * t, z = p.z + nz * t; pos.push(x, land.H(x, z) + end, z); uv.push(k / 4, 0.5); if (k < 4 && i < line.length - 1) { const v = i * 5 + k; idx.push(v, v + 5, v + 1, v + 1, v + 5, v + 6); } } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ forceSinglePass: true, map: tex(col), normalMap: tex(nor), color: 0xbcd0ee, roughness: 0.4, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, side: THREE.DoubleSide })); m.receiveShadow = true; m.renderOrder = 1; scene.add(m); return m;
};

// ---------- fire ----------
const flameGeo = new THREE.PlaneGeometry(1.7, 1.5).translate(0, 0.72, 0);
export const makeFlame = (scene, size = 1) => {
  const uniforms = { ...U, ...SUM, uGain: { value: 4 }, uLean: { value: 0.34 }, uSeed: { value: Math.random() * 50 } };
  const m = new THREE.Mesh(flameGeo, new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; varying vec3 vWorld; void main(){ vUv = uv; vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }', fragmentShader: `varying vec3 vWorld; ${GATE}\n${FLAME.replace('void main(){', `void main(){ ${cut('here')}`)}`, uniforms, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  m.frustumCulled = false; scene.add(m);
  return { m, set(at, k, cam, lean = 0) { m.visible = k > 0.01; if (!m.visible) return; m.position.copy(at); m.scale.setScalar(size * (0.25 + 0.75 * k)); m.rotation.set(0, Math.atan2(cam.position.x - at.x, cam.position.z - at.z), 0); uniforms.uLean.value = lean; uniforms.uGain.value = 1.3 + 1.7 * k; } };
};
// Bark at the ends, charcoal towards the middle, snow on top once it has gone cold. The heat shows in the cracks.
const firewood = own => {
  const m = new THREE.MeshStandardMaterial({ roughness: 1 });
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { tN: U.tN, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vU;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vU = mat3(modelMatrix) * objectNormal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vU; uniform float uHeat, uTime; float gHot;\n${NOISE}`)
      .replace('#include <color_fragment>', `
        float n = N1(vP * 9.), grain = vn(vP * vec3(70., 26., 70.)), burnt = smoothstep(.60, .28, length(vP.xz) + (n - .47) * .45), split = pow(max(0., 1. - abs(N1(vP * 21. + 2.) - .47) * 9.), 3.);
        vec3 col = mix(vec3(.10,.066,.043) + vec3(.13,.092,.06) * grain, vec3(.010,.010,.012) + .035 * grain, burnt); col = mix(col, vec3(.27,.27,.29), burnt * smoothstep(.60, .85, grain) * .55);
        diffuseColor.rgb = mix(col, vec3(.80,.86,.95), smoothstep(.40, .75, normalize(vU).y + (n - .47) * .8) * (1. - smoothstep(0., .1, uHeat)));
        gHot = uHeat * burnt * (split * .75 + .5 * smoothstep(.42, .62, n) * smoothstep(.34, .06, length(vP.xz))) * smoothstep(.40, .02, vP.y) * (.75 + .25 * sin(uTime * 2.3 + n * 40.));`)
      .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1., .17, .02) * gHot * 2.6 + vec3(1., .5, .14) * gHot * gHot * 2.2;\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'firewood'; return m;
};
const stick = (a, b, r0, r1, seed) => { // a branch from a to b, not quite straight and not quite round
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), 9, 6), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), t = Math.atan2(z, x), k = 1 + 0.13 * Math.sin(t * 3 + seed) + 0.1 * Math.sin(y * 13 + seed * 2 + t * 2); p.setXYZ(i, x * k + 0.03 * Math.sin(y * 4 + seed), y, z * k + 0.025 * Math.cos(y * 5 + seed)); }
  g.deleteAttribute('uv'); g.computeVertexNormals(); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); return g;
};
const rock = (r, seed, fine = 3) => { let g = new THREE.IcosahedronGeometry(1, fine); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 1 + 0.34 * noise(x * 1.3 + seed, y * 1.3, z * 1.3) + 0.12 * noise(x * 3 + seed, y * 3, z * 3); p.setXYZ(i, x * k, y * k, z * k); } g.computeVertexNormals(); return g.scale(...r); };
// A ring of stones, a bed of ash, and wood that has burnt down as far as "fallen" says (0: just built, 1: collapsed)
export const makeFire = (scene, land, [x, z], { heat = 0, size = 1, fallen = 0 } = {}) => {
  const y = land.H(x, z), g = new THREE.Group(), own = { uHeat: { value: 0 } }, mat = firewood(own), rnd = seeded(Math.round(x * 31 + z * 17) + 90), low = (a, b) => land.H(x + a, z + b) - y; g.position.set(x, y, z); scene.add(g);
  const add = (geo, m, cast = true) => { const o = new THREE.Mesh(geo, m); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
  for (const [a, r] of [[0.35, 0.075], [2.5, 0.068]]) add(stick(V(Math.cos(a) * 0.52, low(Math.cos(a) * 0.52, Math.sin(a) * 0.52) + 0.08, Math.sin(a) * 0.52), V(-Math.cos(a) * 0.46, low(-Math.cos(a) * 0.46, -Math.sin(a) * 0.46) + 0.1, -Math.sin(a) * 0.46), r, r * 0.8, a), mat);
  for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.5 + rnd() * 0.4, down = fallen * (0.55 + 0.45 * rnd()), c = Math.cos(a), s = Math.sin(a), far = lerp(0.36, 0.5, down); add(stick(V(c * far, low(c * far, s * far) + 0.04, s * far), V(-c * lerp(0.1, 0.02, down) + (rnd() - 0.5) * 0.08, lerp(0.62, 0.17, down) + rnd() * 0.07, -s * lerp(0.1, 0.02, down) + (rnd() - 0.5) * 0.08), 0.052, 0.034, i * 1.7), mat); }
  for (let i = 0; i < 18; i++) { const a = rnd() * TAU, r = 0.3 * Math.sqrt(rnd()), k = 0.03 + rnd() * 0.035; add(rock([k * 1.3, k, k * 1.1], i).translate(Math.cos(a) * r, low(Math.cos(a) * r, Math.sin(a) * r) + 0.05 + k * 0.4, Math.sin(a) * r), mat, false); }
  const stone = snowRock({ detail: 0.5, level: 0.82 }); for (let i = 0; i < 11; i++) { const a = i / 11 * TAU + rnd() * 0.22, r = 0.7 + rnd() * 0.07, k = 0.1 + rnd() * 0.055, c = Math.cos(a) * r, s = Math.sin(a) * r; add(rock([k * 1.35, k * 0.95, k * 1.15], i + 40).rotateY(rnd() * 6).translate(c, low(c, s) + k * 0.42, s), stone); }
  { // ash, lying on the ground as it really is, darkest in the middle and wet snow at its edge
    const R = 1.2, nr = 10, ns = 32, pos = [], col = [], idx = []; for (let i = 0; i <= nr; i++) for (let k = 0; k <= ns; k++) { const q = i / nr, a = k / ns * TAU, r = q * R * (1 + 0.2 * q * noise(Math.cos(a) * 1.6 + x, 3, Math.sin(a) * 1.6 + z)), px = Math.cos(a) * r, pz = Math.sin(a) * r, t = 0.5 + 0.5 * noise(px * 7, 1, pz * 7); pos.push(px, low(px, pz) + 0.035, pz); const c = q < 0.5 ? lerp(0.012, 0.1 + 0.07 * t, q * 2) : lerp(0.1 + 0.07 * t, 0.3, q * 2 - 1); col.push(c, c * 1.02, c * 1.1, smooth(1, 0.5, q)); if (i < nr && k < ns) { const o = i * (ns + 1) + k; idx.push(o, o + 1, o + ns + 1, o + 1, o + ns + 2, o + ns + 1); } }
    const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); b.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); b.setIndex(idx); b.computeVertexNormals(); const o = new THREE.Mesh(b, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 })); o.receiveShadow = true; join(g); g.add(o);
  }
  const flames = [[0, 0, 1], [0.17, 0.06, 0.6], [-0.16, 0.09, 0.52]].map(([a, b, k]) => ({ f: makeFlame(scene, size * k), at: V(x + a, y + 0.06, z + b), k })), at = V(x, y + 0.08, z);
  const f = { at, group: g, heat, power: 0, update(cam, lean) { const h = f.heat, T = U.uTime.value, fl = 1 + 0.12 * Math.sin(T * 11) * Math.sin(T * 6.3), up = smooth(0.16, 1, h); own.uHeat.value = (0.55 * smooth(0, 0.22, h) + 0.6 * h) * fl; flames.forEach((q, i) => q.f.set(q.at, up * fl * (i ? 0.75 + 0.25 * Math.sin(T * (5 + i) + i * 2) : 1), cam, lean)); f.power = (h < 0.16 ? h * 0.7 : 0.11 + up) * fl; } };
  return f;
};

// What is left of the things someone else burned: the front of a sled at the third fire, a staff at the second, a corner of a scarf at the first
export const makeRelics = (scene, land) => {
  const char = flat(0x14110f), g = new THREE.Group(), at = ([x, z], a, b, up = 0) => V(x + a, land.H(x + a, z + b) + up, z + b), add = geo => { const o = new THREE.Mesh(geo, char); o.castShadow = o.receiveShadow = true; g.add(o); }; scene.add(g);
  { // the front of a sled, still sticking out of the ashes: two runners and the bar between them
    const turn = -1.05, p = at(PLACE.fire3, -0.3, 0.2, 0.03), far = at(PLACE.fire3, -0.3 + Math.sin(turn), 0.2 + Math.cos(turn), 0.03), lay = geo => add(geo.rotateX(-Math.atan2(far.y - p.y, 1)).rotateY(turn).translate(p.x, p.y, p.z));
    for (const side of [-0.25, 0.25]) { const t = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.02, 0.3], [0.02, 0.75], [0.06, 1.05], [0.2, 1.24], [0.35, 1.2], [0.39, 1.09]].map(([y, z]) => V(side, y, z))), 26, 0.036, 7); t.deleteAttribute('uv'); lay(t); }
    lay(stick(V(-0.29, 0.09, 0.98), V(0.29, 0.1, 0.96), 0.026, 0.03, 5)); lay(stick(V(-0.25, 0.05, 0.62), V(0.02, 0.09, 0.6), 0.024, 0.014, 8));
  }
  add(stick(at(PLACE.fire2, 0.3, 0.32, 0.2), at(PLACE.fire2, 1.02, 0.66, 0.05), 0.026, 0.034, 3)); join(g);
  const c = new THREE.PlaneGeometry(0.34, 0.5, 12, 16).rotateX(-Math.PI / 2).rotateY(0.9), p = c.attributes.position, o = at(PLACE.fire1, 0.95, 0.42); for (let i = 0; i < p.count; i++) { const k = 1 + 0.35 * noise(p.getX(i) * 9, 1, p.getZ(i) * 9), x = o.x + p.getX(i) * k, z = o.z + p.getZ(i) * k; p.setXYZ(i, x, land.H(x, z) + 0.035 + 0.05 * Math.max(0, noise(x * 11, 4, z * 7)), z); }
  c.computeVertexNormals(); const cloth = new THREE.Mesh(c, flat(0x7d2226, { side: THREE.DoubleSide })); cloth.castShadow = cloth.receiveShadow = true; scene.add(cloth);
};

// A soft bloom round a light that is far away, so it can be seen from the other end of the valley
export const makeHalo = scene => {
  const uniforms = { uK: { value: 0 }, uSize: { value: 1 }, uCoal: { value: 0 }, uBack: { value: 0 }, ...SUM }, m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `varying vec2 vQ; varying float vK; uniform float uSize, uK, uBack; ${GATE} void main(){ vQ = position.xy; vK = uK * (1. - beyond(modelMatrix[3].xyz)); vec4 v = viewMatrix * vec4(modelMatrix[3].xyz, 1.); v.xy += position.xy * uSize; gl_Position = projectionMatrix * v; if (uBack > 0.) { vec4 q = projectionMatrix * (v - vec4(0., 0., uBack, 0.)); gl_Position.z = q.z / q.w * gl_Position.w; } }`, fragmentShader: 'varying vec2 vQ; varying float vK; uniform float uCoal; void main(){ float r = length(vQ); gl_FragColor = vec4(mix(mix(vec3(1., .36, .08), vec3(1., .62, .26), exp(-r * r * 14.)), vec3(1., .13, .02), uCoal) * (exp(-r * r * 60.) * 2.2 + exp(-r * 5.5) * .5) * smoothstep(1., .5, r) * vK, 1.); }' }));
  m.frustumCulled = false; m.renderOrder = 4; scene.add(m); return { m, set(at, k, size, coal = 0, back = 0) { m.visible = k > 0.005; m.position.copy(at); uniforms.uK.value = k; uniforms.uSize.value = size; uniforms.uCoal.value = coal; uniforms.uBack.value = back; } }; // coal: how red it is. back: it looks the same, but whatever is less than that many metres behind its middle covers it, too
};

// ---------- the ones who sit ----------
// A seated figure under a drift. cover 1 hides them completely; the snow leaves the sheltered side first.
export const makeSitter = (scene, land, geo, [x, z], { scale = 1, cover = 1, tint = 0.5, shells = 8, yaw = 0 } = {}) => {
  const R = 2.3, n = 40, base = land.H(x, z), root = new THREE.Group(), g = new THREE.PlaneGeometry(R * 2, R * 2, n, n).rotateX(-Math.PI / 2), p = g.attributes.position, flat0 = p.array.slice(), rough = []; root.position.set(x, base, z); scene.add(root);
  // big: 0 when they have just sat down, towards 1 after days. The drift builds up over them and behind them, where the wind comes from, and never over the fire.
  const shape = big => { rough.length = 0; for (let i = 0; i < p.count; i++) { const a = flat0[i * 3], b = flat0[i * 3 + 2], A = a * (1 + 0.3 * big), B = b * (b > 0 ? 1 + 0.8 * big : 1), q = Math.hypot(a / 1.12, (b + 0.12) / (b > 0 ? 1.12 : 1.22)) * (1 + 0.13 * noise(a * 1.1 + x, 3, b * 1.1 + z)); p.setX(i, A); p.setZ(i, B); rough.push([1.55 * (1 + 0.6 * big) * (1 - smooth(0.2, 1.95, q)) * (1 + 0.05 * noise(a * 2.6, x, b * 2.6)), smooth(0.55, -0.95, b), land.H(x + A * scale, z + B * scale) - base - 0.22 * smooth(1.5, R, Math.hypot(a, b)) + 0.02]); } }; shape(0);
  const mound = new THREE.Mesh(g, snowRock({ detail: 0.5, level: 0.02 })); mound.castShadow = mound.receiveShadow = true; mound.scale.setScalar(scale); root.add(mound);
  const { group, own, thin } = coat(m => new THREE.Mesh(geo, m), shells, true); group.scale.setScalar(scale); group.position.y = -0.04; group.rotation.y = yaw; own.uTint.value = tint; root.add(group);
  const s = {
    root, mound, own, at: V(x, base, z), scale, cover: -1, big: 0, breath: Math.random() * 6, warm: 0,
    grow(hours) { s.big = 1 - Math.exp(-Math.max(0, hours) / 36); shape(s.big); const c = s.cover; s.cover = -1; s.set(c); g.computeBoundingSphere(); return s; }, // or a big one would vanish at the edge of the screen
    set(c) {
      if (Math.abs(c - s.cover) < 0.002) return s; s.cover = c; own.uCover.value = smooth(0.05, 0.8, c) * 0.9; own.uFrost.value = smooth(0, 0.35, c); group.visible = c < 0.97;
      for (let i = 0; i < p.count; i++) { const [h, front, g0] = rough[i]; p.setY(i, g0 / scale + h * smooth(0, 1, c * 1.95 - front * 0.95) - 0.12 * smooth(0.5, 0, c)); } p.needsUpdate = true; g.computeVertexNormals(); return s;
    },
    update(dt, eye, fur) { thin(eye.distanceTo(s.at) / scale, fur); s.breath += dt; const b = Math.sin(s.breath * 0.95); mound.scale.y = scale * (1 + 0.012 * b); group.scale.y = scale * (1 + 0.014 * b); },
  };
  return s.set(cover);
};

// ---------- the wall of ice ----------
const DARK = 0.95; // how much the ice hides before anything lights it
export const makeWall = (scene, land, geo) => {
  const [A, B, C] = PLACE.wall, top = 26, line = u => { const q = i => (1 - u) ** 2 * A[i] + 2 * u * (1 - u) * (2 * B[i] - (A[i] + C[i]) / 2) + u * u * C[i], d = i => 2 * (1 - u) * (2 * B[i] - (A[i] + C[i]) / 2 - A[i]) + 2 * u * (C[i] - 2 * B[i] + (A[i] + C[i]) / 2), L = Math.hypot(d(0), d(1)); return { x: q(0), z: q(1), nx: -d(1) / L, nz: d(0) / L }; }; // n points at +z, where the wind comes from
  // Both ends shrink towards the crest, so the wall closes like a drift does
  const MID = 3.1, taper = u => Math.sqrt(smooth(0, 0.2, u) * smooth(1, 0.8, u)), crest = x => 1 + 0.17 * noise(x * 0.16, 5, 1) + 0.06 * noise(x * 0.6, 8, 1), sheet = (prof, mat, bump, cast, nu = 150, fine = 3) => {
    const pos = [], idx = [], m = prof.length - 1, nv = m * fine;
    // The foot of each sheet reaches down to the ground, wherever that is, or you can see right under the wall where the hill falls away
    for (let i = 0; i <= nu; i++) for (let k = 0; k <= nv; k++) { const u = i / nu, q = line(u), v = k / fine, a = prof[Math.min(m, Math.floor(v))], b = prof[Math.min(m, Math.floor(v) + 1)], t = v % 1, e = taper(u), n = bump(u * 42, k / nv) * e, d = MID + (lerp(a[0], b[0], t) - MID) * e + n, y = lerp(a[1], b[1], t), X = q.x + q.nx * d, Z = q.z + q.nz * d, Y = top - 0.5 * (1 - e) + (y > 0 ? y * e * crest(u * 42) : y) + n * 0.4; pos.push(X, a[1] < 0 && b[1] >= 0 ? lerp(Math.min(top + a[1], land.H(X, Z) - 0.8), Y, t) : Y, Z); if (i < nu && k < nv) { const o = i * (nv + 1) + k; idx.push(o, o + 1, o + nv + 1, o + 1, o + nv + 2, o + nv + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const o = new THREE.Mesh(g, mat); o.castShadow = !!cast; o.receiveShadow = true; scene.add(o); return o;
  };
  const iceMat = new THREE.MeshStandardMaterial({ color: 0x132b49, roughness: 0.2, metalness: 0.05, transparent: true, opacity: DARK, side: THREE.DoubleSide }), iceLit = { value: 0 };
  iceMat.onBeforeCompile = s => { // frozen meltwater: pale runs down the face, light caught along the edges
    s.uniforms.uIn = iceLit; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vI;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvI = position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vI; uniform float uIn;').replace('#include <opaque_fragment>', `float w = vI.x * 1.7 + .35 * sin(vI.y * 1.1 + vI.x * .7), run = (.5 + .5 * sin(w * 1.3 + sin(w * .37) * 3.)) * (.5 + .5 * sin(w * 4.1 + sin(w * 1.7) * 2.)) * (.55 + .45 * sin(vI.y * 1.6 + w * 2.3)), up = smoothstep(${(top - 0.5).toFixed(1)}, ${(top + 5).toFixed(1)}, vI.y), rim = pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.);
      outgoingLight += (vec3(.014,.034,.066) * (.5 + 1.1 * run) * (.5 + .9 * up) + vec3(.06,.12,.21) * rim) * (1. - .55 * uIn);\n#include <opaque_fragment>`); };
  const deep = flat(0x0a1626, { roughness: 0.6, side: THREE.DoubleSide }), rnd = seeded(5);
  sheet([[-1.0, -0.6], [-0.95, 0.9], [-0.5, 1.7], [0.6, 2.75], [1.9, 4.0], [3.1, 5.2]], iceMat, (x, v) => 0.34 * noise(x * 0.7, v * 5, 2) + 0.16 * noise(x * 2.1, v * 13, 5));
  sheet([[0.9, -0.6], [0.95, 0.3], [2.2, 1.6], [3.5, 2.9], [4.6, 4.2]], deep, () => 0);
  // From the windy side it is only a lumpy bank of snow. The lumps are their backs.
  const lump = Array.from({ length: 5 }, () => Array.from({ length: 40 }, () => [rnd() - 0.5, 0.25 + rnd() * 0.75, rnd() - 0.5])), backs = (x, v) => { let b = 0; const r0 = v * 9 - 0.5; for (let r = Math.floor(r0); r <= Math.floor(r0) + 1; r++) if (lump[r]) { const i0 = Math.floor(x / 1.25); for (let i = i0 - 1; i <= i0 + 1; i++) { const l = lump[r][i]; if (l) b = Math.max(b, l[1] * Math.exp(-(((x - (i + 0.5 + l[0] * 0.7) * 1.25) / 0.52) ** 2) - (((r0 - r - l[2] * 0.5) / 0.5) ** 2))); } } return 0.36 * b * smooth(0.1, 0.32, v) + (0.9 * noise(x * 0.17, v * 3.5, 9) + 0.35 * noise(x * 0.5, v * 10, 3)) * smooth(0, 0.2, v); };
  sheet([[3.1, 5.2], [3.9, 5.5], [5.3, 4.8], [6.9, 3.0], [8.7, 0.5], [10.8, -3.0], [13.4, -7.4], [17, -13.4]], snowRock({ detail: 1, level: 0.2 }), backs, true, 230, 6);
  // The people in it: side by side, all facing away from the wind
  const seats = []; for (let r = 0; r < 4; r++) for (let i = 0; i < 38; i++) { const u = (i + 0.5 + (r & 1) * 0.5 + (rnd() - 0.5) * 0.5) / 39, q = line(u), e = taper(u), d = MID + (0.35 + r * 1.22 + (rnd() - 0.5) * 0.45 - MID) * lerp(0.1, 1, e); if (e < 0.72 + r * 0.05) continue; seats.push({ x: q.x + q.nx * d, y: top - 0.1 + (r * 1.2 + (rnd() - 0.5) * 0.3) * e * crest(u * 42), z: q.z + q.nz * d, yaw: Math.atan2(q.nx, q.nz) + (rnd() - 0.5) * 0.75, s: (0.8 + rnd() * 0.4) * lerp(0.6, 1, e) }); }
  const uniforms = { ...U, uLit: { value: -1 }, uFrom: { value: V(...[PLACE.fire3[0], top, PLACE.fire3[1]]) } };
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: `varying vec3 vL, vN, vW; varying float vS; void main(){ vL = position; vec4 w = instanceMatrix * vec4(position, 1.); vS = fract(instanceMatrix[3].x * 7.31 + instanceMatrix[3].y * 3.7); vN = normalize(mat3(instanceMatrix) * normal); vW = instanceMatrix[3].xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `varying vec3 vL, vN, vW; varying float vS; uniform float uTime, uLit; uniform vec3 uFrom; void main(){
      float d = distance(vW, uFrom), on = smoothstep(0., 1.6, uLit - d * .16 - vS * .5), br = .62 + .38 * sin(uTime * .95 - .4); vec3 hv = vL - vec3(0., .5, -.34); float hd = dot(hv, hv);
      vec3 c = vec3(.012,.028,.052) * (.5 + .7 * max(vN.y, 0.)) + vec3(.02,.045,.08) * max(-vN.z, 0.) * .5;
      c += on * (.35 + .65 * br) * (vec3(1., .46, .13) * exp(-hd * 34.) * 3.4 + vec3(1., .33, .07) * exp(-hd * 7.) * .55 * max(.25, dot(vN, normalize(vec3(0., .25, -.55) - vL * vec3(1., .6, 1.) + 1e-4)))); gl_FragColor = vec4(c, 1.); }` });
  const crowd = new THREE.InstancedMesh(geo, mat, seats.length), M = new THREE.Matrix4(); crowd.visible = false; scene.add(crowd); // the ice hides them until it is lit
  seats.forEach((q, i) => crowd.setMatrixAt(i, M.compose(V(q.x, q.y, q.z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), q.yaw), V(q.s, q.s, q.s)))); crowd.computeBoundingSphere();
  return { uniforms, iceMat, crowd, count: seats.length, line, lit: false, light() { if (!this.lit) { this.lit = crowd.visible = true; uniforms.uLit.value = 0; } }, update(dt) { if (this.lit) { uniforms.uLit.value += dt; iceLit.value = smooth(0, 4, uniforms.uLit.value); iceMat.opacity = lerp(DARK, 0.3, iceLit.value); } }, top: (x, z) => { const u = (x - A[0]) / (C[0] - A[0]); if (u <= 0 || u >= 1) return -99; const q = line(u), d = (x - q.x) * q.nx + (z - q.z) * q.nz; return d < -1.4 || d > 9 ? -99 : top + 5.8 * taper(u) * smooth(-1.4, 0.5, d) * smooth(9, 5, d); } };
};

// ---------- ice by the first fire ----------
export const makeShards = (scene, land, geo) => {
  const rnd = seeded(11), ice = new THREE.MeshStandardMaterial({ color: 0x8fc4f2, roughness: 0.3, transparent: true, opacity: 0.6, emissive: 0x143f6e, emissiveIntensity: 0.4, flatShading: true }), all = new THREE.Group(); scene.add(all);
  const inner = new THREE.MeshStandardMaterial({ color: 0x24507f, roughness: 0.2, transparent: true, opacity: 0.74, emissive: new THREE.Color(0.006, 0.022, 0.055), flatShading: true });
  const shard = (x, z, w, h, tilt, yaw, mat = ice) => { let g = new THREE.CylinderGeometry(w * 0.32, w, h, 6, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 9.1 + p.getY(i) * 5.3 + p.getZ(i) * 7.7 + x * 3); p.setX(i, p.getX(i) * (1 + n * 0.16)); p.setZ(i, p.getZ(i) * (1 - n * 0.16)); if (p.getY(i) > h * 0.4) p.setY(i, p.getY(i) + n * h * 0.16); } g = g.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, mat); m.position.set(x, land.H(x, z) + h * 0.34, z); m.rotation.set(tilt, yaw, tilt * 0.7); m.castShadow = h > 0.5; all.add(m); };
  for (const a of [[-3.05, -1.0, 0.5, 2.3, -0.13, 0.4], [-3.35, -1.95, 0.46, 1.9, 0.1, 1.4], [-2.75, -2.6, 0.42, 1.35, 0.2, 2.2], [-2.6, -0.35, 0.34, 0.95, -0.35, 0.9], [-1.75, -3.45, 0.36, 1.1, 0.25, 0.2], [-3.5, -2.9, 0.3, 0.8, -0.2, 1.9], [-2.2, -0.1, 0.22, 0.55, 0.5, 2.7]]) shard(...a);
  for (let i = 0; i < 16; i++) { const a = rnd() * TAU, r = 0.7 + rnd() * 1.9, w = 0.05 + rnd() * 0.13; shard(-2.3 + Math.cos(a) * r, -1.4 + Math.sin(a) * r, w, w * 1.7, rnd() * 2 - 1, rnd() * 6); }
  // The next one, still in there
  shard(-4.9, -3.6, 1.25, 2.9, 0.05, 0.3, inner); shard(-6.0, -3.0, 0.9, 2.2, -0.1, 1.1, inner); shard(-5.5, -5.1, 0.7, 1.6, 0.12, 2.1, inner);
  const glow = { uK: { value: 0 } }, who = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: glow, vertexShader: 'varying vec3 vL, vN; void main(){ vL = position; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 vL, vN; uniform float uK; void main(){ vec3 hv = vL - vec3(0., .5, -.36); float hd = dot(hv, hv); vec3 toward = normalize(vec3(0., .25, -.55) - vL * vec3(1., .6, 1.) + 1e-4), c = vec3(.012,.026,.052) * (.5 + .9 * max(vN.y, 0.));
      c += uK * (vec3(1., .46, .13) * exp(-hd * 30.) * 3. + vec3(1., .34, .08) * exp(-hd * 6.5) * .5 * (.3 + .7 * max(dot(normalize(vL * vec3(1., .3, 1.) + 1e-4), -toward), 0.))); gl_FragColor = vec4(c, 1.); }` }));
  who.position.set(-4.9, land.H(-4.9, -3.6) + 0.02, -3.6); who.rotation.y = -0.75; who.scale.setScalar(0.95); all.add(who);
  // The crack that ends the game: a few bright lines across the face of the ice, turned towards the last camera
  const at = V(-4.9, land.H(-4.9, -3.6) + 0.95, -3.6), n = V(0.86, 0.12, -0.5).normalize(), sx = V(0, 1, 0).cross(n).normalize(), sy = n.clone().cross(sx), pts = [], o = at.clone().addScaledVector(n, 1.12);
  for (let b = 0; b < 7; b++) { let a = b / 7 * TAU + rnd() * 0.6, x = 0, y = 0; for (let i = 0; i < 6; i++) { const L = 0.1 + rnd() * 0.17, x1 = x + Math.cos(a) * L, y1 = y + Math.sin(a) * L; pts.push(o.clone().addScaledVector(sx, x).addScaledVector(sy, y), o.clone().addScaledVector(sx, x1).addScaledVector(sy, y1)); x = x1; y = y1; a += (rnd() - 0.5) * 1.3; } }
  const crack = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: new THREE.Color(3, 3.8, 5) })); crack.visible = false; crack.renderOrder = 7; all.add(crack);
  return { ice, inner, who, glow, crack, at };
};

// ---------- the hut ----------
// Boards: a gap between each, no two quite the same brown, grain along them. Upright on walls; along the hut on the floor and the roof.
const boards = color => {
  const m = flat(color); m.onBeforeCompile = s => {
    s.uniforms.tN = U.tN; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vF = abs(normal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vF;\n${NOISE}`).replace('#include <color_fragment>', `
      float lying = step(.5, vF.y), end = step(.5, vF.x), u = mix(mix(vP.x, vP.z, end), vP.x, lying), v = mix(vP.y, vP.z, lying), b = u / .31, id = floor(b), f = fract(b);
      float gap = smoothstep(0., .03, f) * smoothstep(1., .97, f), grain = N1(vec3(u * 16., v * 1.5, id * 3.7)), streak = vn(vec3(u * 95., v * 2.6, id));
      diffuseColor.rgb *= (.60 + .55 * h31(vec3(id, end * 3., lying * 7.))) * (.50 + .85 * grain + .22 * streak) * mix(.12, 1., gap);`);
  };
  m.customProgramCacheKey = () => 'boards'; return m;
};
export const makeHut = (scene, land) => {
  const [cx, cz] = PLACE.hut, y = 66.36, hut = new THREE.Group(), wood = boards(0x7d6a56), roof = boards(0x55463a), dark = flat(0x3a2a1e), stone = flat(0x4a505c), W = 5.4, D = 4.6, HH = 2.9, T = 0.16, dx = PLACE.door[0] - cx; hut.position.set(cx, y, cz); scene.add(hut);
  box(hut, stone, W + 0.5, 0.7, D + 0.5, 0, -0.33, 0); box(hut, wood, W, 0.06, D, 0, 0.02, 0);
  const wall = (w, h, d, x, yy, z) => box(hut, wood, w, h, d, x, yy, z), f = D / 2, half = W / 2, dw = 0.75, dh = 2.55;
  // front, with a doorway and a lit window; back, with a window onto the valley and a door that won't open
  const pane = (x, z, w, h, yy, zz) => { const edges = [x - w / 2, x + w / 2]; return { edges, w, h, yy, z: zz }; }, holes = { front: [[dx - dw, dx + dw, 0, dh], [1.15, 2.05, 1.15, 2.05]], back: [[-1.35, -0.1, 1.0, 2.15]] };
  const pierce = (list, z) => { let x = -half; for (const [a, b, lo, hi] of list) { if (a > x) wall(a - x, HH, T, (a + x) / 2, HH / 2, z); if (lo > 0) wall(b - a, lo, T, (a + b) / 2, lo / 2, z); wall(b - a, HH - hi, T, (a + b) / 2, (HH + hi) / 2, z); x = b; } wall(half - x, HH, T, (half + x) / 2, HH / 2, z); };
  pierce(holes.front, f); pierce(holes.back, -f); for (const s of [-1, 1]) { box(hut, wood, T, HH, D, s * half, HH / 2, 0); for (let i = 0; i < 5; i++) box(hut, dark, W * (1 - i * 0.2), 0.32, T, 0, HH + 0.16 + i * 0.32, s * f); }
  const roofSnow = snowRock({ detail: 0.4, level: 0.1 }), a = Math.atan2(1.65, half); for (const s of [-1, 1]) { box(hut, roof, half / Math.cos(a) + 0.55, 0.14, D + 1, s * (half / 2 + 0.16), HH + 0.8, 0, 0, 0, -s * a); const n = new THREE.Mesh(new THREE.BoxGeometry(half / Math.cos(a) + 0.6, 0.36, D + 1.1, 10, 2, 10), roofSnow); n.position.set(s * (half / 2 + 0.18), HH + 1.02, 0); n.rotation.z = -s * a; n.castShadow = n.receiveShadow = true; hut.add(n); }
  for (const [a, b, lo, hi] of [holes.front[1], holes.back[0]]) { const z = a > 0 ? f : -f; box(hut, dark, 0.05, hi - lo, 0.2, (a + b) / 2, (lo + hi) / 2, z); box(hut, dark, b - a, 0.05, 0.2, (a + b) / 2, (lo + hi) / 2, z); }
  const glass = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 2.3, 0.7), transparent: true, opacity: 0.9 }), g = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), glass); g.position.set(1.6, 1.6, f + 0.02); hut.add(g);
  box(hut, dark, 1.2, 2.2, 0.1, 1.45, 1.1, -f + 0.12); box(hut, wood, 1.1, 0.12, 0.06, 1.45, 0.8, -f + 0.2); box(hut, wood, 1.1, 0.12, 0.06, 1.45, 1.6, -f + 0.2); // the back door, blocked by what has blown in around it
  const drift = new THREE.Mesh(new THREE.PlaneGeometry(2.3, 1.5, 30, 20).rotateX(-Math.PI / 2).translate(0, 0, 0.75), roofSnow), dp = drift.geometry.attributes.position; for (let i = 0; i < dp.count; i++) { const x = dp.getX(i), z = dp.getZ(i); dp.setY(i, 0.02 + 0.66 * Math.max(0, 1 - Math.abs(x / 1.15) ** 2.4) * Math.exp(-((z / 0.5) ** 1.5)) * (1 + 0.16 * Math.sin(x * 4.3 + 1) + 0.1 * Math.sin(z * 8 + x * 5))); }
  drift.geometry.computeVertexNormals(); drift.position.set(1.42, 0, -f + 0.1); drift.receiveShadow = true; hut.add(drift);
  // two of everything
  const table = [-0.72, -1.35]; box(hut, dark, 1.5, 0.07, 0.75, table[0], 0.82, table[1]); for (const [i, j] of [[-0.65, -0.3], [0.65, -0.3], [-0.65, 0.3], [0.65, 0.3]]) box(hut, dark, 0.08, 0.82, 0.08, table[0] + i, 0.41, table[1] + j);
  for (const i of [-0.5, 0.5]) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), flat(0x6b5a48, { side: THREE.DoubleSide })); b.position.set(table[0] + i, 0.98, table[1] + 0.12); hut.add(b); const s = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 0.42, 10), dark); s.position.set(table[0] + i * 1.5, 0.22, table[1] + 0.85); s.castShadow = true; hut.add(s); }
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.13, 0.16, 12), flat(0x8a6a3a, { metalness: 0.4, roughness: 0.5 })); lampBase.position.set(table[0], 0.93, table[1]); hut.add(lampBase);
  const staffMat = flat(0x5a3f28), left = -half + 0.12; for (const z of [0.55, -0.15]) box(hut, staffMat, 0.14, 0.05, 0.05, left + 0.05, 1.95, z);
  const scarf = new THREE.Group(); hut.add(scarf); for (const [long, z, out, k] of [[1.15, 0.47, 0.07, 1.3], [0.8, 0.62, 0.12, 4]]) { // hung over the peg: narrow at the top, in folds
    const c = new THREE.PlaneGeometry(0.3, long, 16, 14).rotateY(Math.PI / 2), p = c.attributes.position; for (let i = 0; i < p.count; i++) { const v = 0.5 - p.getY(i) / long, w = p.getZ(i); p.setXYZ(i, left + out + 0.028 * Math.sin(w * 42 + k + v * 1.5) * smooth(0, 0.3, v) + 0.03 * v, 1.98 - v * long, z + (0.55 - z) * (1 - v) * 0.8 + w * lerp(0.42, 1, smooth(0, 0.5, v))); }
    c.computeVertexNormals(); const m = new THREE.Mesh(c, flat(0xa3262a, { side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; scarf.add(m); }
  for (const z of [1.15, 1.6]) box(hut, staffMat, 0.16, 0.06, 0.16, left + 0.06, 1.5, z); const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 2.3, 8), staffMat); staff.position.set(left + 0.2, 1.15, 1.15); staff.rotation.z = 0.08; staff.castShadow = true; hut.add(staff);
  const lamp = V(cx + table[0], y + 1.03, cz + table[1]); join(hut, [g, staff]);
  // Indoors he walks on the boards, a small step up from the snow
  const inside = (x, z, m = 0) => Math.abs(x - cx) < half - m && Math.abs(z - cz) < f - m, ground = land.H; land.H = (x, z) => inside(x, z, -0.05) ? Math.max(ground(x, z), y + 0.05) : ground(x, z);
  return { group: hut, lamp, scarf, staff, glass, window: V(cx + 1.6, y + 1.6, cz + f + 0.3), y, inside, door: V(PLACE.door[0], y, cz + f), dw, half, f, cx, cz, table: V(cx + table[0], y, cz + table[1]) };
};

// ---------- the sled ----------
// It runs towards +z. The runners curl up in front and hold a bar between them.
export const makeSled = scene => {
  const s = new THREE.Group(), w = flat(0x7a5433), m = flat(0x4a3220), iron = flat(0x2b2f38, { metalness: 0.5, roughness: 0.45 }), tube = (line, r, mat, x = 0, sides = 7) => { const o = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 30, r, sides), mat); o.position.x = x; o.castShadow = o.receiveShadow = true; s.add(o); };
  const run = lift => [[0.03, -0.82], [0.02, -0.4], [0.02, 0.2], [0.05, 0.62], [0.17, 0.92], [0.36, 1.03], [0.5, 0.94], [0.52, 0.82]].map(([y, z]) => V(0, y + lift, z));
  for (const x of [-0.31, 0.31]) { tube(run(0.02), 0.032, m, x); tube(run(-0.012).slice(0, 5), 0.017, iron, x, 5); for (const z of [-0.6, -0.02, 0.5]) box(s, m, 0.045, 0.24, 0.055, x, 0.15, z); }
  for (const z of [-0.6, -0.02, 0.5]) box(s, m, 0.68, 0.045, 0.07, 0, 0.255, z); const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.66, 8), m); bar.rotation.z = Math.PI / 2; bar.position.set(0, 0.52, 0.86); bar.castShadow = true; s.add(bar);
  for (let i = 0; i < 5; i++) box(s, w, 0.112, 0.028, 1.4 - 0.1 * Math.abs(i - 2), -0.256 + i * 0.128, 0.292, -0.05); tube([V(-0.2, 0.52, 0.86), V(-0.12, 0.42, 0.7), V(0.02, 0.34, 0.55), V(0.14, 0.42, 0.7), V(0.2, 0.52, 0.86)], 0.011, flat(0x9a7b4f), 0, 5);
  join(s); s.position.y = -50; scene.add(s); return s;
};

// ---------- snow in the air ----------
// Streaks blowing past the camera; they part and fade where someone is keeping the wind off
export const makeSnow = scene => {
  const n = 2600, g = new THREE.InstancedBufferGeometry(), seed = new Float32Array(n * 4), r = seeded(3); g.setAttribute('position', new THREE.Float32BufferAttribute([0, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, 0, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < seed.length; i++) seed[i] = r(); g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4)); g.instanceCount = n;
  const uniforms = { ...U, uAt: { value: V() }, uWind: { value: 9 }, uTravel: { value: 0 }, uAmt: { value: 1 }, uLee: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -999, 1, 1)) }, uLight: { value: new THREE.Vector4(0, -999, 0, 0) }, ...SUM };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: `attribute vec4 aSeed; uniform vec3 uAt; uniform float uTime, uWind, uTravel, uAmt; uniform vec4 uLee[8], uLight; varying float vA, vL; varying vec3 vC; varying vec2 vQ; ${GATE}
    void main(){ vec3 B = vec3(34., 15., 38.); float sp = .7 + .6 * aSeed.w; vec3 p = aSeed.xyz * B; p.z -= uTravel * sp; p.y -= uTime * (.5 + aSeed.w * .5); p.x += sin(uTime * (.6 + aSeed.w) + aSeed.x * 40.) * .5; p = mod(p - uAt + B * .5, B) - B * .5 + uAt;
      float calm = 0.; for (int i = 0; i < 8; i++) { float a = uLee[i].y - p.z, c = p.x - uLee[i].x; float k = smoothstep(-1., .6, a) * smoothstep(uLee[i].w, uLee[i].w * .4, a) * smoothstep(uLee[i].z * 1.3, uLee[i].z * .6, abs(c)); calm = max(calm, k); p.x += sign(c) * smoothstep(-2., 0., a) * smoothstep(uLee[i].w, 0., a) * smoothstep(uLee[i].z * 1.5, 0., abs(c)) * .7; }
      vec3 vel = vec3(.04, -.07, -1.) * (.02 + uWind * .032 * sp); vec4 v0 = viewMatrix * vec4(p, 1.), v1 = viewMatrix * vec4(p + vel, 1.); vec4 v = mix(v0, v1, position.x); vec2 dir = normalize(v1.xy - v0.xy + 1e-5); float w = (.008 + .0115 * aSeed.x) * (1. + step(.94, aSeed.y)), seed = thawed(p, beyond(p)), few = step(.93, aSeed.z); if (seed > .5) { w = .026 * few; v = v0; } vL = seed > .5 ? 0. : length(v1.xy - v0.xy) / w; v.xy += /* no snow in summer, but now and then a seed floats by */ vec2(-dir.y, dir.x) * position.y * w + dir * (position.x - .5) * w;
      float d = -v.z; vA = uAmt * (1. - calm * .92) * smoothstep(.5, 2., d) * smoothstep(24., 9., d) * .5; vec3 q = p - uLight.xyz; vC = vec3(.40,.50,.70) * .55 + vec3(1., .45, .14) * uLight.w * 2.2 / (dot(q, q) + .7); if (seed > .5) { vC = vec3(1.,.97,.84) * .9; vA = few * smoothstep(.5, 2., d) * smoothstep(24., 9., d); } vQ = position.xy; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying float vA, vL; varying vec3 vC; varying vec2 vQ; void main(){ float r = 2. * length(vec2(max(abs(vQ.x - .5) * (vL + 1.) - vL * .5, 0.), vQ.y)); gl_FragColor = vec4(vC * vA * smoothstep(1., .2, r), 1.); }` })); // a round flake, drawn out as far as the wind carries it in a moment
  m.frustumCulled = false; m.renderOrder = 5; scene.add(m); return { m, uniforms };
};
// Sparks and puffs: small additive dots with a life
export const makeSparks = (scene, max = 220) => {
  const g = new THREE.BufferGeometry(), pos = new Float32Array(max * 3).fill(-999), col = new Float32Array(max * 4), P = [], cv = document.createElement('canvas'); cv.width = cv.height = 32; const q = cv.getContext('2d'), rg = q.createRadialGradient(16, 16, 0, 16, 16, 16); rg.addColorStop(0, '#fff'); rg.addColorStop(0.35, 'rgba(255,255,255,.45)'); rg.addColorStop(1, 'rgba(255,255,255,0)'); q.fillStyle = rg; q.fillRect(0, 0, 32, 32);
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aCol', new THREE.BufferAttribute(col, 4));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { tDot: { value: new THREE.CanvasTexture(cv) }, uH: { value: 900 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute vec4 aCol; varying vec3 vC; uniform float uH; void main(){ vC = aCol.rgb; vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; gl_PointSize = aCol.a * uH / max(-v.z, .1); }', fragmentShader: 'varying vec3 vC; uniform sampler2D tDot; void main(){ gl_FragColor = vec4(vC * texture2D(tDot, gl_PointCoord).a, 1.); }' })); m.frustumCulled = false; m.renderOrder = 6; scene.add(m);
  let next = 0;
  return { m, spawn(at, vel, life, size, color, grav = 0) { P[next] = { p: at.clone(), v: vel.clone(), t: 0, life, size, color, grav }; next = (next + 1) % max; },
    update(dt, H) { m.material.uniforms.uH.value = H; for (let i = 0; i < P.length; i++) { const p = P[i]; if (!p) continue; p.t += dt; const k = 1 - p.t / p.life; if (k <= 0) { pos[i * 3 + 1] = -999; P[i] = null; continue; } p.v.y += p.grav * dt; p.p.addScaledVector(p.v, dt); p.p.toArray(pos, i * 3); const f = Math.min(1, p.t * 12) * k; col[i * 4] = p.color[0] * f; col[i * 4 + 1] = p.color[1] * f * (0.6 + 0.4 * k); col[i * 4 + 2] = p.color[2] * f; col[i * 4 + 3] = p.size; } g.attributes.position.needsUpdate = g.attributes.aCol.needsUpdate = true; } };
};
