// The shape of the world as distance functions, shared by the bake script and the page.
// Axes: the first fire is at x=0, z=0 in the giant's palm. The hut is at -z. The wind blows from +z to -z.
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
export const smax = (a, b, k) => -smin(-a, -b, k);

const hash = (x, y, z) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
};
export const noise = (x, y, z) => {
  const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z);
  let u = x - X, v = y - Y, w = z - Z;
  u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); w = w * w * (3 - 2 * w);
  const a = lerp(lerp(hash(X, Y, Z), hash(X + 1, Y, Z), u), lerp(hash(X, Y + 1, Z), hash(X + 1, Y + 1, Z), u), v);
  const b = lerp(lerp(hash(X, Y, Z + 1), hash(X + 1, Y, Z + 1), u), lerp(hash(X, Y + 1, Z + 1), hash(X + 1, Y + 1, Z + 1), u), v);
  return lerp(a, b, w) * 2 - 1;
};
export const fbm = (x, y, z, o = 4) => { let s = 0, a = 0.5; for (let i = 0; i < o; i++) { s += a * noise(x, y, z); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 5.3; a *= 0.5; } return s; };
export const ridged = (x, z, o = 5) => { let s = 0, a = 0.5, p = 1; for (let i = 0; i < o; i++) { const n = 1 - Math.abs(noise(x, 3.3, z)); const r = n * n * p; s += a * r; p = r; x = x * 2.05 + 11; z = z * 2.05 + 17; a *= 0.5; } return s; };

// distance to an ellipsoid (approximate) and to a capsule whose radius changes along its length
export const ell = (x, y, z, cx, cy, cz, rx, ry, rz) => {
  const px = x - cx, py = y - cy, pz = z - cz;
  const k0 = Math.hypot(px / rx, py / ry, pz / rz), k1 = Math.hypot(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 < 1e-9 ? -Math.min(rx, ry, rz) : k0 * (k0 - 1) / k1;
};
export const cap = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = clamp((px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz), 0, 1);
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - lerp(ra, rb, t);
};

// ---------- the route ----------
// Whatever keeps the wind off a fire sits on its +z side, so coming up you pass it from behind.
export const PLACE = {
  hump: [0.1, 2.85], fire1: [0, 0], ice: [-2.4, -1.5],
  drift: [-3.2, -69.6], fire2: [-3.2, -73.2],
  wall: [[-23, -114.5], [-2, -117], [18.5, -115]], fire3: [3.5, -122],
  sled: [0.6, -163.6], door: [8.2, -170], hut: [8.8, -172.6],
};
// Out between the middle fingers, past the drift, round the east end of the ice, back behind it, and up to the hut
const STOPS = [
  [0.35, 2.3], [1, 1.4], [1.55, -0.6], [1.35, -3.5], [1.2, -7], [1.5, -12], [0.9, -18], [0.2, -28], [0.1, -40], [0.2, -52], [0.7, -61], [1.4, -67], [1.2, -73],
  [4.5, -78.5], [13, -85.5], [22, -94], [27.5, -104], [26, -114], [18, -121.6], [8, -124],
  [-3, -125.6], [-14.5, -131], [-23.5, -140.5], [-22.5, -151.5], [-13, -159.6], [-1, -163.4], [5.5, -166.4], [8.2, -170],
];
// The same line every half metre: { x, z, s }, where s is the distance walked from the hump
export const way = (() => {
  const out = [], P = i => STOPS[clamp(i, 0, STOPS.length - 1)]; let s = 0;
  for (let i = 0; i < STOPS.length - 1; i++) {
    const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], n = Math.ceil(Math.hypot(c[0] - b[0], c[1] - b[1]) / 0.1);
    for (let k = 0; k < n; k++) {
      const t = k / n, q = j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t), x = q(0), z = q(1), l = out.at(-1);
      if (l) { const L = Math.hypot(x - l.x, z - l.z); if (L < 0.5) continue; s += L; }
      out.push({ x, z, s });
    }
  }
  return out;
})();
export const nearest = (x, z) => {
  let d = 1e9, i = 0; for (let k = 0; k < way.length; k++) { const q = (x - way[k].x) ** 2 + (z - way[k].z) ** 2; if (q < d) { d = q; i = k; } }
  let s = way[i].s, best = d;                                                // slide along the two pieces of line that meet there
  for (const j of [i - 1, i]) { const a = way[j], b = way[j + 1]; if (!a || !b) continue; const bx = b.x - a.x, bz = b.z - a.z, t = clamp(((x - a.x) * bx + (z - a.z) * bz) / (bx * bx + bz * bz), 0, 1), q = (x - a.x - bx * t) ** 2 + (z - a.z - bz * t) ** 2; if (q <= best) { best = q; s = lerp(a.s, b.s, t); } }
  return { d: Math.sqrt(best), i, s };
};
// Where the trail is after s metres, and which way it goes from there
export const wayAt = s => { const k = clamp(s, 0, way.at(-1).s - 0.01) / way.at(-1).s * (way.length - 1), i = clamp(Math.floor(k), 0, way.length - 2), a = way[i], b = way[i + 1], c = way[Math.max(0, i - 2)], d = way[Math.min(way.length - 1, i + 3)], t = clamp((s - a.s) / (b.s - a.s), 0, 1), L = Math.hypot(d.x - c.x, d.z - c.z); return { x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), fx: (d.x - c.x) / L, fz: (d.z - c.z) / L }; };
export const STRIDE = 0.8; // one step
const at = (x, z) => nearest(x, z).s;
export const MARK = { fire1: at(0.7, 0.8), fire2: at(1.2, -73), fire3: at(5, -124.4), sled: at(-1, -163.4), door: at(8.2, -170) };
// Height of the trail: down a snow-filled gap between two fingers, then up the hill
const RISE = [[19, 8.6], [24, 7.4], [60, -8.6], [MARK.fire2 - 9, -7.8], [MARK.fire2 - 2, -5.6], [MARK.fire2 + 4, -5.2], [MARK.fire3 - 14, 25.2], [MARK.fire3 - 4, 26], [MARK.fire3 + 7, 26.2], [MARK.sled - 6, 64.2], [MARK.sled + 2, 65], [MARK.door, 66.2]];
const curve = (p, x) => { if (x <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (x < p[i][0]) return lerp(p[i - 1][1], p[i][1], (x - p[i - 1][0]) / (p[i][0] - p[i - 1][0])); return p.at(-1)[1]; };
const soft = (p, x, w) => (curve(p, x - w) + 2 * curve(p, x) + curve(p, x + w)) / 4;
export const rise = s => soft(RISE, s, 2.5);

// The hillside, seen from the side: two terraces, then the ledge the hut stands on
const SIDE = [[62, -9], [68, -8.2], [72, -5.8], [79, -5], [113, 24.6], [117, 26], [128, 26.4], [161.5, 64.6], [170, 66.2], [184, 66.4]];
const pad = (h, x, z, [cx, cz], y, r0, r1) => { const d = Math.hypot(x - cx, z - cz); return d > r1 ? h : lerp(y, h, smooth(r0, r1, d)); };

// Ground height away from the giant
export const ground = (x, z) => {
  const side = smooth(150, 520, Math.abs(x + 30));
  let h = -9 + 5 * fbm(x * 0.012, 1, z * 0.012, 3);
  h += side * (30 + 230 * ridged(x * 0.0042, z * 0.0042));
  h += smooth(330, 640, z) * (40 + 190 * ridged(x * 0.004 + 9, z * 0.004));
  if (z > -60) return h;
  const t = clamp((-62 - z) / 100, 0, 1), out = Math.abs(x - 1), fall = 1 - 0.45 * smooth(22, 130, out);
  h += lerp(soft(SIDE, -z, 2) + 9, 75.4 * Math.pow(t, 1.3), smooth(24, 46, out)) * fall;
  h += smooth(12, 60, out) * 16 * (ridged(x * 0.017, z * 0.017) - 0.35) * t * smooth(2, 9, nearest(x, z).d);
  if (z < -160) {                                                            // the ledge, then down the far side
    h = lerp(h, soft(SIDE, -z, 2) + 0.4 * fbm(x * 0.12, 2, z * 0.12, 3), smooth(-160, -165, z) * (1 - smooth(17, 42, Math.abs(x - 3))));
    if (z < -181) h += -76 * smooth(-181, -268, z) + 150 * smooth(-430, -760, z) * ridged(x * 0.005 + 4, z * 0.005);
  }
  if (z < -62 && z > -176) { const n = nearest(x, z); if (n.d < 11) h = lerp(rise(n.s), h, lerp(1, smooth(2.1, 11, n.d), smooth(-62, -69, z))); }
  h = pad(h, x, z, PLACE.fire2, -5.5, 3.6, 8); h = pad(h, x, z, PLACE.fire3, 26, 4.5, 10); h = pad(h, x, z, PLACE.hut, 66.2, 4.4, 8);
  return h;
};

// ---------- the giant ----------
// The open hand, palm up, fingers reaching towards the hut
const FINGERS = [[-18, -15, 5.6, 0.92], [-7.3, -5, 6.3, 1.06], [7.3, 5, 6.1, 1.02], [17.6, 16, 5.0, 0.84]].map(([x, deg, r, l]) => {
  const s = Math.sin(deg * Math.PI / 180), c = -Math.cos(deg * Math.PI / 180), pts = [[x, 4.5, -14]];
  for (const [len, pitch] of [[20, 0], [15, 11], [11, 27]]) { const p = pts[pts.length - 1], a = pitch * Math.PI / 180, L = len * l; pts.push([p[0] + s * Math.cos(a) * L, p[1] + Math.sin(a) * L, p[2] + c * Math.cos(a) * L]); }
  return { pts, r };
});
export const hand = (x, y, z) => {
  let d = ell(x, y, z, 0, 1, 6, 28, 13, 29);
  d = smin(d, ell(x, y, z, 19, 4, 16, 13, 11, 17), 8);       // heel under the thumb
  d = smin(d, ell(x, y, z, -19, 4, 14, 11, 10, 19), 8);      // outer edge
  for (const { pts, r } of FINGERS) {
    let f = cap(x, y, z, pts[0], pts[1], r * 1.08, r);
    f = smin(f, cap(x, y, z, pts[1], pts[2], r, r * 0.92), 2.5);
    f = smin(f, cap(x, y, z, pts[2], pts[3], r * 0.95, r * 0.78), 2.5);
    f = smin(f, ell(x, y, z, pts[1][0], pts[1][1] - 0.5, pts[1][2], r * 1.16, r * 1.1, r * 1.05), 2);
    d = smin(d, f, 3.2);
  }
  let t = cap(x, y, z, [22, 5, 14], [37, 9, -2], 9, 7.2);
  t = smin(t, cap(x, y, z, [37, 9, -2], [41, 15, -17], 7, 5.2), 3);
  d = smin(d, t, 6);
  return smax(d, -ell(x, y, z, 0, 25, 1, 27, 15.5, 27), 7);  // the hollow of the palm
};

// The rest of him: cross-legged, eyes closed, back to the wind (after the official "meditate" art)
const G = -46;
export const body = (x, y, z) => {
  const X = x - G, m = Math.abs(X);
  y += 28 * smooth(60, 150, z);
  let d = ell(X, y, z, 0, 92, 246, 70, 92, 58);
  d = smin(d, ell(X, y, z, 0, 150, 240, 82, 46, 48), 34);                               // shoulders
  d = smin(d, cap(m, y, z, [34, 18, 246], [104, 20, 186], 40, 31), 20);                 // thighs
  d = smin(d, cap(X, y, z, [104, 16, 182], [4, 12, 146], 28, 19), 12);                  // shins
  d = smin(d, cap(X, y, z, [-104, 16, 182], [-10, 16, 156], 28, 19), 12);
  d = smin(d, cap(X, y, z, [-72, 158, 238], [-112, 92, 218], 30, 25), 20);              // left arm, hand on knee
  d = smin(d, cap(X, y, z, [-112, 92, 218], [-102, 54, 168], 25, 17), 12);
  d = smin(d, ell(X, y, z, -100, 52, 158, 17, 10, 19), 8);
  d = smin(d, cap(x, y, z, [G + 72, 158, 236], [44, 74, 172], 32, 26), 20);             // right arm, reaching down to us
  d = smin(d, cap(x, y, z, [44, 74, 172], [4, 7, 44], 26, 14.5), 14);
  let h = ell(X, y, z, 0, 226, 214, 45, 48, 43);                                        // head, bowed over the hand
  h = smin(h, ell(X, y, z, 0, 190, 226, 58, 26, 44), 16);                               // ruff
  h = smin(h, ell(m, y, z, 47, 226, 218, 9, 15, 7), 4);                                 // ears
  h = smin(h, cap(m, y, z, [23, 262, 203], [28, 277, 200], 7.5, 4.6), 5);               // two small round horns
  h = smin(h, ell(X, y, z, 0, 206, 178, 33, 17, 17), 9);                                // muzzle
  h = smin(h, ell(m, y, z, 17.5, 229, 176, 15.5, 13.5, 13), 3);                         // closed eyes
  h = smin(h, cap(m, y, z, [10, 247, 177], [30, 243, 184], 4, 4), 9);                   // brow
  h = smin(h, ell(X, y, z, 0, 219, 170, 9, 6, 6), 4);                                   // nose
  h = smin(h, cap(m, y, z, [0, 204, 161], [15, 205.5, 163.5], 4.2, 3.8), 2);            // lips, turned up at the corners
  h = smin(h, cap(m, y, z, [15, 205.5, 163.5], [29, 212.5, 171], 3.8, 2.6), 2);
  h = smax(h, -cap(m, y, z, [5, 226, 166], [17, 221.5, 163.5], 2.1, 2.3), 1.5);         // eyelid line; the page draws it, and the smile, more sharply
  h = smax(h, -cap(m, y, z, [17, 221.5, 163.5], [30, 226.5, 169], 2.3, 1.9), 1.5);
  return smin(d, h, 14);
};

export const world = (x, y, z) => {
  const g = (y - ground(x, z)) * 0.75, sunk = y + 28 * smooth(60, 150, z);
  let d = 1e9;
  if (z < 75) d = hand(x, y, z);
  if (z > 25) d = smin(d, body(x, y, z), 9);
  if (Math.abs(d) < 14) {
    const far = smooth(30, 130, z), face = smooth(202, 184, z) * smooth(186, 198, sunk);
    const a = lerp(1.0 + 1.3 * smooth(-14, -30, z), 7.5, far) * (1 - 0.93 * face), f = lerp(0.11, 0.028, far);
    d += a * fbm(x * f, y * f * 1.5, z * f, 4) + 0.35 * lerp(1, 2.2, far) * (1 - 0.7 * face) * noise(x * 0.35, y * 0.6, z * 0.35);
  }
  return smin(d, g, 9);
};
// Height of the world's surface under a point, looking down from above
export const surface = (x, z, from = 26) => {
  if (z < -74) return ground(x, z);
  let y = from; for (let i = 0; i < 60; i++) { const d = world(x, y, z); if (d < 0.004) break; y -= Math.max(0.004, d * 0.8); } return y;
};

// ---------- what you walk on ----------
// The world seen from above, with a ramp of blown snow down between the two middle fingers and a few drifts in the palm
const DRIFTS = [[-5.6, 2.2, 1.7, 1.4, 0.85], [6.2, -4.5, 1.8, 1.4, 1.0], [-6.8, -7.5, 2.0, 1.5, 1.05], [8.2, 1.6, 1.9, 1.6, 0.9], [-3.9, -11, 1.4, 1.2, 0.7], [4.9, -11.4, 1.5, 1.2, 0.75], [3.4, 6.6, 1.6, 1.3, 0.8], [-4.2, 7.4, 1.8, 1.4, 0.9]];
export const bump = (x, z, cx, cz, rx, rz, h) => { const q = Math.hypot((x - cx) / rx, (z - cz) / (z < cz ? rz * 1.35 : rz)) * (1 + 0.16 * noise(x * 0.8 + 3, 6, z * 0.8)); return q > 2.4 ? 0 : h * Math.exp(-0.6 * q * q * q - 0.45 * q * q); };
// Banks of snow and rock that climb from the ramp until they meet the fingers
const gully = (x, z, n) => { const e = Math.max(0, n.d - 1.9 + 0.9 * noise(x * 0.23, 7, z * 0.23) + 0.35 * noise(x * 0.7, 2, z * 0.7)); return rise(n.s) + 0.68 * Math.pow(e, 1.7) + 0.12 * Math.min(1, e) * noise(x * 1.3, 4, z * 1.3); };
export const land = (x, z) => {
  let h = surface(x, z);
  if (z < -12 && z > -70 && Math.abs(x) < 13) {
    const n = nearest(x, z), g = gully(x, z, n), top = h > ground(x, z) + 2.5 ? h : 60, core = rise(n.s) - 0.5 * Math.pow(Math.max(0, n.d - 1.9), 1.5); // the ramp itself never dips, even where the fingers join
    h = lerp(h, smax(smin(g, top, 2.5), core, 1.2), smooth(-12, -18, z) * smooth(-70, -62, z) * smooth(13, 10, Math.abs(x)));
  }
  h += 0.12 + 0.05 * fbm(x * 0.55, 5, z * 0.32, 3);
  if (x * x + z * z < 200) { for (const d of DRIFTS) h += bump(x, z, ...d); h -= 0.12 * Math.exp(-(x * x + z * z) / 0.6); }
  return h;
};
// How far the drawn ground is sunk below the walking surface (h), so the hand's own mesh is what you see from outside
export const tuck = (x, z, h) => {
  if (z < -66) return 0; const e = Math.min(Math.hypot(x, z) - 13.5, nearest(x, z).d - 5); if (e <= 0) return 0;
  const a = 1.4 * smooth(0, 1.6, e); return smooth(-66, -60, z) * (a + smooth(1.6, 6.5, e) * Math.max(0, h - a - ground(x, z) - 0.1));
};

// ---------- Lofi ----------
// About 2.2 metres tall, facing -z, arms a little out so the skin bends cleanly. After the official art: big head, ruff, blue ears, two small horns.
// Each bone runs from its joint to its tip in the pose he is modelled in. R is his right, which is +x.
export const BONES = [
  ['hips', [0, 0.92, 0], [0, 1.08, 0], 0.27], ['chest', [0, 1.12, 0], [0, 1.42, 0], 0.27], ['head', [0, 1.56, 0], [0, 1.94, 0], 0.26],
  ['armR', [0.31, 1.43, 0], [0.48, 1.14, 0.02], 0.125], ['foreR', [0.48, 1.14, 0.02], [0.595, 0.86, -0.03], 0.1],
  ['armL', [-0.31, 1.43, 0], [-0.48, 1.14, 0.02], 0.125], ['foreL', [-0.48, 1.14, 0.02], [-0.595, 0.86, -0.03], 0.1],
  ['thighR', [0.165, 0.86, 0], [0.185, 0.49, -0.02], 0.16], ['shinR', [0.185, 0.49, -0.02], [0.19, 0.12, 0.02], 0.13], ['footR', [0.19, 0.12, 0.02], [0.19, 0.05, -0.17], 0.08],
  ['thighL', [-0.165, 0.86, 0], [-0.185, 0.49, -0.02], 0.16], ['shinL', [-0.185, 0.49, -0.02], [-0.19, 0.12, 0.02], 0.13], ['footL', [-0.19, 0.12, 0.02], [-0.19, 0.05, -0.17], 0.08],
];
// Returns [distance, material]: 0 fur, 1 blue skin, 2 grey muzzle, 3 eye white, 4 pupil, 5 horn
export const lofi = (x, y, z) => {
  const m = Math.abs(x), Y = y - 0.26;                                                   // Y: head measures
  let fur = ell(x, y, z, 0, 1.16, 0.01, 0.29, 0.45, 0.23);
  fur = smin(fur, ell(x, y, z, 0, 1.43, 0.01, 0.345, 0.16, 0.21), 0.12);
  fur = smin(fur, cap(m, y, z, [0.165, 0.86, 0], [0.185, 0.49, -0.02], 0.165, 0.14), 0.07);
  fur = smin(fur, cap(m, y, z, [0.185, 0.49, -0.02], [0.19, 0.17, 0.015], 0.14, 0.125), 0.05);
  fur = smin(fur, cap(m, y, z, [0.31, 1.43, 0], [0.48, 1.14, 0.02], 0.13, 0.115), 0.07);
  fur = smin(fur, cap(m, y, z, [0.48, 1.14, 0.02], [0.58, 0.9, -0.025], 0.115, 0.1), 0.05);
  fur = smin(fur, ell(x, Y, z, 0, 1.32, 0.0, 0.335, 0.15, 0.28), 0.1);                    // ruff
  let head = ell(x, Y, z, 0, 1.6, 0.01, 0.28, 0.29, 0.255);
  head = smin(head, ell(m, Y, z, 0.12, 1.7, 0.02, 0.17, 0.17, 0.2), 0.1);
  fur = smin(fur, head, 0.06);
  let blue = ell(m, y, z, 0.19, 0.06, -0.07, 0.105, 0.075, 0.18);                         // feet and toes
  for (let i = 0; i < 4; i++) blue = smin(blue, ell(m, y, z, 0.11 + i * 0.053, 0.048, -0.235 + i * i * 0.009, 0.033, 0.038, 0.053), 0.02);
  blue = smin(blue, ell(m, y, z, 0.62, 0.795, -0.04, 0.065, 0.09, 0.073), 0.03);           // hands
  for (let i = 0; i < 3; i++) blue = smin(blue, cap(m, y, z, [0.635, 0.755, -0.078 + i * 0.044], [0.672, 0.645, -0.098 + i * 0.052], 0.028, 0.023), 0.02);
  blue = smin(blue, cap(m, y, z, [0.595, 0.785, -0.104], [0.58, 0.7, -0.15], 0.027, 0.023), 0.02);
  let face = ell(x, Y, z, 0, 1.63, -0.13, 0.22, 0.17, 0.165);
  face = smin(face, ell(m, Y, z, 0.097, 1.655, -0.24, 0.092, 0.077, 0.065), 0.02);        // eyelids
  face = smin(face, cap(m, Y, z, [0.02, 1.737, -0.275], [0.155, 1.737, -0.23], 0.027, 0.025), 0.02);
  face = smin(face, ell(x, Y, z, 0, 1.575, -0.32, 0.052, 0.036, 0.036), 0.02);            // nose
  blue = smin(blue, face, 0.02);
  blue = smin(blue, cap(m, Y, z, [0, 1.49, -0.322], [0.15, 1.475, -0.255], 0.035, 0.027), 0.015); // lips
  blue = smin(blue, ell(m, Y, z, 0.322, 1.61, 0.01, 0.072, 0.097, 0.036), 0.02);          // ears
  const grey = ell(x, Y, z, 0, 1.46, -0.138, 0.21, 0.128, 0.168);
  const eye = ell(m, Y, z, 0.094, 1.637, -0.278, 0.07, 0.046, 0.046), pup = ell(m, Y, z, 0.088, 1.633, -0.309, 0.035, 0.035, 0.022);
  const horn = cap(m, Y, z, [0.125, 1.83, -0.02], [0.17, 2.03, -0.01], 0.044, 0.013);
  let d = fur, k = 0;
  if (blue < d) { d = blue; k = 1; } if (grey < d) { d = grey; k = 2; } if (eye < d) { d = eye; k = 3; } if (pup < d) { d = pup; k = 4; } if (horn < d) { d = horn; k = 5; }
  return [d, k];
};
