// The birds asleep in the tree. Light wakes them, they go up all at once, and they fly into the moon as if it were an open window. A few stay sitting on its edge.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, TAU, rod, clamp, lerp, smooth } from './stuff.js';
import { SKY, seeded } from './sky.js';

const TILT = 0.62, FEET = 0.37, X = V(1, 0, 0), UP = V(0, 1, 0), RAD = Math.PI / 180; // TILT: how far back it leans when it sits. FEET: how high its middle is then.
export const BURST = 7.9; // seconds after the lantern is lit

// A robin, facing -z, about one unit long. aPart: 0 body, 1 head, 2 wing, 3 leg. aW: on a wing how far out, how far back, which side; on the head 0 feathers, 1 beak, 2 eye
const shape = () => {
  const all = [], add = (g, part, w = 0) => {
    const q = g.index ? g.toNonIndexed() : g, p = q.attributes.position, n = p.count, W = new Float32Array(n * 3); for (const k of Object.keys(q.attributes)) if (k !== 'position' && k !== 'normal') q.deleteAttribute(k);
    for (let i = 0; i < n; i++) W.set(typeof w === 'function' ? w(p.getX(i), p.getY(i)) : [w, 0, 0], i * 3); q.setAttribute('aPart', new THREE.Float32BufferAttribute(new Float32Array(n).fill(part), 1)); q.setAttribute('aW', new THREE.Float32BufferAttribute(W, 3)); all.push(q);
  };
  const egg = new THREE.SphereGeometry(1, 12, 9), e = egg.attributes.position; for (let i = 0; i < e.count; i++) { const z = e.getZ(i), k = 1 - 0.16 * z; e.setXYZ(i, e.getX(i) * 0.235 * k, e.getY(i) * 0.245 * k, z * 0.35); } egg.computeVertexNormals(); add(egg, 0);
  const tail = new THREE.BoxGeometry(0.14, 0.03, 0.44).translate(0, 0.02, 0.5), t = tail.attributes.position; for (let i = 0; i < t.count; i++) t.setX(i, t.getX(i) * (1 + 1.1 * (t.getZ(i) - 0.28))); add(tail, 0, 1);
  add(new THREE.SphereGeometry(0.175, 10, 7).translate(0, 0.17, -0.3), 1, 0); add(new THREE.ConeGeometry(0.036, 0.14, 5).rotateX(-Math.PI / 2).translate(0, 0.155, -0.52), 1, 1);
  for (const s of [-1, 1]) {
    add(new THREE.SphereGeometry(0.03, 5, 4).translate(s * 0.104, 0.205, -0.425), 1, 2); add(new THREE.PlaneGeometry(1, 1, 7, 2), 2, (x, y) => [x + 0.5, y + 0.5, s]);
    const q = (y, z) => V(s * 0.07, y, z).applyAxisAngle(X, -TILT); add(rod(q(-0.17, 0), q(-FEET, 0.01), 0.014, 0.014, 4), 3); add(rod(q(-FEET, 0.09), q(-FEET, -0.11), 0.012, 0.012, 4), 3);
  }
  return mergeGeometries(all);
};

// aA: where in its wingbeat, how far its wings are folded, how warm it glows, how fast asleep. aB: which way its head points, up or down, how hard it beats its wings.
const feathers = () => {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, side: THREE.DoubleSide });
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
      attribute float aPart; attribute vec3 aW; attribute vec4 aA, aB; varying vec3 vQ, vKind; varying float vPart, vGlow;
      vec3 rx(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
      vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s); }`)
      .replace('#include <beginnormal_vertex>', `
        vec3 bP = position, objectNormal = normal; float fold = aA.y, doze = aA.w; vQ = position; vKind = aW; vPart = aPart; vGlow = aA.z;
        if (aPart < .5) bP *= 1. + .16 * doze * step(aW.x, .5);
        else if (aPart < 1.5) { vec3 neck = vec3(0., .08, -.20); float up = aB.y - ${TILT} * fold; bP = rx(ry(bP - neck, aB.x), up) + neck + vec3(0., -.07, .08) * doze; objectNormal = rx(ry(objectNormal, aB.x), up); }
        else if (aPart < 2.5) {
          float u = aW.x, v = aW.y, sd = aW.z, k = aB.z, a1 = mix(.10, .22 + .95 * sin(aA.x), k), a2 = mix(.02, a1 * .4 + .95 * sin(aA.x - 1.), k), ui = min(u, .42), uo = max(u - .42, 0.), a = u < .42 ? a1 : a2;
          vec3 open = vec3(sd * (.13 + cos(a1) * ui + cos(a2) * uo), .10 + sin(a1) * ui + sin(a2) * uo, -.17 + .30 * u * u + v * .37 * (1. - .62 * u * u)), shut = vec3(sd * (.245 - .13 * u * u), .15 - v * .20 * (1. - .75 * u), -.18 + u * .66);
          bP = mix(open, shut, fold); objectNormal = normalize(mix(vec3(-sd * sin(a), cos(a), 0.), vec3(sd, .35, 0.), fold));
        } else bP = mix(vec3(position.x, -.10, .05), position, smoothstep(.3, 1., fold));`)
      .replace('#include <begin_vertex>', 'vec3 transformed = bP;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vQ, vKind; varying float vPart, vGlow; float gWarm;')
      .replace('#include <color_fragment>', `
        vec3 brown = vec3(.23,.17,.115), red = vec3(.93,.25,.05), col = brown; gWarm = 0.;
        if (vPart < .5) { if (vKind.x < .5) { vec3 q = normalize(vQ / vec3(.235,.245,.35)); gWarm = smoothstep(.18, .52, dot(q, vec3(0.,-.40,-.917))); col = mix(mix(brown, vec3(.66,.64,.62), smoothstep(.05, .55, -q.y)), red, gWarm); } }
        else if (vPart < 1.5) { if (vKind.x < .5) { vec3 h = normalize(vQ - vec3(0.,.17,-.30)); gWarm = smoothstep(.10, .42, dot(h, vec3(0.,-.45,-.893))); col = mix(brown, red, gWarm); } else col = vKind.x < 1.5 ? vec3(.07,.06,.055) : vec3(.003); }
        else if (vPart < 2.5) { float edge = abs(fract(vKind.x * 13. - vKind.y * .8) - .5) * 2.; col = brown * mix(1.12, .62, smoothstep(.15, .95, vKind.x)) * (.86 + .2 * smoothstep(.55, 1., edge)) + brown * .55 * smoothstep(.07, .02, abs(vKind.y - .42 + .1 * vKind.x)) * step(vKind.x, .62); }
        else col = vec3(.15,.09,.06);
        diffuseColor.rgb = col;`)
      .replace('#include <opaque_fragment>', 'outgoingLight += vGlow * (vec3(1.,.085,.012) * gWarm * .52 + diffuseColor.rgb * vec3(1.,.58,.28) * .30);\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => 'robin'; return mat;
};

export const chirp = (sound, v = 0.02, at = 0) => { const f = 2600 + Math.random() * 1700, n = 2 + Math.floor(Math.random() * 3); for (let k = 0; k < n; k++) sound.tone({ f: f * (1 + 0.12 * (k % 2)), slideTo: f * (k & 1 ? 0.78 : 1.3), v, a: 0.008, d: 0.05 + Math.random() * 0.04, at: at + k * 0.09, wet: 0.7 }); };

// nests: where they sleep, and how far up the tree the light has to climb to reach them. far: the longest way up.
// P: a place seen from the tree: right, up, towards whoever is watching. eye: where the camera is when they pass over it.
const RIM = 14, BIG = 3.8, NEAR = 0.8, SEATS = [0, 1, -1, 2, -2, 3, -3, 4]; // the moon's radius, how large a bird has to be up there to be seen, how far out they are, and the places along its lower edge, the middle first
const TURN = 2.1, OFF = 1.25, FROM = 4.53, OUT = OFF + 4.1; // how fast they go round the tree, when the first one leaves it, where on the ring it starts, when each has reached the moon
export const makeBirds = (scene, nests, far, { x, y, z }, P, eye) => {
  const N = nests.length, rnd = seeded(5), A = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), B = new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4), m = new THREE.InstancedMesh(shape(), feathers(), N); m.geometry.setAttribute('aA', A); m.geometry.setAttribute('aB', B); m.frustumCulled = false; scene.add(m);

  // The way they all take, one behind the other: round the tree, over the camera, up to the moon. Kept as a table, k seconds after the first one goes.
  const O = P(0, 0, 0), right = P(1, 0, 0).sub(O), front = P(0, 0, 1).sub(O), moonAt = eye.clone().lerp(SKY.uMoonAt.value, NEAR), ring = k => { const a = FROM + TURN * k; return P(Math.sin(a) * 11, 10.4 + 0.8 * k, Math.cos(a) * 11); };
  const over = (a, b, c) => eye.clone().addScaledVector(right, a).addScaledVector(front, c).add(V(0, b, 0)), knots = [[0, ring(OFF)], [0.55, over(1.6, 5.2, -6.8)], [1.0, over(9.5, 8, 1)], [1.5, over(18, 18, -12)], [2.4, over(27, 55, -74)], [3.6, over(19, 128, -205)], [5.0, moonAt], [7, moonAt.clone()]];
  const slope = knots.map(([t, p], i) => i === 0 ? ring(OFF + 0.01).sub(ring(OFF - 0.01)).divideScalar(0.02) : i > knots.length - 3 ? V() : knots[i + 1][1].clone().sub(knots[i - 1][1]).divideScalar(knots[i + 1][0] - knots[i - 1][0]));
  const K0 = -3.2, K1 = 8, STEP = 40, table = new Float32Array(Math.ceil((K1 - K0) * STEP + 2) * 3); for (let i = 0; i < table.length / 3; i++) { const k = K0 + i / STEP; let p; if (k < OFF) p = ring(k); else { const t = Math.min(k - OFF, 6.99); let j = 0; while (t > knots[j + 1][0]) j++; const [t0, p0] = knots[j], [t1, p1] = knots[j + 1], h = t1 - t0, s = (t - t0) / h, s2 = s * s, s3 = s2 * s; p = V().addScaledVector(p0, 2 * s3 - 3 * s2 + 1).addScaledVector(slope[j], h * (s3 - 2 * s2 + s)).addScaledVector(p1, 3 * s2 - 2 * s3).addScaledVector(slope[j + 1], h * (s3 - s2)); } p.toArray(table, i * 3); }
  const way = (k, to) => { const u = clamp((k - K0) * STEP, 0, table.length / 3 - 2), i = Math.floor(u), e = u - i; return to.set(lerp(table[i * 3], table[i * 3 + 3], e), lerp(table[i * 3 + 1], table[i * 3 + 4], e), lerp(table[i * 3 + 2], table[i * 3 + 5], e)); };

  const list = nests.map((q, i) => {
    const size = 0.52 + rnd() * 0.14, home = q.p.clone().addScaledVector(UP, FEET * size), n = home.clone().sub(O), a = Math.atan2(n.dot(right), n.dot(front)), late = ((FROM - a) % TAU + TAU) % TAU / TURN * 0.86 + rnd() * 0.12; // whoever is nearest on the ring joins it there
    return { i, size, home, late, burst: V(n.x, 0, n.z).setLength(4 + 4 * rnd()).add(V(0, 1 + 3 * rnd(), 0)), yaw: rnd() * TAU, wake: 0.8 + q.path / far * 5.4 + 0.2, launch: BURST + rnd() * 0.4, back: 34 + rnd() * 12, turn: rnd() * TAU, r1: rnd(), r2: rnd(), r3: rnd(), side: rnd() < 0.5 ? -1 : 1,
      kind: 'home', t0: -99, T: 1, live: false, p: V(), v: V(), from: V(), fv: V(), s: size, s0: size, arc: V(), fold: 1, glow: 0, doze: 1, beat: 1, phase: rnd() * TAU, q: new THREE.Quaternion(), hop: 0, sat: true, head: V(), look: V(), next: rnd() * 2, up: false };
  });
  [...list].sort((a, b) => a.late - b.late).forEach((b, i) => { b.seat = SEATS[i]; b.first = i === SEATS.length; b.stay = i % 15 === 9; b.comes = b.stay || i % 3 === 0; }); // the first to get there sit down. stay: circles outside. comes: is back in the tree later
  const f = V(), r = V(), u = V(), c = V(), to = V(), live = V(), a0 = V(), a1 = V(), a2 = V(), was = V(), M = new THREE.Matrix4(), q1 = new THREE.Quaternion(), lean = new THREE.Quaternion(), S = V(); let clock = 0, lid0 = 0, first = true;
  const face = (fwd, up, q) => { a2.copy(fwd).negate().normalize(); a0.copy(up).cross(a2).normalize(); a1.copy(a2).cross(a0); return q.setFromRotationMatrix(M.makeBasis(a0, a1, a2)); };
  const LONG = { flock: 1.15, seat: 1.9, orbit: 2.2, through: 2.3, home: 9, crowd: 5, head: 3.2 }, crownQ = new THREE.Quaternion(), headV = V(), headWas = V(); let jolt = 0;
  const o = {
    m, list, crowd: 0, az: 0, burst: false, late: false, day: false, guest: null, sunny: 0, // day: there is no moon to sit on, so everybody is at home in the tree. crowd: 1 everybody in here goes up, 2 the ones outside come in as well, 0.5 only those who sit on the moon stay up. late: once they have been in the ending, they live in the tree. Whoever slept through it still has the whole way to the moon ahead. guest: tells one of them where the top of his head is
    // Where a bird of this kind should be now. Returns how large.
    place(kind, b, t, cam, him, to) {
      if (kind === 'flock') { const k = t - BURST - b.late, w = lerp(1, 4.2, smooth(OFF + 1.3, OUT, k)); way(k, to).addScaledVector(right, (b.r1 - 0.5) * 5 * w + 0.5 * Math.sin(k * 2.3 + b.turn)).addScaledVector(front, (b.r2 - 0.5) * 4 * w); to.y += (b.r3 - 0.5) * 6 * w + 0.6 * Math.sin(k * 1.9 + b.turn * 2); return Math.max(b.size * 1.15, to.distanceTo(cam.position) * 0.0092); }
      if (kind === 'seat') { const a = -Math.PI / 2 + (b.seat - 0.5) * 0.262, R = RIM * NEAR; to.copy(c).addScaledVector(r, Math.cos(a) * R).addScaledVector(u, Math.sin(a) * R + (FEET - 0.03) * BIG * NEAR); return BIG * NEAR; }
      if (kind === 'through') { const R = RIM * NEAR * 0.5 * Math.sqrt(b.r1), e = clamp((clock - b.t0) / b.T, 0, 1); to.copy(c).addScaledVector(r, Math.cos(b.turn) * R).addScaledVector(u, Math.sin(b.turn) * R); return e >= 1 ? 0 : BIG * NEAR / (1 + 16 * e * e) * smooth(1, 0.8, e); } // smaller and smaller, on the far side of it
      if (kind === 'orbit') { const a = b.turn + clock * (0.26 + 0.14 * b.r1) * b.side, R = RIM * NEAR * (1.9 + 1.7 * b.r1); to.copy(c).addScaledVector(r, Math.cos(a) * R).addScaledVector(u, Math.sin(a) * R * (0.25 + 0.3 * b.r2) + RIM * NEAR * (b.r3 - 0.5)).addScaledVector(f, -18 * b.r2); return BIG * NEAR * 0.8; }
      if (kind === 'crowd') { // one flock after one leader, each a little behind the next. In daylight they keep to the side where the sun is, clear of his eyes.
        const T = clock - (b.r1 * 0.75 + b.r1 * b.r1 * 0.25) * 5.6, sheet = 0.75 * Math.sin(0.55 * T + 2.6 * b.r1), thin = 0.45 + 0.75 * Math.sin(Math.PI * Math.min(1, 0.1 + b.r1)), sa = Math.sin(o.az), ca = Math.cos(o.az); // it stretches, folds and thins out towards both ends: without that, every turn packs it into a ball
        const side = lerp(-4, -92, o.sunny) + lerp(50, 26, o.sunny) * Math.sin(0.42 * T) + 13 * Math.sin(1.1 * T + 1) + (b.r2 - 0.5) * 20 * thin * (1 + sheet), high = lerp(70, 84, o.sunny) + 20 * Math.sin(0.63 * T + 2) + 6 * Math.sin(1.7 * T) + (b.r3 - 0.5) * 15 * thin * (1 - 0.8 * sheet) + (b.r2 - 0.5) * 9 * sheet, deep = 96 + 34 * Math.cos(0.42 * T + 0.6) + (b.turn / TAU - 0.5) * 16 * thin;
        to.set(him.x + ca * side - sa * deep, him.y + high, him.z - sa * side - ca * deep); return 1.9; }
      if (kind === 'head') { o.guest(to, crownQ); to.addScaledVector(a2.set(0, 1, 0).applyQuaternion(crownQ), FEET * 0.3); return 0.3; }
      to.copy(b.home); return b.size;
    },
    go(b, kind) { b.live = b.kind === 'flock' && (kind === 'seat' || kind === 'orbit' || kind === 'through') && clock - b.t0 >= b.T; b.kind = kind; b.t0 = clock; b.T = LONG[kind] * (kind === 'seat' || kind === 'flock' || kind === 'through' ? 1 : 1 + 0.35 * b.r1); b.from.copy(b.p); b.fv.copy(b.v).clampLength(0, 26); b.s0 = b.s; b.arc.set(0, 0, 0); if (kind === 'flock') b.arc.copy(b.burst); if (kind === 'head') b.arc.set(0, 2.2, 0); if (b.first && kind === 'home') b.T = 4; if (kind === 'seat') b.T += SEATS.indexOf(b.seat) * 0.17; b.sat = false; }, // they sit down one after another
    // Everybody back in the tree and asleep, as if the lantern had never been lit
    reset() { for (const b of list) { Object.assign(b, { kind: 'home', t0: -99, live: false, sat: true, hop: 0, fold: 1, glow: 0, doze: 1, up: false, s: b.size }); b.p.copy(b.home); b.v.set(0, 0, 0); } Object.assign(o, { burst: false, late: false, was: false, guest: null, crowd: 0 }); first = true; },
    // t: seconds since the lantern was lit, 0 before
    update(dt, t, cam, sound, him) {
      clock += dt; const lid = SKY.uLid.value; f.copy(SKY.uMoonAt.value).sub(cam.position); c.copy(cam.position).addScaledVector(f, NEAR); f.normalize(); r.copy(f).cross(UP).normalize(); u.copy(r).cross(f); const startled = lid > 0.35 && lid0 <= 0.35; lid0 = lid; if (o.crowd) o.was ||= t > 0; else if (o.was) o.late = true; o.sunny += ((o.crowd === 2 ? 1 : 0) - o.sunny) * (1 - Math.exp(-dt * 0.8));
      if (o.guest) { o.guest(a0, crownQ); if (dt > 0) { S.copy(a0).sub(headWas).divideScalar(dt); jolt += (Math.min(S.distanceTo(headV) / dt, 60) - jolt) * (1 - Math.exp(-dt * 7)); headV.copy(S); headWas.copy(a0); } }
      if (t > BURST + 1.5 && o.burst === 1) { o.burst = 2; if (t < BURST + 2.5) { sound.flutter(1.5, 3.2); sound.whoosh(0.4, 2.2); } }
      if (t > BURST && !o.burst) { o.burst = 1; if (t < BURST + 1) { sound.flutter(1.4, 2.4); for (let i = 0; i < 12; i++) chirp(sound, 0.055, Math.random() * 2.6); } }
      for (const b of list) {
        if (b.kind === 'through' && b.s === 0 && o.crowd < 2 && !o.late && !(t > b.back && b.comes)) continue; // gone
        // What it wants to do now
        const want = b.first && t > b.launch + 1.7 ? (o.guest ? 'head' : 'home') : t > 0 && (o.crowd === 2 || (o.crowd === 1 && b.kind !== 'through') || (o.crowd === 0.5 && b.seat != null)) ? 'crowd' : o.day || t < b.launch || (o.late && b.seat == null) ? 'home' : t < BURST + b.late + OUT ? 'flock' : b.seat != null ? 'seat' : t > b.back && b.comes ? 'home' : b.stay ? 'orbit' : 'through';
        if (want !== b.kind) { o.go(b, want); if (t > 40 && first) b.t0 = -99; }
        const e0 = clamp((clock - b.t0) / b.T, 0, 1), e = b.kind === 'flock' ? 1 - (1 - e0) ** 2.2 : e0 * e0 * (3 - 2 * e0), size = o.place(b.kind, b, t, cam, him, to); if (b.live && e < 1) { b.s0 = o.place('flock', b, t, cam, him, live); a1.copy(live); } else a1.copy(b.from).addScaledVector(b.fv, 0.8 * (1 - Math.exp(-(clock - b.t0) / 0.8)));
        const perch = b.kind === 'home' || b.kind === 'seat' || b.kind === 'head'; was.copy(b.p); b.p.lerpVectors(a1, to, e).addScaledVector(b.arc, Math.sin(Math.PI * e)); b.s = b.kind === 'through' ? Math.min(b.s0, size) : lerp(b.s0, size, e);
        if (perch && e0 >= 1 && !b.sat) { b.sat = true; if (b.kind === 'seat' && t < 40) sound.note([74, 78, 81, 83, 86, 90, 93, 95][SEATS.indexOf(b.seat)], { v: 0.06, warm: 0.2, long: 2.4 }); if (b.kind === 'head') chirp(sound, 0.05, 0.4); }
        // The moon shuts, and whoever sits on its edge has to jump
        if (startled && b.sat && !b.hop && b.kind === 'seat') { b.hop = 1e-3; chirp(sound, 0.032, Math.random() * 0.2); } let air = 0; if (b.hop) { b.hop += dt / (1.15 + 0.4 * b.r1); if (b.hop >= 1) b.hop = 0; else { air = Math.sin(Math.PI * b.hop) ** 0.7; b.p.addScaledVector(u, air * b.s * (1.0 + 1.6 * b.r2)).addScaledVector(r, Math.sin(b.hop * 9 + b.turn) * air * b.s * 0.8); } }
        if (dt > 0) { S.copy(b.p).sub(was).divideScalar(dt); if (b.sat) S.set(0, 0, 0); b.v.lerp(S, first ? 1 : 1 - Math.exp(-dt * 12)); }

        // Which way it points: along its flight, or, when it sits, whichever way it likes
        const flying = !b.sat || air > 0.05, land = perch && !b.sat ? smooth(0.80, 0.97, e0) : 0, speed = b.v.length(), awake = t > b.wake; if ((b.next -= dt) < 0) { b.next = 0.35 + Math.random() * 1.9; b.look.set((Math.random() - 0.5) * 2.2, (Math.random() - 0.5) * 0.5, 0); if (awake && b.sat && Math.random() < 0.12) { b.yaw += Math.PI * (0.8 + 0.4 * Math.random()); b.side *= -1; } }
        if (flying && speed > 0.4) { face(S.copy(b.v).addScaledVector(UP, speed * 0.05), UP, q1); q1.multiply(lean.setFromAxisAngle(X, TILT * 1.3 * land + 0.5 * air - (b.kind === 'flock' || b.kind === 'through' ? 0.75 * smooth(40, 150, b.p.distanceTo(cam.position)) : 0))); }
        else if (b.kind === 'head') q1.copy(crownQ).multiply(lean.setFromAxisAngle(UP, 0.5 * Math.sin(b.yaw))).multiply(lean.setFromAxisAngle(X, TILT));
        else if (b.kind === 'seat') { face(S.copy(r).multiplyScalar(b.side).addScaledVector(f, 1.1 * (b.r3 - 0.5)), u, q1); q1.multiply(lean.setFromAxisAngle(X, TILT)); } else { face(S.set(Math.sin(b.yaw), 0, Math.cos(b.yaw)), UP, q1); q1.multiply(lean.setFromAxisAngle(X, TILT)); }
        b.q.slerp(q1, first ? 1 : 1 - Math.exp(-dt * (flying ? 9 : 14)));

        const large = smooth(0.7, 2.8, b.s), hard = land > 0 || air > 0 || b.kind === 'flock' || b.kind === 'through' ? 1 : 0.4 + 0.6 * smooth(-0.3, 0.3, Math.sin(clock * (1.5 + b.r1) + b.turn)); b.beat += (hard - b.beat) * (1 - Math.exp(-dt * 6)); b.phase += dt * TAU * lerp(6.4, 3.5, large) * (0.9 + 0.2 * b.r3) * (1 + 0.35 * land);
        b.fold += ((flying ? 0 : b.kind === 'head' ? 1 - 0.6 * smooth(16, 40, jolt) : 1) - b.fold) * (first ? 1 : 1 - Math.exp(-dt * (flying ? 22 : 9))); b.glow += ((awake ? (b.kind === 'head' ? 0.4 : 0.9) + 0.1 * Math.sin(clock * 2 + b.turn) : 0) - b.glow) * (first ? 1 : 1 - Math.exp(-dt * 5)); b.doze += ((awake ? 0 : 1) - b.doze) * (first ? 1 : 1 - Math.exp(-dt * 7)); if (awake && !b.up) { b.up = true; if (t > 0 && t < BURST && b.i % 4 === 0) chirp(sound, 0.036); }
        b.head.lerp(S.copy(b.look).multiplyScalar(awake && !flying ? 1 : 0), 1 - Math.exp(-dt * 16)); const shake = awake && t < b.wake + 0.6 ? Math.sin(t * 60) * 0.25 : 0; // it shakes itself awake
        A.setXYZW(b.i, b.phase, clamp(b.fold - Math.abs(shake) * 0.5, 0, 1), b.glow, b.doze); B.setXYZW(b.i, b.head.x + shake + b.doze * 0.6, b.head.y, b.beat, 0); m.setMatrixAt(b.i, M.compose(b.p, b.q, S.setScalar(b.s)));
      }
      first = false; A.needsUpdate = B.needsUpdate = m.instanceMatrix.needsUpdate = true;
    },
  };
  return o;
};
