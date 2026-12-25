// Lofi, and the giant, who is the same person four thousand times larger
import * as THREE from 'three';
import { BONES, STRIDE } from '../shape.js';
import { solve, loadYeti, LEG } from '../lofi.js';
import { U, NOISE } from '../glsl.js';
import { HEAD, EYE, MITT, clamp, lerp, smooth } from './shape.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), Q = () => new THREE.Quaternion(), turn = (x, y = 0, z = 0) => Q().setFromEuler(new THREE.Euler(x, y, z, 'YXZ')), TAU = Math.PI * 2, UPW = V(0, 1, 0);
const ID = Object.fromEntries(BONES.map(([n], i) => [n, i])), WRIST = [V(0.585, 0.885, -0.027), V(-0.585, 0.885, -0.027)];

export const loadLofi = async () => { const [trunk, head, headlow, mitt] = await Promise.all(['trunk', 'head', 'headlow', 'mitt'].map(loadYeti)); return { trunk, head, headlow, mitt }; };

// ---------- fur and skin ----------
// gFur: where the back of his hand turns into fur.
// uFine: how much thinner each hair is than on small Lofi. uWarm: a light from below, xyz towards it, w how strong. uCut: a ball with none of his fur in it, and with none of the giant at all.
// hand: the joints of a hand, for the creases across them and the prints on the tips of his fingers.
const HANDY = /* glsl */`
  uniform vec4 uJ[8]; uniform vec3 uD[8]; uniform float uTip[8]; float gCrease = 0., gPrint = 0.;
  void handy(vec3 p, vec3 n){
    float w = N1(p * 75.), w2 = N1(p * 190. + 9.), back = smoothstep(.15, -.45, n.y), px = length(fwidth(p)), fine = smoothstep(.0011, .0005, px), rough = smoothstep(.005, .002, px); // from further off they would only flicker
    for (int i = 0; i < 8; i++) {
      vec3 e = p - uJ[i].xyz; float d = dot(e, uD[i]), r = uJ[i].w, on = smoothstep(r * 1.5, r * 1.1, length(e - uD[i] * d)); if (on <= 0.) continue;
      float q = d + (w - .47) * .010 + (w2 - .47) * .004, a = q - .0052, b = q + .0060, c = q - .0112, one = exp(-q * q * 3.6e5); // one clean fold in the palm, a few crooked ones over the knuckle
      gCrease += rough * on * (i % 2 == 1 ? one * mix(.8, smoothstep(.30, .52, w2), back) + back * (.75 * exp(-a * a * 5e5) * smoothstep(.36, .56, w2) + .65 * exp(-b * b * 5e5) * smoothstep(.56, .40, w2) + .4 * exp(-c * c * 6e5) * smoothstep(.40, .60, w)) : one * .5 * (1. - back));
      if (i % 2 == 1) { vec3 v = e - uD[i] * uTip[i], m = normalize(uD[i] * .9 + vec3(0., .45, 0.)), side = normalize(cross(uD[i], vec3(0., 1., 0.))); vec2 u = vec2(dot(v, side), dot(v, cross(m, side))); float f = length(u * vec2(1.25, .80) + vec2(0., .004)) + (N1(vec3(u * 48., float(i))) - .47) * .017; gPrint += fine * smoothstep(.10, .62, dot(normalize(v), m)) * cos(f * 3100.) * (.55 + .9 * w2); }
    }
  }`;
// His shadow is drawn with what draws every other shadow. Left to itself, Three gives soft hair a shader of its own for that, and the plain one, which the title then doesn't have yet, stops it for a second.
const shade = new THREE.MeshDepthMaterial(); Object.defineProperty(shade, 'alphaTest', { get: () => 0, set() { /* Three sets it before every shadow */ } });
export const furry = (shell, own, hand = null) => {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.92, alphaToCoverage: true }); // each hair may cover a part of a point
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uShell: { value: shell }, ...own, ...hand }, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float kind, fluff; varying vec3 vKs, vP, vB, vWn, vWp; uniform float uShell, uLong; uniform vec3 uBlow;')
      .replace('#include <begin_vertex>', `vec3 transformed = position; vKs = vec3(step(.5, kind) * step(kind, 1.5), step(1.5, kind) * step(kind, 4.5), step(4.5, kind)); vP = position; vB = normal; float len = uLong * step(kind, .5) * fluff; transformed += normalize(normal + (vec3(0., -.5, 0.) + uBlow) * uShell) * len * uShell;`)
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWn = normalize(mat3(modelMatrix) * objectNormal); vWp = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vKs, vP, vB, vWn, vWp; float vK = 0., gFur = 0.; uniform float uShell, uFine, uSelf, uFrost, uAlbedo, uBig, uSoft; uniform vec4 uWarm, uCut, uLeak; uniform vec3 uFill;\n${NOISE}\n${hand ? HANDY : ''}`)
      .replace('#include <color_fragment>', `
        if (uCut.w > 0. && (uShell > 0. || uBig > 1.) && distance(vWp, uCut.xyz) < uCut.w) discard; float bare = vKs.x + vKs.y + vKs.z; vK = 1. - bare > max(vKs.x, max(vKs.y, vKs.z)) ? 0. : vKs.x > max(vKs.y, vKs.z) ? 1. : vKs.y > vKs.z ? 2. : 5.;
        float vHair = 0., isFur = 1. - smoothstep(.2, .6, bare), clump = vn(vP * vec3(17., 6., 17.) + 3.);
        if (uShell > 0.) { vec3 q = vP * uFine;
          float hair = (N1(vec3(q.x * 215., q.y * 38., q.z * 215.)) - .47) * 1.35 + (N1(vec3(q.x * 62., q.y * 14., q.z * 62.) + 4.) - .47) * .95 + (clump - .5) * .30; vHair = hair; float slant = smoothstep(.5, 1., 1. - abs(dot(normalize(vNormal), normalize(vViewPosition)))), over = hair + .42 - uShell * (.84 + .55 * slant), wide = fwidth(hair); // over: how far the hair reaches through this layer. Less at the outline, or the layers show as steps
          if (slant > .02) over += slant * (N1(vec3(q.x * 430., q.y * 90., q.z * 430.) + uShell * 23.) - .47); // and there no two hairs are equally long, or the layers show as stripes
          if (uSoft > .5) { over = over / (max(wide, .02) + .11 * slant) + .5; if (isFur < .5 || over < .06) discard; diffuseColor.a = min(over, 1.); } // the edge of a hair, soft across one point
          else if (isFur < .5 || over + (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uShell * 145.3, vec2(.06711056, .00583715)))) - .5) * .11 * slant < 0.) discard; }
        vec3 col = mix(vec3(.55,.61,.75), vec3(.97,.975,1.), .06 + .94 * pow(uShell, .8)) * (.90 + .12 * clump + .20 * vHair);
        float mottled = vn(vP * 30.) * .6 + vn(vP * 90.) * .4;
        if (vK > .5) { col = vec3(.125,.265,.60) * (.80 + .40 * mottled); if (uBig > 1.) col = mix(col, vec3(.72,.83,.97), smoothstep(.52, .70, N1(vP * 15. + 2.) * .55 + N1(vP * 60.) * .30 + .17 * normalize(vWn).y) * .7); }
        ${hand ? 'handy(vP, normalize(vB)); col *= (1. - .42 * min(gCrease, 1.)) * (1. + .11 * gPrint) * (.86 + .30 * N1(vP * 70. + 7.)); float strand = N1(vec3(vP.xy * 190., vP.z * 26.)); gFur = smoothstep(-.036, -.008, vP.z + (strand - .47) * .06); col = mix(col, vec3(.70,.75,.87) * (.72 + .62 * strand), gFur);' : ''}
        if (vK > 1.5) col = vec3(.54,.56,.63) * (.9 + .2 * mottled);
        if (vK > 4.5) col = vec3(.10,.20,.45);
        diffuseColor.rgb = mix(col, vec3(.62,.74,.92), uFrost * (.35 + .5 * vn(vP * 12.))) * uAlbedo; roughnessFactorHint = mix(.92, .62, step(.5, vK));`)
      // pores, wrinkles and frost on bare skin, so it holds up when he is two kilometres wide
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (vK > .5 && uShell < .001) { vec3 q = vP * uFine, sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float ht = ((N1(q * 26.) - .47) * .0040 + (N1(q * 95. + 3.) - .47) * .0016) * uBig${hand ? ' + (N1(vP * 240. + 5.) - .47) * .0011 - min(gCrease, 1.3) * .0013 + gPrint * .00011' : ''}, dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(ht) * r1 + dFdy(ht) * r2)); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = roughnessFactorHint;')
      .replace('#include <opaque_fragment>', `vec3 wn = normalize(vWn);
#ifdef GATED
        outgoingLight *= 1. - .40 * gB; // white fur in full sunlight would be nothing but white
#endif
        outgoingLight += diffuseColor.rgb * uFill * (.55 + .45 * wn.y) * uSelf + diffuseColor.rgb * vec3(1., .50, .20) * uWarm.w * (.10 + .90 * max(dot(wn, uWarm.xyz), 0.)) * mix(.55, 1., uShell + step(.5, vK));
        if (uLeak.w > .001) { float ld = distance(vWp, uLeak.xyz); vec3 onFur = diffuseColor.rgb * uLeak.w * vec3(1., .40, .13) * exp(-ld * ld * 26.) * .8; outgoingLight += mix(vK > .5 ? uLeak.w * vec3(1., .26, .06) * (exp(-ld * ld * 520.) * 4.2 + exp(-ld * ld * 130.) * .30) : onFur, onFur, gFur); } // his fingers glow where the light is close behind them\n#include <opaque_fragment>`);
    s.fragmentShader = s.fragmentShader.replace('void main() {', 'float roughnessFactorHint = .9;\nvoid main() {');
  };
  mat.customProgramCacheKey = () => hand ? 'furry-hand' : 'furry'; return mat;
};
// Only the furry part of a model, for the layers above the skin
const furOnly = geo => { const k = geo.attributes.kind, ix = geo.index.array, out = []; for (let i = 0; i < ix.length; i += 3) if (k.getX(ix[i]) < 0.5 || k.getX(ix[i + 1]) < 0.5 || k.getX(ix[i + 2]) < 0.5) out.push(ix[i], ix[i + 1], ix[i + 2]); const g = new THREE.BufferGeometry(); for (const n in geo.attributes) g.setAttribute(n, geo.attributes[n]); g.setIndex(out); return g; };
const coat = (geo, make, own, shells) => {
  const group = new THREE.Group(), hair = furOnly(geo); let every = 1;
  for (let i = 0; i <= shells; i++) { const m = make(i ? hair : geo, furry(i / shells, own)); m.castShadow = i === 0; m.customDepthMaterial = shade; m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = shells - i; group.add(m); } // the outermost layer first: what it covers needn't be painted
  return { group, thin(e) { if (e === every) return; every = e; group.children.forEach((m, i) => { m.visible = i === 0 || (e > 0 && (shells - i) % e === 0); }); } };
};

// Bare skin
const plain = q => { const n = q.attributes.position.count; q.setAttribute('kind', new THREE.Float32BufferAttribute(new Float32Array(n).fill(1), 1)); q.setAttribute('fluff', new THREE.Float32BufferAttribute(new Float32Array(n), 1)); return q; };

// ---------- the face ----------
// look: where he looks, in his own space. cross: both eyes on something right in front of them. lid: 1 calm, higher is wider awake, 0 shut. open: his mouth. smile: its corners.
export const makeFace = own => {
  const g = new THREE.Group(), shared = { uLook: { value: V(0, 0, -1) }, uPupil: { value: 0.53 }, uGlint: { value: Array.from({ length: 12 }, () => new THREE.Vector4()) }, uShine: { value: 1 }, uBowl: { value: 0 }, uWarm: own.uWarm, uFill: own.uFill, uAlbedo: own.uAlbedo };
  const eyeMat = new THREE.MeshStandardMaterial({ roughness: 0.22 }); eyeMat.onBeforeCompile = s => {
    Object.assign(s.uniforms, shared, { tN: U.tN }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vP, vWn;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = normalize(position); vWn = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vWn; uniform vec3 uLook, uFill; uniform float uPupil, uShine, uAlbedo, uBowl; uniform vec4 uGlint[12], uWarm;\n${NOISE}`)
      .replace('#include <color_fragment>', `vec3 vp = normalize(vP), lk = normalize(uLook), rt = normalize(cross(lk, vec3(0., 1., 0.))), uq = cross(rt, lk); float a = acos(clamp(dot(vp, lk), -1., 1.)), soft = clamp(fwidth(a), .004, .04), pup = smoothstep(uPupil + soft, uPupil - soft, a); vec2 at = vec2(dot(vp, rt), dot(vp, uq));
        diffuseColor.rgb = mix(vec3(.88,.90,.95) * mix(.62, 1., smoothstep(.62, .1, vP.y)), vec3(.004,.006,.014), pup) * uAlbedo;`)
      .replace('#include <opaque_fragment>', `vec3 wn = normalize(vWn); outgoingLight += diffuseColor.rgb * uFill * (.6 + .4 * wn.y) + diffuseColor.rgb * vec3(1., .5, .2) * uWarm.w * (.22 + .78 * max(dot(wn, uWarm.xyz), 0.));
        outgoingLight += uShine * vec3(1., .98, .95) * (smoothstep(.115, .085, length(at - vec2(.20, .22))) + .55 * smoothstep(.05, .035, length(at - vec2(-.20, -.21))));
        if (uBowl > .001) { vec2 b = (at - vec2(0., -.17)) / vec2(.36, .15); float r = length(b); outgoingLight += uBowl * pup * (vec3(.20,.30,.50) * smoothstep(1., .75, r) * (.35 + .65 * N1(vec3(at * 40., 1.))) + vec3(.55,.62,.75) * smoothstep(.10, .0, abs(r - .93)) * step(0., b.y) * .6); } // the valley, reflected
        for (int i = 0; i < 12; i++) if (uGlint[i].w > .001) { float d = length(at - uGlint[i].xy) / uGlint[i].z; outgoingLight += vec3(1., .55, .2) * uGlint[i].w * (smoothstep(1., .6, d) * 2.2 + exp(-d * d * .35) * .35) * pup; }
        #include <opaque_fragment>`);
  };
  const skin = furry(0, own), lidGeo = up => { const q = new THREE.SphereGeometry(EYE.r * 1.055, 40, 14, 0, TAU, up ? 0 : Math.PI / 2, Math.PI / 2); return plain(q); };
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x0b1a3c, roughness: 0.8 }), eyes = [1, -1].map(side => {
    const e = new THREE.Group(), ball = new THREE.Mesh(new THREE.SphereGeometry(EYE.r, 44, 30), eyeMat), top = new THREE.Mesh(lidGeo(true), skin), low = new THREE.Mesh(lidGeo(false), skin); e.position.set(side * EYE.x, EYE.y, EYE.z);
    for (const [lid, w] of [[top, 0.0058], [low, 0.0036]]) lid.add(new THREE.Mesh(new THREE.TorusGeometry(EYE.r * 1.05, w, 8, 60).rotateX(Math.PI / 2), w > 0.005 ? lashMat : lashMat)); // the dark line along the edge of the lid
    for (const m of [ball, top, low]) { m.frustumCulled = false; m.receiveShadow = false; e.add(m); } g.add(e); return { e, ball, top, low, side };
  });
  // The lips: two soft rolls that follow the muzzle, and the dark between them
  const NU = 40, NV = 14, muzzle = (x, y) => -0.14 - 0.163 * Math.sqrt(Math.max(0.03, 1 - (x / 0.2) ** 2 - ((y + 0.118) / 0.118) ** 2));
  const roll = () => { const q = new THREE.BufferGeometry(), n = (NU + 1) * (NV + 1), idx = []; for (let i = 0; i < NU; i++) for (let k = 0; k < NV; k++) { const o = i * (NV + 1) + k; idx.push(o, o + 1, o + NV + 1, o + 1, o + NV + 2, o + NV + 1); } q.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); plain(q); q.setIndex(idx); const m = new THREE.Mesh(q, skin); m.frustumCulled = false; g.add(m); return m; };
  // The dark lies on the muzzle and follows it, a little in front, or the white of his chin shows between the lips. Low down in the middle: his tongue.
  const NM = 8, upper = roll(), lower = roll(), inside = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: THREE.DoubleSide })); inside.frustumCulled = false; g.add(inside);
  { const n = (NU + 1) * (NM + 1), pos = new Float32Array(n * 3), col = [], idx = []; for (let i = 0; i <= NU; i++) for (let k = 0; k <= NM; k++) { const u = i / NU * 2 - 1, t = smooth(0.55, 0.9, k / NM) * smooth(0.75, 0.35, Math.abs(u)), o = i * (NM + 1) + k; col.push(lerp(0.0012, 0.030, t), lerp(0.0025, 0.034, t), lerp(0.009, 0.130, t)); if (i < NU && k < NM) idx.push(o, o + 1, o + NM + 1, o + 1, o + NM + 2, o + NM + 1); }
    inside.geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3)); inside.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); inside.geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3).map((_, i) => i % 3 === 2 ? -1 : 0), 3)); inside.geometry.setIndex(idx); }
  const shapeLips = (open, smile) => {
    const W = 0.172 - 0.018 * open, line = (u, up) => { const x = u * W, bow = 0.006 * Math.cos(u * 7.5) * (1 - u * u), y = (up ? -0.086 + 0.016 * open * (1 - u * u) + bow : -0.139 - 0.082 * open * (1 - Math.abs(u) ** 2.6) - bow * 0.4) + smile * (u * u - 0.25) * (up ? 1 : 1.12); return V(x, y, muzzle(x, y) - 0.007); };
    for (const [m, up] of [[upper, true], [lower, false]]) {
      const p = m.geometry.attributes.position, nn = m.geometry.attributes.normal, c = Array.from({ length: NU + 1 }, (_, i) => line(i / NU * 2 - 1, up));
      for (let i = 0; i <= NU; i++) { const u = i / NU * 2 - 1, a = c[Math.max(0, i - 1)], b = c[Math.min(NU, i + 1)], t = b.clone().sub(a).normalize(), out = V(c[i].x * 1.6, 0, c[i].z + 0.12).normalize(), v = t.clone().cross(out).normalize(); out.copy(v).cross(t).normalize(); const end = Math.sqrt(Math.max(0, 1 - Math.abs(u) ** 7)), ry = (up ? 0.0285 : 0.0305) * (0.62 + 0.38 * (1 - u * u)) * end, rz = 0.034 * (0.6 + 0.4 * (1 - u * u)) * end;
        for (let k = 0; k <= NV; k++) { const f = k / NV * TAU, q = c[i].clone().addScaledVector(v, Math.sin(f) * ry).addScaledVector(out, Math.cos(f) * rz), n = v.clone().multiplyScalar(Math.sin(f) / Math.max(ry, 1e-4)).addScaledVector(out, Math.cos(f) / Math.max(rz, 1e-4)).normalize(); q.toArray(p.array, (i * (NV + 1) + k) * 3); n.toArray(nn.array, (i * (NV + 1) + k) * 3); } }
      p.needsUpdate = nn.needsUpdate = true;
    }
    const p = inside.geometry.attributes.position; const reach = lerp(0.6, 0.95, smooth(0, 0.35, open)); for (let i = 0; i <= NU; i++) { const u = (i / NU * 2 - 1) * reach, a = line(u, true), b = line(u, false); for (let k = 0; k <= NM; k++) { const x = lerp(a.x, b.x, k / NM), y = lerp(a.y, b.y, k / NM); p.setXYZ(i * (NM + 1) + k, x, y, muzzle(x, y) - lerp(0.004, 0.014, smooth(0, 0.2, open))); } } p.needsUpdate = true; // closed, only the line where the lips meet is dark
  };
  const now = { open: -1, smile: 9 }, f = {
    group: g, look: V(0, 0, -1), cross: 0, kind: 0.1, lid: 1, open: 0, smile: 0.012, blink: 0, next: 2, shared, eyes,
    update(dt) {
      f.next -= dt; if (f.next < 0) { f.blink = 1; f.next = 2.4 + Math.random() * 4.5; } f.blink = Math.max(0, f.blink - dt * 5.2); const shut = Math.sin(Math.PI * Math.min(1, f.blink * 1.15)) ** 0.7 * (f.blink > 0 ? 1 : 0), L = shared.uLook.value.lerp(f.look, 1 - Math.exp(-dt * 12)).normalize(), k = Math.max(0, f.lid * (1 - shut));
      const top = lerp(-22, 17, Math.min(1, k)) + 27 * Math.max(0, k - 1) + L.y * 22 * Math.min(1, k), low = lerp(-22, -29, Math.min(1, k)) - 12 * Math.max(0, k - 1) + Math.min(0, L.y) * 10 * Math.min(1, k);
      for (const { ball, top: a, low: b, side } of eyes) { ball.rotation.y = side * f.cross; a.rotation.set(top * Math.PI / 180, 0, side * -f.kind * Math.min(1, k)); b.rotation.set(low * Math.PI / 180, 0, side * 0.03); }
      if (Math.abs(now.open - f.open) > 1e-3 || Math.abs(now.smile - f.smile) > 1e-4) { now.open = f.open; now.smile = f.smile; shapeLips(f.open, f.smile); }
    },
  };
  f.update(0); return f;
};

// ---------- hands ----------
const mittGeo = (geo, mirror) => { const g = geo.clone(); if (!mirror) return g; const p = g.attributes.position, n = g.attributes.normal, P = p.clone(), N = n.clone(); for (let i = 0; i < p.count; i++) { P.setX(i, -p.getX(i)); N.setX(i, -n.getX(i)); } g.setAttribute('position', P); g.setAttribute('normal', N); const ix = g.index.array.slice(); for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; } g.setIndex(new THREE.BufferAttribute(ix, 1)); return g; };
const makeMitt = (geo, own, mirror) => {
  const g = mittGeo(geo, mirror); plain(g); const s = mirror ? -1 : 1, bones = MITT.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), sk = new THREE.Skeleton(bones, MITT.map(M4)), J = MITT.map(([, a]) => V(a[0] * s, a[1], a[2])), D = MITT.map(([, a, b]) => V((b[0] - a[0]) * s, b[1] - a[1], b[2] - a[2]).normalize());
  const m = new THREE.SkinnedMesh(g, furry(0, own, { uJ: { value: J.slice(1).map((p, i) => new THREE.Vector4(p.x, p.y, p.z, MITT[i + 1][3])) }, uD: { value: D.slice(1) }, uTip: { value: MITT.slice(1).map(([, a, b]) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])) } }));
  m.bindMode = THREE.DetachedBindMode; m.bind(sk, M4()); m.castShadow = m.receiveShadow = true; m.customDepthMaterial = shade; m.frustumCulled = false; const root = new THREE.Group(); root.matrixAutoUpdate = false; root.add(m);
  return { root, m, sk, // curl: 0 flat, 1 a fist. The thumb closes on its own.
    set(curl, thumb = curl, spread = 0) { for (let f = 0; f < 4; f++) { const a = 1 + f * 2, b = a + 1, t = f === 3, c = t ? thumb : curl * (1 + (f - 1) * 0.06), ax = t ? V(-D[a].z * 0.75, 0.5 * s, D[a].x * 0.75).normalize() : V(D[a].z, 0, -D[a].x).normalize().negate(), q0 = Q().setFromAxisAngle(ax, c * (t ? 0.9 : 1.35)).premultiply(Q().setFromAxisAngle(UPW, (f - 1) * -0.16 * spread * s * (t ? 0 : 1))), q1 = Q().setFromAxisAngle(ax, c * (t ? 0.8 : 1.45));
      const A = M4().makeTranslation(J[a]).multiply(M4().makeRotationFromQuaternion(q0)).multiply(M4().makeTranslation(J[a].clone().negate())), B = A.clone().multiply(M4().makeTranslation(J[b]).multiply(M4().makeRotationFromQuaternion(q1)).multiply(M4().makeTranslation(J[b].clone().negate()))); bones[a].matrixWorld.copy(A); bones[b].matrixWorld.copy(B); } } };
};

// ---------- him ----------
const freshOwn = (fine = 1) => ({ uLong: { value: 0.072 }, uFine: { value: fine }, uFrost: { value: 0 }, uBlow: { value: V() }, uSelf: { value: 1 }, uAlbedo: { value: 1 }, uCut: { value: new THREE.Vector4() }, uLeak: { value: new THREE.Vector4(0, -999, 0, 0) }, uBig: { value: 1 }, uWarm: { value: new THREE.Vector4(0, -1, 0, 0) }, uFill: { value: V(0.055, 0.082, 0.14) } });
// A body to look at. It follows the bones of whoever drives it, so the giant can share small Lofi's.
export const makeBody = (geo, skeleton, { shells = 13, fine = 1, headShells = shells, detail = 'head' } = {}) => {
  const own = freshOwn(fine), group = new THREE.Group(), bind = (g, mat) => { const m = new THREE.SkinnedMesh(g, mat); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, M4()); return m; };
  const body = coat(geo.trunk, bind, own, shells), headAt = new THREE.Group(), hair = coat(geo[detail], (g, mat) => new THREE.Mesh(g, mat), own, headShells), face = makeFace(own), mitts = [makeMitt(geo.mitt, own, false), makeMitt(geo.mitt, own, true)]; // his right hand is on +x
  headAt.matrixAutoUpdate = false; headAt.add(hair.group, face.group); group.add(body.group, headAt, ...mitts.map(m => m.root));
  return { group, own, body, hair, face, mitts, headAt, layers: [1, 1], thin(e, h = e) { this.layers = [e, h]; body.thin(e); hair.thin(h); }, seat() { headAt.matrix.copy(skeleton.bones[ID.head].matrixWorld).multiply(M4().makeTranslation(...HEAD)); headAt.matrixWorldNeedsUpdate = true; } };
};

// Both hands held together in front of him with something small in them. shut: 0 held open, 1 closed over it.
export const CUP = V(0, 1.16, -0.47), LOOK = V(0, 1.58, -0.6); // carried, and held up to look into
export const HANG = V(0.45, 2.13, -0.04); // how far over his feet his right hand holds on to something above him
export const makeLofi = (geo, land, opts) => {
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), mats = bones.map(b => b.matrixWorld), skeleton = new THREE.Skeleton(bones, BONES.map(M4)), me = makeBody(geo, skeleton, opts), { group } = me;
  const palm = [0, 1].map(() => ({ up: V(), to: V() })), y = {
    ...me, me, skeleton, pos: V(), vel: V(), yaw: 0, carry: 0, shut: 0, lift: 0, bow: 0, roll: 0, offer: 0, lookYaw: 0, lookPitch: 0, cup: V(), cycle: 0, going: false, slope: 0, drop: 0, bank: 0, t: Math.random() * 9, feet: [0, 1].map(() => ({ p: V(), from: V(), yaw: 0, yaw0: 0, up: 0, pitch: 0, air: false, since: 0 })), onStep: null, floor: 0,
    put(x, z, yaw = 0) { y.pos.set(x, land.H(x, z), z); y.yaw = yaw; y.floor = y.pos.y; y.vel.set(0, 0, 0); y.going = false; y.drop = 0; y.feet.forEach((f, i) => { y.stand(i, f.p); f.yaw = yaw; f.up = f.pitch = 0; f.air = false; }); },
    stand(i, out) { const s = i ? -1 : 1, x = y.pos.x + Math.cos(y.yaw) * 0.17 * s, z = y.pos.z - Math.sin(y.yaw) * 0.17 * s; return out.set(x, land.H(x, z), z); },
    // tel: his right hand does something else, and only the left one holds the light. k: how much, at: where his wrist goes, to: where his fingers point, palm: where his palm faces, all in the world. Or hand: a function that works them out as he measures them himself, from where his head is in this very frame. twist: he puts his right shoulder forward. spin: he turns round on the spot, with quick small steps, and each foot goes where he will be facing.
    // air: he hangs by that hand, and his feet are off the ground. grip: what he holds on to, in the world. lean: which way he swings, x and z, about the angle. k: 0 his legs still stand, 1 they dangle. v: how fast it carries him. kick, swing: his legs, against each other and together.
    // want: speed and direction in the world. shut: hands closed over the light. lift: held up to look at. bow: head bent over it. roll: head tilted to one side. offer: hands open like a bowl, for somebody who looks into them.
    update(dt, { want = V(), carry = true, shut = 0, lift = 0, bow = 0, roll = 0, lean = 0, twist = 0, spin = false, face = null, offer = 0, tel = null, air = null } = {}) {
      y.t += dt; const slow = (a, b, k) => lerp(a, b, 1 - Math.exp(-dt * k)); y.carry = clamp(y.carry + (carry ? dt / 0.5 : -dt / 0.5), 0, 1); y.shut = slow(y.shut, shut, 5); y.lift = slow(y.lift, lift, 3.2); y.bow = slow(y.bow, bow, 3.2); y.roll = slow(y.roll, roll, 7); y.offer = slow(y.offer, offer, 3.2);
      y.vel.lerp(want, 1 - Math.exp(-dt * (want.lengthSq() > y.vel.lengthSq() ? 5 : 9))); if (y.vel.lengthSq() < 1e-4) y.vel.set(0, 0, 0);
      if (air) { y.going = false; y.vel.copy(air.v); y.vel.y = 0; } const speed = air ? 0 : Math.hypot(y.vel.x, y.vel.z), dx = speed > 0.05 ? y.vel.x / speed : -Math.sin(y.yaw), dz = speed > 0.05 ? y.vel.z / speed : -Math.cos(y.yaw), aimYaw = face != null ? face : speed > 0.15 ? Math.atan2(-dx, -dz) : y.yaw, off = Math.atan2(Math.sin(aimYaw - y.yaw), Math.cos(aimYaw - y.yaw)), turned = off * (1 - Math.exp(-dt * 8)); y.yaw += turned;
      // Each foot lands and stays put while he passes over it, then swings on to its next spot
      const run = smooth(0.9, 2, speed), stride = lerp(0.42, STRIDE, smooth(0.2, 1.6, speed)) * lerp(1, 1.25, smooth(2.2, 4, speed)) * lerp(1, 1.14, smooth(4.5, 5.9, speed)) * lerp(1, 1.22, smooth(5.9, 8.2, speed)), duty = lerp(0.64, 0.42, run), ahead = speed > 0.15 ? duty * stride : 0, phase = i => (y.cycle + i * 0.5) % 1, astray = i => y.stand(i, V()).distanceTo(y.feet[i].p) > (spin ? 0.05 : 0.16);
      if (!air && !y.going && (speed > 0.15 || astray(0) || astray(1))) { const lead = i => (y.feet[i].p.x - y.pos.x) * dx + (y.feet[i].p.z - y.pos.z) * dz; y.going = true; y.cycle = (duty + (lead(0) <= lead(1) ? 0 : 0.5)) % 1; }
      if (y.going) {
        const pace = Math.max(speed, spin ? 1.9 : 1.1) / (2 * stride); y.cycle = (y.cycle + pace * dt) % 1;
        y.feet.forEach((f, i) => {
          const a = phase(i), side = i ? -1 : 1; if (!f.air) { if (a < duty || !(speed > 0.15 || astray(i))) return; f.air = true; f.from.copy(f.p); f.since = a; f.yaw0 = f.yaw; }
          const landed = a < f.since, far = (landed || speed < 0.15 ? 0 : (1 - a) / pace * speed) + ahead, yaw = y.yaw + (spin && dt > 0 ? turned / dt * ((landed ? 0 : 1 - a) + duty / 2) / pace : 0), x = y.pos.x + dx * far + Math.cos(yaw) * 0.14 * side, z = y.pos.z + dz * far - Math.sin(yaw) * 0.14 * side, up = land.H(x, z);
          if (landed) { f.air = false; f.up = 0; f.p.set(x, up, z); f.yaw = yaw; y.onStep?.({ x, z, yaw: y.yaw, side: i, speed }); return; }
          const t = (a - f.since) / (1 - f.since), e = t * t * (3 - 2 * t); f.p.set(lerp(f.from.x, x, e), 0, lerp(f.from.z, z, e)); f.p.y = Math.max(lerp(f.from.y, up, e), land.H(f.p.x, f.p.z)); f.up = Math.sin(Math.PI * t ** 0.8) * lerp(0.07, 0.17, run); f.yaw = f.yaw0 + Math.atan2(Math.sin(yaw - f.yaw0), Math.cos(yaw - f.yaw0)) * e;
        });
        if (speed <= 0.15 && !y.feet.some((f, i) => f.air || astray(i))) y.going = false;
      }
      const R = Q().setFromAxisAngle(UPW, y.yaw); if (air) { const a = Math.hypot(air.lean.x, air.lean.z); if (a > 1e-5) R.premultiply(Q().setFromAxisAngle(V(air.lean.z / a, 0, -air.lean.x / a), a)); y.pos.copy(air.grip).sub(HANG.clone().applyQuaternion(R)); y.floor = y.pos.y; y.feet.forEach((f, i) => { y.stand(i, f.p); f.yaw = y.yaw; f.up = f.pitch = 0; f.air = false; }); }
      else { y.pos.x += y.vel.x * dt; y.pos.z += y.vel.z * dt; y.floor = lerp(y.floor, (y.feet[0].p.y + y.feet[1].p.y) / 2, 1 - Math.exp(-dt * 11)); y.pos.y = land.H(y.pos.x, y.pos.z); }
      y.slope = slow(y.slope, air ? 0 : land.H(y.pos.x + dx * 0.6, y.pos.z + dz * 0.6) - land.H(y.pos.x - dx * 0.6, y.pos.z - dz * 0.6), 5); y.bank = slow(y.bank, clamp(off * 0.3 * speed, -0.2, 0.2), 6);

      const go = clamp(speed / 1.8, 0, 1), base = lerp(y.pos.y, y.floor, 0.9), mid = y.cycle - duty / 2, bob = Math.cos(2 * TAU * mid) * lerp(0.018, -0.04, run) * go, sway = Math.cos(TAU * mid) * go, reach = Math.cos(TAU * y.cycle) * go, breath = Math.sin(y.t * 1.9), c = Math.cos(y.yaw), s = Math.sin(y.yaw);
      const back = R.clone().invert(), local = q => { if (air) return q.clone().sub(y.pos).applyQuaternion(back); const a = q.x - y.pos.x, b = q.z - y.pos.z; return V(a * c - b * s, q.y - base, a * s + b * c); }, tilt = -(0.05 + go * 0.1 + clamp(y.slope * 0.16, -0.12, 0.2) + lean);
      let hipY = 0.885 - go * 0.05 + bob, over = 0; const foot = [], toe = [];
      y.feet.forEach((f, i) => {
        const a = phase(i), t = (a - f.since) / (1 - f.since), u = a / duty, rolls = !y.going ? 0 : f.air ? 0.95 * (1 - smooth(0.1, 0.65, t)) + 0.3 * Math.sin(Math.PI * Math.min(1, t * 2)) - 0.3 * smooth(0.65, 1, t) : 0.95 * smooth(0.5, 1, u) - 0.3 * (1 - smooth(0, 0.16, u));
        f.pitch = lerp(f.pitch, rolls * go, 1 - Math.exp(-dt * 28)); const q = local(f.p), rel = y.yaw - f.yaw, fx = Math.sin(rel), fz = -Math.cos(rel), S = Math.sin(f.pitch), C = Math.cos(f.pitch), d = f.pitch > 0 ? 0.1 - 0.18 * C + 0.1 * S : -0.08, h = f.pitch > 0 ? 0.18 * S + 0.1 * C : 0.1;
        q.x += fx * d; q.z += fz * d; q.y += h + f.up; foot.push(q); toe.push(V(fx * C, -S, fz * C)); if (!f.air) over = Math.max(over, hipY - 0.06 - q.y - Math.sqrt(Math.max(0.04, (LEG * 0.985) ** 2 - (q.x - (i ? -0.165 : 0.165)) ** 2 - (q.z - 0.02) ** 2)));
      });
      if (air) { over = 0; [0, 1].forEach(i => { const side = i ? -1 : 1, a = (air.swing ?? 0) + side * (air.kick ?? 0) + 0.10 * side, l = LEG * (0.985 - 0.05 * Math.abs(a)); foot[i].lerp(V(side * 0.14, hipY - 0.02 - l * Math.cos(a), 0.05 + l * Math.sin(a)), air.k); toe[i].lerp(V(0, -0.80, -0.6), air.k).normalize(); }); }
      y.drop = lerp(y.drop, clamp(over, 0, 0.3), 1 - Math.exp(-dt * (over > y.drop ? (spin ? 12 : 35) : 9))); hipY -= y.drop; const sag = 0.92 - hipY;
      const p = {
        hips: V(sway * 0.03, hipY, 0.02 + lean * 0.25), hipsQ: turn(tilt * 0.35, reach * 0.14, sway * 0.05), chestQ: turn(tilt + breath * 0.008 - 0.1 * y.bow, twist - reach * 0.18, -sway * 0.05 + y.bank + y.roll * 0.18 + (air ? 0.17 * air.k : 0)),
        headQ: turn(clamp(tilt * 0.35 + y.lookPitch - 0.5 * y.bow, -1, 0.9), y.lookYaw - reach * 0.05, sway * 0.02 + y.bank * 0.4 + y.roll - (air ? 0.12 * air.k : 0)), foot, toe, knee: [V(0.12, 0.1, -1), V(-0.12, 0.1, -1)], elbow: [V(0.5, -0.2, 1), V(-0.5, -0.2, 1)],
        hand: [1, -1].map(side => { const arm = -side * reach; return V(side * (0.5 - go * 0.04), 0.9 - sag + Math.abs(arm) * 0.08 + run * 0.07, tilt * 0.5 - arm * 0.32 - 0.03 - run * 0.05); }),
      };
      // The light he carries sits in both hands, and his arms follow it. Walking barely moves it, the way you carry a full cup.
      const k = smooth(0, 1, y.carry), w = Math.sin(y.t * 2.1) * 0.006, hold = CUP.clone().lerp(LOOK, y.lift).add(V(tel ? -0.075 * tel.k : 0, w - sag * 0.6, tilt * 0.35)); y.hold = hold;
      if (k > 0) for (const i of [0, 1]) { const side = i ? -1 : 1, close = y.shut; p.hand[i].lerp(V(side * lerp(0.108, 0.094, close), hold.y - lerp(0.075, 0.055, close), hold.z + 0.085), k); p.elbow[i].lerp(V(side * 0.9, -1, 0.35), k); }
      const inner = q => air ? q.clone().applyQuaternion(back) : V(q.x * c - q.z * s, q.y, q.x * s + q.z * c); let does = null;
      if (tel?.hand) { // his head first, because he may be holding something against it. Then his arm, until his wrist is exactly where it should be
        solve(p, mats); does = tel.hand(mats[ID.head].clone().multiply(M4().makeTranslation(...HEAD)), q => { const r = local(q); if (!air) r.y += 0.03; return r; }, back); p.elbow[0].lerp(does.elbow, tel.k); const goal = p.hand[0].lerp(does.at, tel.k).clone();
        for (let n = 0; n < 3; n++) { solve(p, mats); p.hand[0].addScaledVector(goal.clone().sub(WRIST[0].clone().applyMatrix4(mats[ID.foreR])), tel.k); }
      } else if (tel) { does = { to: inner(tel.to), palm: inner(tel.palm) }; p.hand[0].lerp(local(tel.at), tel.k); p.elbow[0].lerp(V(1, -0.75, 0.5), tel.k); }
      solve(p, mats); y.seat();
      group.position.set(y.pos.x, base - (air ? 0 : 0.03), y.pos.z); group.quaternion.copy(R); group.updateMatrixWorld(true); y.cup.copy(hold).applyMatrix4(group.matrixWorld);
      // Hands: hanging, or cupped. Closed, one comes over the other like a lid.
      for (const i of [0, 1]) {
        const side = i ? -1 : 1, fore = mats[ID[i ? 'foreL' : 'foreR']], wrist = WRIST[i].clone().applyMatrix4(fore), along = wrist.clone().sub(V(side * 0.48, 1.14, 0.02).applyMatrix4(fore)).normalize(), z = smooth(0, 1, y.shut);
        const to = along.clone().lerp(V(-side * lerp(0.42, 0.5, z), lerp(0.14, 0.62, z), -1).normalize(), k).normalize(), up = V(-side, 0, -0.15).lerp(V(-side * lerp(0.55, 1.35, z), 1, lerp(0.1, 0.5, z)), k).normalize(); if (tel && !i) { to.lerp(does.to, tel.k).normalize(); up.lerp(does.palm, tel.k).normalize(); } // up: the way his palm faces
        const zz = to.clone().negate(), xx = up.clone().cross(zz).normalize(), yy = zz.clone().cross(xx); const root = y.mitts[i].root; root.matrix.makeBasis(xx, yy, zz).setPosition(wrist.clone().addScaledVector(zz, -0.075)); root.matrixWorldNeedsUpdate = true;
        const o = y.offer; if (tel && !i) y.mitts[i].set(lerp(0.42, does.curl ?? 0.72, tel.k), lerp(0.1, does.thumb ?? 0.62, tel.k), 0.05); else y.mitts[i].set(lerp(0.32, lerp(lerp(0.42, 0.30, o), 0.86, z), k), lerp(0.2, lerp(lerp(0.1, -0.06, o), 0.55, z), k), lerp(0.2, lerp(0.1, 1.3, o * (1 - z)), k));
      }
      return y;
    },
  };
  return y;
};

// ---------- the one who is holding it all ----------
export const K = 4000; // how much larger he is
export const makeGiant = (geo, scene, { shells = 18 } = {}) => {
  const flat = { H: () => 0, N: (x, z, e, out = V()) => out.set(0, 1, 0) }, g = makeLofi(geo, flat, { shells, detail: 'head', fine: 2.3 }), root = new THREE.Group(), inv = M4(); root.matrixAutoUpdate = false; root.add(g.group); root.visible = false; scene.add(root); g.put(0, 0, 0);
  g.mitts.forEach(m => { m.root.visible = false; }); g.own.uCut.value.set(0, 0, 0, 700); g.own.uBig.value = K; g.group.traverse(o => { if (o.isMesh) { o.castShadow = o.receiveShadow = false; if (o.material.userData) o.material.userData.under = true; } });
  g.body.group.visible = false; // only his face is ever seen; the rest of him is below the hills
  const big = { g, root, face: g.face, own: g.own,
    // at: where the hollow of his hands is. He faces south, into the valley.
    place(at = V()) { const c = g.hold.clone().applyQuaternion(g.group.quaternion).add(g.group.position); root.matrix.makeTranslation(at).multiply(M4().makeRotationY(Math.PI)).multiply(M4().makeScale(K, K, K)).multiply(M4().makeTranslation(c.negate())); root.updateMatrixWorld(true); },
    // One of his eyes in the world, or the point between them
    eye(side = 0) { return V(side * EYE.x, EYE.y, EYE.z).applyMatrix4(g.headAt.matrixWorld); },
    // Looks at a point in the world. side: which eye has to be right about it, when only that one can be seen.
    watch(p, side = 0) { inv.copy(g.headAt.matrixWorld).invert(); g.face.look.copy(p).applyMatrix4(inv).sub(V(side * EYE.x, EYE.y, EYE.z)).normalize(); },
  };
  return big;
};
