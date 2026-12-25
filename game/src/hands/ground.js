// The valley floor. It is the hollow of two hands under deep snow, and from high up you can see the lines in the palms.
import * as THREE from 'three';
import { ridged } from '../shape.js';
import { U, NOISE } from '../glsl.js';
import { clamp, lerp, smooth, noise, fbm } from './shape.js';
import { SKY, LAMPS, daylight } from './sky.js';
import { SUM, GATE, SUMMER, LEAVE } from './summer.js';
import { SPOT, ODD, ROAM, DEEP, RIM, YAW, HOUSES, CHAPEL, LONE, mounds, hollow } from './plan.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
export { SPOT, ROAM };

const LINES = [ // where, how wide, how deep
  [[[0, 170], [7, 110], [-5, 55], [4, 0], [-3, -60], [3, -170]], 8, 2.2], // where one hand meets the other
  [[[-24, -146], [-64, -88], [-80, -18], [-62, 52], [-20, 120]], 6.5, 1.9], [[[26, -146], [62, -92], [82, -28], [68, 46], [26, 118]], 6.5, 1.9],
  [[[-150, -66], [-72, -96], [0, -70], [72, -94], [150, -62]], 6, 1.7], [[[-148, 12], [-68, -4], [0, 14], [68, -2], [148, 16]], 6, 1.5],
].map(([p, w, d]) => ({ pts: new THREE.CatmullRomCurve3(p.map(([x, z]) => V(x, 0, z))).getPoints(60), w, d }));
const creases = (x, z) => { let y = 0; for (const { pts, w, d } of LINES) { let best = 1e9; for (let i = 0; i < pts.length - 1; i++) { const a = pts[i], b = pts[i + 1], ex = b.x - a.x, ez = b.z - a.z, t = clamp(((x - a.x) * ex + (z - a.z) * ez) / (ex * ex + ez * ez), 0, 1), q = (x - a.x - ex * t) ** 2 + (z - a.z - ez * t) ** 2; if (q < best) best = q; } y -= d * Math.exp(-best / (w * w)); } return y; };
const raw = (x, z) => {
  const r = Math.hypot(x, z) || 1, c = x / r, s = z / r, q = r + 24 * noise(c * 1.7 + 3, 5, s * 1.7) + 8 * noise(x * 0.03, 8, z * 0.03);
  let y = 3.4 * fbm(x * 0.012 + 4, 1.7, z * 0.012, 4) + 0.8 * fbm(x * 0.06, 9, z * 0.06, 3);
  y += smooth(126, 440, q) * (60 + 28 * noise(c * 2.6 + 9, 2, s * 2.6)) + smooth(135, 300, q) * 26 * (ridged(x * 0.0105, z * 0.0105, 4) - 0.32);
  return y - smooth(455, 800, r) * 420;
};
const FLAT = Object.entries(SPOT).filter(([k]) => k !== 'start').map(([k, [x, z]]) => ({ x, z, r: { light: 9, ship: 24, door: 8, tree: 8, whale: 23, yetis: 11, carousel: 13, water: 15, town: 12.5, phone: 3.4 }[k], y: raw(x, z) - (k === 'whale' ? 1.2 : 0) + (k === 'phone' ? creases(x, z) : 0) })).concat(Object.entries(ODD).map(([k, [x, z]]) => ({ x, z, r: { flake: 6, bug: 9, seed: 2.5 }[k], y: raw(x, z) + creases(x, z) }))); // the telephone stands where two lines of the palm cross
const height = (x, z) => { let y = raw(x, z); if (Math.hypot(x, z) < 200) y += creases(x, z); for (const f of FLAT) { const d = Math.hypot(x - f.x, z - f.z); if (d < f.r * 2.4) y = lerp(f.y, y, smooth(f.r * 0.8, f.r * 2.4, d)); } return y + mounds(x, z); };

// The town under the snow. Once its windows are lit, their light comes up through it, so every point of the snow looks down there: which wall, which roof or which street lies behind it?
// uHA: where a house is, half its length and half its width. uHB: its eaves, its ridge, whether it is turned, and when its light goes on. uTown: how high the snow lies, seconds since somebody woke them
const TOWNS = HOUSES.length + 1, TOWN = /* glsl */`
uniform vec4 uHA[${TOWNS}], uHB[${TOWNS}]; uniform vec2 uTown;
float pane(float x, float h, float soft){ return smoothstep(h + soft, h - soft, abs(x)); }
vec3 below(vec3 w){
  vec2 e = w.xz - vec2(${SPOT.town.map(q => q.toFixed(1)).join()}); if (dot(e, e) > 430.) return vec3(0.); float c = ${Math.cos(YAW).toFixed(5)}, s = ${Math.sin(YAW).toFixed(5)};
  vec3 r = refract(normalize(w - cameraPosition), vec3(0.,1.,0.), .76) + 1e-5, o = vec3(e.x * c - e.y * s, ${DEEP.toFixed(2)} + w.y - uTown.x, e.x * s + e.y * c), d = vec3(r.x * c - r.z * s, r.y, r.x * s + r.z * c), at = vec3(0.); float t = -o.y / d.y, on = 0., halo = 0.; int hit = -1, side = 0;
  for (int i = 0; i < ${TOWNS}; i++) { vec4 a = uHA[i], b = uHB[i]; vec3 q = o - vec3(a.x, 0., a.y), v = d; if (b.z > .5) { q = q.zyx; v = v.zyx; } float k = smoothstep(0., .8, uTown.y - b.w), up = (b.y - b.x) / a.w; halo += k * exp(-dot(q.xz, q.xz) * .075);
    vec2 m0 = (-sign(v.xz) * a.zw - q.xz) / v.xz, m1 = (sign(v.xz) * a.zw - q.xz) / v.xz, g = vec2(v.y + up * v.z, v.y - up * v.z), f = (b.y - vec2(q.y + up * q.z, q.y - up * q.z)) / g; float t0 = max(m0.x, m0.y), t1 = min(m1.x, m1.y); int face = m0.x > m0.y ? 1 : 2;
    if (g.x < 0.) { if (f.x > t0) { t0 = f.x; face = 3; } } else t1 = min(t1, f.x); if (g.y < 0.) { if (f.y > t0) { t0 = f.y; face = 3; } } else t1 = min(t1, f.y); if (t0 < t1 && t1 > 0. && t0 < t) { t = max(t0, 0.); hit = i; side = face; on = k; at = q + v * t; } }
  float soft = .05 + .03 * t; vec3 light = vec3(0.);
  if (hit < 0) { vec3 p = o + d * t; float pool = 0.; for (int i = 0; i < ${TOWNS}; i++) { vec3 q = p - vec3(uHA[i].x, 0., uHA[i].y); if (uHB[i].z > .5) q = q.zyx; vec2 g = max(abs(q.xz) - uHA[i].zw, 0.); pool += smoothstep(0., .8, uTown.y - uHB[i].w) * exp(-dot(g, g) * .5) * (.75 + .5 * cos(min(abs(q.x), 3.) * 2.6)); } light = vec3(1.,.50,.16) * pool * 1.05; }
  else if (side == 3) light = vec3(.9,.34,.10) * .05 * on; // the roofs stay dark
  else { float x = side == 1 ? at.z : at.x, wide = side == 1 ? uHA[hit].w : uHA[hit].z, win = pane(abs(x) - wide * .56, .42, soft) * pane(at.y - 1.55, .55, soft); if (side == 1) win = max(win, pane(x, .36, soft) * pane(at.y - uHB[hit].x - .5, .42, soft)); light = vec3(1.,.54,.18) * on * (.22 + 4.6 * win); }
  return (light * exp(-t * vec3(.050,.085,.14)) + vec3(1.,.46,.15) * halo * .10) * smoothstep(430., 300., dot(e, e)) * (1. - .55 * uOut);
}`;

// Snow on whatever faces up, rock where it is steep, warm pools round the lanterns. In summer, a meadow. only: see summer.js. main: the ground itself, which is open over the town in summer
export const snowfield = ({ steep = 0.5, only = '', main = false } = {}) => {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }); mat.userData.under = true;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uSteep: { value: steep }, uFoot: GROUND.uFoot, uGrass: GROUND.uGrass, uGrow: GROUND.uGrow, uDoor: GROUND.uDoor, tCrowd: GROUND.tCrowd, uCrowd: GROUND.uCrowd, uFall: GROUND.uFall, uHA: GROUND.uHA, uHB: GROUND.uHB, uTown: GROUND.uTown, tN: U.tN, uTime: U.uTime, uGust: U.uGust }, SKY, SUM);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW, vWN;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvW = (modelMatrix * vec4(transformed, 1.)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vW, vWN; uniform sampler2D tShade, tCrowd; uniform mat4 uShadeM; uniform vec3 uFoot; uniform float uSteep, uTime, uGust, uOut, uSunK, uGrow; uniform vec4 uLamp[${LAMPS}], uBeamAt, uBeamTo, uGrass, uDoor, uCrowd, uFall; float gRock, gSpark, gBlow, gGreen, gB, gW; vec3 gN;\n${NOISE}${GATE}${SUMMER}${main ? TOWN : ''}
      float past(vec3 p){ if (uSunK < .001) return 1.; vec2 q = (uShadeM * vec4(p, 1.)).xy; return .2 * (texture2D(tShade, q).r + texture2D(tShade, q + vec2(.0012, .0005)).r + texture2D(tShade, q + vec2(-.0005, .0012)).r + texture2D(tShade, q + vec2(-.0012, -.0005)).r + texture2D(tShade, q + vec2(.0005, -.0012)).r); }`)
      .replace('#include <clipping_planes_fragment>', `gB = beyond(vW); gW = thawed(vW, gB); ${LEAVE[only] ?? ''} ${main ? `if (gW > .5 && distance(vW.xz, vec2(${SPOT.town})) < ${RIM}.) discard;` : ''}`)
      .replace('#include <normal_fragment_maps>', `
        vec3 wn = normalize(vWN); float dist = length(vW - cameraPosition), n1 = N1(vW * .09), n2 = N1(vec3(vW.x * .47 + vW.z * .17, vW.y * .9, vW.z * .47 - vW.x * .17));
        gRock = 1. - smoothstep(uSteep - .1, uSteep + .1, wn.y + (n1 - .47) * .75 + (n2 - .47) * .3); float near = exp(-dist * .02);
        vec3 g = NG(vW * mix(vec3(1.6, 1.6, .9), vec3(1.1, 2.4, 1.1), gRock)), g2 = NG(vW * .22 + 3.1); wn = normalize(wn - g * near * mix(.10, .42, gRock) - g2 * exp(-dist * .0022) * mix(.10, .5, gRock));
        gSpark = (1. - gRock) * step(.9982, h31(floor(vW * 90.))) * exp(-dist * .16);
        gBlow = smoothstep(.5, .78, N1(vec3(vW.x * .42, vW.y * .2, vW.z * .07 + uTime * .55)) + (N1(vec3(vW.x * .1, 3., vW.z * .03 + uTime * .22)) - .47) * .7) * uGust * (1. - gRock) * exp(-dist * .016);
        vec2 gp = vW.xz - uGrass.xy; float ga = dot(normalize(gp + 1e-4), vec2(sin(uGrass.z), cos(uGrass.z))), gr = length(gp); gGreen = uGrow > .001 ? smoothstep(1.2, -1.2, gr - uGrass.w * uGrow * (.55 + .45 * smoothstep(-.2, .8, ga)) + (n2 - .47) * 5. + (n1 - .47) * 7.) * step(gr, 60.) : 0.; if (gW > .001) gGreen = mix(gGreen, 1., gW);
        gN = wn; normal = normalize((viewMatrix * vec4(wn, 0.)).xyz);`)
      .replace('#include <lights_physical_fragment>', `
        diffuseColor.rgb = mix(vec3(.80,.86,.95), mix(vec3(.055,.068,.095), vec3(.14,.16,.2), n2), gRock);
        if (gW > .5) { // hills with woods on them, and snow left on the highest
          float fl, high = vW.y + (n1 - .47) * 34. + (n2 - .47) * 8., wood = smoothstep(.47, .55, N1(vec3(vW.xz * .0145, 4.)) * .62 + N1(vec3(vW.xz * .05, 6.)) * .38 + .10 * smoothstep(8., 30., vW.y)) * smoothstep(3., 13., vW.y) * smoothstep(74., 48., high); vec3 low = meadow(vW, dist, fl), trees = mix(vec3(.018,.055,.022), vec3(.075,.150,.040), N1(vW * .55) * .8 + n2 * .4 - .1);
          low = mix(mix(low, vec3(.20,.27,.10), smoothstep(12., 60., high) * .6), trees, wood); float bare = smoothstep(.62, .50, wn.y + (n2 - .47) * .3 + (n1 - .47) * .2); low = mix(low, mix(vec3(.17,.17,.16), vec3(.36,.34,.30), n2), bare * (1. - .5 * wood)); low = mix(low, vec3(.80,.86,.95), smoothstep(66., 82., high) * smoothstep(.42, .62, wn.y));
          ${only === 'summer' ? `{ // the streets of the town
            vec2 e = vW.xz - vec2(${SPOT.town}), q = vec2(e.x * ${Math.cos(YAW).toFixed(5)} - e.y * ${Math.sin(YAW).toFixed(5)}, e.x * ${Math.sin(YAW).toFixed(5)} + e.y * ${Math.cos(YAW).toFixed(5)}); float rough = (n2 - .47) * .9, way = max(smoothstep(1.75, 1.45, abs(q.y) + rough) * smoothstep(15.5, 13.5, abs(q.x) + rough * 2.), smoothstep(1.25, 1., abs(q.x - .6) + rough * .7) * smoothstep(-8.6, -7.8, q.y) * smoothstep(13., 11.6, q.y));
            if (way > .01) { vec2 g = q * vec2(2.6, 3.3); g.x += .5 * mod(floor(g.y), 2.); vec2 f = abs(fract(g) - .5) * 2.; float r = h31(vec3(floor(g), 3.)), flat1 = clamp(dist * .035, 0., 1.), gap = smoothstep(1.02, .74, max(f.x, f.y) + .3 * (vn(vec3(q * 7., 1.)) - .5)); low = mix(low, mix(vec3(.12,.13,.06), mix(vec3(.27,.24,.20), vec3(.45,.41,.34), r) * (.8 + .4 * vn(vec3(q * 23., 5.))), mix(gap, .82, flat1)), way); } }` : ''}
          diffuseColor.rgb = mix(vec3(.80,.86,.95), low, gGreen); gSpark *= 1. - gGreen; gBlow *= 1. - gW; gRock = max(bare, .4); }
        else if (gGreen > .001) { vec3 low = mix(vec3(.055,.13,.025), vec3(.17,.30,.06), n2) * (.7 + .6 * N1(vW * 3.)); diffuseColor.rgb = mix(diffuseColor.rgb, low, gGreen); gSpark *= 1. - gGreen; gBlow *= 1. - gGreen; }
        roughnessFactor = mix(.82, .95, gRock);\n#include <lights_physical_fragment>`)
      .replace('#include <lights_fragment_begin>', daylight('past(vW)').replace('( NUM_POINT_LIGHTS > 0 )', '0'))
      .replace('#include <opaque_fragment>', `
        vec3 pool = vec3(0.); for (int i = 0; i < ${LAMPS}; i++) if (uLamp[i].w > .001) { vec3 q = uLamp[i].xyz - vW; float r2 = dot(q, q); pool += vec3(1., .45, .15) * uLamp[i].w * (.16 + .84 * max(dot(gN, q / sqrt(r2)), 0.)) / (.9 + r2 * .062) * smoothstep(2600., 200., r2); }
        if (uBeamAt.w > .001) { vec3 e = vW - uBeamAt.xyz; float a = dot(e, uBeamTo.xyz), r = length(e - uBeamTo.xyz * a), w = .7 + max(a, 0.) * uBeamTo.w * 1.5; pool += vec3(1., .74, .40) * uBeamAt.w * step(0., a) * exp(-r * r / (w * w)) * (.25 + .75 * max(dot(gN, -uBeamTo.xyz), 0.)) * 2.4; }
        if (uDoor.w > .001) { vec2 e = vW.xz - uDoor.xy; float c = cos(uDoor.z), s = sin(uDoor.z), u = e.x * c - e.y * s, v = e.x * s + e.y * c; pool += vec3(1.25,1.06,.70) * uDoor.w * 1.7 * smoothstep(-.1, .4, v) * smoothstep(1.35 + v * 1.2, .55 + v * .5, abs(u)) / (1. + v * v * .012) * (.35 + .65 * max(dot(gN, normalize(vec3(-s, .4, -c))), 0.)); }
        if (uCrowd.w > .001) { vec2 q = (vW.xz - uCrowd.xy) * uCrowd.z + .5; if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) pool += vec3(1., .45, .15) * texture2D(tCrowd, q).r * uCrowd.w * (.35 + .65 * max(gN.y, 0.)); }
        if (uFall.w > .001) { vec3 q = uFall.xyz - vW; float r2 = dot(q, q); if (r2 < 4900.) pool += vec3(.14,.95,.58) * uFall.w * (.2 + .8 * max(dot(gN, q / sqrt(r2)), 0.)) / (1. + r2 * .016) * smoothstep(4900., 900., r2); }
        pool *= 1. - .8 * gB; outgoingLight += diffuseColor.rgb * pool * .9 + gSpark * (reflectedLight.directDiffuse * 5. + pool * 2.) + gBlow * (vec3(.10,.145,.23) * (1. - uOut * .5) + reflectedLight.directDiffuse * .5) * .55;
        ${main ? 'if (uTown.y > 0. && gW < .5) { vec3 b = below(vW); outgoingLight = outgoingLight * (1. - .5 * min(b.r, 1.)) + b * (.70 + .65 * n2); }' : ''}
        vec2 ft = vW.xz - uFoot.xz; outgoingLight *= 1. - .55 * exp(-dot(ft, ft) * 5.);
        #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'snowfield' + only + main; return mat;
};
// When the windows of a house light up: one street after the other, away from the one chimney that smokes, and the chapel last
export const WAKES = h => h === CHAPEL ? 10.2 : h === LONE ? 1.7 : 3.4 + 0.36 * Math.hypot(h.u - LONE.u, h.v - LONE.v) + 0.5 * Math.sin(h.u * 7 + h.v * 3);
// Shared by every patch of snow. breath: how the wind blows, 1 out over the valley, -1 back again. Where he stands, and the summer that comes out of the door (x, z, which way, how far), the lights among the snow yetis (x, z, one over how wide, how bright), the green light of the waterfall (where, how bright)
export const GROUND = { breath: 0, uFoot: { value: V(0, -99, 0) }, uGrass: { value: new THREE.Vector4(0, 0, 0, 22) }, uGrow: { value: 0 }, uDoor: { value: new THREE.Vector4(0, 0, 0, 0) }, tCrowd: { value: null }, uCrowd: { value: new THREE.Vector4(0, 0, 1, 0) }, uFall: { value: new THREE.Vector4(0, 0, 0, 0) },
  uTown: { value: new THREE.Vector2(0, 0) }, uHA: { value: [...HOUSES, CHAPEL].map(h => new THREE.Vector4(h.u, h.v, h.w / 2, h.d / 2)) }, uHB: { value: [...HOUSES, CHAPEL].map(h => new THREE.Vector4(h.eaves, h.ridge, h.turn, WAKES(h))) } };

// Deeper snow laid over the ground, in a ring round something. at(q, a): q from the inside out, a the way round; gives x, z and how much deeper it is there.
// How it is lit is worked out from the ground underneath, so there is nothing to see where it runs out.
export const makeBank = (scene, land, at, { nr = 16, ns = 120, steep = 0.15, tuck = 0.2, cast = false, only = '' } = {}) => {
  const pos = [], nor = [], idx = [], n = V(), e = 1e-3;
  for (let i = 0; i <= nr; i++) for (let k = 0; k <= ns; k++) {
    const q = i / nr, a = k / ns * TAU, [x, z, up] = at(q, a), [x1, z1, u1] = at(q + e, a), [x2, z2, u2] = at(q, a + e), ax = x1 - x, az = z1 - z, bx = x2 - x, bz = z2 - z, D = ax * bz - az * bx; land.N(x, z, 1, n); n.set(n.x / n.y - ((u1 - up) * bz - (u2 - up) * az) / D, 1, n.z / n.y - (ax * (u2 - up) - bx * (u1 - up)) / D).normalize();
    pos.push(x, land.H(x, z) + up + 0.03 - tuck * smooth(0.86, 1, q), z); nor.push(n.x, n.y, n.z); if (i < nr && k < ns) { const o = i * (ns + 1) + k; idx.push(o, o + ns + 1, o + 1, o + 1, o + ns + 1, o + ns + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const m = new THREE.Mesh(g, snowfield({ steep, only })); m.receiveShadow = true; m.castShadow = cast; scene.add(m); return m;
};

export const makeGround = scene => {
  const E = 156, n = E * 2 + 1, h = new Float32Array(n * n); for (let k = 0; k < n; k++) for (let i = 0; i < n; i++) h[i + n * k] = height(i - E, k - E);
  const cell = (i, k) => i < 0 || k < 0 || i > n - 1 || k > n - 1 ? height(i - E, k - E) : h[i + n * k]; // past the edge too, or the light shows a square from high up
  const H = (x, z) => { const a = x + E, b = z + E; if (a < 0 || b < 0 || a > n - 1 || b > n - 1) return height(x, z); const i = Math.floor(a), k = Math.floor(b), u = a - i, v = b - k; return (cell(i, k) * (1 - u) + cell(i + 1, k) * u) * (1 - v) + (cell(i, k + 1) * (1 - u) + cell(i + 1, k + 1) * u) * v; };
  // The same place in summer: the hollow is open. Kept on the same grid, so that both fit together where it ends
  const [TX, TZ] = SPOT.town, B = RIM + 2, X0 = Math.floor(TX - B), Z0 = Math.floor(TZ - B), m = 2 * B + 2, low = new Float32Array(m * m); for (let k = 0; k < m; k++) for (let i = 0; i < m; i++) { const x = X0 + i, z = Z0 + k; low[i + m * k] = cell(x + E, z + E) - mounds(x, z) - hollow(x, z); }
  const summerH = (x, z) => { const a = x - X0, b = z - Z0; if (a < 0 || b < 0 || a >= m - 1 || b >= m - 1) return H(x, z); const i = Math.floor(a), k = Math.floor(b), u = a - i, v = b - k, o = i + m * k; return (low[o] * (1 - u) + low[o + 1] * u) * (1 - v) + (low[o + m] * (1 - u) + low[o + m + 1] * u) * v; };
  const land = { over: false, H: (x, z) => land.over ? summerH(x, z) : H(x, z), N: (x, z, e = 0.35, out = V()) => out.set(land.H(x - e, z) - land.H(x + e, z), 2 * e, land.H(x, z - e) - land.H(x, z + e)).normalize(), meshes: [], summerH, winterH: H }, mat = snowfield({ main: true }); // over: he is where it is summer
  const add = g => { const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; scene.add(m); land.meshes.push(m); return m; }, C = 52;
  for (let kz = 0; kz < n - 1; kz += C) for (let kx = 0; kx < n - 1; kx += C) {
    const pos = [], nor = [], idx = []; for (let k = 0; k <= C; k++) for (let i = 0; i <= C; i++) { const a = kx + i, b = kz + k, o = k * (C + 1) + i, v = V(cell(a - 1, b) - cell(a + 1, b), 2, cell(a, b - 1) - cell(a, b + 1)).normalize(); pos.push(a - E, cell(a, b), b - E); nor.push(v.x, v.y, v.z); if (i < C && k < C) idx.push(o, o + C + 1, o + 1, o + 1, o + C + 1, o + C + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); add(g);
  }
  { // the hollow
    const pos = [], nor = [], idx = [], at = (i, k) => low[clamp(i, 0, m - 1) + m * clamp(k, 0, m - 1)]; for (let k = 0; k < m; k++) for (let i = 0; i < m; i++) { const v = V(at(i - 1, k) - at(i + 1, k), 2, at(i, k - 1) - at(i, k + 1)).normalize(), o = i + m * k; pos.push(X0 + i, at(i, k), Z0 + k); nor.push(v.x, v.y, v.z); if (i < m - 1 && k < m - 1 && Math.hypot(X0 + i + 0.5 - TX, Z0 + k + 0.5 - TZ) < RIM + 1.2) idx.push(o, o + m, o + 1, o + 1, o + m, o + m + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx); const o = new THREE.Mesh(g, snowfield({ only: 'summer' })); o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); land.hollow = o;
  }
  { // everything further off, in rings
    const nr = 74, ns = 300, pos = [], idx = []; for (let i = 0; i <= nr; i++) { const r = 140 * (960 / 140) ** (i / nr); for (let k = 0; k <= ns; k++) { const a = k / ns * TAU, x = Math.sin(a) * r, z = Math.cos(a) * r; pos.push(x, height(x, z), z); if (i < nr && k < ns) { const o = i * (ns + 1) + k; idx.push(o, o + ns + 1, o + 1, o + 1, o + ns + 1, o + ns + 2); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); const p = g.attributes.position; for (let i = 0; i < p.count; i++) if (Math.max(Math.abs(p.getX(i)), Math.abs(p.getZ(i))) < E - 1) p.setY(i, p.getY(i) - 1.2); add(g); // tucked under the near ground, but only after its light was worked out
  }
  return land;
};
