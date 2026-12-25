// Where he can walk, and where he stands for the two pictures that matter most
import { TAU, clamp } from './stuff.js';
import { angle } from './rig.js';
import { SPOT, ROAM } from './ground.js';
import { ODD, pushOut, meets } from './plan.js';

// ---------- walking ----------
// blocks: what he can't walk through, round things and a few with corners (w, d, yaw). corner: a small one that makes a corner with something big.
const BODY = 0.34, big = b => b.r > 4 || b.corner;
export const keepOut = (p, blocks) => { for (const b of blocks) { if (b.w) { pushOut(b, p, BODY); continue; } const dx = p.x - b.x, dz = p.z - b.z, r = b.r + BODY, d = Math.hypot(dx, dz); if (d < r && d > 1e-3) { p.x = b.x + dx / d * r; p.z = b.z + dz / d * r; } } };
// How far it is from p to something big, in the direction x, z. every: small things count too
const room = (p, x, z, blocks, every) => { let far = Infinity; for (const b of blocks) if (every || big(b)) { if (b.w) { far = Math.min(far, 4 * meets(b, p.x, p.z, x * 4, z * 4, BODY - 0.02)); continue; } const dx = b.x - p.x, dz = b.z - p.z, t = dx * x + dz * z, r = b.r + BODY + 0.06, q = r * r - dx * dx - dz * dz + t * t; if (t > 0 && q > 0) far = Math.min(far, Math.max(0, t - Math.sqrt(q))); } return far; };
// Is something big in the way from a to b?
export const between = (a, b, blocks) => { const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz); return room(a, dx / d, dz / d, blocks) < d; };
// He goes round big things by himself, or somebody who only presses forward ends up in a corner and stays there. want is changed when something is
// close ahead. mem.side: which way round he has chosen. He keeps to it until the way has been free for a while, or until it turns out to be a dead end.
// Small things he may walk into, that is how he touches them. But when he keeps pushing and gets nowhere, he finds a way round those too.
export const goRound = (p, want, blocks, mem, dt) => {
  const v = Math.hypot(want.x, want.z), went = Math.hypot(p.x - mem.x, p.z - mem.z); mem.x = p.x; mem.z = p.z; if (v < 0.1) { mem.push = 0; return; }
  mem.push = went < v * dt * 0.25 ? (mem.push || 0) + dt : 0; if (mem.push > 0.6) mem.every = true; const at = { x: p.x, z: p.z }; if (mem.every) keepOut(at, blocks); /* his last step went a little way into it */ const turned = k => { const c = Math.cos(k * 0.14), s = Math.sin(k * 0.14); return [(want.x * c - want.z * s) / v, (want.x * s + want.z * c) / v]; }, open = k => room(at, ...turned(k), blocks, mem.every) > (mem.every ? 0.7 : 1.6);
  if (open(0)) { mem.free += dt; if (mem.free > 0.5) { mem.side = 0; mem.every = false; } return; } mem.free = 0;
  for (const sides of mem.side ? [[mem.side], [-mem.side]] : [[1, -1]]) for (let k = 1; k < 20; k++) for (const side of sides) if (open(k * side)) { const [x, z] = turned(k * side); mem.side = side; want.x = x * v; want.z = z * v; return; }
};

// ---------- pictures ----------
// The two that matter most are the sky opening, and the last one. What is good to walk up to is bad to have in front of your nose just then.
// So many places close by are tried, and the one with the least in the way wins.
// How far each thing reaches to the side, and how high, in metres. The lake isn't here: it lies flat. The water sinks when the sky opens. The last three are what else was on his palms (odd.js): in summer they are gone, or not worth going round.
const SIZE = { light: [5, 35], ship: [15, 30], door: [2, 5], tree: [13, 21], yetis: [10, 3], carousel: [8, 10], water: [7, 26], phone: [0.8, 3], flake: [6.5, 13], bug: [10, 11], seed: [4.5, 11] }, DEG = Math.PI / 180, where = k => SPOT[k] ?? ODD[k];
// The same place, then rings around it
const around = (from, far, step) => { const list = [{ x: from.x, z: from.z, r: 0 }]; for (let r = step; r <= far; r += step) for (let a = 0; a < 14; a++) { const t = (a + r / step % 2 / 2) / 14 * TAU; list.push({ x: from.x + Math.sin(t) * r, z: from.z + Math.cos(t) * r, r }); } return list.filter(p => Math.hypot(p.x, p.z) < ROAM - 6); };
// How a thing looks from c, in degrees: which way it is off the direction `way`, how far it reaches to each side, how high it stands
const seen = (c, name, way) => { const [x, z] = where(name), [r, h] = SIZE[name], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); return { off: angle(Math.atan2(-dx, -dz) - way) / DEG, wide: Math.asin(Math.min(1, r / d)) / DEG, high: Math.atan(h / d) / DEG }; };

// Can the moon be seen from c, or is something tall in front of it? The ship only counts up to its deck: the moon looks good behind masts.
// posts: where the lanterns hang. H: how high the ground is.
const DECK = 12;
export const sees = (c, moon, { posts, H, gone = [] }) => {
  const dx = moon.x - c.x, dz = moon.z - c.z, d = Math.hypot(dx, dz), up = (moon.y - c.y) / d, past = (x, z, r, h) => { const t = ((x - c.x) * dx + (z - c.z) * dz) / d, off = Math.abs((x - c.x) * dz - (z - c.z) * dx) / d; return t < -r || off > r + 0.3 || c.y + Math.max(0, t - r) * up > H(x, z) + h; };
  return Object.entries(SIZE).every(([k, [r, h]]) => gone.includes(k) || h < 4 || past(...where(k), r, k === 'ship' ? DECK : h)) && posts.every(p => past(p.x, p.z, 0.4, 2.9));
};

// How many things stand between the camera at c and him at p
export const inFront = (c, p, blocks) => { const dx = p.x - c.x, dz = p.z - c.z, dd = dx * dx + dz * dz; return blocks.filter(b => { const t = clamp(((b.x - c.x) * dx + (b.z - c.z) * dz) / dd, 0, 0.9); return Math.hypot(b.x - c.x - dx * t, b.z - c.z - dz * t) < b.r + 0.5; }).length; };

// He looks into his hands, and the camera comes round in front of him. Which way does he turn for that? As near as he can to yaw, with nothing between the two of them.
// from: where the camera is now. end: how far off it is when it gets there, that is where it stays the longest.
const crosses = (b, p, dx, dz, more = 0.15) => { if (b.w) return meets(b, p.x, p.z, dx, dz, more) <= 1; const t = clamp(((b.x - p.x) * dx + (b.z - p.z) * dz) / (dx * dx + dz * dz), 0, 1); return Math.hypot(p.x + dx * t - b.x, p.z + dz * t - b.z) < b.r + more; };
export const openSide = (p, from, yaw, blocks, end = 1.1) => {
  const a0 = Math.atan2(from.x - p.x, from.z - p.z), r0 = Math.hypot(from.x - p.x, from.z - p.z), near = blocks.filter(b => Math.hypot(b.x - p.x, b.z - p.z) < r0 + (b.r ?? b.w) + 1); let best = null;
  for (let k = 0; k < 21; k++) { const off = Math.ceil(k / 2) * (k % 2 ? 0.3 : -0.3), side = angle(yaw + off + Math.PI - a0); let bad = Math.abs(off) * 0.4;
    for (let i = 1; i <= 10; i++) { const a = a0 + side * i / 10, r = r0 + (end - r0) * i / 10; if (near.some(b => crosses(b, p, Math.sin(a) * r, Math.cos(a) * r))) bad += i < 10 ? i / 5 : 10; }
    if (!best || bad < best.bad) best = { yaw: yaw + off, bad }; }
  return best.yaw;
};

// The sky opens. way(p): the direction in which it does, seen from p. gone: things that have flown away.
export const openSpot = (from, { way, blocks, gone = [] }) => {
  let best = { ...from, bad: Infinity };
  for (const p of around(from, 45, 5)) {
    const w = way(p), bx = Math.sin(w), bz = Math.cos(w), c = { x: p.x + bx * 5.4, z: p.z + bz * 5.4 }; let bad = p.r * 3;
    for (const b of blocks) { const t = clamp((b.x - p.x) * bx + (b.z - p.z) * bz, -26, 8), side = Math.hypot(b.x - p.x - bx * t, b.z - p.z - bz * t) - b.r; if (side < (b.r < 1 ? 1.2 : 3.4)) bad += 5000; } // nothing right in front of him, and room for the camera behind him
    for (const name in SIZE) if (!gone.includes(name)) { const s = seen(c, name, w); for (let i = -4; i <= 4; i++) bad += clamp((48 - Math.abs(s.off + s.wide * i / 4.5)) / 20, 0, 1) * s.wide * 2 / 9 * Math.max(0, s.high - 6); }
    if (bad < best.bad) best = { ...p, bad };
  }
  return best;
};

// The last picture: he stands with nothing between him and the camera, and behind him is as much as possible of what he woke.
// lit: names of the things that burn. back, side: where the camera is, seen from him. fov: up and down. part: how much of the picture beside him has no words on it.
export const lastPlace = (from, { blocks, lit, gone = [], aspect, part = 1, back = 7.6, side = 0.5, fov = 50 }) => {
  const wide = Math.tan(fov / 2 * DEG) * aspect, edge = Math.atan(wide * part) / DEG; let best = null;
  for (const p of around(from, 45, 5)) { if (blocks.some(b => Math.hypot(b.x - p.x, b.z - p.z) < b.r + 1.2)) continue; for (let k = 0; k < 24; k++) {
    const yaw = k / 24 * TAU, fx = -Math.sin(yaw), fz = -Math.cos(yaw), c = { x: p.x + fx * back - fz * side, z: p.z + fz * back + fx * side };
    if (blocks.some(b => { const dx = b.x - c.x, dz = b.z - c.z, t = -(dx * fx + dz * fz), s = Math.abs(dx * fz - dz * fx) - b.r; return t > -1.2 - b.r && t < back + 1.5 && s < Math.max(1, t * wide * (2 - part)); })) continue; // the camera must not stand inside anything either
    let good = -p.r * 0.012;
    for (const name in SIZE) if (!gone.includes(name)) { const s = seen(c, name, yaw + Math.PI), off = Math.abs(s.off), on = lit.includes(name); if (off - s.wide > edge) continue; if ((s.high > 16 || (on && name === 'water')) && off - s.wide < Math.min(24, edge)) good -= 0.8; else if (on) good += clamp((off / edge - 0.12) / 0.2, 0, 1) * clamp((edge - off) / s.wide, 0, 1) * clamp(s.high / 7, 0, 1); } // too tall is bad: that is where the words are
    if (!best || good > best.good) best = { ...p, yaw, good };
  } }
  return best;
};
