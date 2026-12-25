// The camera: it follows him, and now and then it is shown something
import * as THREE from 'three';
import { V, clamp, lerp, smooth } from './stuff.js';
import { meets } from './plan.js';

const M = new THREE.Matrix4(), UP = V(0, 1, 0);
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a)), ease = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k));
export const lookAt = (p, l) => new THREE.Quaternion().setFromRotationMatrix(M.lookAt(p, l, UP));
// From one view to another the way a head turns: round, and up or down. The straight way between two that are far apart tips the picture over. Only looking nearly straight up or down, where round means nothing, does it go the straight way.
// was: remembers which way round it goes, for views that move while it turns. Without that it jumps to the other side when they come to lie opposite each other.
const A = new THREE.Euler(0, 0, 0, 'YXZ'), B = new THREE.Euler(0, 0, 0, 'YXZ'), C = new THREE.Euler(0, 0, 0, 'YXZ');
export const turn = (a, b, e, was) => {
  A.setFromQuaternion(a, 'YXZ'); B.setFromQuaternion(b, 'YXZ'); let d = angle(B.y - A.y); if (was) { if (was.d != null) d = was.d + angle(B.y - A.y - was.d); was.d = d; }
  const q = new THREE.Quaternion().setFromEuler(C.set(lerp(A.x, B.x, e), A.y + d * e, A.z + angle(B.z - A.z) * e)), steep = smooth(1.05, 1.35, Math.max(Math.abs(A.x), Math.abs(B.x))); return steep > 0 ? q.slerp(a.clone().slerp(b, e), steep) : q;
};
// keys: [time, from, to, field of view]
export const path = keys => t => { let k = 0; while (k < keys.length - 2 && t > keys[k + 1][0]) k++; const [t0, p0, l0, f0] = keys[k], [t1, p1, l1, f1] = keys[k + 1], e = smooth(t0, t1, t); return { p: p0.clone().lerp(p1, e), q: turn(lookAt(p0, l0), lookAt(p1, l1), e), fov: lerp(f0, f1, e) }; };
// The same keys, but the camera never stops at them
export const flow = keys => { const K = keys.map(([t, p, l, f]) => ({ t, p, d: l.clone().sub(p).normalize(), f: Math.log(f) })), n = K.length, tan = (i, get) => { const a = K[Math.max(0, i - 1)], b = K[Math.min(n - 1, i + 1)]; return i === 0 || i === n - 1 ? get(a).clone().multiplyScalar(0) : get(b).clone().sub(get(a)).divideScalar(b.t - a.t); }, num = q => V(q.f, 0, 0), T = K.map((_, i) => [tan(i, q => q.p), tan(i, q => q.d), tan(i, num)]);
  const at = (i, u, h, j, get) => { const a = u * u, b = a * u; return V().addScaledVector(get(K[i]), 2 * b - 3 * a + 1).addScaledVector(T[i][j], h * (b - 2 * a + u)).addScaledVector(get(K[i + 1]), 3 * a - 2 * b).addScaledVector(T[i + 1][j], h * (b - a)); };
  return t => { t = clamp(t, K[0].t, K[n - 1].t); let i = 0; while (i < n - 2 && t > K[i + 1].t) i++; const h = K[i + 1].t - K[i].t, u = (t - K[i].t) / h, p = at(i, u, h, 0, q => q.p); return { p, q: lookAt(p, p.clone().add(at(i, u, h, 1, q => q.d))), fov: Math.exp(at(i, u, h, 2, num).x) }; }; };
// The same for a number: [time, value], with an easy start and stop between each
export const track = keys => t => { if (t <= keys[0][0]) return keys[0][1]; for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], smooth(keys[i - 1][0], keys[i][0], t)); return keys[keys.length - 1][1]; };

export const makeRig = (cam, lofi, land, blocks) => {
  const rig = { yaw: 0, pitch: 0.02, at: V(), idle: 9, k: 0, kTo: 0, speed: 1, shot: null, t: 0, from: null, mix: 1, dist: 5.1, side: 0.62, up: 1.5, fov: 62, lift: 0, room: 1, shake: 0, aim: null, rest: 0.02, swing: 1, goals: [], over: 0, rise: 0, dodge: 0, aloft: false, way: {}, wayFrom: {} }; // aloft: high above everything that could be in its way. rest: how far up or down it looks by itself. swing: how willingly it turns to where he walks. goals: what he must not hide. over: how much higher it has to be, in metres
  // fn(t) gives a picture for every moment since it began
  rig.show = (fn, seconds = 1.5) => { rig.from = rig.k > 0.01 ? { p: cam.position.clone(), q: cam.quaternion.clone(), fov: rig.last ?? cam.fov } : null; rig.mix = 0; rig.wayFrom.d = null; rig.shot = fn; rig.t = 0; rig.kTo = 1; rig.speed = 1 / Math.max(0.01, seconds); if (seconds === 0) { rig.k = rig.mix = 1; rig.from = null; } };
  rig.follow = (seconds = 2) => { rig.kTo = 0; rig.speed = 1 / Math.max(0.01, seconds); if (seconds === 0) rig.k = 0; };
  rig.behind = yaw => { rig.yaw = yaw; rig.at.copy(lofi.pos).y += rig.up; rig.pitch = rig.rest; rig.idle = 0; };
  // How much of its way back the camera has, 0 to 1, before something solid is between it and him
  const space = (from, yaw, pitch) => { const fx = -Math.sin(yaw), fz = -Math.cos(yaw), d = rig.dist * Math.cos(pitch), side = rig.side + rig.dodge, bx = -fx * d - fz * side, bz = -fz * d + fx * side, A = bx * bx + bz * bz; let room = 1; for (const b of blocks()) { if (b.r < 1 && !b.corner) continue; if (b.w) { room = Math.min(room, meets(b, from.x, from.z, bx, bz, 0.6)); continue; } const ax = from.x - b.x, az = from.z - b.z, r = b.r + 0.3, B = ax * bx + az * bz, C = ax * ax + az * az - r * r, D = B * B - A * C; if (B >= 0 || D < 0) continue; room = Math.min(room, C < 0 ? 0 : (-B - Math.sqrt(D)) / A); } return room; };
  rig.space = yaw => space(lofi.pos, yaw, rig.rest);
  rig.update = (dt, i, moving) => {
    const touched = i.dx || i.dy, p0 = lofi.pos; rig.idle = touched ? 0 : rig.idle + dt; if (rig.k < 0.6) { rig.yaw -= i.dx * 0.0028; rig.pitch = clamp(rig.pitch + i.dy * 0.0022, -0.85, 0.8); }
    if (moving && rig.idle > 0.8 && Math.abs(i.x) + Math.abs(i.y) > 0.2) { const off = angle(Math.atan2(-lofi.vel.x, -lofi.vel.z) - rig.yaw); rig.yaw += clamp(off * (Math.abs(off) > 2.5 ? 0 : 1.1) * smooth(0.8, 1.8, rig.idle), -1.2, 1.2) * dt * rig.swing; } // with no hand on the mouse it swings round behind him
    if (rig.aim != null) { const a = angle(rig.aim - rig.yaw); rig.yaw += a * (1 - Math.exp(-dt * 2.4)); if (touched || Math.abs(a) < 0.03) rig.aim = null; }
    const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw), rise = rig.aloft ? 0 : clamp((land.H(p0.x + fx * 5, p0.z + fz * 5) - land.H(p0.x - fx * 4, p0.z - fz * 4)) / 9, -0.7, 0.7); if (rig.idle > 1.6) rig.pitch = ease(rig.pitch, rig.rest - rise * 0.45, dt, moving ? 0.9 : 0.12);
    rig.at.x = ease(rig.at.x, p0.x, dt, 13); rig.at.z = ease(rig.at.z, p0.z, dt, 13); rig.at.y = ease(rig.at.y, p0.y + rig.up, dt, 6);
    // Walking away from a lantern, the camera goes past it on one side and not through it
    const c = Math.cos(rig.pitch), d = rig.dist; let aside = 0; for (const b of rig.aloft ? [] : blocks()) if (b.r < 0.25) { const dx = b.x - rig.at.x, dz = b.z - rig.at.z, a = dx * fx + dz * fz + d * c, l = dz * fx - dx * fz - rig.side, w = smooth(-0.8, 0.2, a) * smooth(5, 2.4, a); if (w > 0 && Math.abs(l) < 1) aside = (l > 0 ? -1 : 1) * (1 - Math.abs(l)) * w; }
    rig.dodge = ease(rig.dodge, aside, dt, 3.5); const side = rig.side + rig.dodge, p = V(rig.at.x - fx * d * c - fz * side, rig.at.y + Math.sin(rig.pitch) * d + 0.1, rig.at.z - fz * d * c + fx * side);
    // He hides whatever he walks straight at. Then the camera goes up, until it is there to see over his head.
    let hidden = 0; for (const g of rig.goals) { const dx = g.x - rig.at.x, dz = g.z - rig.at.z, a = dx * fx + dz * fz, off = Math.abs((dz * fx - dx * fz - rig.side) / (d + a) + rig.side / d); if (a > 0.6 && a < 36) hidden = Math.max(hidden, smooth(0.25, 0.13, off) * smooth(0.6, 1.6, a) * smooth(36, 27, a)); }
    rig.rise = ease(rig.rise, Math.max(rig.over, 0.8 * hidden), dt, 1.6);
    // Close behind him because something solid is in the way, it looks down over his head and not into his back
    rig.room = Math.min(rig.aloft ? 1 : Math.max(0.22, space(rig.at, rig.yaw, rig.pitch)), ease(rig.room, 1, dt, 3)); p.lerpVectors(rig.at, p, rig.room); const tight = 1 - smooth(0.25, 0.7, rig.room); p.y += rig.rise * lerp(1, 0.4, tight) + 1.15 * tight; let need = 0; for (const t of [0.4, 0.7, 1]) need = Math.max(need, (land.H(lerp(rig.at.x, p.x, t), lerp(rig.at.z, p.z, t)) + 0.55 - lerp(rig.at.y, p.y, t)) / Math.max(t, 0.6)); rig.lift = ease(rig.lift, need, dt, need > rig.lift ? 9 : 2.5); p.y = Math.max(p.y + rig.lift, land.H(p.x, p.z) + 0.4);
    const own = { p, q: lookAt(p, V(rig.at.x - fz * side + fx * 3,rig.at.y - Math.sin(rig.pitch) * 3 + 0.34 + rig.lift * 0.4 + rig.rise * 0.55 * (1 - tight) - 0.5 * tight, rig.at.z + fx * side + fz * 3)), fov: rig.fov };
    rig.t += dt; rig.k = clamp(rig.k + Math.sign(rig.kTo - rig.k) * dt * rig.speed, 0, 1); rig.mix = clamp(rig.mix + dt * rig.speed, 0, 1);
    let k = smooth(0, 1, rig.k), s = rig.shot && k > 0 ? rig.shot(rig.t) : own; if (rig.from && rig.mix < 1) { const m = smooth(0, 1, rig.mix); s = { p: rig.from.p.clone().lerp(s.p, m), q: turn(rig.from.q, s.q, m, rig.wayFrom), fov: lerp(rig.from.fov, s.fov, m) }; k = 1; }
    if (k <= 0 || k >= 1) rig.way.d = null; cam.position.lerpVectors(own.p, s.p, k); cam.quaternion.copy(turn(own.q, s.q, k, rig.way)); rig.last = lerp(own.fov, s.fov, k); cam.fov = cam.aspect < 1 ? Math.min(100, rig.last * 1.25) : rig.last; // a phone held upright needs a wider view
    if (rig.shake > 0.0005) { const T = performance.now() / 1000; cam.position.x += Math.sin(T * 47) * rig.shake; cam.position.y += Math.sin(T * 39 + 2) * rig.shake; rig.shake *= Math.exp(-dt * 2.2); }
  };
  return rig;
};
