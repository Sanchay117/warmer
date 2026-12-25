// The sky: six fingers closed over the valley. The night is the inside of his hands, the stars are frost on his skin,
// the moon is a gap between two fingers. North is -z, where the fingertips come down and where he looks in from.
import * as THREE from 'three';
import { clamp, lerp, smooth, noise, fbm } from './shape.js';
import { U, NOISE } from '../glsl.js';
import { SUM, GATE, SUMMER, LEAVE } from './summer.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), Q = () => new THREE.Quaternion(), RAD = Math.PI / 180, AXZ = V(0, 0, 1);
export const seeded = s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296;
const N = 6, NB = 10, NS = 140, NA = 52, RX = 450, RY = 430, RZ = 470, JOINT = [0.36, 0.67], PAD = [0.17, 0.515, 0.868], MOON = 0.735; // MOON: how far along the fingers it is

// What everything shares about the light that comes from outside, and the light in here. LAMPS: how many warm lights the snow, the air and the sky know about.
export const LAMPS = 16, SKY = {
  uOut: { value: 0 }, uSun: { value: V(-0.16, 0.74, -0.65).normalize() }, uSunK: { value: 0 }, tShade: { value: null }, uShadeM: { value: M4() }, uFog: { value: V(0.66, 0.50, 0.42) }, // outside: how bright, where from, what the fingers keep out
  uReal: { value: 0 }, uSeam: { value: 0 }, uOpen: { value: 0 }, uFeel: { value: 0 }, uTrail: { value: 1 }, uRidge: { value: 0 },       // the skin: 0 passes for a night sky, light leaking in at the seams, how open, how warm the valley is. uRidge: whether the lines of the fingerprints show in weak light, too. Before anybody knows what they are, they look like a fault in the picture.
  uFrom: { value: 3000 }, uGapAt: { value: V() }, // the light in the cracks begins at the moon and runs along his fingers from there: how far it has come, and where the moon's gap is while they move
  uMoonAt: { value: V() }, uMoonK: { value: 1 }, uLid: { value: 0 }, uScope: { value: 0 },
  uBank: { value: 0 }, uThin: { value: 0.00022 }, uFar: { value: 0.00004 }, uLamp: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -999, 0, 0)) }, uBeamAt: { value: new THREE.Vector4(0, -999, 0, 0) }, uBeamTo: { value: new THREE.Vector4(1, 0, 0, 0.035) },
  uCall: { value: new THREE.Vector4(0, 0, 0, 1) }, uCallK: { value: 0 }, // a light on one of his fingertips: where, how far it has spread, how bright (phone.js)
  uAur: { value: new THREE.Vector4(0, 0, 0, 0) }, // the northern lights: where they come up (x, z), how far they have spread, how bright
};

// Daylight has to get past the fingers. Every lit material asks this picture of their shadow. And beyond the door the sun shines (summer.js): gB says whether a point is over there, gW whether the snow has gone.
export const underHands = mat => {
  if (mat.userData.under || !(mat.isMeshStandardMaterial || mat.isMeshLambertMaterial)) return mat; mat.userData.under = true; const was = mat.onBeforeCompile, key = mat.customProgramCacheKey(), when = mat.userData.only;
  mat.onBeforeCompile = (s, r) => {
    was.call(mat, s, r); Object.assign(s.uniforms, { tShade: SKY.tShade, uShadeM: SKY.uShadeM, uSunK: SKY.uSunK }, SUM);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSun;').replace('#include <fog_vertex>', '#include <fog_vertex>\n{ vec4 sp = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nsp = instanceMatrix * sp;\n#endif\nvSun = (modelMatrix * sp).xyz; }');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vSun; uniform sampler2D tShade; uniform mat4 uShadeM; uniform float uSunK; float gB, gW;\n' + GATE + '\nfloat past(vec3 p){ if (uSunK < .001) return 1.; vec2 q = (uShadeM * vec4(p, 1.)).xy; return .2 * (texture2D(tShade, q).r + texture2D(tShade, q + vec2(.0012, .0005)).r + texture2D(tShade, q + vec2(-.0005, .0012)).r + texture2D(tShade, q + vec2(-.0012, -.0005)).r + texture2D(tShade, q + vec2(.0005, -.0012)).r); }')
      .replace('#include <clipping_planes_fragment>', `gB = beyond(vSun); gW = thawed(vSun, gB); ${LEAVE[when] ?? ''}`).replace('#include <lights_fragment_begin>', daylight('past(vSun)'));
  };
  mat.customProgramCacheKey = () => key + '|under' + (when ?? ''); return mat;
};
// The light on this side, and on the other. shade: how much of the daylight gets past the fingers here
export const daylight = shade => THREE.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', `getDirectionalLightInfo( directionalLight, directLight ); directLight.color = mix(directLight.color * ${shade}, SUNLIGHT, gB);`) + '\n#if defined( RE_IndirectDiffuse )\nif (gB > .001) irradiance = mix(irradiance, SKYLIGHT * (.70 + .30 * inverseTransformDirection(normal, viewMatrix).y) + vec3(.10,.16,.03) * max(-inverseTransformDirection(normal, viewMatrix).y, 0.), gB);\n#endif';

// ---------- fingers ----------
const tilt = k => (k - 2.5) * 30 * RAD;
// The middle of finger k, from its root in the south (s 0) over the valley to its tip behind the northern hills (s 1)
const line = (k, s, out = V()) => {
  const f = lerp(-11, 191, s) * RAD, sn = Math.sin(f), b = Math.max(0, sn), t = tilt(k), x0 = (f < Math.PI / 2 ? 190 : 130) * (k - 2.5);
  return out.set(x0 * (1 - b) + RX * Math.sin(t) * b, RY * Math.cos(t) * sn - 55 * smooth(0, 0.2, -sn), RZ * Math.cos(f));
};
const thick = (k, s) => { const p = line(k, s); let d = 0, n = 0; for (const q of [k - 1, k + 1]) if (q >= 0 && q < N) { d += line(q, s).distanceTo(p); n++; } return d / n * 0.5 * 1.07; };
const tipFrom = 0.948, along = i => { const u = i / (NS - 1); return u < 0.86 ? u / 0.86 * tipFrom : tipFrom + (1 - tipFrom) * Math.sin((u - 0.86) / 0.14 * Math.PI / 2); };
// Everything about one point on a finger. a is the angle round it: 0 faces the valley.
const frame = (k, s) => { const p = line(k, s), t = line(k, Math.min(1, s + 0.004)).sub(line(k, Math.max(0, s - 0.004))).normalize(), i = p.clone().negate(); i.addScaledVector(t, -i.dot(t)).normalize(); return { p, t, i, s: V().crossVectors(t, i), r: thick(k, Math.min(s, tipFrom)) * (s > tipFrom ? Math.sqrt(Math.max(0, 1 - ((s - tipFrom) / (1 - tipFrom)) ** 2)) : 1) }; };
const swell = (k, s, a) => { // pads, the creases between them, knuckles on the far side
  const c = Math.cos(a), inner = smooth(0.05, 0.75, c); let h = 0; for (const j of JOINT) for (const o of [-0.0055, 0.0055]) h -= 7 * inner * Math.exp(-(((s - j - o) / 0.0032) ** 2)); for (const p of PAD) h += 11 * inner * Math.exp(-(((s - p) / 0.105) ** 2)); for (const j of JOINT) h += 9 * smooth(0.2, 0.9, -c) * Math.exp(-(((s - j) / 0.05) ** 2));
  return h + 2.4 * fbm(s * 40 + k * 7, Math.cos(a) * 2, Math.sin(a) * 2, 3);
};

export const makeSky = (view, scene) => {
  const pos = [], idx = [], info = [], si = [], sw = [], arc = [], frames = [], seam = [], t9 = V();
  for (let k = 0; k < N; k++) {
    arc.push([0]); frames.push([]); for (let i = 0; i < NS; i++) { frames[k].push(frame(k, along(i))); if (i) arc[k].push(arc[k][i - 1] + frames[k][i].p.distanceTo(frames[k][i - 1].p)); }
    for (let i = 0; i < NS; i++) { const s = along(i), f = frames[k][i], o = k * NS * (NA + 1), b = clamp(s * NB - 0.5, 0, NB - 1), b0 = Math.floor(b), b1 = Math.min(NB - 1, b0 + 1);
      for (let j = 0; j <= NA; j++) { const a = (j / NA * 2 - 1) * Math.PI, r = f.r * (1 + swell(k, s, a) / 120), c = Math.cos(a) * r, d = Math.sin(a) * r; pos.push(f.p.x + f.i.x * c + f.s.x * d, f.p.y + f.i.y * c + f.s.y * d, f.p.z + f.i.z * c + f.s.z * d); info.push(arc[k][i], a * thick(k, Math.min(s, tipFrom)), k, s); si.push(k * NB + b0, k * NB + b1, 0, 0); sw.push(1 - (b - b0), b - b0, 0, 0);
        if (i < NS - 1 && j < NA) { const q = o + i * (NA + 1) + j; idx.push(q, q + 1, q + NA + 1, q + 1, q + NA + 2, q + NA + 1); } } }
  }
  for (let k = 0, v = 0; k < N; k++) for (let i = 0; i < NS; i++) for (let j = 0; j <= NA; j++, v++) { t9.fromArray(pos, v * 3); let best = 60; for (const q of [k - 1, k + 1]) if (q >= 0 && q < N) for (let e = Math.max(0, i - 9); e <= Math.min(NS - 1, i + 9); e++) best = Math.min(best, t9.distanceTo(frames[q][e].p) - frames[q][e].r); seam.push(best); }
  const g = new THREE.BufferGeometry(); g.setAttribute('seam', new THREE.Float32BufferAttribute(seam, 1)); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('info', new THREE.Float32BufferAttribute(info, 4)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(sw, 4)); g.setIndex(idx); g.computeVertexNormals();
  const padAt = frames.map((_, k) => PAD.map(p => { let i = 0; while (along(i) < p) i++; return arc[k][i]; })), uPad = { value: padAt.map(p => V(...p)) };

  const mat = new THREE.MeshStandardMaterial({ roughness: 0.62, side: THREE.DoubleSide }); mat.userData.under = true;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, SKY, SUM, { uPad, tN: U.tN, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 info; attribute float seam; varying vec4 vI; varying float vSeam; varying vec3 vW, vWn;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvI = info; vSeam = seam; vW = (modelMatrix * vec4(transformed, 1.)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec4 vI; varying float vSeam; varying vec3 vW, vWn; uniform vec3 uPad[6], uMoonAt, uGapAt, uSun; uniform float uTime, uFrom, uReal, uSeam, uOpen, uFeel, uTrail, uRidge, uMoonK, uLid, uScope, uOut; uniform vec4 uLamp[${LAMPS}], uBeamAt, uBeamTo, uAur, uCall; uniform float uCallK; float gLine, gRidge, gFrost, gCrease, gArc;\n${NOISE}${GATE}${SUMMER}
      float ring(vec2 p, float k, float w, out float arcs){ // the lines of a fingerprint. At night only a few of them glint, in arcs, like stars turning.
        float f = length(p * vec2(.78, 1.)) + (N1(vec3(p * .030, k * 3.)) - .47) * 13. + (N1(vec3(p * .010, k * 5. + 2.)) - .47) * 26., q = f / w, id = floor(q), e = abs(fract(q) - .5) * 2., aa = fwidth(q) * 1.6, line = smoothstep(.62 + aa, .30 - aa * .3, e);
        float a = atan(p.y, p.x), a0 = h31(vec3(id, k, 1.)) * 6.2832, len = mix(.35, 2.1, h31(vec3(id, k, 2.))), da = abs(mod(a - a0 + 3.14159, 6.2832) - 3.14159); arcs = smoothstep(.34 + aa, .10 - aa * .3, e) * smoothstep(len * .5, len * .40, da) * (.12 + pow(h31(vec3(id, k, 3.)), 3.) * 1.5) * smoothstep(2., 9., f) * smoothstep(98., 55., f); return mix(line, .5, clamp(aa * 1.4 - .35, 0., 1.)); }`)
      .replace('#include <normal_fragment_maps>', `
        float k = vI.z, s = vI.w; vec3 pads = uPad[int(k + .5)]; float at = s < .345 ? pads.x : s < .67 ? pads.y : pads.z; vec2 pd = vec2(vI.x - at, vI.y); gLine = ring(pd, k + (s < .345 ? 0. : s < .67 ? 7. : 14.), 4.1, gArc); gRidge = mix(.5, gLine, max(uRidge, uReal)); if (s < .67) gArc = 0.;
        float inner = smoothstep(.1, .5, cos(vI.y / 108.)), cr = min(min(abs(s - .3545), abs(s - .3655)), min(abs(s - .6645), abs(s - .6755))); gCrease = exp(-cr * cr * 90000.) * inner;
        float n1 = N1(vW * .021), n2 = N1(vW * .075 + 3.); gFrost = smoothstep(.50, .74, n1 * .62 + n2 * .34 + gRidge * .10 + gCrease * .3);
        { vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition); float ht = (gRidge * 1.1 * inner + (n2 - .47) * 5. + gFrost * 1.4 - gCrease * 3.); vec3 r1 = cross(sy, normal), r2 = cross(normal, sx); float dt = dot(sx, r1); normal = normalize(abs(dt) * normal - sign(dt) * (dFdx(ht) * r1 + dFdy(ht) * r2)); }`)
      .replace('#include <color_fragment>', `diffuseColor.rgb = vec3(1.);`)
      .replace('#include <lights_physical_fragment>', `diffuseColor.rgb = vec3(.105,.225,.55) * (.74 + .5 * N1(vW * .034 + 7.)) * (.82 + .26 * gRidge) * (1. - .6 * gCrease); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.40,.24,.42), .16 * inner); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.74,.84,.96), gFrost * .62); roughnessFactor = mix(.55, .85, gFrost);\n#include <lights_physical_fragment>`)
      .replace('#include <opaque_fragment>', `
        vec3 d = normalize(vW - cameraPosition), toM = uMoonAt - cameraPosition; float h = max(d.y, 0.), ml = length(toM); toM /= ml; float md = max(dot(d, toM), 0.), off = length(d - toM * md) * ml / max(md, .01), up = dot(d - toM * md, normalize(vec3(0., 1., 0.) - toM * toM.y)) * ml, lid = smoothstep(-1.5, 1.5, up - mix(17., -17., uLid)), shine = uMoonK * (1. - .93 * uLid);
        vec3 night = mix(vec3(.030,.062,.125), vec3(.0045,.010,.028), pow(clamp(h * 1.5, 0., 1.), .55)) + vec3(.10,.15,.24) * ((pow(md, 6.) * .32 + pow(md, 40.) * .5) * mix(1., .42, uScope) + pow(md, 1100.) * .9 * uScope) * shine;
        night += vec3(.030,.038,.062) * smoothstep(.36, .8, N1(vW * .011 + 3.)) * .55 * uTrail + vec3(.075,.115,.185) * gArc * uTrail * (.8 + .2 * sin(uTime * .7 + vI.x * .05));
        for (int c = 0; c < 2; c++) { float g = c == 0 ? 5.2 : 9.; vec2 q = vI.xy / g + k * 31., i = floor(q); float r = h31(vec3(i, 3. + float(c))); vec2 o = vec2(h31(vec3(i, 5.)), h31(vec3(i, 7.))) * .7 + .15; float px = max(fwidth(q.x), fwidth(q.y)); night += mix(vec3(.75,.86,1.), vec3(1.,.88,.74), step(.72, h31(vec3(i, 9.)))) * step(c == 0 ? .955 : .94, r) * smoothstep(px * 1.5 + .02, 0., length(fract(q) - o)) * (c == 0 ? .16 : .42) * (.6 + .4 * sin(uTime * (1. + 3. * o.x) + r * 90.)) * uTrail * smoothstep(-.02, .22, d.y) * inner; }
        night += (vec3(1.55,1.72,2.) * (.80 + .32 * N1(vec3(vW * .16)))) * smoothstep(14.2, 13.6, off) * smoothstep(0., .5, md) * mix(1., .012, lid) * uMoonK * smoothstep(.5, .1, uOut); // by day the gap shows as the widest place of a crack (blood)
        // Warm light from the lanterns shows there is something up there
        vec3 wn = normalize(vWn), seen = vec3(0.); for (int i = 0; i < ${LAMPS}; i++) if (uLamp[i].w > .001) { vec3 q = uLamp[i].xyz - vW; seen += vec3(1., .46, .17) * uLamp[i].w * max(dot(wn, normalize(q)), 0.) / (dot(q, q) * .00002 + 1.4); }
        vec3 skin = vec3(.105,.225,.55) * (.55 + .8 * gRidge) * (1. - .7 * gCrease) + gFrost * .28; night += skin * seen * .010 * uFeel;
        if (uAur.w > .001) { float on = smoothstep(uAur.z, uAur.z - 170., length(vW.xz - uAur.xy)); if (on > 0.) night += skin * mix(vec3(.10,.95,.46), vec3(.36,.34,1.), smoothstep(.36, .60, N1(vec3(vW.z * .0042, 7. + uTime * .022, vW.x * .0042)))) * uAur.w * on * (.012 + .19 * smoothstep(.44, .68, N1(vec3(vW.x * .0062 + uTime * .012, uTime * .035, vW.z * .0062)))); } // and so do the northern lights
        if (uBeamAt.w > .001) { vec3 e = vW - uBeamAt.xyz; float a = dot(e, uBeamTo.xyz), r = length(e - uBeamTo.xyz * a), w = .7 + max(a, 0.) * uBeamTo.w * 3.4; night += ((vec3(.105,.225,.55) * (.55 + .8 * gLine) * (1. - .7 * gCrease) + gFrost * .28) * vec3(1.5, 1.15, .85) + vec3(.05,.05,.06) * gLine) * vec3(1., .80, .52) * uBeamAt.w * step(0., a) * (exp(-r * r / (w * w)) * .75 + exp(-r * r / (w * w) * 5.) * .7); }
        if (uCallK > .001) { float r = distance(vW, uCall.xyz) / uCall.w; night += ((vec3(.105,.225,.55) * (.55 + .8 * gLine) * (1. - .7 * gCrease) + gFrost * .28) * vec3(1.5, 1.15, .85) + vec3(.05,.05,.06) * gLine) * vec3(1., .74, .42) * uCallK * (exp(-r * r) + .35 * exp(-r * r * 9.)); }
        // Daylight behind thin skin: it glows where the fingers meet, red first, then gold
        float edge = 1. - abs(dot(normalize(cameraPosition - vW), wn)), leak = smoothstep(.55, 1., edge); float far = distance(vW, uGapAt), gap = max(max(vSeam, 0.) * (1. + .5 * (N1(vW * .06) - .47)) - 9. * smoothstep(34., 8., far), 0.), thin = exp(-gap * gap * .30) * 2.2 + exp(-gap * .30) * .30 + exp(-gap * .07) * .045; vec3 blood = mix(vec3(1.5,.20,.05), vec3(3.6,1.75,.62), clamp(uSeam - .35, 0., 1.)) * thin * uSeam * (.55 + .9 * smoothstep(.25, .7, N1(vW * .02 + 11.))) * smoothstep(uFrom, uFrom * .84 - 12., far);
        vec3 lit = reflectedLight.directDiffuse * uOpen + reflectedLight.indirectDiffuse + diffuseColor.rgb * vec3(.80,.80,.86) * uOut * (.035 + .34 * uOpen) * (.6 + .4 * max(-wn.y, 0.)) + vec3(1.,.40,.18) * pow(leak, 3.) * uOut * .5;
        outgoingLight = mix(night * (1. - .8 * uSeam * uReal), lit, uReal) + blood * (1. - uOpen);
        { float b = beyond(vW); if (b > .001) outgoingLight = mix(outgoingLight, summerSky(d), b); } // nobody's hands are over it there
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'fingers';
  const bones = Array.from({ length: N * NB }, () => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), skeleton = new THREE.Skeleton(bones, bones.map(M4));
  const skinned = m => { const o = new THREE.SkinnedMesh(g, m); o.bindMode = THREE.DetachedBindMode; o.bind(skeleton, M4()); o.frustumCulled = false; o.castShadow = o.receiveShadow = false; return o; }, mesh = skinned(mat); scene.add(mesh);

  const mouth = [3, 4].map(k => k * NB + Math.floor(MOON * NB - 0.5)), m0 = V(), m1 = V(); // the two fingers the moon is between
  // How each finger straightens: every joint gives back part of the bend it was made with
  const J = Array.from({ length: N }, (_, k) => Array.from({ length: NB + 1 }, (_, j) => line(k, j / NB))), bend = J.map(js => js.map((p, j) => { if (j === 0 || j === NB) return null; const a = p.clone().sub(js[j - 1]).normalize(), b = js[j + 1].clone().sub(p).normalize(); return { axis: a.clone().cross(b).normalize(), angle: a.angleTo(b) }; }));
  const around = (p, q) => M4().makeTranslation(p).multiply(M4().makeRotationFromQuaternion(q)).multiply(M4().makeTranslation(p.clone().negate()));
  // part: the two hands move apart (radians). lift: 0 closed, 1 fingers straight up behind you. fan: fingers of one hand spread.
  const now = { part: -1, lift: -1, fan: -1 }, pose = ({ part = 0, lift = 0, fan = 0 }) => {
    if (part === now.part && lift === now.lift && fan === now.fan) return false; Object.assign(now, { part, lift, fan });
    for (let k = 0; k < N; k++) {
      const side = k < 3 ? 1 : -1, far = Math.abs(k - 2.5) - 0.5, late = far * 0.05, e = clamp(lift * 1.1 - late, 0, 1), lean = smooth(0, 1, e), open = side * -1; // the middle fingers go first
      const turn = Q().setFromAxisAngle(AXZ, side * (part + fan * far)).multiply(Q().identity()); let m = M4().makeRotationFromQuaternion(turn).multiply(around(J[k][0], Q().setFromEuler(new THREE.Euler(lean * 0.26, 0, side * lean * (0.05 + 0.17 * far)))));
      m.toArray(bones[k * NB].matrixWorld.elements); for (let j = 1; j < NB; j++) { const b = bend[k][j], u = smooth(0, 1, clamp(e * 1.5 - (j / NB) * 0.5, 0, 1)) * 0.80; m = m.clone().multiply(around(J[k][j], Q().setFromAxisAngle(b.axis, -b.angle * u))); m.toArray(bones[k * NB + j].matrixWorld.elements); }
    }
    SKY.uGapAt.value.set(0, 0, 0); for (const b of mouth) SKY.uGapAt.value.addScaledVector(m0.copy(SKY.uMoonAt.value).applyMatrix4(bones[b].matrixWorld).lerp(m1.copy(SKY.uMoonAt.value).applyMatrix4(bones[b + 1].matrixWorld), (MOON * NB - 0.5) % 1), 0.5);
    return true;
  };

  // ---------- what the fingers keep out ----------
  const shadeScene = new THREE.Scene(), blocker = skinned(new THREE.MeshBasicMaterial({ color: 0x000000, side: THREE.DoubleSide })), HALF = 640, shadeCam = new THREE.OrthographicCamera(-HALF, HALF, HALF, -HALF, 1, 3200), shadeAt = new THREE.WebGLRenderTarget(1024, 1024, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); shadeScene.add(blocker); SKY.tShade.value = shadeAt.texture;
  const shade = () => { const r = view.renderer, s = SKY.uSun.value; shadeCam.position.copy(s).multiplyScalar(1600); shadeCam.up.set(0, 0, -1); shadeCam.lookAt(0, 0, 0); shadeCam.updateMatrixWorld(); SKY.uShadeM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(shadeCam.projectionMatrix).multiply(shadeCam.matrixWorldInverse); const was = r.getRenderTarget(), c = r.getClearColor(new THREE.Color()), a = r.getClearAlpha(), auto = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(shadeAt); r.setClearColor(0xffffff, 1); r.clear(); r.render(shadeScene, shadeCam); r.setRenderTarget(was); r.setClearColor(c, a); r.shadowMap.autoUpdate = auto; };

  // ---------- frost for stars ----------
  const NT = 3000, rnd = seeded(11), stars = [], sp = new Float32Array(NT * 3), sc = new Float32Array(NT * 4), sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3)); sg.setAttribute('aCol', new THREE.BufferAttribute(sc, 4)); const tw = new Float32Array(NT * 2); sg.setAttribute('aTw', new THREE.BufferAttribute(tw, 2));
  while (stars.length < NT) { const k = Math.floor(rnd() * N), s = 0.06 + rnd() * 0.88, a = (rnd() * 2 - 1) * 1.25; let i = 0; while (along(i) < s) i++; const f = frames[k][i], r = f.r * (1 + swell(k, along(i), a) / 120) * 1.012, p = f.p.clone().addScaledVector(f.i, Math.cos(a) * r).addScaledVector(f.s, Math.sin(a) * r); if (p.y < 8) continue; const m = Math.pow(rnd(), 7), b = clamp(along(i) * NB - 0.5, 0, NB - 1), b0 = Math.floor(b); stars.push({ k, home: p, at: p.clone(), b0: k * NB + b0, b1: k * NB + Math.min(NB - 1, b0 + 1), w: b - b0, m, hue: rnd(), go: rnd() * 5 + (1 - along(i)) * 2.4, v: V((rnd() - 0.5) * 9, 0, (rnd() - 0.5) * 9), fall: 0, spin: rnd() * 9 }); }
  const pts = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uPx: { value: 1 }, uK: { value: 1 }, uDay: SKY.uOut, ...SUM }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `${GATE} attribute vec4 aCol; attribute vec2 aTw; uniform float uTime, uPx, uDay; varying vec3 vC; varying float vS; void main(){ vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; float tw = .72 + .28 * sin(uTime * (1.3 + aTw.x * 3.) + aTw.x * 60.), flash = pow(.5 + .5 * sin(uTime * (4. + aTw.x * 9.) + aTw.x * 90.), 9.); float s = aCol.a * uPx; vS = s; vC = aCol.rgb * mix(tw, .10 + 2.6 * flash, aTw.y) * (1. - beyond(position)); gl_PointSize = clamp(max(s * 2.6, 3.), 3., 90.) + aTw.y * 700. * uPx / max(-v.z, 14.); }`,
    fragmentShader: `varying vec3 vC; varying float vS; uniform float uK; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), c = exp(-r * r * 9.) + .16 * exp(-r * 3.2) * step(3.4, vS) + .22 * step(5.2, vS) * (exp(-abs(q.x) * 26.) + exp(-abs(q.y) * 26.)) * smoothstep(1., .1, r); gl_FragColor = vec4(vC * c * smoothstep(1., .8, r) * uK, 1.); }` })); pts.frustumCulled = false; pts.renderOrder = 3; scene.add(pts);
  stars.forEach((q, i) => { tw[i * 2] = q.spin / 9; q.home.toArray(sp, i * 3); const b = 0.42 + 2.2 * q.m, c = q.hue < 0.7 ? [0.76, 0.87, 1] : [1, 0.87, 0.72]; sc.set([c[0] * b, c[1] * b, c[2] * b, 1.2 + 3.1 * q.m], i * 4); });
  const A = M4(), t0 = V(), t1 = V(); let falling = 0;
  const frost = (dt, moved, fallen) => { // fallen: seconds since they began to come down
    if (!moved && !fallen) return; falling = fallen;
    stars.forEach((q, i) => { if (fallen > q.go) { if (!q.fall) { q.fall = 1e-3; tw[i * 2 + 1] = 1; } q.fall += dt; const sp0 = 46 * (1 - Math.exp(-q.fall * 0.55)); q.at.y -= sp0 * dt; q.at.x += (q.v.x + 7 * Math.sin(q.fall * 1.3 + q.spin)) * dt; q.at.z += (q.v.z + 7 * Math.cos(q.fall * 1.1 + q.spin)) * dt; if (q.at.y < -5) q.at.y = -9999; }
      else { t0.copy(q.home).applyMatrix4(bones[q.b0].matrixWorld); t1.copy(q.home).applyMatrix4(bones[q.b1].matrixWorld); q.at.lerpVectors(t0, t1, q.w); } q.at.toArray(sp, i * 3); }); sg.attributes.position.needsUpdate = true; sg.attributes.aTw.needsUpdate = true;
  };
  const refreeze = () => { stars.forEach((q, i) => { q.fall = 0; tw[i * 2 + 1] = 0; q.at.copy(q.home); q.home.toArray(sp, i * 3); }); sg.attributes.position.needsUpdate = sg.attributes.aTw.needsUpdate = true; falling = 0; };

  // The moon sits in the crease between the fourth and fifth finger
  { const f3 = frame(3, MOON), f4 = frame(4, MOON); SKY.uMoonAt.value.addVectors(f3.p, f4.p).multiplyScalar(0.5).multiplyScalar(0.93).add(V(8.2, -2.2, 0.4)); /* the crease isn't quite halfway, and the crack has to run right through the moon */ SUM.uSunny.value.copy(SKY.uMoonAt.value).normalize(); }
  pose({});
  // A point on the inside of a finger, and which way it faces
  const touch = (k, s) => { const f = frame(k, s); return { p: f.p.addScaledVector(f.i, f.r * (1 + swell(k, s, 0) / 120)), n: f.i }; };
  return { mesh, pts, pose, shade, frost, refreeze, line, touch, bones, stars, now, get falling() { return falling; }, tip: k => line(k, 0.97).applyMatrix4(bones[k * NB + NB - 1].matrixWorld) };
};
