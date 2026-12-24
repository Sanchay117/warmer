// Where he stands for the two pictures that matter most: the sky opening, and the last one. What is good to walk up to is bad to have in
// front of your nose just then. So many places close by are tried, and the one with the least in the way wins.
import { TAU, clamp } from './stuff.js';
import { angle } from './rig.js';
import { SPOT, ROAM } from './ground.js';

// How far each thing reaches to the side, and how high, in metres. The lake isn't here: it lies flat. The water sinks when the sky opens.
const SIZE = { light: [5, 35], ship: [15, 30], door: [2, 5], tree: [13, 21], yetis: [10, 3], carousel: [8, 10], water: [7, 26] }, DEG = Math.PI / 180;
// The same place, then rings around it
const around = (from, far, step) => { const list = [{ x: from.x, z: from.z, r: 0 }]; for (let r = step; r <= far; r += step) for (let a = 0; a < 14; a++) { const t = (a + r / step % 2 / 2) / 14 * TAU; list.push({ x: from.x + Math.sin(t) * r, z: from.z + Math.cos(t) * r, r }); } return list.filter(p => Math.hypot(p.x, p.z) < ROAM - 6); };
// How a thing looks from c, in degrees: which way it is off the direction `way`, how far it reaches to each side, how high it stands
const seen = (c, name, way) => { const [x, z] = SPOT[name], [r, h] = SIZE[name], dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz); return { off: angle(Math.atan2(-dx, -dz) - way) / DEG, wide: Math.asin(Math.min(1, r / d)) / DEG, high: Math.atan(h / d) / DEG }; };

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
