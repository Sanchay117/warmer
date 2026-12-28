// Summer. The door leads into this same valley with the snow gone, and both are drawn at once: for every point in the picture it is worked
// out whether the line from the camera to it goes through the doorway. So you can look in from any side, and he can walk in without a cut.
import * as THREE from 'three';

const V4 = (...a) => new THREE.Vector4(...a);
export const SUM = {
  uGate: { value: V4(0, 0, 0, 1) }, uGateBox: { value: V4(0, 0.95, 3.3, 0) }, // the doorway: x, z, and which way it faces (sine, cosine). Its floor, half its width, its height, and 1 while it is open
  uSide: { value: 0 },                                                          // which side the camera is on: 0 in winter, EVER in summer. While one runs out of the door over the other: how far it has got in metres, less than 0 when that is the winter
  uThaw: { value: V4(0, 0, 0, 14) },                                            // where the snow has gone on this side, too: round him (x, z, how far: 0 nowhere, EVER everywhere), and how wide the edge gets
  uRings: { value: Array.from({ length: 10 }, () => new THREE.Vector3(0, 0, -1)) }, // and round every lantern: x, z, how far
  uSunny: { value: new THREE.Vector3(0.4, 0.6, -0.7) },                         // the sun over there stands where the moon stands here
};
export const EVER = 1e5; // so far that nothing is further

// Needs EYE, where the camera is, unless that is cameraPosition
export const GATE = /* glsl */`
#define GATED
#ifndef EYE
#define EYE cameraPosition
#endif
#define SUNLIGHT vec3(3.9, 3.3, 2.35)
#define SKYLIGHT vec3(.62, .80, 1.04)
uniform vec4 uGate, uGateBox, uThaw; uniform vec3 uSunny, uRings[10]; uniform float uSide;
float through(vec3 w){
  if (uGateBox.w < .5) return 0.; float a = dot(EYE.xz - uGate.xy, uGate.zw), b = dot(w.xz - uGate.xy, uGate.zw); if (a * b >= 0.) return 0.;
  vec3 h = mix(EYE, w, a / (a - b)); return step(abs(dot(h.xz - uGate.xy, vec2(uGate.w, -uGate.z))), uGateBox.y) * step(uGateBox.x, h.y) * step(h.y, uGateBox.x + uGateBox.z);
}
// 1 for what belongs to the other side of the door
float beyond(vec3 w){ if (uGateBox.w < .5 && uSide == 0.) return 0.; float r = abs(uSide), s = smoothstep(r, r * .92 - 3., length(w.xz - uGate.xy)); return abs((uSide < 0. ? 1. - s : s) - through(w)); }
// 1 where there is no snow. b: what beyond() says
float melt(vec2 w, vec3 c, float rough){ return c.z <= 0. ? 0. : smoothstep(c.z, c.z - min(uThaw.w, .5 * c.z + .2), length(w - c.xy) + rough * min(1., c.z * .1)); }
float thawed(vec3 w, float b){
  if (uThaw.z <= 0.) return b; if (uThaw.z > 9e4) return 1. - b; float rough = 2.4 * sin(w.x * .31 + 2. * sin(w.z * .17)) * sin(w.z * .37 + 2. * sin(w.x * .13)) + .7 * sin(w.x * 1.3 + w.z * .7) * sin(w.z * 1.1 - w.x * .5), k = melt(w.xz, uThaw.xyz, rough);
  for (int i = 0; i < 10; i++) k = max(k, melt(w.xz, uRings[i], rough)); return abs(k - b);
}
// How bright something small is that works out its own light. out1: how much daylight there is on this side
vec3 plainly(float b, float out1){ return mix(vec3(.05,.075,.13) + out1 * vec3(1.05,.95,.80), vec3(1.0,.92,.80), b); }`;

// Needs NOISE and uTime
export const SUMMER = /* glsl */`
vec3 summerSky(vec3 d){
  float h = d.y, s = max(dot(d, uSunny), 0.); vec3 c = mix(vec3(1.02,.96,.76), vec3(.16,.44,1.), smoothstep(-.02, .50, h)); vec2 q = d.xz / (abs(h) + .16);
  float cloud = smoothstep(.46, .66, N1(vec3(q * 1.0 + uTime * .012, 1.)) * .66 + N1(vec3(q * 2.9 + uTime * .016, 4.)) * .38) * smoothstep(.02, .2, h), under = smoothstep(.50, .78, N1(vec3(q * 1.0 + uTime * .012 + uSunny.xz * .16, 1.)) * .66 + N1(vec3(q * 2.9 + uTime * .016 + uSunny.xz * .16, 4.)) * .38);
  c = mix(c, mix(vec3(1.35,1.28,1.2), vec3(.70,.76,.90), under * .75), cloud * .88); return (c + vec3(1.,.74,.36) * (pow(s, 7.) * .32 + pow(s, 50.) * .8) + vec3(16.,12.,7.) * smoothstep(.9988, .9995, s) * (1. - .6 * cloud)) * .52;
}
// The meadow from above: what colour it is at w, from so far away. fl: how much of it is flower
vec3 meadow(vec3 w, float far, out float fl){
  float n = N1(vec3(w.xz * .052, 2.)), m = N1(vec3(w.xz * .33, 5.)), near = exp(-far * .035), wave = smoothstep(.46, .74, N1(vec3(w.x * .055 - uTime * .16, uTime * .03, w.z * .055 - uTime * .10)));
  vec3 g = mix(vec3(.060,.155,.014), vec3(.30,.42,.066), clamp(n * .9 + (m - .47) * .8 + wave * .22, 0., 1.)); g *= mix(1., .52 + .95 * vn(vec3(w.x * 23., w.z * 23., 1.)), near);
  vec2 u = w.xz * 1.7, id = floor(u); float r = h31(vec3(id, 1.)), bed = smoothstep(.40, .58, N1(vec3(w.xz * .085, 9.))), dd = length(u - id - .3 - .4 * vec2(h31(vec3(id, 2.)), h31(vec3(id, 3.)))); vec3 c = r > .95 ? vec3(.86,.16,.09) : r > .88 ? vec3(.88,.62,.08) : vec3(.86,.84,.80);
  fl = step(1. - .42 * bed, r) * smoothstep(.20, .12, dd) * exp(-far * .020) * smoothstep(13., 24., far); g = mix(g, c, fl); return mix(g, mix(g, vec3(.30,.40,.13), bed * .35), 1. - exp(-far * .02));
}`;

// Every lit material in the valley knows both sides (underHands in sky.js, and the snow in ground.js). only: 'snow' is gone in summer, 'summer' is only there then, 'beyond' only through the door, 'here' only on this side of it, 'thawed' only on this side and only once its snow has gone.
export const only = (mat, when) => { mat.userData.only = when; return mat; };
export const LEAVE = { snow: 'if (gW > .5) discard;', summer: 'if (gW < .5) discard;', beyond: 'if (gB < .5) discard;', here: 'if (gB > .5) discard;', thawed: 'if (gW < .5 || gB > .5) discard;' };
export const LATE = ['summer', 'beyond', 'thawed']; // none of these can be seen while it is winter and the door is shut
// The same for materials that work out their own light: vWorld is where the point is
export const cut = when => ({ snow: 'if (thawed(vWorld, beyond(vWorld)) > .5) discard;', summer: 'if (thawed(vWorld, beyond(vWorld)) < .5) discard;', beyond: 'if (beyond(vWorld) < .5) discard;', here: 'if (beyond(vWorld) > .5) discard;' }[when]);
