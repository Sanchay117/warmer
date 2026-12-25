// A test, not part of the game yet: a whale asleep under a frozen lake. The whale is drawn by the ice itself: every pixel of
// ice looks down through it, bent the way ice bends light, until it meets the whale or the dark.
import * as THREE from 'three';
import { clamp, lerp, smooth, noise } from './shape.js';
import { U, NOISE, snowRock } from './glsl.js';
import { makeFlame } from './props.js';
import { SUM, GATE, SUMMER } from './hands/summer.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;

const ICE = /* glsl */`
precision highp float;
#include <common>
#include <bsdfs>
#include <lights_pars_begin>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
varying vec3 vW; uniform vec3 uAt, uLamp, uMoon, uFoot; uniform vec4 uHand, uAur; uniform vec2 uLook; uniform float uHeat, uMelt, uTime, uOpen, uTurn, uMoonK, uDay;
${NOISE}${GATE}${SUMMER}
#define STEPS 56
mat2 rot(float a){ float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float ell(vec3 p, vec3 r){ float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / max(b, 1e-4); }
float girth(float s){ return 3.35 * smoothstep(-.09, .33, s) * (1. - .93 * smoothstep(.36, 1.03, s)) + .30; }

// Into the whale's own space: x from snout to tail, y towards its back, z towards the side that faces up
const float LONG = 30.; float gSwim = 0.; // 1 in summer: then it is awake, and swims round and round
vec3 own(vec3 p){
  p -= uAt + vec3(0., -5.4, 0.);
  if (gSwim > .5) { p.y += .4 - .8 * sin(uTime * .21); p.xz = rot(uTime * .075) * p.xz; p.z += .017 * p.x * p.x - 5.2; float s = clamp((p.x + LONG * .5) / LONG, 0., 1.4); p.y += 1.5 * s * s * sin(uTime * 1.25 - s * 2.4); p.yz = rot(-.45) * p.yz; return p; }
  p.xz = rot(uTurn) * p.xz; p.x -= 7.2; float s = clamp((p.x + LONG * .5) / LONG, 0., 1.4);
  p.z -= 3.6 * sin(s * 2.7 - .75) + 1.2; p.y += 3.4 * s * s; p.yz = rot(-1.12) * p.yz; return p;
}
float smin(float a, float b, float k){ float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
// The long flipper on this side, lying back along the body with its broad face up
float flipper(vec3 q){
  vec3 f = q - vec3(-5.4, -1.1, 2.7); f.xy = rot(-.36) * f.xy; f.xz = rot(.07) * f.xz; float w = clamp(f.x / 9., 0., 1.);
  return ell(f - vec3(4., -.5 * w * w, 0.), vec3(5.3, 1.25 - .5 * w + .05 * sin(f.x * 4.), .30));
}
float whale(vec3 q){
  float s = clamp((q.x + LONG * .5) / LONG, 0., 1.), r = girth(s) * (1. + .012 * sin(uTime * .7)); vec3 c = vec3(q.x - (s * LONG - LONG * .5), q.y, q.z);
  c.y *= 1. + .22 * smoothstep(.26, .02, s) * step(0., c.y);                               // a flat brow
  float d = length(c) - r;
  d = smin(d, length(vec3(q.x + 10., q.y + .95, q.z * .85)) - 1.75, 2.2);                  // the heavy lower jaw
  d = smin(d, flipper(q), .35);
  vec3 k = q - vec3(LONG * .5 + .4, .05, 0.); k.z = abs(k.z); k.xz = rot(-.42) * k.xz; d = min(d, ell(k - vec3(.5, 0., 2.0), vec3(1.05, .16, 2.75))); // the tail
  vec3 h = q - vec3(5.6, girth(.69) + .05, 0.); h.xy = rot(.5) * h.xy; d = min(d, ell(h, vec3(1.0, .55, .16)));   // the small fin on its back
  return d;
}
vec3 bump(vec3 q){ vec2 e = vec2(.03, 0.); return normalize(vec3(whale(q + e.xyy) - whale(q - e.xyy), whale(q + e.yxy) - whale(q - e.yxy), whale(q + e.yyx) - whale(q - e.yyx))); }

// Its skin, by where on the body we are. Returns colour; eye says how much of it is the eye, wet where the lantern shines in it.
float wet = 0.;
vec3 skin(vec3 q, out float eye, out float lid){
  float s = (q.x + LONG * .5) / LONG, a = atan(q.z, q.y), n = N1(q * .55), m = N1(q * 2.2 + 5.);
  float belly = smoothstep(1.72, 2.05, abs(a) + (n - .47) * .7) * smoothstep(.66, .5, s + (n - .5) * .2);
  float fold = smoothstep(.80, .985, abs(sin(a * 25. + .5 * sin(q.x * .35) + (n - .47) * 1.6))) * smoothstep(.02, .09, s) * smoothstep(.58, .40, s + (m - .47) * .25);
  vec3 c = mix(vec3(.075,.098,.125) * (.5 + 1.1 * m), vec3(.50,.55,.58) * (.62 + .7 * n), belly); c *= 1. - .62 * belly * fold;
  c = mix(c, vec3(.42,.46,.48), smoothstep(.70, .80, N1(q * 1.1 + 9.) + .10 * m) * .7);        // old scars, barnacles
  c = mix(c, vec3(.50,.52,.50), smoothstep(.76, .9, vn(q * 6.)) * smoothstep(.24, .02, s) * .8);
  float flip = smoothstep(.10, .0, flipper(q)); c = mix(c, vec3(.44,.49,.52) * (.35 + 1.1 * m), flip * .9);
  float line = -.62 - 1.15 * smoothstep(.02, .27, s) + .25 * sin(s * 20.); c *= 1. - .85 * smoothstep(.10, .03, abs(q.y - line)) * smoothstep(.255, .235, s) * step(0., q.z); // the mouth
  vec2 e = vec2(q.x + 7.25, q.y + .62); e = rot(.22) * e * 1.18; float R = length(e * vec2(1., 1.25)); eye = lid = 0.;
  if (q.z > 0. && R < 2.) {
    float open = max(uOpen, .02), rim = pow(1. - pow(min(abs(e.x) / .78, 1.), 2.3), .72) * .47, up = rim * (-.47 + 1.47 * open), dn = -rim * (.46 + .48 * open); // the lower lid barely moves
    eye = smoothstep(.02, -.02, e.y - up) * smoothstep(-.02, .02, e.y - dn) * step(abs(e.x), .78);
    float ring = min(abs(e.y - up), abs(e.y - dn)) + max(abs(e.x) - .78, 0.);
    for (float i = 1.; i < 4.; i++) lid += (1. - smoothstep(.0, .05, abs(R - .70 - i * .19 - .03 * n))) * (.5 - .1 * i);
    c = mix(c, vec3(.055,.065,.08), smoothstep(1.5, .6, R) * .8); c *= 1. - .6 * lid; c *= 1. - .85 * smoothstep(.07, .0, ring) * step(R, 1.1);
    if (eye > 0.) { vec2 g = e - uLook; float r = length(g); vec3 iris = mix(vec3(.050,.026,.014), vec3(.26,.145,.062), smoothstep(.16, .40, r) * (.5 + .7 * vn(vec3(atan(g.y, g.x) * 11., r * 6., 2.))));
      vec3 ey = mix(vec3(.004), iris, smoothstep(.80, 1.2, length(g / vec2(.27, .19)))); ey = mix(ey, vec3(.16,.155,.16), smoothstep(.45, .52, r)); c = mix(c, ey, eye);
      wet = eye * (smoothstep(.085, .045, length(g - vec2(-.13, .13))) + .35 * smoothstep(.05, .02, length(g - vec2(.12, -.11)))); }
  }
  return c;
}
// Cracks run fairly straight from one break to the next, and fade in and out
float veins(vec2 p, float w, float k){
  p += (vec2(N1(vec3(p * .8, k)), N1(vec3(p * .8, k + 3.))) - .47) * .7; vec2 i = floor(p), f = fract(p); float a = 9., b = 9.;
  for (int y = -1; y < 2; y++) for (int x = -1; x < 2; x++) { vec2 g = vec2(x, y), o = g + vec2(h31(vec3(i + g, k)), h31(vec3(i + g, k + 1.))) - f; float d = dot(o, o); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
  float e = sqrt(b) - sqrt(a); return (exp(-e / w) + .16 * exp(-e / (w * 7.))) * smoothstep(.50, .68, N1(vec3(p * .8, k + 9.)));
}
float bubbles(vec2 p, float k){ vec2 i = floor(p), f = fract(p); float r = h31(vec3(i, k)), herd = smoothstep(.50, .66, N1(vec3(p * .16, k * .2))); if (r > .55 * herd) return 0.; vec2 o = .5 + .5 * (vec2(h31(vec3(i, k + 1.)), h31(vec3(i, k + 2.))) - .5); float R = .05 + .20 * pow(fract(r * 137.), 2.), d = length(f - o); return smoothstep(R, R * .8, d) * (.35 + .65 * smoothstep(R * .3, R, d)); }
vec3 sky(vec3 d){ float h = max(d.y, 0.), m = max(dot(d, uMoon), 0.), e = max(dot(normalize(d.xz + 1e-5), vec2(.05, -1.)), 0.); vec3 night = mix(vec3(.030,.062,.125), vec3(.0045,.010,.028), pow(clamp(h * 1.5, 0., 1.), .55)) + vec3(.10,.15,.24) * (pow(m, 6.) * .32 + pow(m, 40.) * .5) * uMoonK; return mix(night, mix(vec3(.80,.62,.50), vec3(.20,.36,.70), smoothstep(0., .7, h)), uDay); }

// What the open lake shows of the sky on this side. By day that is mostly him, in the north
vec3 above(vec3 r){ vec3 c = sky(r); if (uDay < .01) return c; float n = max(dot(normalize(r.xz + 1e-5), vec2(0., -1.)), 0.); c = mix(c, mix(vec3(.50,.58,.74), vec3(.17,.33,.72), smoothstep(0., .55, r.y)), .75 * uDay); return mix(c, vec3(.15,.26,.62), .8 * uDay * smoothstep(.72, .92, n) * smoothstep(.10, .18, r.y) * smoothstep(.85, .6, r.y)); }
// Open water. b: 1 beyond the door, where the sun is; 0 on this side, where the light is what the hands let in
vec3 lake(vec3 I, float far, float edge, float b, float sh){
  vec3 g = NG(vec3(vW.x * .5 + uTime * .16, vW.z * .5, uTime * .11)) * .6 + NG(vec3(vW.x * 1.7, vW.z * 1.7 + uTime * .3, uTime * .25 + 5.)) * .4; float soft = .085 / (1. + far * .03); vec3 N = normalize(vec3(g.x * soft, 1., g.z * soft));
  vec3 sun = mix(vec3(2.7,2.1,1.5) * uDay, SUNLIGHT, b) * mix(.25, 1., sh), dir = mix(uMoon, uSunny, b), air = mix(vec3(.30,.46,.80) * uDay, SKYLIGHT, b), K = vec3(.26,.070,.052), rd = refract(I, N, 1. / 1.33), col;
  gSwim = 1.; float bed = .6 + 9. * smoothstep(21., 9., edge), end = bed / max(-rd.y, .15), t = .02, d = 1.; vec3 q; bool hit = false;
  for (int i = 0; i < STEPS; i++) { q = own(vW + rd * t); d = whale(q); if (d < .012 + t * .0012) { hit = true; break; } t += max(d * .78, .02); if (t > end) break; }
  t = min(t, end); vec3 p = vW + rd * t; float down = max(uAt.y - p.y, 0.), web = pow(max(0., 1. - abs(N1(vec3(p.x * .8 + uTime * .13, p.z * .8, uTime * .16)) - .47) * 8.), 2.) * exp(-down * .22); // the net of light the waves throw on whatever lies below
  if (hit) { vec3 n = bump(q); float eye, lid; vec3 alb = skin(q, eye, lid) * 1.9; float nl = max(dot(n, normalize(own(p + dir * .05) - q)), 0.); col = alb * (sun * nl * (.30 + .5 * web) * exp(-down * K * .8) + air * .34 * exp(-down * K)); }
  else { vec3 sand = mix(vec3(.16,.20,.10), vec3(.46,.40,.25), N1(vec3(p.xz * .45, 3.)) * .7 + .3 * smoothstep(3.5, 0., bed)); col = sand * (sun * (.22 + .55 * web) + air * .3) * exp(-down * K); }
  vec3 T = exp(-t * K); col = col * T + vec3(.014,.092,.115) * (dot(sun, vec3(.13)) + dot(air, vec3(.12))) * (1. - T);
  float F = .02 + .98 * pow(1. - max(dot(-I, N), 0.), 5.); vec3 R = reflect(I, N); R.y = abs(R.y); float ridge = .10 + .11 * N1(vec3(normalize(R.xz) * 1.3, 2.)) + .012 * vn(vec3(normalize(R.xz) * 60., 1.)); vec3 up1 = b > .5 ? mix(mix(vec3(.10,.17,.085), vec3(.34,.42,.22), smoothstep(.0, .10, R.y)), summerSky(R), smoothstep(ridge - .008, ridge + .008, R.y)) : mix(mix(vec3(.008,.018,.012), mix(vec3(.10,.16,.07), vec3(.26,.34,.17), smoothstep(0., .10, R.y)), uDay), above(R), smoothstep(ridge - .008, ridge + .008, R.y)); col = mix(col, up1, F); return col + sun * (pow(max(dot(R, dir), 0.), 1400.) * 6. + pow(max(dot(R, dir), 0.), 90.) * .10);
}

void main(){
  vec3 I = normalize(vW - cameraPosition); float far = distance(vW, cameraPosition), toLamp = distance(vW.xz, uLamp.xz);
  { float b = beyond(vW); if (thawed(vW, b) > .5) { gl_FragColor = vec4(lake(I, far, distance(vW.xz, uAt.xz), b, getShadowMask()), 1.); return; } }
  vec2 P = vW.xz; float nn = N1(vec3(P * .30, 1.)), n2 = N1(vec3(P * 1.3, 2.)), edge = distance(P, uAt.xz);
  vec3 g = NG(vec3(P * .55, 3.)); vec3 N = normalize(vec3(g.x * .022, 1., g.z * .022));
  // The light he carries, by the same rule as on the snow round the ice (snowfield), or it would stop dead at the shore. And what stands in the moonlight.
  vec3 toH = uHand.xyz - vW; float h2 = dot(toH, toH), hand = uHand.w * (.16 + .84 * max(dot(normalize(vec3(g.x * .12, 1., g.z * .12)), toH / sqrt(h2 + 1e-4)), 0.)) / (.9 + h2 * .062) * smoothstep(2600., 200., h2), sh = getShadowMask();

  // Down through the ice
  vec3 rd = refract(I, N, 1. / 1.27), L = vec3(uLamp.x, uAt.y + .4, uLamp.z); float t = .02, d = 1.; vec3 q; bool hit = false;
  for (int i = 0; i < STEPS; i++) { q = own(vW + rd * t); d = whale(q); if (d < .012 + t * .0012) { hit = true; break; } t += max(d * .78, .02); if (t > 40.) break; }
  vec3 deep = vec3(.0035,.013,.026), fogK = vec3(.115,.056,.043), col = deep;
  if (hit) {
    vec3 p = vW + rd * t, b = bump(q), tl = L - p; float eye, lid; vec3 alb = skin(q, eye, lid);
    // Turn the light into the whale's space rather than the other way round
    vec3 q1 = own(p + normalize(tl) * .05) - q, qm = own(p + uMoon * .05) - q, qv = own(p - rd * .05) - q; float r2 = dot(tl, tl), nl = max(dot(b, normalize(q1)), 0.), nm = max(dot(b, normalize(qm)), 0.);
    float shine = uHeat * 95. / (r2 + 16.) * exp(-sqrt(r2) * .055); float ripple = .75 + .5 * N1(vec3(p.xz * .9, uTime * .12));
    col = alb * (vec3(1., .56, .25) * shine * (nl * .92 + .08) + vec3(.36,.58,.86) * uMoonK * (.14 + nm) * exp(-(uAt.y - p.y) * .085) * ripple * mix(.3, 1., uMelt));
    float rim = pow(1. - max(dot(b, normalize(qv)), 0.), 3.); col += rim * vec3(.010,.040,.060) * (.4 + uHeat);
    if (eye > 0.) col += vec3(1., .72, .42) * wet * uHeat * 1.5 + eye * vec3(.5,.26,.10) * shine * .03;
  } else t = 40.;
  vec3 T = exp(-t * fogK); vec3 o = L - vW; float bb = dot(o, rd), cc = sqrt(max(dot(o, o) - bb * bb, .05)), glow = (atan((t - bb) / cc) + atan(bb / cc)) / cc; // light hanging in the water between here and there
  col = col * T * (1. + 1.6 * uDay) + deep * (1. - T) + vec3(.95,.44,.15) * uHeat * glow * .034 + (vec3(.0015,.0085,.0125) * uMoonK + vec3(.016,.060,.080) * uDay) * uMelt * (1. - exp(-t * .08));

  // Cracks and frozen bubbles, at different depths so they slide over each other as you walk
  float lampOn = uHeat * 3.4 / (1. + toLamp * toLamp * .11), handOn = uHand.w * 2.6 / (1. + h2 * .16), clear = exp(-far * .03); vec3 lit = vec3(.12,.19,.31) * uMoonK + vec3(1., .55, .22) * lampOn; float cr = 0., bu = 0.;
  for (int i = 0; i < 4; i++) { float h = float(i) * .34 + .02; vec2 u = P + rd.xz / max(-rd.y, .2) * h; if (i < 2) cr += veins(u * (.10 + .16 * float(i)), .0035 + .004 * float(i), float(i) * 3.1) * (.8 - .35 * float(i)); if (i > 0) bu += bubbles(u * (2.6 - .4 * float(i)) + float(i) * 7., float(i)) * (.6 - .12 * float(i)); }
  col += (vec3(.10,.16,.24) * uMoonK + vec3(.55,.34,.17) * (lampOn + handOn)) * (cr * .42 + bu * .34) * clear * (.25 + .75 * uMelt);

  // What lies on top: sky, a little shine, and snow the warmth has not reached yet
  float F = .035 + .965 * pow(1. - max(dot(-I, N), 0.), 5.); vec3 R = reflect(I, N); col = mix(col, sky(R), F * .75);
  float mr = max(dot(R, uMoon), 0.); col += vec3(.80,.90,1.) * uMoonK * sh * (1. - uDay) * (pow(mr, 4800.) * .60 + pow(mr, 300.) * .055); // the moon in the ice: a glint with a soft edge
  vec3 toL = uLamp - vW; col += vec3(1., .55, .2) * uHeat * pow(max(dot(R, normalize(toL)), 0.), 1400.) * 3. + vec3(1., .5, .18) * uHeat * pow(max(dot(R, normalize(toL)), 0.), 16.) * .10;
  float melt = smoothstep(-2.5, 2.5, uMelt * 34. - toLamp - (nn - .47) * 14.), frost = smoothstep(.30, .62, nn + (n2 - .47) * .35 + .16 * (1. - melt)) * mix(1., .10, melt); frost = max(frost, (1. - melt) * .72); frost = max(frost, smoothstep(15.5, 19., edge + (nn - .47) * 9.) );
  float ndl = max(dot(normalize(vec3(g.x * .12, 1., g.z * .12)), uMoon), 0.); vec3 snow = vec3(.80,.86,.95) * (vec3(.34,.50,.89) * .32 * uMoonK * ndl * sh + vec3(.010,.021,.052) + vec3(.002,.030,.007) * uAur.w + vec3(.62,.60,.66) * uDay * (.5 + .5 * ndl * sh) + vec3(1., .52, .2) * lampOn * .32 * clamp(uLamp.y - vW.y, .2, 1.) + vec3(1., .45, .15) * hand * .9);
  col = mix(col, snow, frost * .94); col *= 1. - .55 * exp(-dot(P - uFoot.xz, P - uFoot.xz) * 3.);
  gl_FragColor = vec4(col, 1.);
}`;

// shore: what the bank round the ice is made of. summer: what it is made of where the ground is lower in summer, and where that is (mat, near). hang: how high the lamp hangs. post: draw a lantern here.
export const makeWhale = (scene, land, [x, z], turn = -0.16, { shore = snowRock({ detail: 1, level: 0.2 }), summer = null, hang = 1.62, post: lantern = true } = {}) => {
  const R0 = 19, R1 = 34, ground = land.H, meadow = land.summerH, close = (X, Z) => Math.hypot(X - x, Z - z) < R1 + 3; let top = -1e9; for (let i = 0; i < 500; i++) { const a = i * 2.4, r = R0 * 1.15 * Math.sqrt(i / 500); top = Math.max(top, ground(x + Math.cos(a) * r, z + Math.sin(a) * r)); } top += 0.15;
  const height = (X, Z, under = ground) => { const d = Math.hypot(X - x, Z - z), w = d + 2.2 * noise(X * 0.12, 7, Z * 0.12); if (w < R0) return top; const k = smooth(R0, R1, w), g = under(X, Z); return d > R1 + 3 ? g : lerp(top + 1.5 * smooth(R0, R0 + 6, w), g, smooth(0.25, 1, k)) + 0.35 * noise(X * 0.5, 2, Z * 0.5) * smooth(R0, R0 + 5, w) * (1 - k); };
  land.H = (X, Z) => close(X, Z) ? height(X, Z) : ground(X, Z); const N = land.N; for (const k of ['summerH', 'winterH']) { const under = land[k]; if (under) land[k] = (X, Z) => close(X, Z) ? height(X, Z, under) : under(X, Z); }
  land.N = (X, Z, e = 0.35, out = V()) => close(X, Z) ? out.set(height(X - e, Z) - height(X + e, Z), 2 * e, height(X, Z - e) - height(X, Z + e)).normalize() : N(X, Z, e, out);
  const at = V(x, top, z), lamp = V(x - 3.2, top + hang, z + 0.4);
  const uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...U, ...SUM, uAt: { value: at }, uLamp: { value: lamp }, uHand: { value: new THREE.Vector4() }, uAur: { value: new THREE.Vector4() }, uFoot: { value: V(x, -99, z) },uHeat: { value: 0 }, uMelt: { value: 0 }, uOpen: { value: 0 }, uLook: { value: new THREE.Vector2(0.03, 0.02) }, uTurn: { value: turn }, uMoonK: { value: 1 }, uDay: { value: 0 } };
  const ice = new THREE.Mesh(new THREE.CircleGeometry(R0 + 2.5, 96).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms, lights: true, vertexShader: 'varying vec3 vW;\n#include <common>\n#include <shadowmap_pars_vertex>\nvoid main(){\n#include <beginnormal_vertex>\n#include <defaultnormal_vertex>\n#include <begin_vertex>\n#include <project_vertex>\n#include <worldpos_vertex>\n#include <shadowmap_vertex>\nvW = (modelMatrix * vec4(position, 1.)).xyz; }', fragmentShader: ICE })); ice.position.copy(at).setY(top + 0.01); ice.receiveShadow = true; scene.add(ice);
  const bank = (mat, under, near) => { // the shore: a low bank of snow round the ice. It goes on down under the ice at an even slope, or the line where they meet would be a saw.
    const nr = 26, ns = 160, pos = [], idx = [], some = []; for (let i = 0; i <= nr; i++) for (let k = 0; k <= ns; k++) { const a = k / ns * TAU, r = lerp(R0 - 3, R1 + 3, i / nr), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r, inside = R0 - r - 2.2 * noise(X * 0.12, 7, Z * 0.12); pos.push(X, inside > 0 ? top + 0.03 - 0.12 * inside : height(X, Z, under) + 0.03, Z); if (i < nr && k < ns) { const o = i * (ns + 1) + k, two = [o, o + 1, o + ns + 1, o + 1, o + ns + 2, o + ns + 1]; idx.push(...two); if (near?.(X, Z)) some.push(...two); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); if (near) g.setIndex(some); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; scene.add(m);
  }; bank(shore); if (summer) bank(summer.mat, meadow, summer.near);
  if (!lantern) return { at: lamp, top, height, uniforms, ice };
  // The lantern: a bent iron post with a lamp hanging from it
  const iron = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.6, metalness: 0.5 }), snow = new THREE.MeshStandardMaterial({ color: 0xdde6f5, roughness: 1 }), glass = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }), post = new THREE.Group(); scene.add(post); post.position.copy(lamp);
  const add = (g, m, x0 = 0, y0 = 0, z0 = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x0, y0, z0); o.castShadow = o.receiveShadow = m !== glass; post.add(o); return o; };
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.42, -1.7, 0), V(-0.42, -0.4, 0), V(-0.4, 0.45, 0), V(-0.24, 0.72, 0), V(-0.04, 0.66, 0), V(0, 0.44, 0)]), 40, 0.032, 8), iron); add(new THREE.ConeGeometry(0.24, 0.17, 6), iron, 0, 0.29); add(new THREE.CylinderGeometry(0.17, 0.19, 0.05, 6), iron, 0, -0.22); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU + 0.52; add(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 5), iron, Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165); }
  add(new THREE.CylinderGeometry(0.155, 0.155, 0.4, 6, 1, true), glass); const cap = new THREE.SphereGeometry(0.2, 14, 8, 0, TAU, 0, Math.PI / 2); add(cap.clone().scale(1.05, 0.55, 1.05), snow, 0, 0.31); add(cap.clone().scale(0.42, 0.4, 0.42), snow, -0.24, 0.735);
  const flame = makeFlame(scene, 0.3), whale = { at: lamp, group: post, heat: 0, power: 0, top, height, uniforms, ice,
    update(cam, lean) { const h = whale.heat, T = U.uTime.value, fl = 1 + 0.08 * Math.sin(T * 11) * Math.sin(T * 6.3); uniforms.uHeat.value = h * fl; flame.set(V(lamp.x, lamp.y - 0.2, lamp.z), h * fl, cam, lean * 0.2); glass.color.setRGB(1.2 * h, 0.5 * h, 0.13 * h); whale.power = h * fl * 1.1; } };
  return whale;
};

// The test page, at ?at=whale: walk out onto the ice with the flame in hand and light the lantern
export const tryWhale = ({ W, beats, hint, HOLD, reveal, sparks, kept }) => {
  const { G, lofi, rig, fires, sound, view, land } = W, [x, z] = [78, -34], whale = makeWhale(view.scene, land, [x, z]), u = whale.uniforms, { top, at } = whale, eye = V(x + 0.4, top - 2.9, z + 3), P = (a, b, c) => V(x + a, top + b, z + c); let lit = 0, tend = 0, blink = 6;
  const tone = (f, slideTo, when, d, v = 0.2) => { sound.tone({ f, slideTo, v, a: d * 0.4, d, at: when, wet: 1, dry: 0.3 }); sound.tone({ f: f * 2.01, slideTo: slideTo * 2.01, v: v * 0.3, a: d * 0.4, d, at: when, wet: 1, dry: 0.1 }); }, call = () => { tone(104, 156, 0, 1.7); tone(156, 98, 1.6, 2.8); tone(196, 131, 5.2, 2.4, 0.13); };
  fires[2] = Object.assign(whale, { target: 0 }); view.grade.uIce.value = 0; W.input.lock = true; G.place = new THREE.Vector4(x, top, z, 90);
  Object.assign(G, { beat: 'whale', t: 0, veil: 0, moon: 1, wide: 1, back: true, free: true, flame: 1, has: { flame: true, scarf: true, staff: false } }); lofi.put(x + 4.5, z + 17, 0.44); rig.yaw = 0.52; rig.at.copy(lofi.pos).y += 1.6; rig.k = rig.kTo = 0;
  beats.whale = dt => {
    const p = lofi.pos, d = Math.hypot(p.x - x, p.z - z), a = Math.hypot(p.x - at.x + 0.3, p.z - at.z); G.wind = Math.min(G.wind, 0.4); u.uFoot.value.copy(p);
    if (d > 24) { p.x = x + (p.x - x) / d * 24; p.z = z + (p.z - z) / d * 24; } if (a < 0.75 && a > 1e-3) { p.x = at.x - 0.3 + (p.x - at.x + 0.3) / a * 0.75; p.z = at.z + (p.z - at.z) / a * 0.75; }
    if (!whale.target) {
      const by = a < 2.7; hint(by ? HOLD('light the lantern') : 'Walk to the lantern', G.t > 1.2); if (!by || lofi.sit < 0.7 || (tend += dt) < 0.5) return;
      whale.target = 1; hint('', false); sound.start(); sound.flare(); for (let k = 0; k < 26; k++) sparks.spawn(at.clone().add(V(0, 0.1, 0)), V((Math.random() - 0.5) * 1.1, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 1.1), 0.9 + Math.random() * 0.6, 0.035, [6, 2, 0.4], -0.6);
      reveal([[0, P(3.2, 2.3, 9), P(-2.2, 0.1, 0.6), 48], [2.2, P(3.2, 2.3, 9), P(-2.2, 0.1, 0.6), 48], [8, P(1.4, 12.5, 16.5), P(2.6, -2.5, -0.6), 54], [9.4, P(1.4, 12.5, 16.5), P(2.6, -2.5, -0.6), 54], [13.5, P(1.8, 4.6, 9.4), P(0.5, -2, 2.9), 42], [17, P(1.8, 4.6, 9.4), P(0.5, -2, 2.9), 40]], Math.atan2(p.x - eye.x - 0.6, p.z - eye.z), 9); return;
    }
    lit += dt; u.uMelt.value = smooth(0.4, 8, lit); for (const f of kept.list) if (f && f.show > 0) kept.set(f, Math.min(f.show, 1 - smooth(0.05, 0.4, u.uMelt.value))); if (lit > 8.6 && !whale.called) { whale.called = 1; call(); } if (lit > blink) blink = lit + 5 + Math.random() * 6;
    const shut = Math.max(smooth(0.22, 0, Math.abs(lit - blink + 0.4)), 0); u.uOpen.value = smooth(11.2, 13.8, lit) * (1 - shut); // once awake, it watches him
    const k = 1 - Math.exp(-dt * 1.6), n = smooth(14, 15.5, lit); u.uLook.value.x += (clamp((p.x - eye.x) / 9, -1, 1) * 0.19 * n - u.uLook.value.x) * k; u.uLook.value.y += (clamp((eye.z - p.z) / 9, -1, 1) * 0.10 * n - u.uLook.value.y) * k;
  };
  return whale;
};
