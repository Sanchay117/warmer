// The air inside the hands, and what is outside them
import * as THREE from 'three';
import { NOISE } from '../glsl.js';
import { LAMPS } from './sky.js';
import { GATE, SUMMER } from './summer.js';

// Night haze, lantern glow, the lighthouse beam, and daylight coming in between the fingers. Half size; colour in rgb, how much shows through in alpha.
export const AIR = /* glsl */`
precision highp float;
varying vec2 vUv; uniform sampler2D tDepth, tShade; uniform mat4 uInv, uShadeM; uniform vec3 uCam, uMoonAt, uSun, uHaze, uFog; uniform float uTime, uSeed, uOut, uSunK, uMoonK, uThin, uFar, uBank; uniform vec4 uLamp[${LAMPS}], uBeamAt, uBeamTo, uAur; uniform int uSteps;
#define EYE uCam
${NOISE}${GATE}
float NL(vec3 p, float lod){ return textureLod(tN, p * .125, lod).r; }
float coarse(float dt, float size){ return log2(max(dt * size * 4., 1.)); }
// The lighthouse beam is too thin for the steps below to catch, so find where this line of sight goes through it and look closely there
vec3 beam(vec3 d, float end, float T, float j){
  vec3 o = uCam - uBeamAt.xyz, b = uBeamTo.xyz; float B = dot(d, b), E = dot(b, o), k = uBeamTo.w, R = .7 + k * E, t0 = 0., t1 = end;
  float a2 = 1. - B * B - 4.84 * k * k * B * B, a1 = dot(d, o) - E * B - 4.84 * R * k * B, a0 = dot(o, o) - E * E - 4.84 * R * R;
  if (a2 > 1e-4) { float h = a1 * a1 - a2 * a0; if (h <= 0.) return vec3(0.); h = sqrt(h); t0 = max(t0, (-a1 - h) / a2); t1 = min(t1, (-a1 + h) / a2); }
  if (abs(B) > 1e-4) { float s = -(E + 1.) / B; if (B > 0.) t0 = max(t0, s); else t1 = min(t1, s); }
  if (t1 <= t0) return vec3(0.);
  float sum = 0., dt = (t1 - t0) / 12.;
  for (int i = 0; i < 12; i++) { float t = t0 + (float(i) + j) * dt, s = E + B * t; vec3 e = o + d * t - b * s; float w = .7 + max(s, 0.) * k, g = exp(-dot(e, e) / (w * w)); sum += smoothstep(-1., 2., s) * g * exp(-max(s, 0.) * .0022) / (w * w * .35 + 9.) * (uThin + .0016 * g + uHaze.x * exp(-max(uCam.y + d.y * t - uHaze.z, 0.) / uHaze.y)); }
  return vec3(1., .72, .36) * uBeamAt.w * 58. * sum * dt * pow(max(T, 1e-3), (t0 + t1) * .5 / end);
}
// Northern lights. Each curtain hangs along a line where the noise passes through one value; dividing by how steep the noise is there keeps them all equally thick.
vec3 aurora(vec3 d, float end, float j){
  if (abs(d.y) < .012) return vec3(0.); float a = (88. - uCam.y) / d.y, b = (262. - uCam.y) / d.y, t0 = max(min(a, b), 0.), t1 = min(max(a, b), min(end, 1200.)); if (t1 <= t0) return vec3(0.);
  float dt = (t1 - t0) / 22., wide = 4.5 + .5 * length(d.xz) * dt; vec3 sum = vec3(0.);
  for (int i = 0; i < 22; i++) {
    float t = t0 + (float(i) + j) * dt; vec3 p = uCam + d * t; float on = smoothstep(uAur.z, uAur.z - 130., length(p.xz - uAur.xy)) * smoothstep(0., 45., end - t); if (on <= 0.) continue;
    vec2 q = p.xz + (vec2(NL(vec3(p.xz * .0095, uTime * .021), 0.), NL(vec3(p.zx * .0095, 5. + uTime * .018), 0.)) - .47) * vec2(60., 120.), away = p.xz - uAur.xy, thick = vec2(.0031, .0086); vec4 n = textureLod(tN, vec3(q.x * thick.x, uTime * .011, q.y * thick.y) * .125, 0.);
    float core = exp(-dot(away, away) / 6000.), f = mix(n.r - .475, (q.y - uAur.y) * .0026, core); vec2 steep = mix((n.ga - .5) * 5. * thick, vec2(0., .0026), core); // one of them always passes over the water it came from
    float off = abs(f) / max(length(steep), .0010), sheet = exp(-off * off / (wide * wide)) * 5. / wide; if (sheet < .004) continue;
    float h = (p.y - 94. - 34. * NL(vec3(q * .012, 9.), 0.)) / 118., ray = NL(vec3(q.x * .075, uTime * .13, q.y * .075), 0.), up = smoothstep(0., .07, h) * exp(-max(h, 0.) * (1.7 + 5.5 * smoothstep(.62, .34, ray)));
    vec3 c = mix(vec3(.10, 1., .42), vec3(.14, .60, 1.), smoothstep(.12, .55, h)); c = mix(c, vec3(.58, .22, 1.), smoothstep(.42, 1., h)) + vec3(.8, .10, .42) * exp(-max(h, 0.) * 22.) * .7; sum += c * sheet * up * on * (.30 + 1.5 * smoothstep(.36, .64, ray));
  }
  return sum * dt * uAur.w * .017;
}
float round_(float m){ return .35 + 1.5 * pow(max(m, 0.), 5.) + .25 * max(-m, 0.); } // how the haze glows round whatever shines into it
void main(){
  float z = texture2D(tDepth, vUv).x; vec4 w = uInv * vec4(vUv * 2. - 1., z * 2. - 1., 1.); w /= w.w; vec3 d = w.xyz - uCam; float L = length(d); d /= L; bool open = z >= .999999;
  if (beyond(uCam + d * (open ? 1200. : L)) > .5) { float t = exp(-max((open ? 0. : L) - 14., 0.) * .0010); gl_FragColor = vec4((vec3(.27,.35,.42) + vec3(.36,.24,.09) * pow(max(dot(d, uSunny), 0.), 5.)) * (1. - t), t); return; } // summer haze
  float ob = dot(uCam, d), oc = dot(uCam, uCam) - 640. * 640., oq = ob * ob - oc, t0 = oc > 0. && oq > 0. ? max(-ob - sqrt(oq), 0.) : 0.; // from far above, start where the valley's air begins
  float end = min(open ? 1500. + t0 : L, 1500. + t0), T = 1., prev = t0; vec3 acc = vec3(0.);
  float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + uSeed * 5.588238, vec2(.06711056, .00583715))));
  float s = dot(d, uSun), phN = mix(round_(dot(d, normalize(uMoonAt))), round_(s), uSunK), phS = .16 + .42 * pow(max(s, 0.), 2.) + 1.2 * pow(max(s, 0.), 9.);
  vec3 night = vec3(.115,.165,.27) * phN * .55 * uMoonK + vec3(.012,.022,.046), day = uOut * vec3(.10,.125,.17);
  for (int i = 0; i < 40; i++) { if (i >= uSteps) break;
    float f = (float(i) + j) / float(uSteps), t = t0 + max(end - t0, 0.) * f * f * (.45 + .55 * f), dt = max(t - prev, 0.); prev = t; vec3 p = uCam + d * t;
    float n = NL(p * .028 + vec3(uTime * .012, 0., -uTime * .02), coarse(dt, .028)), den = (uHaze.x * exp(-max(p.y - uHaze.z, 0.) / uHaze.y) + uThin * exp(-max(p.y - 420., 0.) * .012)) * (.35 + 1.35 * n);
    // Mist on the hills, thin in the north, where his mouth is
    if (uBank > .001) { float r = length(p.xz), b = smoothstep(560., 900., r) * smoothstep(1500., 1250., r) * (1. - .82 * smoothstep(.66, .36, abs(p.x / min(p.z, -1.)))); if (b > 0.) { float q = NL(vec3(p.xz * .0034, uTime * .006), 0.) * .62 + NL(p * vec3(.011, .017, .011) + vec3(uTime * .01, 0., 0.), coarse(dt, .011)) * .38; den += uBank * b * smoothstep(120., -60., p.y - 40. - 620. * (q - .32)) * .011; } }
    vec3 li = night + day; if (uSunK > .001) { vec4 q = uShadeM * vec4(p, 1.); li += vec3(1., .80, .52) * uSunK * phS * texture2D(tShade, q.xy).r; }
    for (int k = 0; k < ${LAMPS}; k++) { if (uLamp[k].w < .001) continue; vec3 e = p - uLamp[k].xyz; li += vec3(1., .42, .12) * uLamp[k].w / (dot(e, e) + 2.5); }
    float a = 1. - exp(-den * dt); acc += T * a * li; T *= 1. - a; if (T < .01) break;
  }
  if (uBeamAt.w > .001) acc += beam(d, end, T, j);
  if (uAur.w > .001) acc += aurora(d, end, j) * mix(T, 1., .3);
  if (!open && L > 700.) { float a = 1. - exp(-(L - 700.) * uFar); acc += T * a * uFog * uOut * .8 * (1. + 1.2 * pow(max(s, 0.), 9.)); T *= 1. - a; } // whoever is out there is a long way off
  gl_FragColor = vec4(acc, T);
}`;

// Puts the air over the picture without bleeding across edges
export const JOIN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tCol, tDepth, tAir; uniform vec2 uLow; uniform float uNear, uFar, uOut;
float lin(float z){ return uNear * uFar / (uFar - z * (uFar - uNear)); }
void main(){
  float z = texture2D(tDepth, vUv).x, Z = lin(z);
  vec2 g = vUv * uLow - .5, b = floor(g), f = g - b; vec4 air = vec4(0.); float sum = 0.;
  for (int j = -1; j < 3; j++) for (int i = -1; i < 3; i++) {
    vec2 q = (b + vec2(i, j) + .5) / uLow, r = abs(vec2(i, j) - f); float k = max(0., 1. - r.x * .5) * max(0., 1. - r.y * .5) / (.02 + abs(lin(texture2D(tDepth, q).x) - Z) / Z);
    air += texture2D(tAir, q) * k; sum += k;
  }
  air /= max(sum, 1e-5); vec4 c = texture2D(tCol, vUv); vec3 l = c.rgb * air.a + air.rgb;
  if (uOut > 0.) l = mix(l, c.rgb, clamp(c.a, 0., 1.) * min(uOut * 4., 1.) * (z >= .999999 ? 1. : smoothstep(250., 600., Z))); // the air up to the sky, or up to his face, has the mist on the hills in it, and what can be seen through is much nearer than that. How much it hides is in alpha (makeOutside)
  gl_FragColor = vec4(max(l, 0.), 1.);
}`;

// What is outside the hands, wherever nothing is in front of it. It belongs to the scene and is drawn before all that can be seen through. Were it put in at the end, like the air, there would be no water, no smoke, no spray and no wings in front of the sky.
const OUTSIDE = /* glsl */`
varying vec2 vUv; uniform mat4 uInv; uniform vec3 uCam, uSun, uFog; uniform float uOut, uTime;
#define EYE uCam
${NOISE}${GATE}${SUMMER}
vec3 sky(vec3 d){
  float h = max(d.y, 0.), s = max(dot(d, uSun), 0.); vec3 night = mix(vec3(.030,.062,.125), vec3(.0045,.010,.028), pow(clamp(h * 1.5, 0., 1.), .55));
  vec3 day = mix(uFog, vec3(.13,.27,.60), smoothstep(.0, .80, h)); float c = N1(vec3(d.xz / (d.y + .35) * 2.2, uTime * .01)), c2 = N1(vec3(d.xz / (d.y + .35) * 5.5 + 3., uTime * .015)); day = mix(day, vec3(1.05,.86,.72), smoothstep(.44, .72, c * .7 + c2 * .35) * .50 * smoothstep(-.02, .2, d.y));
  day += vec3(1.2,.70,.30) * pow(s, 12.) * .60 + vec3(2.6,2.0,1.2) * pow(s, 110.) + vec3(26.,21.,14.) * smoothstep(.9994, .9998, s);
  return night * max(1. - uOut, 0.) + day * uOut;
}
void main(){
  vec4 w = uInv * vec4(vUv * 2. - 1., 1., 1.); vec3 d = normalize(w.xyz / w.w - uCam), c = sky(d); float b = beyond(uCam + d * 1200.); if (b > .001) c = mix(c, summerSky(d), b); gl_FragColor = vec4(c, 0.);
}`;
export const makeOutside = ({ scene, sky }) => {
  const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 1, 3, -1, 1, -1, 3, 1], 3)); // one triangle over the whole picture, as far away as anything can be
  const over = (order, mat) => { const m = new THREE.Mesh(all, new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 1., 1.); }', depthWrite: false, ...mat })); m.frustumCulled = false; m.renderOrder = order; m.userData.late = true; scene.add(m); return m; };
  over(1000, { uniforms: sky, fragmentShader: OUTSIDE }); // after all that is solid: hidden places cost nothing
  // By day alpha says how much of what is far away is hidden by something near that can be seen through. Nothing is, before the first of those is drawn. The colour stays.
  return over(1001, { fragmentShader: 'void main(){ gl_FragColor = vec4(0.); }', depthTest: false, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.ZeroFactor });
};
// Light that is only added hides nothing, so it leaves alpha as it is. For everything there is, once it is all there
export const lightHidesNothing = scene => scene.traverse(o => { for (const m of [o.material ?? []].flat()) if (m.blending === THREE.AdditiveBlending) Object.assign(m, { blending: THREE.CustomBlending, blendSrc: m.premultipliedAlpha ? THREE.OneFactor : THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }); });
