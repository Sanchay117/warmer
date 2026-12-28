// The sky opens, and later it closes again. Everything is a number against time (seconds since he landed) or against how far his hands are closed.
import { V, clamp, lerp, smooth } from './stuff.js';
import { lookAt, track } from './rig.js';

const UP = V(0, 1, 0), FULL = V(0, -170, -450);
const OPEN = Object.fromEntries(Object.entries({
  lid: [[4.2, 0], [4.8, 0.7], [5.6, 0.7], [7.2, 0]], from: [[5.4, 0], [7.4, 620], [8.6, 3000]], seam: [[5.4, 0], [8.6, 1.4], [16.2, 1.2], [19, 1], [24, 0]], real: [[5.4, 0], [8.8, 0.8], [11, 0.8], [11.8, 0.55], [16.2, 0.55], [18.4, 1]], out: [[5.4, 0], [8.8, 1], [11, 1], [11.8, 0.6], [16.4, 0.6], [18.4, 1]], day: [[5.4, 0], [8.6, 1]],
  part: [[7, 0], [9.6, 0.13], [11, 0.17], [12.4, 0.30], [16.4, 0.30], [18.6, 0.17], [25, 0.2]], block: [[10.9, 0], [11.7, 1], [16.4, 1], [17.8, 0]], open: [[16.8, 0], [23.5, 1]], lift: [[17, 0], [25.5, 1]], fan: [[18, 0], [25, 0.05]], sun: [[17.2, 0], [24, 1]], peek: [[10.6, 0], [11.9, 1], [16.2, 1], [21, 0]], cut: [[18, 0], [21, 700]], wide: [[24.5, 0], [26, 0.55], [28.2, 0.5], [29.8, 0.2]], smile: [[27.6, 0.045], [30.2, 0.10]], choir: [[5.6, 0], [9.4, 0.55], [11.4, 0], [16.6, 0], [21, 0.9], [34, 0.5]], bow: [[2.4, 1], [4, 0]], up: [[2.6, 0], [4.2, 0.62], [17, 0.62], [24, 0.34]],
}).map(([k, v]) => [k, track(v)]));
const SHUT = Object.fromEntries(Object.entries({
  from: [[0, 3000]], seam: [[0.52, 0], [0.74, 1.3], [0.92, 0.9], [1, 0.34]], real: [[0.5, 1], [0.86, 0.75], [1, 0.26]], out: [[0.5, 1], [0.72, 0.62], [0.88, 0.5], [1, 0]], day: [[0.84, 1], [1, 0]], part: [[0, 0.2], [0.5, 0.17], [0.62, 0.24], [0.76, 0.24], [1, 0]], block: [[0.48, 0], [0.62, 1]], open: [[0.08, 1], [0.62, 0]], lift: [[0, 1], [0.58, 0]], fan: [[0, 0.05], [0.5, 0]], sun: [[0, 1], [0.55, 0]], peek: [[0.36, 0], [0.6, 1]], cut: [[0.34, 700], [0.5, 0]],
}).map(([k, v]) => [k, track(v)]));

// The last time. No eye at the gap: he has seen them already, and he only opens his hands.
const WARM = Object.fromEntries(Object.entries({
  from: [[0, 0], [2.8, 620], [4, 3000]], seam: [[0, 0], [3.4, 1.5], [6, 1.1], [9.5, 0]], real: [[0, 0.26], [3.4, 0.85], [6.5, 1]], out: [[0.2, 0], [3.6, 1]], day: [[0.4, 0], [3.6, 1]], part: [[1.6, 0], [4.6, 0.13], [7, 0.17], [12, 0.2]], block: [[0, 0]], open: [[3.8, 0], [9.8, 1]], lift: [[3.8, 0], [11.6, 1]], fan: [[5, 0], [11, 0.05]], sun: [[4.2, 0], [10.8, 1]], cut: [[0, 700]], smile: [[8.5, 0.05], [12.5, 0.11]], wide: [[9, 0], [10.5, 0.4], [12.5, 0.12], [15, 0.06]], choir: [[0.4, 0], [5, 0.9], [22, 0.45]],
}).map(([k, v]) => [k, track(v)])), KNOBS = ['from', 'seam', 'real', 'out', 'day', 'part', 'block', 'open', 'lift', 'fan', 'sun'];

export const makeOpening = ({ S, SKY, sky, giant, lofi, land, cam, sound, rig, sparks }) => {
  const crack = sky.line(2.5, 0.742), eyeAt = V(), full = V(), at = V(), was = []; let rise = 0;
  // How much higher he has to be so that the hills don't hide his mouth
  const clear = () => { const c = cam.position, m = V(0, -0.20, -0.30).applyMatrix4(giant.g.headAt.matrixWorld), dx = m.x - c.x, dz = m.z - c.z, d = Math.hypot(dx, dz), a0 = Math.atan2(dx, dz); let top = -1; for (const a of [-0.2, -0.1, 0, 0.1, 0.2]) for (let r = 8; r < 440; r *= 1.14) top = Math.max(top, (land.H(c.x + Math.sin(a0 + a) * r, c.z + Math.cos(a0 + a) * r) - c.y) / r); return c.y + (top + 0.015) * d - m.y; };
  const o = {
    az: 0, sun: V(-0.16, 0.74, -0.65).normalize(), choir: 0, t: 0, fallen: 0, beat: 0, late: 0, look: null, // look: something nearer to him than the valley. late: how much of his smile is still there from the scene before
    // Which way he turns to see the place where the two hands meet. p: from where.
    aim(p = lofi.pos) { o.az = Math.atan2(p.x - crack.x, p.z - crack.z); o.sun.copy(crack).sub(p).normalize(); return o.az; },
    // The direction to keep clear, seen from p: between the place where they meet and where his whole face will be
    way: p => (Math.atan2(p.x - crack.x, p.z - crack.z) + Math.atan2(0.3 * p.x, 471 + 0.3 * p.z)) / 2,
    // Where the camera stands: to his right, up, and behind him
    view(keys) { const right = V(Math.cos(o.az), 0, -Math.sin(o.az)), back = V(Math.sin(o.az), 0, Math.cos(o.az)), w = ([a, b, c]) => { const p = lofi.pos.clone().addScaledVector(right, a).addScaledVector(back, c); p.y = lofi.pos.y + b; return p; }; return keys.map(([t, p, l, f]) => { const q = w(p); q.y = Math.max(q.y, land.H(q.x, q.z) + 0.45); return [t, q, w(l), f]; }); },
    // Put his face in the sky. peek: 0 far off with both eyes on the valley, 1 one eye against the gap.
    face(dt, peek, big) {
      const first = !giant.root.visible; giant.root.visible = true; giant.g.update(dt, big); full.copy(FULL); full.y += rise; full.x += lofi.pos.x * 0.7; full.z += (lofi.pos.z - 30) * 0.7;
      if (peek > 0.001) { giant.place(V()); eyeAt.copy(crack).sub(cam.position).normalize().multiplyScalar(1085).add(cam.position); eyeAt.x += 1500 * (1 - smooth(0, 0.8, peek)) * (o.t < 14 && o.shut == null ? 1 : 0); at.copy(eyeAt).sub(giant.eye(1)); giant.place(at.lerpVectors(full, at, o.shut == null && o.t < 14 ? 1 : smooth(0, 1, peek))); } else giant.place(full); { const need = clamp(rise + clear(), 0, 420); rise = first || (o.shut == null && o.t < 20) ? need : lerp(rise, need, 1 - Math.exp(-dt * 0.8)); }
    },
    knobs(k, x) { for (const n of KNOBS) S[n] = k[n](x); giant.own.uCut.value.w = k.cut(x); },
    // t: seconds since the camera came down behind him
    play(t, dt) {
      o.t = t; o.shut = null; o.knobs(OPEN, t); SKY.uLid.value = OPEN.lid(t); o.choir = OPEN.choir(t); o.fallen = t > 16.8 ? t - 16.8 : 0; const f = giant.face, once = (n, at, fn) => { if (t > at && was[n] !== o.run) { was[n] = o.run; fn(); } };
      once(0, 1.7, () => { sound.rumble(0.45, 4.5); rig.shake = 0.05; }); once(1, 3.6, () => { sound.rumble(0.8, 3); rig.shake = 0.09; }); once(2, 4.6, () => { sound.thud(0.4); }); once(3, 7.2, () => { sound.rumble(0.7, 4); rig.shake = 0.05; }); once(4, 8.9, () => { sound.crack(1); rig.shake = 0.12; [50, 57, 62, 66, 69, 74].forEach((m, i) => sound.note(m, { v: 0.15, warm: 1, long: 3, at: i * 0.09 })); });
      once(5, 11, () => { sound.whoosh(0.5, 1.2); sound.thud(0.6); }); for (let i = 0; i < 4; i++) once(6 + i, 12.4 + i * 1.05, () => { sound.tone({ f: 54, slideTo: 38, v: 0.34, a: 0.01, d: 0.3, wet: 0.3 }); sound.tone({ f: 48, slideTo: 36, v: 0.24, a: 0.01, d: 0.3, at: 0.26, wet: 0.3 }); }); once(10, 14.3, () => { f.blink = 1; });
      once(11, 16.7, () => { sound.rumble(0.9, 6); rig.shake = 0.10; [38, 45, 50, 57, 62, 66, 69, 74, 78, 81].forEach((m, i) => sound.note(m, { v: 0.15, warm: 1, long: 4, at: 0.3 + i * 0.34 })); }); once(12, 18.6, () => { sound.glitter(0.05, 8); }); once(13, 24.6, () => { sound.breathe(0.35, 1.6, false); }); once(14, 27.8, () => { [50, 57, 62, 66, 74, 78].forEach((m, i) => sound.note(m, { v: 0.16, warm: 1, long: 4, at: i * 0.14 })); });
      if (t > 1.6 && t < 5.2 && Math.random() < dt * 60) { const p = lofi.pos; sparks.spawn(V(p.x + (Math.random() - 0.5) * 16, p.y + 7 + Math.random() * 5, p.z + (Math.random() - 0.7) * 16), V((Math.random() - 0.5) * 0.4, -1.5, 0), 2.6, 0.12 + Math.random() * 0.2, [0.16, 0.2, 0.28], -2.2); } // snow shaken off the sky
      o.late = 1; if (t < 10.64) { giant.root.visible = false; return; } // from then on he slides in from the side
      const found = smooth(12.7, 13.1, t), peek = OPEN.peek(t); o.face(dt, peek, { carry: true, lift: 1, bow: 0.35 }); const look = lofi.cup.clone(); look.x += (1 - found) * 260 * Math.sin((t - 11.3) * 3.4); look.z += (1 - found) * 120; giant.watch(look, peek > 0.5 ? 1 : 0);
      f.shared.uPupil.value = lerp(0.42, 0.55, smooth(13, 14, t)); f.lid = lerp(lerp(1.0, 1.32, found), 1.55, smooth(17, 20, t)); f.kind = lerp(0.1, 0.36, smooth(17, 20, t)); f.open = OPEN.wide(t); f.smile = OPEN.smile(t); f.shared.uBowl.value = smooth(17, 22, t);
    },
    // p: how far the two of them have closed their hands, 0 to 1
    close(p, dt, big) {
      o.t = 99; o.shut = p; o.knobs(SHUT, p); o.choir = 0.5 * (1 - p); const f = giant.face, peek = SHUT.peek(p); if (p >= 1) { giant.root.visible = false; return; }
      o.face(dt, peek, { carry: true, lift: 1, bow: 0.35, ...big }); giant.watch(lofi.cup, peek > 0.5 ? 1 : 0); o.late *= Math.exp(-dt * 3); f.lid = lerp(lerp(1.4 + 0.15 * o.late, 1.25, peek), 0.0, smooth(0.86, 0.98, p)); f.kind = lerp(0.36, 0.16, peek); f.open = OPEN.wide(99) * o.late; f.smile = 0.09 + 0.01 * o.late; f.shared.uPupil.value = 0.56; f.shared.uBowl.value = 1 - smooth(0.2, 0.7, p);
    },
    // t: seconds since the light came. quiet: straight to how it is afterwards, without a sound
    warm(t, dt, quiet) {
      o.t = 99; o.shut = 0; o.knobs(WARM, t); o.choir = WARM.choir(t); o.fallen = Math.max(0, t - 4.6); const f = giant.face, once = (n, at, fn) => { if (!quiet && t > at && was[n] !== o.run) { was[n] = o.run; fn(); } };
      once(0, 0.3, () => { sound.rumble(0.7, 4); rig.shake = 0.05; }); once(1, 3.0, () => { sound.crack(1); rig.shake = 0.10; }); once(2, 4.2, () => { sound.rumble(0.9, 7); rig.shake = 0.08; }); once(3, 5.4, () => { sound.glitter(0.05, 9); }); once(4, 9.4, () => { sound.breathe(0.35, 2.4); });
      if (t < 1.4) { giant.root.visible = false; return; }
      o.face(dt, 0, { carry: true, lift: 1, bow: 0.35 }); giant.watch(o.look ?? lofi.cup); f.cross = lerp(f.cross, o.look ? 0.34 * smooth(900, 60, o.look.distanceTo(giant.eye()) - 700) : 0, 1 - Math.exp(-dt * 6)); f.lid = lerp(1.2, 1.5, smooth(5, 9, t)); f.kind = 0.36; f.open = WARM.wide(t) + 0.32 * (o.wow ?? 0); f.smile = WARM.smile(t); f.shared.uPupil.value = 0.54; f.shared.uBowl.value = smooth(4.5, 10, t);
    },
    stay: dt => o.warm(99, dt, true), opened: Object.fromEntries(KNOBS.map(n => [n, WARM[n](99)])),
    SHOTS: [[0, [0.8, 1.6, 5.4], [0, 2.0, -4], 62], [2.6, [0.8, 1.6, 5.4], [0, 2.0, -4], 62], [5.4, [0.9, 1.0, 4.9], [0.3, 4.1, -0.2], 66], [16.5, [0.8, 0.9, 5.0], [0.25, 4.3, -0.2], 67], [25, [1.9, 1.1, 5.4], [1.1, 3.9, 0], 66], [31, [1.8, 1.2, 5.8], [1.0, 3.8, 0], 64]],
    run: 0,
  };
  return o;
};
