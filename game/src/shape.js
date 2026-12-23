// The shape of the world as distance functions, shared by the bake script and the page.
// Axes: the fire is at x=0, z=0 in the giant's palm. The hut is at -z. The wind blows from +z to -z.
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

export const LEDGE = { y: 80, z: -150 };
// The lip of the ledge: an outcrop on the -x side, cut back on the other
// (only the hut shot uses the outcrop; seen from below it would cut a dark slot in the hillside)
export const options = { outcrop: 1 };
export const lip = x => lerp(LEDGE.z, LEDGE.z - 7.5 * options.outcrop, smooth(-1.6, 1.6, x)) + 0.5 * noise(x * 0.5, 4, 0);

// Ground height away from the giant
export const ground = (x, z) => {
  const side = smooth(150, 520, Math.abs(x + 30));
  let h = -9 + 5 * fbm(x * 0.012, 1, z * 0.012, 3);
  h += side * (30 + 230 * ridged(x * 0.0042, z * 0.0042));
  h += smooth(330, 640, z) * (40 + 190 * ridged(x * 0.004 + 9, z * 0.004));
  // the slope up to the hut's ledge, steepest just below the lip
  const zl = lerp(LEDGE.z, lip(x), smooth(-118, -147, z)), t = clamp((-68 - z) / (-68 - zl), 0, 1);
  const climb = LEDGE.y + 9;
  const rough = smooth(6, 60, Math.abs(x)) * (1 - 0.0 * t);
  h += climb * Math.pow(t, 1.5) * (1 - 0.45 * smooth(18, 130, Math.abs(x - 4)));
  if (z < -60) h += rough * 16 * (ridged(x * 0.017, z * 0.017) - 0.35) * t;
  if (z < zl + 5) {
    const flat = smooth(zl + 5, zl, z) * (1 - smooth(16, 40, Math.abs(x - 3)));
    h = lerp(h, LEDGE.y + 0.5 * fbm(x * 0.12, 2, z * 0.12, 3), flat);
    if (z < -172) h += -26 * smooth(-172, -262, z) + 120 * smooth(-260, -560, z) * ridged(x * 0.005 + 4, z * 0.005);
  }
  return h;
};

// The open hand, palm up, fingers reaching towards the hut
const FINGERS = [[-18, -15, 5.6, 0.92], [-6.4, -5, 6.3, 1.06], [6.2, 5, 6.1, 1.02], [17.6, 16, 5.0, 0.84]].map(([x, deg, r, l]) => {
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
  h = smin(h, ell(X, y, z, 0, 206, 178, 33, 17, 17), 9);                                // muzzle
  h = smin(h, ell(m, y, z, 17.5, 229, 176, 15.5, 13.5, 13), 3);                             // closed eyes
  h = smin(h, cap(m, y, z, [10, 247, 177], [30, 243, 184], 4, 4), 9);                     // brow
  h = smin(h, ell(X, y, z, 0, 219, 170, 9, 6, 6), 4);                                   // nose
  h = smin(h, cap(m, y, z, [0, 205, 161], [28, 208.5, 169], 4.2, 3), 2);                  // lips, turned up a little
  h = smax(h, -cap(m, y, z, [0, 200, 158], [29, 204.5, 167], 1.9, 1.5), 1.5);
  h = smax(h, -cap(m, y, z, [5, 226, 166], [17, 221.5, 163.5], 2.1, 2.3), 1.5);          // eyelid line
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
export const surface = (x, z, from = 26) => { let y = from; for (let i = 0; i < 60; i++) { const d = world(x, y, z); if (d < 0.004) break; y -= Math.max(0.004, d * 0.8); } return y; };

// Lofi, about two metres tall, facing -z. Returns [distance, material]: 0 fur, 1 blue skin, 2 grey muzzle, 3 eye white, 4 pupil
export const lofi = (x, y, z, pose = {}) => {
  const { turn = 0, lean = 0, step = 0, lift = 0 } = pose;
  const zz = z + lean * smooth(0.6, 1.9, y);
  const L = 1, s = x < 0 ? -1 : 1, m = Math.abs(x), st = step * s;
  let fur = cap(x, y, zz, [0, 0.86, 0.02], [0, 1.36, 0], 0.215, 0.235);
  fur = smin(fur, ell(x, y, zz, 0, 1.42, 0.02, 0.33, 0.15, 0.2), 0.12);
  fur = smin(fur, cap(m, y, zz, [0.14, 0.88, 0.01], [0.19, 0.48, -0.03 + st * 0.5], 0.15, 0.125), 0.08);
  fur = smin(fur, cap(m, y, zz, [0.19, 0.48, -0.03 + st * 0.5], [0.19, 0.13, 0.02 + st], 0.125, 0.1), 0.05);
  fur = smin(fur, cap(m, y, zz, [0.3, 1.42, 0], [0.43, 1.08, 0.04 - st * 0.3], 0.115, 0.105), 0.07);
  fur = smin(fur, cap(m, y, zz, [0.43, 1.08, 0.04 - st * 0.3], [0.43, 0.77 + lift, -0.06 - st * 0.6], 0.105, 0.085), 0.05);
  // head turns on its own
  const c = Math.cos(turn), n = Math.sin(turn), hx = x * c - zz * n, hz = x * n + zz * c, hm = Math.abs(hx);
  let head = ell(hx, y, hz, 0, 1.74, 0, 0.235, 0.255, 0.23);
  head = smin(head, ell(hx, y, hz, 0, 1.56, 0.0, 0.25, 0.12, 0.22), 0.08);
  fur = smin(fur, head, 0.07);
  let blue = ell(m, y, zz, 0.2, 0.05, -0.09 + st, 0.1, 0.075, 0.2);
  blue = smin(blue, ell(m, y, zz, 0.43, 0.64 + lift, -0.09 - st * 0.6, 0.075, 0.12, 0.08), 0.03);
  blue = Math.min(blue, cap(m, y, zz, [0.4, 0.58 + lift, -0.1 - st * 0.6], [0.41, 0.46 + lift, -0.13 - st * 0.6], 0.032, 0.026), cap(m, y, zz, [0.455, 0.58 + lift, -0.09 - st * 0.6], [0.465, 0.47 + lift, -0.12 - st * 0.6], 0.032, 0.026));
  blue = smin(blue, ell(hx, y, hz, 0, 1.75, -0.13, 0.185, 0.18, 0.135), 0.02);
  blue = smin(blue, ell(hm, y, hz, 0.25, 1.74, 0.0, 0.055, 0.085, 0.04), 0.02);
  blue = smin(blue, cap(hm, y, hz, [0.02, 1.845, -0.235], [0.12, 1.84, -0.2], 0.03, 0.025), 0.03);
  blue = smin(blue, cap(hm, y, hz, [0, 1.655, -0.315], [0.115, 1.64, -0.265], 0.024, 0.018), 0.015);
  const grey = ell(hx, y, hz, 0, 1.625, -0.19, 0.145, 0.085, 0.115);
  const eye = ell(hm, y, hz, 0.075, 1.775, -0.235, 0.062, 0.05, 0.045), pup = ell(hm, y, hz, 0.07, 1.772, -0.268, 0.03, 0.034, 0.022);
  let d = fur, k = 0;
  if (blue < d) { d = blue; k = 1; } if (grey < d) { d = grey; k = 2; } if (eye < d) { d = eye; k = 3; } if (pup < d) { d = pup; k = 4; }
  return [L * d, k];
};
