// Where things are, in metres from the middle of the valley: x to the east, z to the south.
// The town lies in a hollow that is filled with snow up to its chimneys. In summer the hollow is open.
export const SPOT = { start: [3, 86], whale: [12, 34], light: [-76, -24], ship: [68, -46], door: [-58, 56], tree: [70, 50], yetis: [-28, -4], carousel: [28, -14], water: [-6, -88], town: [-24, 72], phone: [-62, -92] };
export const ROAM = 128; // how far out he can walk
// What else lay on his palms when he closed his hands, too small for him to notice. Each is four thousand times as large as you know it, so down here it is as big as a house.
export const ODD = { flake: [11, 64], bug: [-24, 32], seed: [9, -28] }; // the seed doesn't stay there (seed.js)

const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// ---------- the town ----------
export const DEEP = 6.3, FLOOR = 13.5, RIM = 28; // how deep its streets lie under the snow, how far they are level, and where the hollow ends
export const YAW = -0.457; const C = Math.cos(YAW), S = Math.sin(YAW), [TX, TZ] = SPOT.town; // its main street runs the way people walk from the start to the door
export const toTown = (x, z) => { const a = x - TX, b = z - TZ; return [a * C - b * S, a * S + b * C]; }, fromTown = (u, v) => [TX + u * C + v * S, TZ - u * S + v * C];
// u along the main street, v across it. w: along the ridge, d: across. eaves, ridge, stack: how high, from the street. turn: a quarter turn for a house that shows its gable to the street
const house = (u, v, w, d, more = {}) => ({ u, v, w, d, turn: 0, eaves: 2.7, ridge: 5.0, stack: 5.9, ...more });
export const HOUSES = [
  house(-11, -4.4, 4.6, 4.2, { ridge: 4.8 }), house(-5.4, -4.5, 5.0, 4.4, { turn: 1, ridge: 5.3, stack: 6.45 }), house(6.3, -4.4, 5.2, 4.3), house(11.7, -4.2, 4.2, 4.0, { eaves: 2.4, ridge: 4.6, stack: 5.6 }),
  house(-10.6, 4.4, 5.0, 4.3, { ridge: 5.2, stack: 6.5 }), house(-4.9, 4.3, 4.6, 4.2), house(5.4, 4.5, 4.8, 4.4, { turn: 1, ridge: 5.4, stack: 7.35, smokes: true }), house(11.2, 4.3, 4.6, 4.2, { ridge: 4.9, stack: 6.4 }),
  house(-8.0, 11.0, 4.6, 4.0, { ridge: 4.7 }), house(-2.4, 11.2, 4.4, 4.0, { stack: 6.45 }), house(4.2, 11.2, 4.8, 4.0, { ridge: 4.9 }), house(9.4, 10.6, 3.9, 3.8, { eaves: 2.3, ridge: 4.4, stack: 5.4 }),
  house(-7.6, -11.0, 4.8, 4.0, { ridge: 4.8 }), house(8.0, -10.9, 4.6, 4.0, { ridge: 5.1, stack: 6.4 }),
], CHAPEL = { u: 0.6, v: -10.6, w: 6.4, d: 4.0, turn: 1, eaves: 3.4, ridge: 5.7, tower: 1.9, spire: 7.0 };
export const LONE = HOUSES.find(h => h.smokes); // the one chimney with a little smoke
const bump = t => Math.abs(t) < 1 ? (1 - t * t) ** 2 : 0;
// What gives it away, to somebody who looks: the snow lies in soft ridges, all in rows
export const mounds = (x, z) => { if (Math.hypot(x - TX, z - TZ) > 19) return 0; const [u, v] = toTown(x, z); let y = 0; for (const h of [...HOUSES, CHAPEL]) { const a = u - h.u, b = v - h.v, [p, q] = h.turn ? [b, a] : [a, b]; y = Math.max(y, 0.5 * (h.ridge / 5) ** 2 * bump(p / (h.w / 2 + 1.1)) * bump(q / (h.d / 2 + 0.7))); } return y; };
// What stands in the way down there: the walls of the houses, and the well where the streets cross. w along the street, d across it.
export const WELL = { u: 0.6, v: 0.1, r: 0.95 };
export const WALLS = [...[...HOUSES, CHAPEL].map(h => { const [x, z] = fromTown(h.u, h.v), [w, d] = h.turn ? [h.d, h.w] : [h.w, h.d]; return { x, z, w, d, yaw: YAW, r: Math.hypot(w, d) / 2 }; }), (([x, z]) => ({ x, z, r: WELL.r }))(fromTown(WELL.u, WELL.v))];
// Things with corners. Out of one, by the shortest way
export const pushOut = (b, p, grow) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), a = p.x - b.x, e = p.z - b.z; let u = a * c - e * s, v = a * s + e * c; const W = b.w / 2 + grow, D = b.d / 2 + grow, du = W - Math.abs(u), dv = D - Math.abs(v); if (du <= 0 || dv <= 0) return; if (du < dv) u = u < 0 ? -W : W; else v = v < 0 ? -D : D; p.x = b.x + u * c + v * s; p.z = b.z - u * s + v * c; };
// Where the way from x, z along dx, dz first meets one, as a part of that way. 0: it starts inside. Infinity: never
export const meets = (b, x, z, dx, dz, grow) => { const c = Math.cos(b.yaw), s = Math.sin(b.yaw), a = x - b.x, e = z - b.z; let t0 = 0, t1 = 1; for (const [o, k, h] of [[a * c - e * s, dx * c - dz * s, b.w / 2 + grow], [a * s + e * c, dx * s + dz * c, b.d / 2 + grow]]) { if (Math.abs(k) < 1e-9) { if (Math.abs(o) > h) return Infinity; continue; } const p = (-h - o) / k, q = (h - o) / k; t0 = Math.max(t0, Math.min(p, q)); t1 = Math.min(t1, Math.max(p, q)); } return t0 <= t1 ? t0 : Infinity; };
// How far down the hollow goes at one place, under the snow that fills it
export const hollow = (x, z) => { const d = Math.hypot(x - TX, z - TZ); return d > RIM ? 0 : DEEP * smooth(RIM, FLOOR, d); };
