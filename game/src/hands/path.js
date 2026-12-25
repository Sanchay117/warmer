// The way somebody walked. It is kept on Sui with their valley, and the next player sees it as a thread of light.
// Two bytes a step: x, then z, in whole metres from the middle of the valley, which is at 128, 128.
export const STEPS = 120, GAP = 1.5; // the most steps the contract takes, and how far apart they are noted while he walks
const MIDDLE = 128, far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export const byte = v => Math.min(127, Math.max(-128, Math.round(v)));

// How far p is from the straight line between a and b
const off = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz, t = l ? Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)) : 0; return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); };
// The same line with fewer corners. Nothing moves further than `loose` metres.
export const straighten = (pts, loose) => {
  if (pts.length < 3) return pts.slice(); const keep = new Uint8Array(pts.length); keep[0] = keep[pts.length - 1] = 1;
  for (const todo = [[0, pts.length - 1]]; todo.length;) { const [i, j] = todo.pop(); let best = loose, at = -1; for (let k = i + 1; k < j; k++) { const d = off(pts[k], pts[i], pts[j]); if (d > best) { best = d; at = k; } } if (at > 0) { keep[at] = 1; todo.push([i, at], [at, j]); } }
  return pts.filter((_, k) => keep[k]);
};
// As exact as fits
export const pack = pts => {
  let line = [], loose = 0.6; do { line = straighten(pts, loose); loose *= 1.25; } while (line.length > STEPS);
  const whole = line.map(([x, z]) => [byte(x), byte(z)]).filter((p, k, all) => !k || far(p, all[k - 1])); return btoa(String.fromCharCode(...whole.flatMap(([x, z]) => [x + MIDDLE, z + MIDDLE])));
};
export const unpack = s => { try { const b = atob(s ?? ''); return Array.from({ length: b.length >> 1 }, (_, k) => [b.charCodeAt(2 * k) - MIDDLE, b.charCodeAt(2 * k + 1) - MIDDLE]); } catch { return []; } };

// Notes where he is while he walks
export const makePath = () => { const pts = []; return { pts, add(x, z) { if (!pts.length || far(pts[pts.length - 1], [x, z]) > GAP) pts.push([x, z]); }, get packed() { return pack(pts); } }; };

// Back to the way a person walks: every corner is rounded off over at most `round` metres, and there is a point every `step` metres
export const soften = (pts, step = 1, round = 4) => {
  if (pts.length < 2) return pts.slice(); const line = [pts[0]], to = (a, b, d) => { const k = d / far(a, b); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  for (let k = 1; k < pts.length - 1; k++) { const [a, b, c] = [pts[k - 1], pts[k], pts[k + 1]], r = Math.min(round, far(a, b) / 2, far(b, c) / 2), p = to(b, a, r), q = to(b, c, r); for (let i = 0; i <= 6; i++) { const t = i / 6, u = 1 - t; line.push([0, 1].map(j => u * u * p[j] + 2 * u * t * b[j] + t * t * q[j])); } }
  line.push(pts[pts.length - 1]); const out = [line[0]]; let left = step;
  for (let k = 1; k < line.length; k++) { let a = line[k - 1]; const b = line[k]; for (let d = far(a, b); d >= left; d = far(a, b)) { a = to(a, b, left); out.push(a); left = step; if (far(a, b) < 1e-6) break; } left -= far(a, b); }
  if (far(out[out.length - 1], line[line.length - 1]) > step * 0.2) out.push(line[line.length - 1]); else out[out.length - 1] = line[line.length - 1]; return out;
};

// Where along a line of points each lantern was lit, in metres from its start. order: which ones, in the order they were lit. at: where they all stand
export const passes = (pts, order, at) => {
  const when = []; let from = 0; const s = [0]; for (let i = 1; i < pts.length; i++) s.push(s[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  for (const k of order) { const far = i => Math.hypot(pts[i][0] - at[k][0], pts[i][1] - at[k][1]); let best = from; for (let i = from; i < pts.length; i++) { if (far(i) < far(best)) best = i; else if (far(best) < 6 && s[i] - s[best] > 12) break; } when[k] = s[best]; from = best; } // the first time it comes close, not a later one
  return { when, long: s.at(-1) ?? 0 };
};
