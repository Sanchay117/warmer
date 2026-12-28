// The whale in summer. It is awake, and no larger than its lake has room for: round and round it goes under the lantern, comes up to breathe, and now and then all of it comes up.
// The water draws what is under it by itself (../whale.js). Here is where on its circle it is, and whatever of it is in the air.
import * as THREE from 'three';
import { V, TAU, clamp, lerp, smooth, solid } from './stuff.js';
import { smin } from './shape.js';
import { WHALE, LONG, SIZE, ROUND } from '../whale.js';
import { U, NOISE } from '../glsl.js';
import { SUM, GATE, only, cut } from './summer.js';
import { SKY } from './sky.js';

// ---------- its body ----------
// The same shape as in the shader, as a surface: x from snout to tail, y towards its back, z to its sides
const even = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * x * (x * (x * 6 - 15) + 10); }, girth = s => 3.35 * smooth(-0.09, 0.36, s) * (1 - 0.93 * even(0.26, 1.08, s)) + 0.30;
const trunk = (x, y, z) => { const s = clamp((x + LONG / 2) / LONG, 0, 1), c = y * (1 + (y > 0 ? 0.22 * smooth(0.26, 0.02, s) : 0)); const a = Math.hypot((x + 10.5) / 4.9, (y + 0.95) / 2.05, z / 2.45), b = Math.hypot((x + 10.5) / 4.9 ** 2, (y + 0.95) / 2.05 ** 2, z / 2.45 ** 2); return smin(Math.hypot(x - s * LONG + LONG / 2, c, z) - girth(s), a * (a - 1) / Math.max(b, 1e-4), 2.2); };
const makeBody = () => {
  const pos = [], idx = [], flap = []; // flap: how far out on a flipper
  // n rows of m points each. Every row is closed: its last point is joined to its first. turned: the other side of it is the outside
  const sheet = (n, m, at, turned = false, out = () => 0) => { const o = pos.length / 3; for (let i = 0; i <= n; i++) for (let k = 0; k < m; k++) { pos.push(...at(i / n, k / m * TAU)); flap.push(out(i / n)); if (i < n) { const a = o + i * m + k, b = o + i * m + (k + 1) % m; idx.push(...(turned ? [a, a + m, b, b, a + m, b + m] : [a, b, a + m, b, b + m, a + m])); } } };
  let tip = -17, to = -14; for (let i = 0; i < 24; i++) { const m = (tip + to) / 2; if (trunk(m, 0, 0) > 0) tip = m; else to = m; }
  sheet(58, 34, (u, a) => { const x = tip + 31.2 * (u < 0.08 ? 0.0372 * (u / 0.08) ** 2 : 0.0372 + (u - 0.08) / 0.92 * 0.9628), c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 6; for (let i = 0; i < 18; i++) { const r = (lo + hi) / 2; if (trunk(x, r * c, r * s) < 0) lo = r; else hi = r; } return [x, lo * c, lo * s]; });
  // The tail: two blades, with a notch between them
  sheet(34, 14, (u, a) => { const z = (u * 2 - 1) * 4.7, t = Math.min(1, Math.abs(z) / 4.7), front = -1.3 + 4.0 * t ** 1.5, end = lerp(1.05 + 1.5 * t ** 0.55, front, smooth(0.86, 1, t) ** 2), c = 0.5 - 0.5 * Math.cos(a); return [15.2 + lerp(front, end, c), 0.05 + Math.sin(a) * 0.30 * (1 - 0.72 * t) * (1 - 0.75 * c) * Math.sqrt(Math.max(0, 1 - t ** 8)) - 0.35 * t * t, z]; }, true);
  // The fin on its back
  sheet(8, 12, (u, a) => { const c = 0.5 - 0.5 * Math.cos(a), h = u * 1.55, l = 2.5 * (1 - u) ** 0.75 + 0.02; return [4.3 + 1.6 * u ** 1.4 + c * l, girth(0.68) - 0.35 + h, Math.sin(a) * 0.24 * (1 - u * 0.85) * (1 - 0.6 * c)]; });
  // The flippers, held out like wings
  for (const side of [1, -1]) sheet(22, 14, (u, a) => { const e = -Math.cos(u * Math.PI), f = 4 + 5.3 * e, r = Math.sqrt(Math.max(0, 1 - e * e)), w = clamp(f / 9, 0, 1), across = side * Math.cos(a) * r * (1.25 - 0.5 * w + 0.05 * Math.sin(f * 4)) + 0.5 * w * w, up = Math.sin(a) * r * 0.30 - 0.035 * f * Math.max(f, 0), c = Math.cos(0.95), s = Math.sin(0.95); return [-5.6 + f * c - across * s, -1.3 + up, side * (1.9 + f * s + across * c)]; }, true, u => clamp((4 - 5.3 * Math.cos(u * Math.PI)) / 9, 0, 1) ** 2);
  const g = new THREE.BufferGeometry(), rest = new Float32Array(pos); g.setAttribute('position', new THREE.BufferAttribute(rest.slice(), 3)); g.setIndex(idx); g.computeVertexNormals(); const n = g.attributes.normal.array.slice(); g.setAttribute('aQ', new THREE.BufferAttribute(rest, 3));
  return { g, rest, n, flap };
};
const wetSkin = u => {
  const mat = only(new THREE.MeshStandardMaterial({ roughness: 0.3 }), 'summer');
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tN: U.tN, uTime: U.uTime, uOut: SKY.uOut, uOpen: u.uOpen, uLook: u.uLook });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aQ; varying vec3 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvQ = aQ;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vQ; uniform float uTime, uOpen, uOut; uniform vec2 uLook;\n${NOISE}${WHALE}`)
      .replace('#include <color_fragment>', 'gSwim = 1.; gSide = vQ.z < 0. ? -1. : 1.; float eye, lid; diffuseColor.rgb = skin(vec3(vQ.xy, abs(vQ.z)), eye, lid) * 1.75;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(.24 + .30 * N1(vQ * 1.4), .08, eye);')
      .replace('#include <opaque_fragment>', `{ vec3 I = normalize(vSun - cameraPosition), n = inverseTransformDirection(normal, viewMatrix), R = reflect(I, n); float F = .035 + .965 * pow(1. - max(dot(-I, n), 0.), 5.); vec3 up = mix(vec3(.07,.17,.15), mix(vec3(.62,.72,.86), vec3(.30,.50,.92), smoothstep(0., .7, R.y)), smoothstep(-.12, .10, R.y));
        outgoingLight += F * up * mix(uOut * .75, 1., gB) + diffuseColor.rgb * vec3(.27,.34,.33) * max(.2 - n.y, 0.) * mix(uOut * .8, 1., gB); }\n#include <opaque_fragment>`); // it is wet: the sky and the lake are mirrored in it
  };
  mat.customProgramCacheKey = () => 'whale'; return mat;
};

// ---------- spray ----------
// White water in the air. Where a drop is follows from when and how it was thrown: the shader works that out
const MOST = 700, makeSpray = (scene, top) => {
  const g = new THREE.BufferGeometry(), from = new THREE.BufferAttribute(new Float32Array(MOST * 4).fill(-99), 4), go = new THREE.BufferAttribute(new Float32Array(MOST * 4), 4), how = new THREE.BufferAttribute(new Float32Array(MOST * 4), 4); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MOST * 3), 3)); g.setAttribute('aFrom', from); g.setAttribute('aGo', go); g.setAttribute('aHow', how);
  const m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: { uTime: U.uTime, uH: U.uTall, uOut: SKY.uOut, tN: U.tN, uTop: { value: top }, ...SUM }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec4 aFrom, aGo, aHow; uniform float uTime, uH, uOut, uTop; varying vec4 vC; varying vec3 vWorld; varying float vS; varying vec2 vH; ${GATE}
      void main(){ float t = uTime - aFrom.w, k = t / aHow.x, drag = aHow.z; vec3 p = aFrom.xyz + aGo.xyz * (1. - exp(-drag * t)) / drag; p.y -= aHow.w * t * t * .5; vWorld = p; vS = aHow.y < .16 ? -1. : fract(aFrom.x * 7.3 + aFrom.z * 3.1 + aFrom.w) * 9.; float b = beyond(p); vC = vec4(plainly(b, uOut) * vec3(.92,.98,1.06), smoothstep(0., .06, t) * pow(max(1. - k, 0.), 1.2) * aGo.w * smoothstep(uTop - .15, uTop + .1, p.y));
        vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; float wide = aHow.y * (vS < 0. ? 1. : .6 + 1.3 * k); vH = vec2(p.y - uTop, wide * .5); gl_PointSize = min(wide * uH * projectionMatrix[1][1] * .5 / max(-v.z, .3), 380.); if (t < 0. || k >= 1. || vC.a < .004) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec4 vC; varying vec3 vWorld; varying float vS; varying vec2 vH; ${GATE}${NOISE} void main(){ ${cut('summer')} vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), a = vS < 0. ? smoothstep(1., .55, r) : smoothstep(1., .1, r) * smoothstep(.30, .72, N1(vec3(q * 1.5 + vS * 3., vS + r)) + .30 * (1. - r)) * smoothstep(0., .5 * vH.y, vH.x - q.y * vH.y); gl_FragColor = vec4(vC.rgb, vC.a * a); }` })); m.frustumCulled = m.visible = false; m.renderOrder = 5; scene.add(m);
  let next = 0; return { m,
    // life: seconds. size: metres. drag: how soon the air stops it. fall: how heavy it is. white: how much of it there is
    drop(p, v, life, size, drag, fall, white) { from.setXYZW(next, p.x, p.y, p.z, U.uTime.value); go.setXYZW(next, v.x, v.y, v.z, white); how.setXYZW(next, life, size, drag, fall); next = (next + 1) % MOST; from.needsUpdate = go.needsUpdate = how.needsUpdate = true; } };
};

// ---------- what it does ----------
const TURN = TAU * ROUND, HALF = LONG / 2 * SIZE, DEEP = 1.95, CRUISE = 1.7; // metres once round. How deep its back bone lies when it only swims, and how fast that is
// Each of these is a path through the water, standing still while it swims along it. rise, sink: where, seen from the middle of the thing, how high, and how wide to each side. from: how far ahead of itself it has to begin. speed: metres a second
const ACTS = {
  leap: { rise: [0, 5.9, 10], sink: [-12.6, -2.6, 8], from: 26, speed: 5.1 },
  dive: { rise: [0, 1.75, 6.4], sink: [8.8, -2.9, 8.2], from: 13.5, speed: 2.3 },
};
const bell = u => { const b = 1 - u * u; return b > 0 ? b * b : 0; }, lean = u => { const b = 1 - u * u; return b > 0 ? -4 * u * b : 0; };
const N = 72, FORE = -16.2, REST = 19.6; // the table of its back bone: how many points, from where to where in its own space

export const makeSwimmer = (scene, [x, z], top, u) => {
  const { g, rest, n, flap } = makeBody(), body = solid(scene, g, wetSkin(u)), spray = makeSpray(scene, top), pos = g.attributes.position, nor = g.attributes.normal; body.frustumCulled = false; body.visible = false;
  const rise = u.uRise.value, sink = u.uSink.value, rings = u.uRing.value, F = new Float32Array(N + 1), Y = new Float32Array(N + 1), A = new Float32Array(N + 1), p0 = V(), v0 = V(), look = V();
  let at = 0, speed = CRUISE, act = null, rest1 = 2, turn = 0, beat = 0, lift = 0, ring = 0, met = false, was = 0, blown = 9, up = false;
  const rear = f => Math.max(-f - 1, 0) / HALF, high = f => -DEEP + rise.y * bell((f - rise.x) / rise.z) + sink.y * bell((f - sink.x) / sink.z) + lift * rear(f) ** 2, steep = f => rise.y / rise.z * lean((f - rise.x) / rise.z) + sink.y / sink.z * lean((f - sink.x) / sink.z) - 2 * lift * rear(f) / HALF;
  // Its back bone, from the middle to both ends: how far ahead, how high, how steep. The water draws the rest of it along the very same line, or the two would not meet where it comes out. lift: how high it holds its tail up, over the path
  const spine = () => { const M = Math.round(-FORE / (REST - FORE) * N), step = (REST - FORE) / N * SIZE; for (const dir of [1, -1]) { let f = 0, y = high(0); for (let i = M; i >= 0 && i <= N; i -= dir) { const a = Math.atan(steep(f)); F[i] = f; Y[i] = y; A[i] = a; f += dir * step * Math.cos(a); y += dir * step * Math.sin(a); } } };
  const bone = q => { const t = clamp((q - FORE) / (REST - FORE) * N, 0, N - 0.001), i = Math.floor(t), k = t - i; return [lerp(F[i], F[i + 1], k), lerp(Y[i], Y[i + 1], k), lerp(A[i], A[i + 1], k)]; };
  // Where a point of its body is in the valley. back: how far above its back bone, side: how far to the side of it, in metres
  const where = (q, back = 0, out = V(), side = 0) => { const [f, y, a] = bone(q), w = (at + f - back * Math.sin(a)) / ROUND, r = ROUND + side; return out.set(x + Math.cos(w) * r, top + y + back * Math.cos(a), z + Math.sin(w) * r); };
  const on = (f, out = V()) => { const w = (at + f) / ROUND; return out.set(x + Math.cos(w) * ROUND, top, z + Math.sin(w) * ROUND); };
  const ahead = (s = 1, out = V()) => out.set(-Math.sin(at / ROUND) * s, 0, Math.cos(at / ROUND) * s);
  const shape = () => {
    for (let i = 0; i < pos.count; i++) {
      const j = i * 3, q = rest[j], s = clamp((q + LONG / 2) / LONG, 0, 1.4), t = clamp((q - FORE) / (REST - FORE) * N, 0, N - 0.001), k = Math.floor(t), e = t - k, a = A[k] + (A[k + 1] - A[k]) * e, c = Math.cos(a), d = Math.sin(a), h = (rest[j + 1] + 1.1 * s * s * Math.sin(beat - s * 2.4) + 2.1 * flap[i] * Math.sin(beat * 0.45 + 1)) * SIZE;
      const w = (at + F[k] + (F[k + 1] - F[k]) * e - h * d) / ROUND, cw = Math.cos(w), sw = Math.sin(w), r = ROUND + rest[j + 2] * SIZE, nf = -n[j] * c - n[j + 1] * d, ny = -n[j] * d + n[j + 1] * c, nz = n[j + 2];
      pos.array[j] = x + cw * r; pos.array[j + 1] = top + Y[k] + (Y[k + 1] - Y[k]) * e + h * c; pos.array[j + 2] = z + sw * r; nor.array[j] = -sw * nf + cw * nz; nor.array[j + 1] = ny; nor.array[j + 2] = cw * nf + sw * nz;
    }
    pos.needsUpdate = nor.needsUpdate = true;
  };
  const wave = (p, strong) => { const o = rings[ring = (ring + 1) % rings.length]; o.set(p.x, p.z, 0, strong); }, any = (a, b) => a + (b - a) * Math.random();
  // A crown of water, thrown up and outwards round p
  const crown = (p, many, out, high, size, wide = 1.2) => { for (let i = 0; i < many; i++) { const a = Math.random() * TAU, r = Math.random(), c = Math.cos(a), s = Math.sin(a); p0.set(p.x + c * wide * any(0.3, 1), top + 0.05, p.z + s * wide * any(0.3, 1)); v0.set(c * out * any(0.3, 1), high * any(0.25, 1) * (1 - 0.35 * r), s * out * any(0.3, 1)); if (i % 4) spray.drop(p0, v0, any(1.0, 1.9), any(0.045, 0.12), 0.35, 8.5, any(0.6, 0.95)); else spray.drop(p0, v0.multiplyScalar(0.6), any(1.2, 2.4), size * any(2.2, 4.2), 1.3, 2.2, any(0.22, 0.42)); } };

  const w = { body, spray, show: false, // show: whether any summer is in the picture
    get act() { return act?.kind; }, get up() { return up; }, where, // up: some of it is out of the water
    // What there is to look at for somebody who stands by the lake: where it is about to come up, and then the part of it that is furthest out
    get look() { if (!act) return null; const past = at - act.x, far = act.a.rise[2] + HALF; if (past < -far - 1.5 || past > far) return null; let m = 0; for (let i = 0; i <= N; i += 6) if (Y[i] > Y[m]) m = i; return Y[m] > -0.4 ? where(FORE + (REST - FORE) * m / N, 0, look) : on(-past - 0.6 * act.a.rise[2], look); },
    begin(kind, far) { const a = ACTS[kind]; act = { kind, x: at + far, speed: a.speed, a }; rise.set(far + a.rise[0], a.rise[1], a.rise[2]); sink.set(far + a.sink[0], a.sink[1], a.sink[2]); },
    update(dt, cam, sound, him) {
      if (!w.show) { body.visible = spray.m.visible = false; up = false; return; } spray.m.visible = true;
      const near = Math.hypot(him.x - x, him.z - z), loud = clamp(1.25 - Math.hypot(cam.position.x - x, cam.position.z - z) / 62, 0, 1) ** 1.4;
      if (dt > 0) {
        const before = at; speed += ((act?.speed ?? CRUISE) - speed) * (1 - Math.exp(-dt * (act ? 0.9 : 0.55))); at += speed * dt; beat += dt * lerp(1.1, 2.5, clamp((speed - 1) / 3, 0, 1)) * (up && act?.kind === 'leap' ? 0.5 : 1); rise.x -= at - before; sink.x -= at - before; for (const o of rings) { o.z += dt; if (o.z > 9) o.w = 0; } blown += dt;
        // When he comes to the lake for the first time it doesn't make him wait. Otherwise it likes to do it where he can see it best
        if (!act && (rest1 -= dt) < 0 || (!act && !met && near < 34)) { const kind = near < 60 && !met ? 'leap' : ['dive', 'leap', 'dive'][turn++ % 3], from = ACTS[kind].from, to = (((Math.atan2(him.z - z, him.x - x) + (kind === 'leap' ? 0.5 : -0.4) - at / ROUND) % TAU) + TAU) % TAU * ROUND; /* a little to the side of him, or his own back would be in the way */ if (near < 60) met = true; w.begin(kind, to >= from && to < from + 20 ? to : to + TURN < from + 20 ? to + TURN : from); }
        if (act) {
          const past = at - act.x, tail = past - HALF, had = was - HALF, lip = act.kind === 'leap' ? 0.655 * ACTS.leap.rise[2] : 0, tick = (v, a, b) => a < v && b >= v; lift = act.kind === 'dive' ? 6.6 * smooth(-6.5, -0.5, tail) * smooth(8.4, 3.8, tail) : 1.5 * smooth(-6, 0, tail) * smooth(10, 6.5, tail);
          if (act.kind === 'dive') {
            const hole = past + 0.72 * HALF; if (tick(-0.9, was + 0.72 * HALF, hole)) { blown = 0; sound.blow(0.34 * loud); wave(where(-9.5), 0.7); } // it breathes out as soon as the top of its head is out
            if (tick(5.6, had, tail)) { wave(on(-HALF), 0.8); sound.splash(0.09 * loud); }
            if (tail > -4 && tail < 7 && Math.random() < dt * 70) { const b = where(any(16.2, 18), 0, p0, any(-1.7, 1.7)); if (b.y > top + 0.5) spray.drop(b, ahead(speed * 0.4, v0), any(0.5, 1.0), any(0.035, 0.09), 0.3, 9.5, any(0.6, 0.95)); } // water runs off its tail
          } else {
            const snout = past + HALF, last = was + HALF; if (tick(-lip, last, snout)) { const p = on(-lip - past); wave(p, 1.5); crown(p, 130, 3.4, 7.5, 0.34); sound.splash(0.28 * loud, 0.9); } if (tick(lip, last, snout)) { const p = on(lip - past); wave(p, 1.5); crown(p, 130, 4.2, 6.4, 0.36); sound.splash(0.40 * loud); }
            for (const [v, out] of [[-lip, 1.6], [lip, 2.6]]) if (snout > v && tail < v && Math.random() < dt * 46) crown(on(v - past), 4, out, 3.6, 0.30, 1.35); if (snout > -lip + 2 && tail < lip && Math.random() < dt * 60) { const q = any(-13, 14), b = where(q, 0); if (b.y > top + 0.7) spray.drop(b.add(p0.set(any(-0.8, 0.8), -0.6, any(-0.8, 0.8))), ahead(speed * 0.6, v0), any(0.6, 1.1), any(0.04, 0.1), 0.3, 9.5, any(0.5, 0.9)); } // it is still running off it
            if (tick(lip - 0.6, had, tail)) { const p = on(lip - past); wave(p, 1.3); crown(p, 110, 3.0, 6.0, 0.34); sound.splash(0.22 * loud, 1.3); }
          }
          if (past > act.a.rise[2] + HALF + 3 && past > act.a.sink[0] + act.a.sink[2] + HALF) { act = null; lift = 0; rise.y = sink.y = 0; rest1 = near < 60 ? any(3, 6) : any(9, 16); }
          was = past;
        } else was = -99;
        if (blown < 0.55) { const p = where(-10.6, 1.25); if (p.y > top - 0.3) for (let i = 0; i < 4; i++) { ahead(speed * 0.5 + any(-0.5, 0.9), v0); v0.x += any(-0.85, 0.85); v0.z += any(-0.85, 0.85); v0.y = any(5.2, 8.6) * (1 - blown * 0.9); spray.drop(p, v0, any(1.3, 2.6), any(0.6, 1.3), 1.9, 0.5, any(0.16, 0.34)); } }
      }
      u.uSwim.value.set((at / ROUND) % TAU, DEEP, lift, beat % (TAU * 20)); spine(); let most = -9; for (let i = 0; i <= N; i++) most = Math.max(most, Y[i] + girth(clamp(((FORE + (REST - FORE) * i / N) + LONG / 2) / LONG, 0, 1)) * SIZE * 0.9); up = most > 0; body.visible = most > -0.25; if (body.visible) shape();
    } };
  return w;
};
