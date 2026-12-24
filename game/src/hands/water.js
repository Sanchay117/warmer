// A waterfall that froze before it landed, with nothing behind it for it to fall from. Light the lantern and it goes on, only the
// other way: up, off the edge that isn't there, and out over the whole sky.
import * as THREE from 'three';
import { V, TAU, boulder, put, lump, worn, solid, makeLantern, HANG, clamp, lerp, smooth, noise } from './stuff.js';
import { U, NOISE } from '../glsl.js';
import { SKY, seeded } from './sky.js';
import { GROUND, makeBank } from './ground.js';
import { flow } from './rig.js';

const EDGE = 22.6, BACK = 2.2, SKYWARD = 165; // metres: how high the edge is, how it bends back there, how far up the water can still be seen
const GO = 6.2, UP = 2.9, front = t => t <= GO ? -9 : -1 + 26.5 * Math.pow((t - GO) / UP, 1.7), lets = h => GO + UP * Math.pow(clamp((h + 1) / 26.5, 0, 1), 1 / 1.7), over = GO + UP; // when the foot gives way, how long until the last of it does
const crown = t => t < over ? front(t) : 25.5 + 30 * (t - over) + 22 * (t - over) ** 2; // how high the water has got
// The colour of the light in it, from the flame at the bottom to what it is up there
const HUE = 'vec3 hue(float y){ vec3 c = mix(vec3(1.,.55,.20), vec3(.13,1.,.50), smoothstep(.5, 5., y)); c = mix(c, vec3(.12,.80,.90), smoothstep(8., 17., y)); return mix(c, vec3(.42,.42,1.), smoothstep(16., 24., y)); }';

export const makeWaterfall = (scene, land, [x, z]) => {
  const y0 = land.H(x, z), P = (a, b, c) => V(x + a, y0 + b, z + c), rnd = seeded(23), g = new THREE.Group(); g.position.set(x, y0, z); scene.add(g);

  // ---------- the ice ----------
  const pos = [], idx = [], own = [], root = [], seams = [];
  // An icicle that hangs free. These let go one by one.
  const DOWN = [0, 0.035, 0.12, 0.3, 0.5, 0.74, 1], FAT = [0, 0.62, 1, 0.8, 0.58, 0.32, 0]; // how far down each ring of it is, and how thick it is there: round at the top, so none of them ends in a cut
  const hang = (at, size, w, seed) => { const o = pos.length / 3, SEG = 7, R = DOWN.length - 1, go = lets(at.y - size * 0.5) + 0.25 * rnd(), bx = (rnd() - 0.5) * 0.3, bz = (rnd() - 0.5) * 0.3; for (let k = 0; k <= R; k++) for (let i = 0; i < SEG; i++) { const u = DOWN[k], a = i / SEG * TAU, r = w * FAT[k] * (1 + 0.16 * Math.sin(u * 14 + seed * 9)); pos.push(at.x + Math.cos(a) * r + bx * u * u, at.y + w * 0.6 - u * size, at.z + Math.sin(a) * r + bz * u * u); own.push(1, at.y, seed, go); root.push(at.x, at.y, at.z); if (k < R) { const p = o + k * SEG + i, n = o + k * SEG + (i + 1) % SEG; idx.push(p, n, p + SEG, n, n + SEG, p + SEG); } } };
  // One strand of it: many runs of water that froze over each other, from as far down as it had got, up to an edge and a little way back over it. s: metres up from the ground.
  const strand = ({ at, half, thick, low, tail, NQ, NL, many, ledges }) => {
    const END = EDGE + BACK * Math.PI / 2 + tail, girth = 3.7 * half + 2.4 * thick, ring = (q, f, k) => noise(Math.cos(q * TAU) * f + at, k, Math.sin(q * TAU) * f), first = q => low + 1.7 * Math.max(0, 0.45 + 1.5 * ring(q, 3.2, 1)), last = q => END - 1.8 * Math.abs(ring(q, 4, 3)), lip = (l, q) => ledges[l] + 1.3 * ring(q, 1.4, l * 5 + 2) + 0.7 * ring(q, 5, l * 5);
    const spine = s => { const sway = at + 0.8 * noise(at, s * 0.13, 7), lean = 0.5 * noise(at + 3, s * 0.10, 2); if (s <= EDGE) return { x: sway, y: s, z: lean, ny: 0, nz: 1 }; const a = Math.min((s - EDGE) / BACK, Math.PI / 2), far = Math.max(0, s - EDGE - BACK * Math.PI / 2); return { x: sway, y: EDGE + Math.sin(a) * BACK - far * 0.10, z: lean - (1 - Math.cos(a)) * BACK - far, ny: Math.sin(a), nz: Math.cos(a) }; };
    const runs = Array.from({ length: many }, () => { const size = 2.5 + 9 * rnd() ** 1.6, tip = low - 1 + rnd() * (END - low - 1); return { q: rnd(), tip, top: Math.min(END + 1, tip + size), w: 0.15 + 0.40 * rnd() ** 1.7, lift: 0.05 + 0.30 * rnd(), k: rnd() * 40 }; }), near = Array.from({ length: NQ }, (_, i) => runs.filter(r => { const d = Math.abs(i / NQ - r.q); return Math.min(d, 1 - d) * girth < r.w + 0.5; }));
    const relief = (i, q, s) => { let best = 0; for (const e of near[i % NQ]) { if (s < e.tip || s > e.top) continue; const thin = Math.sqrt((s - e.tip) / (e.top - e.tip)), hw = e.w * thin * (1 + 0.18 * Math.sin(s * 2.3 + e.k)); let d = q - e.q; d = (d - Math.round(d)) * girth + 0.16 * Math.sin(s * 0.8 + e.k); if (Math.abs(d) < hw) best = Math.max(best, (e.lift * thin + hw * Math.sqrt(1 - (d / hw) ** 2)) * smooth(e.top, e.top - 1.6, s)); } return best + 0.16 * noise(Math.cos(q * TAU) * 3 + at, s * 0.35, Math.sin(q * TAU) * 3) + 0.05 * noise(Math.cos(q * TAU) * 11, s * 0.9, Math.sin(q * TAU) * 11); };
    const shelf = (q, s) => { let r = 0; ledges.forEach((_, l) => { const h = lip(l, q); r += 0.75 * Math.min(1, thick) * smooth(h - 0.25, h + 0.45, s) * smooth(h + 5.6, h + 0.45, s); }); return r; };
    const skin = (i, q, s0, off = 0) => {
      const a0 = first(q), a1 = last(q), s = clamp(s0, a0, a1), shut = Math.min(s < a0 + 1.3 ? Math.sqrt(Math.max(0, 1 - ((a0 + 1.3 - s) / 1.3) ** 2)) : 1, s > a1 - 1.5 ? Math.sqrt(Math.max(0, 1 - ((s - a1 + 1.5) / 1.5) ** 2)) : 1), c = Math.cos(q * TAU), d = Math.sin(q * TAU), a = half * (0.84 + 0.16 * smooth(low, EDGE, s)) * (0.8 + 0.2 * shut), b = thick * shut, m = spine(s);
      const px = Math.sign(c) * Math.abs(c) ** 0.84 * a, pn = Math.sign(d) * Math.abs(d) ** 0.84 * b, l = Math.hypot(c / a, d / Math.max(b, 0.05)), r = (relief(i, q, s) + shelf(q, s) + off) * shut, h = pn + d / Math.max(b, 0.05) / l * r; return V(m.x + px + c / a / l * r, m.y + m.ny * h, m.z + m.nz * h);
    };
    seams.push([pos.length / 3, NQ, NL]); for (let k = 0, o0 = pos.length / 3; k <= NL; k++) for (let i = 0; i <= NQ; i++) { const p = skin(i, (i % NQ) / NQ, lerp(low, END, k / NL)); pos.push(p.x, p.y, p.z); own.push(0, 0, 0, 0); root.push(0, 0, 0); if (k < NL && i < NQ) { const o = o0 + k * (NQ + 1) + i; idx.push(o, o + NQ + 1, o + 1, o + 1, o + NQ + 1, o + NQ + 2); } }
    const place = (q, s, off) => skin(Math.round(q * NQ) % NQ, q, s, off), n = Math.round(girth * 1.9);
    ledges.forEach((_, l) => { for (let i = 0; i < n; i++) { const q = (i + rnd() * 0.8) / n; hang(place(q, lip(l, q) + 0.42, -0.10), 0.5 + 2.4 * rnd() ** 1.8, 0.06 + 0.14 * rnd(), rnd()); } });
    for (let i = 0; i < n * 1.6; i++) { const q = rnd(), p = place(q, first(q) + 0.35 + 0.5 * rnd(), 0); hang(p, Math.min(0.7 + 3.4 * rnd() ** 1.4, p.y - 0.9), 0.08 + 0.17 * rnd(), rnd()); } // where it stopped
    for (let i = 0; i < n * 1.4; i++) { const q = rnd() < 0.45 ? ((rnd() < 0.5 ? 0 : 0.5) + (rnd() - 0.5) * 0.09 + 1) % 1 : 0.55 + rnd() * 0.40; hang(place(q, EDGE + 0.6 + rnd() * (END - EDGE - 1.6), -0.12), 0.6 + 2.8 * rnd() ** 1.5, 0.07 + 0.15 * rnd(), rnd()); } // under the edge
  };
  strand({ at: -1.3, half: 4.3, thick: 1.15, low: 2.5, tail: 2.8, NQ: 216, NL: 196, many: 210, ledges: [8.6, 14.8, 20.2] });
  strand({ at: 5.5, half: 1.25, thick: 0.75, low: 8.2, tail: 2.0, NQ: 84, NL: 130, many: 52, ledges: [14.4, 19.6] });
  strand({ at: -7.4, half: 0.75, thick: 0.55, low: 12.6, tail: 1.4, NQ: 56, NL: 90, many: 30, ledges: [18.2] });
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aOwn', new THREE.Float32BufferAttribute(own, 4)); geo.setAttribute('aRoot', new THREE.Float32BufferAttribute(root, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  { const n = geo.attributes.normal, a = V(), b = V(); for (const [o, NQ, NL] of seams) for (let k = 0; k <= NL; k++) { const i = o + k * (NQ + 1), j = i + NQ; a.fromBufferAttribute(n, i).add(b.fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, a.x, a.y, a.z); n.setXYZ(j, a.x, a.y, a.z); } }

  const uni = { uT: { value: 0 }, uClimb: { value: -9 }, uFront: { value: -9 }, uCrown: { value: -9 }, uRise: { value: 0 }, uFlow: { value: 0 }, uLan: { value: new THREE.Vector4(0, 2, 8, 0) }, uMoon: U.uMoon, uNight: SKY.uMoonK, uDay: SKY.uOut, uLow: { value: 0 }, uH: { value: 720 }, uTime: U.uTime, tN: U.tN };
  const ice = new THREE.MeshStandardMaterial({ roughness: 0.3, side: THREE.DoubleSide });
  ice.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aOwn; attribute vec3 aRoot; uniform float uT; varying vec3 vP, vWN, vAt; varying float vFree;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nfloat e = aOwn.x * max(uT - aOwn.w, 0.), an = e * (.25 + 1.3 * aOwn.z) * (aRoot.x > 0. ? -1. : 1.), ca = cos(an), sa = sin(an); mat3 turn = mat3(ca, sa, 0., -sa, ca, 0., 0., 0., 1.); if (aOwn.x > .5) objectNormal = turn * objectNormal;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vFree = aOwn.x; if (aOwn.x > .5) { vec2 out1 = normalize(aRoot.xz + vec2(.01, .3)); transformed = turn * (position - aRoot) * (1. - smoothstep(.5, 2.4, e)) + aRoot; transformed.y += e * (.8 + 2.4 * aOwn.z) + e * e * (6. + 5. * aOwn.z); transformed.xz += out1 * e * (.5 + 1.3 * aOwn.z); }')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWN = normalize(mat3(modelMatrix) * objectNormal); vAt = (modelMatrix * vec4(transformed, 1.)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vWN, vAt; varying float vFree; uniform float uT, uClimb, uFront, uNight, uDay, uTime; uniform vec4 uLan; uniform vec3 uMoon; float gWhite, gCap, gHot, gIn, gEdge; ${NOISE} ${HUE}`)
      .replace('#include <color_fragment>', `vec3 p = vP, v = normalize(cameraPosition - vAt), wn = normalize(vWN) * (gl_FrontFacing ? 1. : -1.); float r1 = N1(vec3(p.x * 1.5, p.y * .20, p.z * 1.5)), r2 = N1(vec3(p.x * 5., p.y * .62, p.z * 5.) + 3.), r3 = N1(vec3(p.x * 15., p.y * 2.6, p.z * 15.)); gHot = 0.;
        if (vFree < .5) { float cut = p.y + (N1(p * .8) - .47) * 5. + (r2 - .47) * 1.8 - uFront; if (cut < 0.) discard; gHot = exp(-cut * 1.6) * step(-3.9, uFront); }
        vec3 deep = p - v * .55; gIn = N1(vec3(deep.x * 2.3, deep.y * .34, deep.z * 2.3) + 7.); gEdge = 1. - abs(dot(wn, v)); gWhite = smoothstep(.38, .66, r1 * .48 + r2 * .32 + r3 * .20); gCap = smoothstep(.62, .86, wn.y + (r2 - .47) * .5) * step(.2, p.y);
        diffuseColor.rgb = mix(mix(vec3(.045,.13,.21), vec3(.50,.64,.76), gWhite * .85), vec3(.80,.86,.95), gCap);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(.16, .55, gWhite), .9, gCap);')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n{ vec3 gr = NG(vec3(vP.x * 5., vP.y * .8, vP.z * 5.)) * vec3(1., .16, 1.); normal = normalize(normal - (viewMatrix * vec4(gr, 0.)).xyz * .10 * (1. - gCap) * exp(-length(vViewPosition) * .02)); }')
      .replace('#include <opaque_fragment>', `float through = pow(max(dot(-v, uMoon), 0.), 3.) * .8 + .16, thin = pow(gEdge, 1.6); outgoingLight += (vec3(.30,.50,.92) * through * (.10 + .55 * thin + .25 * gIn * (1. - gWhite)) + vec3(.09,.16,.30) * pow(gEdge, 4.)) * uNight * (1. - uDay) * (1. - .7 * gCap) + mix(vec3(.17,.33,.50), vec3(.56,.72,.84), clamp(.15 + .5 * thin + .55 * gIn, 0., 1.)) * .62 * uDay * uDay;
        vec3 q = uLan.xyz - p; float r2l = dot(q, q); outgoingLight += diffuseColor.rgb * vec3(1., .50, .19) * uLan.w * (.35 + .65 * max(dot(wn, q / sqrt(r2l)), 0.)) / (.6 + r2l * .10);
        float y = p.y + (r1 - .47) * 6., on = smoothstep(uClimb + 1., uClimb - 3., y), lead = exp(-pow((y - uClimb + .8) * .55, 2.)) * step(-8., uClimb); // the light goes up inside it
        outgoingLight += hue(p.y) * (on * (.06 + 1.0 * gIn * gIn + .34 * thin) * (.80 + .20 * sin(uTime * 2.2 - p.y * .6)) * (1. - .55 * gWhite) + lead * (.14 + .75 * gIn) + gHot * 1.9) * (1. - .6 * uDay);
        #include <opaque_fragment>`);
  };
  ice.customProgramCacheKey = () => 'icefall'; const fall = new THREE.Mesh(geo, ice); fall.castShadow = true; fall.receiveShadow = false; fall.frustumCulled = false; g.add(fall);

  // ---------- the water ----------
  const LAY = 6, NU = 14, NV = 150, wp = [], wi = []; for (let l = 0; l < LAY; l++) for (let k = 0; k <= NV; k++) for (let i = 0; i <= NU; i++) { wp.push(i / NU - 0.5, k / NV, l); if (k < NV && i < NU) { const o = (l * (NV + 1) + k) * (NU + 1) + i; wi.push(o, o + 1, o + NU + 1, o + 1, o + NU + 2, o + NU + 1); } }
  const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); wg.setIndex(wi);
  const mix1 = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor };
  const water = new THREE.Mesh(wg, new THREE.ShaderMaterial({ uniforms: uni, side: THREE.DoubleSide, ...mix1,
    vertexShader: `uniform float uTime; varying vec3 vQ; varying vec2 vE; void main(){ float L = position.z, u = position.x, y = ${SKYWARD.toFixed(1)} * pow(position.y, 1.8), T = uTime, rope = smoothstep(17., 50., y), veil = smoothstep(56., 150., y), side = L < .5 ? 1. : L < 1.5 ? -1. : L < 2.5 ? .45 : L < 3.5 ? -.35 : L < 4.5 ? .42 : -.42;
      bool slim = L > 3.5; float w = mix(mix(slim ? 2.7 : (7.4 + 2.2 * smoothstep(1., 9., y)) * (1. - .10 * L), 4.6 - .3 * L, rope), 24., veil * veil), bulge = sqrt(max(1. - 4. * u * u, 0.)) * mix(1.4 + 1.6 * exp(-y * .6), .5, rope) * side, a = rope * (L * 1.0472 + y * .040 + .35 * sin(T * .21 + L * 1.7)), away = rope * 1.0 + veil * veil * 7.;
      vec2 ax = vec2(cos(a), sin(a)), no = vec2(-ax.y, ax.x), c = no * away * (1. + .3 * sin(T * .17 + L * 2.)); vec3 p = vec3(ax.x * u * w + no.x * bulge + c.x + (slim ? mix(3.5, 5.5, smoothstep(0., 9., y)) : -1.1) * (1. - rope), y, ax.y * u * w + no.y * bulge + c.y + .9 * (1. - smoothstep(0., 12., y)));
      p.xz += (.10 + .9 * rope + 3. * veil) * vec2(sin(y * .23 - T * 1.9 + L), cos(y * .19 - T * 1.6 + L * 2.3)) * .5; vQ = vec3(u * mix(w, 5., veil), y, L); vE = vec2(u, position.y); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.); }`,
    fragmentShader: `precision highp float; varying vec3 vQ; varying vec2 vE; uniform float uTime, uCrown, uFlow, uDay, uNight, uLow; uniform vec4 uLan; ${NOISE} ${HUE}
      void main(){ float y = vQ.y, L = vQ.z, f = log(1. + y * .045) * 3.4 - uTime * 1.15; if (y > uCrown + 2.) discard; // it gathers speed on the way up, so what is drawn on it gets longer
        float n1 = N1(vec3(vQ.x * .42 + L * 9., f * 1.5, L * 3.)), n2 = N1(vec3(vQ.x * 1.5 + L * 5., f * 3.6, 5. + L)), n3 = N1(vec3(vQ.x * 4.6, f * 8., 2. + L)), foam = smoothstep(.34, .64, n1 * .46 + n2 * .34 + n3 * .20), high = smoothstep(9., 46., y);
        float edge = smoothstep(.5, .30, abs(vE.x) + (n1 - .47) * .5 + (n2 - .47) * .16), a = edge * mix(.22 + .78 * foam, foam * foam, high) * smoothstep(uCrown + 1.5, uCrown - 2.5, y + (n1 - .47) * 5.) * smoothstep(mix(126., 19., uLow), mix(48., 4., uLow), y) * smoothstep(-.1, 1.3, y + (n2 - .47) * 1.6) * uFlow; if (a < .004) discard;
        vec3 c = mix(vec3(.10,.24,.34), vec3(.62,.80,.90), foam) * mix(.34 * uNight + .10, 1., uDay); vec3 q = uLan.xyz - vec3(vQ.x, y, 1.5); c += vec3(1., .50, .19) * uLan.w * (.25 + .75 * foam) * .55 / (.6 + dot(q, q) * .10);
        vec3 h = y < 24. ? hue(y) : mix(vec3(.42,.42,1.), vec3(.12,1.,.52), smoothstep(24., 58., y)); c = c * mix(.55, 1., smoothstep(0., 7., y)) + h * (.10 + .75 * foam * foam) * mix(.42, 1., smoothstep(0., 7., y)) * (1. - .8 * uDay) + h * exp(-max(uCrown - y, 0.) * .5) * 1.4;
        gl_FragColor = vec4(c * a, a * mix(.88, .0, high)); }` })); water.frustumCulled = false; water.renderOrder = 2; g.add(water);
  // The pool it comes out of
  const pool = new THREE.Mesh(new THREE.CircleGeometry(5.9, 64).rotateX(-Math.PI / 2).translate(0, 0.07, 1), new THREE.ShaderMaterial({ uniforms: uni, ...mix1, vertexShader: 'varying vec3 vP, vAt; void main(){ vP = position; vAt = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `precision highp float; varying vec3 vP, vAt; uniform float uTime, uFlow, uClimb, uDay, uNight; uniform vec4 uLan; ${NOISE} void main(){ vec2 e = vP.xz - vec2(0., 1.); float r = length(e), n = N1(vec3(e * .9, uTime * .25 * uFlow)), ring = sin(r * 5. + uTime * 7. + n * 5.) * smoothstep(5.8, 2., r) * uFlow; vec3 v = normalize(cameraPosition - vAt), nn = normalize(vec3(e / max(r, .01) * ring * .22 + (n - .47) * mix(.12, .5, uFlow), 1.).xzy); float fr = pow(1. - max(dot(nn, v), 0.), 3.);
      float vein = smoothstep(.022, .0, abs(N1(vec3(e * .62, 11.)) - .47)) + .6 * smoothstep(.016, .0, abs(N1(vec3(e * 1.7, 4.)) - .47)), blown = smoothstep(.47, .62, N1(vec3(e * .5, 21.)) + r * .018); vec3 warm = vec3(1., .5, .19) * uLan.w / (1. + dot(uLan.xyz - vP, uLan.xyz - vP) * .12), sky1 = (vec3(.05,.11,.20) * uNight + vec3(.4,.5,.6) * uDay) * fr;
      vec3 hard = mix(vec3(.006,.017,.034) + vein * vec3(.014,.030,.050) * (uNight + 5. * uDay) + sky1 * .6, vec3(.026,.043,.086) * (uNight + 10. * uDay), blown * .7) + warm * (.04 + .16 * vein + .34 * blown) + vec3(.13,1.,.50) * smoothstep(2., 16., uClimb) * (.05 + .10 * exp(-r * .35)) * (.4 + vein); // still ice, and it has cracks in it
      float foot = exp(-pow((length((vP.xz - vec2(-1.1, .9)) / vec2(3.7, 3.)) - .96) * 3.4, 2.)) + exp(-pow(max(length((vP.xz - vec2(3.5, .9)) / vec2(1.3, .6)) - .7, 0.) * 1.5, 2.)), froth = foot * smoothstep(.40, .62, N1(vec3(e * 2.6, uTime * 1.3)) * .6 + N1(vec3(e * 7., uTime * 2.4)) * .4 + foot * .10); // where it leaves the pool
      vec3 c = vec3(.010,.030,.045) + sky1 + vec3(.12,1.,.52) * (.05 + .26 * smoothstep(.2, 1., ring) + .5 * exp(-r * .75)) * (1. - .7 * uDay) + warm * .30 * (.3 + max(ring, 0.)) + froth * (vec3(.17,.42,.40) * (1. - .5 * uDay) + vec3(.5) * uDay + warm * .4); float a = smoothstep(5.85, 5.2, r + (N1(vec3(e * .8, 2.)) - .47) * 1.2); gl_FragColor = vec4(mix(hard, c, uFlow) * a, a); }` })); pool.renderOrder = 1; g.add(pool);

  // Drops that let go of it, and the mist round the foot: everything goes up
  const bits = (n, draw) => { const s = new Float32Array(n * 4).map(() => rnd()), b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(n * 3), 3)); b.setAttribute('aS', new THREE.BufferAttribute(s, 4)); const m = new THREE.Points(b, new THREE.ShaderMaterial({ uniforms: uni, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...draw })); m.frustumCulled = false; m.renderOrder = 4; g.add(m); return m; };
  bits(700, { vertexShader: `attribute vec4 aS; uniform float uTime, uRise, uH, uFlow; varying vec3 vC; ${HUE} void main(){ float age = fract(uTime * (.10 + .10 * aS.x) + aS.y), y = .1 + 34. * pow(age, 1.7), a = aS.z * 6.2832 + age * (1.5 - 3. * aS.x), r = mix(3.0 + 3.6 * aS.x * aS.x, 1.6 + 5. * aS.y * aS.x, smoothstep(0., .7, age)); vec4 v = modelViewMatrix * vec4(cos(a) * r * 1.25, y, sin(a) * r * .8 + .8, 1.); gl_Position = projectionMatrix * v; float on = smoothstep(aS.w, aS.w + .06, uRise * 1.06) * smoothstep(0., .04, age) * smoothstep(1., .75, age); vC = mix(vec3(.6,.85,1.), hue(y), .65) * on * (.5 + .5 * sin(uTime * 9. + aS.x * 60.)) * 1.6; gl_PointSize = max((.05 + .09 * aS.x) * uH * 1.3 / -v.z, 1.6) * step(.001, on); }`, fragmentShader: 'varying vec3 vC; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(vC * exp(-r * r * 5.) * smoothstep(1., .7, r), 1.); }' });
  bits(70, { vertexShader: 'attribute vec4 aS; uniform float uTime, uFlow, uH; varying float vK; void main(){ float age = fract(uTime * (.07 + .07 * aS.x) + aS.y), a = aS.z * 6.2832; float r = 1.5 + 3.4 * aS.w + age * 2.2; vec4 v = modelViewMatrix * vec4(cos(a) * r * 1.2, .5 + age * (3. + 6. * aS.x), sin(a) * r * .8 + 1., 1.); gl_Position = projectionMatrix * v; float size = 2.2 + 4.5 * age; vec4 n = projectionMatrix * (v + vec4(0., 0., min(size * .5, -v.z * .5), 0.)); gl_Position.z = n.z / n.w * gl_Position.w; vK = uFlow * smoothstep(0., .15, age) * smoothstep(1., .4, age) * smoothstep(.8, 4., -v.z); gl_PointSize = min(size * uH / -v.z, uH * .8) * step(.001, vK); }', fragmentShader: 'varying float vK; uniform float uDay; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4(mix(vec3(.10,.26,.22), vec3(.30,.33,.38), uDay) * vK * .30 * pow(max(1. - r, 0.), 1.5), 1.); }' });

  // ---------- where it stands ----------
  makeBank(scene, land, (q, a) => { const r = lerp(4.5, 11, q), px = x + Math.sin(a) * r * 1.06, pz = z + 1 + Math.cos(a) * r, open = smooth(0.25, 1.0, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))); return [px, pz, (0.06 + 0.75 * open * (1 + 0.6 * noise(px * 0.33, 6, pz * 0.33))) * Math.exp(-(((r - 6.7) / 1.25) ** 2)) - 0.6 * smooth(5.15, 4.5, r)]; }, { nr: 20, steep: 0.2 }); // its lip goes down under the pool
  solid(g, lump([[-7.3, -1.4, 1.5, 1], [-7.9, 1.5, 0.8, 2], [7.2, -0.8, 1.25, 3], [-5.2, -5.1, 1.75, 5], [4.4, -5.4, 1.45, 6], [0.3, -6.9, 1.15, 7]].map(([a, b, r, k]) => put(boulder(r, k * 3.1), a, r * 0.36, b, 0, k * 1.7))), worn(0x2b3442, { rough: 0.95, snow: 1, grain: [0.6, 0.6, 0.6], drift: 0.3 }));
  const lamp = P(-6.4, 0, 9.6); lamp.y = land.H(lamp.x, lamp.z) + HANG * 1.25; const lantern = makeLantern(scene, lamp, { size: 1.25, turn: 0.4 }), look = V();
  uni.uLan.value.set(lamp.x - x, lamp.y - y0, lamp.z - z, 0);

  const w = { name: 'water', lantern, at: lamp, lit: 0, near: 0, light1: 0,
    block: [{ x, z: z + 0.9, r: 5.7 }], stand: P(1.6, 0, 12.4), least: 14.6, long: 19.4,
    get gaze() { return look.set(x, y0 + clamp(w.lit < GO ? w.lit * 3.4 : crown(w.lit), 1.5, 90), z); },
    shots: () => flow([[0, P(3.6, 1.7, 21), P(-0.6, 7.6, 0), 58], [3, P(5.6, 1.5, 19.5), P(0, 11.5, 0), 62], [GO - 0.7, P(6.8, 1.3, 17.6), P(-0.2, 5.2, 0), 60], [GO + 0.8, P(6.6, 1.2, 17.2), P(-0.2, 6, 0), 62], [over, P(5.6, 1.15, 17.0), P(0, 21, -2), 70], [over + 1.5, P(4.4, 1.25, 17.6), P(0, 40, -12), 76], [over + 3.4, P(2.2, 1.7, 21), P(-2, 46, -26), 78], [w.long - 1.4, P(-2.4, 3.6, 33), P(0, 30, -36), 76], [w.long, P(-3, 3.9, 34.5), P(0, 29, -36), 76]]),
    light(sound) {
      const up = [62, 66, 69, 74, 76, 78, 81, 86, 88, 90]; up.forEach((m, i) => sound.note(m, { v: 0.07, warm: 0.15, long: 1.6, at: 0.9 + i * 0.47 }));
      for (let i = 0; i < 26; i++) { const at = 2.4 + 3.6 * (i / 26) ** 0.7; sound.tone({ f: 620 + 34 * i, slideTo: 1500 + 60 * i, v: 0.035, a: 0.002, d: 0.07, at, wet: 0.7 }); } // drips, the wrong way round
      sound.tone({ f: 70, slideTo: 34, v: 0.42, a: 0.01, d: 1.1, at: GO, wet: 0.4 }); [50, 57, 62, 66, 69, 73, 76, 81, 86, 90, 93].forEach((m, i) => sound.note(m, { v: 0.13, warm: 0.8, long: 2.4, at: over - 0.5 + i * 0.16 }));
    },
    update(dt, T, cam, sparks, sound, lofi) {
      const t = w.lit, day = SKY.uOut.value; uni.uT.value = t; uni.uClimb.value = t > 0 ? lerp(-6, 30, smooth(0.5, 5.8, t)) : -9; uni.uFront.value = t > 0 ? front(t) : -9; uni.uCrown.value = t > GO ? crown(t) - 2 : -9; uni.uFlow.value = smooth(GO, GO + 0.9, t); uni.uRise.value = 0.16 * smooth(2.4, 5.6, t) + 0.84 * smooth(GO, over, t); uni.uLan.value.w = lantern.power * 2.2; uni.uH.value = innerHeight; uni.uLow.value = smooth(0, 0.5, day); // when the sky opens it sinks, or it would run right across his face
      fall.visible = t < over + 3; fall.castShadow = t < GO + 1.5; water.visible = t > GO; w.light1 = smooth(1.5, 6, t) * 0.35 + 0.65 * smooth(GO, over, t); GROUND.uFall.value.set(x, y0 + 5.5, z + 1, 1.25 * w.light1 * (1 - day));
      SKY.uAur.value.set(x, z, 620 * smooth(over + 0.7, over + 9.5, t), smooth(over + 0.7, over + 5, t) * (1 - day) * (1 - smooth(0.02, 0.4, SKY.uSeam.value)));
      const d = Math.hypot(cam.position.x - x, cam.position.y - y0 - 4, cam.position.z - z); w.near = uni.uFlow.value / (1 + (d / 15) ** 2);
      if (!(dt > 0)) return; const past = s => t >= s && t - dt < s;
      for (const s of [1.7, 2.9, 3.8, 4.6, 5.3]) if (past(s)) sound.crack(0.15 + (s - 1.7) * 0.12); if (past(GO)) { sound.crack(1); sound.whoosh(0.5, 3.4); sound.rumble(0.35, 4); } if (past(over - 0.2)) sound.whoosh(0.6, 3); if (past(over + 0.9)) sound.glitter(0.045, 7);
      if (t > GO && t < over + 0.4) for (let i = 0; i < 5; i++) { const a = Math.random() * TAU, h = Math.min(front(t), 22); sparks.spawn(P(Math.cos(a) * 4.2, Math.max(h, 0.3) + Math.random(), Math.sin(a) * 2 + 0.8), V(Math.cos(a) * 1.6, 4 + Math.random() * 7, Math.sin(a) * 1.6), 1.1 + Math.random() * 0.6, 0.06 + 0.22 * Math.random() ** 3, i ? [0.5, 0.9, 1.1] : [0.2, 0.9, 0.5], 3); }
    } };
  return w;
};
