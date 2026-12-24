// Shapes for the valley-in-his-hands version. Shared by the bake script and the page.
import { clamp, lerp, smooth, smin, smax, noise, fbm, ell, cap, BONES } from '../shape.js';
export { clamp, lerp, smooth, smin, smax, noise, fbm, ell, cap, BONES };

// ---------- Lofi's head ----------
// After the official art: a white hood with tufts, a blue mask round big eyes, a grey muzzle, round blue ears, two small horns.
// Measured from the middle of the head, facing -z. Eyes, eyelids and lips are separate, so he can look, blink and gape.
export const HEAD = [0, 1.86, 0];
export const EYE = { x: 0.0915, y: 0.056, z: -0.196, r: 0.086 };
// Tufts: where each one grows, which way it points, how long. Two bends each, so they look like hair and not like thorns.
const TUFTS = [];
{ const add = (x, y, z, a, b, c, l, r = 0.042) => { const L = Math.hypot(a, b, c), d = [a / L, b / L, c / L], m = [x + d[0] * l * 0.55, y + d[1] * l * 0.55, z + d[2] * l * 0.55], t = [m[0] + d[0] * l * 0.45 + a * 0.012, m[1] + d[1] * l * 0.4 - 0.004, m[2] + d[2] * l * 0.45 - 0.022]; TUFTS.push([[x, y, z], m, r, r * 0.5], [m, t, r * 0.5, 0.004]); };
  const N = 21; for (let i = 0; i < N; i++) { const u = i / (N - 1) * 2 - 1, row = i % 3, j = Math.sin(i * 12.9) * 0.5 + Math.sin(i * 4.7) * 0.5, x = u * 0.2, z = [-0.115, -0.03, 0.06][row] + j * 0.02; add(x, 0.255 - 0.115 * u * u - Math.abs(z + 0.03) * 0.12, z, u * 0.75 + j * 0.25, 1, [-0.55, -0.15, 0.4][row] + j * 0.2, 0.1 + 0.045 * (1 - Math.abs(u)) + j * 0.022, 0.044); }
  for (const s of [-1, 1]) { add(s * 0.225, 0.13, -0.08, s * 0.8, 0.55, -0.3, 0.075); add(s * 0.25, -0.1, -0.08, s * 0.9, -0.55, -0.25, 0.085); add(s * 0.225, -0.18, -0.1, s * 0.65, -0.95, -0.3, 0.1); add(s * 0.15, -0.245, -0.145, s * 0.35, -1, -0.35, 0.1); add(s * 0.055, -0.27, -0.165, s * 0.12, -1, -0.4, 0.09); }
}
// How long the fur is, 0 to 1: shorter on the tufts, so they stay pointed, and round the face
export const fluff = (x, y, z) => { let k = 1; for (const [a, b, r0, r1] of TUFTS) k = Math.min(k, 0.34 + 0.66 * smooth(-0.01, 0.06, cap(x, y, z, a, b, r0, r1))); return k * (0.5 + 0.5 * smooth(-0.2, -0.05, z)); };
// Returns [distance, material]: 0 fur, 1 blue skin, 2 grey skin, 5 horn
export const head = (x, y, z) => {
  const m = Math.abs(x);
  let fur = ell(x, y, z, 0, 0.012, 0.035, 0.272, 0.262, 0.245);
  fur = smin(fur, ell(m, y, z, 0.12, -0.12, 0.0, 0.16, 0.16, 0.19), 0.1);                    // jowls
  { // a thick roll of fur all round the face
    const qx = x / 0.222, qy = (y + 0.03) / 0.232, k = Math.hypot(qx, qy) || 1, rx = qx / k * 0.222, ry = qy / k * 0.232 - 0.03;
    fur = smin(fur, Math.hypot(x - rx, y - ry, (z + 0.15 - 0.05 * Math.abs(ry + 0.03)) * 0.8) - 0.043, 0.05);
  }
  for (const [a, b, r0, r1] of TUFTS) if (Math.abs(x - a[0]) < 0.2 && Math.abs(y - a[1]) < 0.2) fur = smin(fur, cap(x, y, z, a, b, r0, r1), 0.018);

  let grey = ell(x, y, z, 0, -0.02, -0.1, 0.205, 0.205, 0.16);
  grey = smin(grey, ell(x, y, z, 0, -0.118, -0.14, 0.196, 0.112, 0.163), 0.04);              // muzzle and chin
  let blue = ell(m, y, z, 0.098, 0.062, -0.165, 0.117, 0.104, 0.1);                          // the mask, one oval per eye
  blue = smin(blue, cap(x, y, z, [0, 0.135, -0.2], [0, 0.03, -0.245], 0.036, 0.022), 0.035);            // the bridge of his nose
  blue = smin(blue, cap(m, y, z, [0.026, 0.156, -0.222], [0.172, 0.116, -0.178], 0.026, 0.021), 0.03); // brow, a little raised in the middle: kind, not cross
  const mask = blue; for (const [h, w] of [[0.118, 0.0055], [0.149, 0.006]]) blue = smax(blue, -(Math.abs(y - h + 0.1 * (m - 0.06) - 0.02 * (1 - ((m - 0.098) / 0.105) ** 2)) - w * smooth(0.012, 0.05, m) * smooth(0.2, 0.15, m) + (z > -0.17 ? 1 : 0)), 0.008); // two folds above each eye
  blue = smin(blue, cap(m, y, z, [0.05, -0.036, -0.238], [0.15, -0.012, -0.2], 0.017, 0.012), 0.02); // the bag under it
  blue = smax(blue, -(Math.hypot(m - EYE.x, y - EYE.y, z - EYE.z) - EYE.r * 1.085), 0.008);  // the socket
  let nose = cap(x, y, z, [0, 0.03, -0.262], [0, -0.022, -0.292], 0.018, 0.03); nose = smin(nose, ell(m, y, z, 0.022, -0.034, -0.294, 0.031, 0.025, 0.03), 0.018);
  nose = smax(nose, -(Math.hypot(m - 0.019, y + 0.037, (z + 0.326) * 0.8) - 0.0095), 0.006); blue = smin(blue, nose, 0.012);
  const c = Math.cos(0.5), s = Math.sin(0.5), ex = (m - 0.318) * c + (z - 0.02) * s, ez = -(m - 0.318) * s + (z - 0.02) * c; // ears, turned a little forward
  let ear = ell(ex, y, ez, 0, 0.012, 0, 0.098, 0.092, 0.026); ear = smax(ear, -ell(ex, y, ez, 0.016, 0.012, -0.03, 0.062, 0.062, 0.032), 0.014); blue = smin(blue, ear, 0.012);
  const horn = smin(cap(m, y, z, [0.128, 0.225, -0.105], [0.158, 0.31, -0.118], 0.034, 0.022), cap(m, y, z, [0.158, 0.31, -0.118], [0.148, 0.365, -0.135], 0.022, 0.006), 0.012);
  let d = fur, k = 0; if (grey < d) { d = grey; k = 2; } if (blue < d) { d = blue; k = 1; } else if (mask < d + 0.006 && y > -0.03) k = 1; if (horn < d) { d = horn; k = 5; }
  return [d, k];
};

// ---------- the rest of him ----------
// The same body as before, without the head and hands
export const trunk = (x, y, z) => {
  const m = Math.abs(x);
  let fur = ell(x, y, z, 0, 1.16, 0.01, 0.29, 0.45, 0.23);
  fur = smin(fur, ell(x, y, z, 0, 1.43, 0.01, 0.345, 0.16, 0.21), 0.12);
  fur = smin(fur, cap(m, y, z, [0.165, 0.86, 0], [0.185, 0.49, -0.02], 0.165, 0.14), 0.07);
  fur = smin(fur, cap(m, y, z, [0.185, 0.49, -0.02], [0.19, 0.17, 0.015], 0.14, 0.125), 0.05);
  fur = smin(fur, cap(m, y, z, [0.31, 1.43, 0], [0.48, 1.14, 0.02], 0.13, 0.115), 0.07);
  fur = smin(fur, cap(m, y, z, [0.48, 1.14, 0.02], [0.585, 0.885, -0.027], 0.115, 0.088), 0.05);
  fur = smin(fur, ell(x, y, z, 0, 1.585, 0.01, 0.315, 0.12, 0.255), 0.1);                    // ruff
  let blue = ell(m, y, z, 0.19, 0.06, -0.07, 0.105, 0.075, 0.18);                            // feet and toes
  for (let i = 0; i < 4; i++) blue = smin(blue, ell(m, y, z, 0.11 + i * 0.053, 0.048, -0.235 + i * i * 0.009, 0.033, 0.038, 0.053), 0.02);
  return blue < fur ? [blue, 1] : [fur, 0];
};

// ---------- a hand ----------
// Open and flat, palm towards +y, fingers along -z, thumb towards +x (his left hand seen from above; the other is its mirror image).
// Three fingers and a thumb, like the art. Each bone runs from its joint to its tip.
const F = (x, z, a, l0, l1, r) => { const s = Math.sin(a), c = -Math.cos(a); return [[x, 0, z], [x + s * l0, 0, z + c * l0], [x + s * (l0 + l1), 0, z + c * (l0 + l1)], r]; };
const FING = [F(0.042, -0.062, 0.13, 0.056, 0.056, 0.0255), F(0.0, -0.07, 0, 0.062, 0.06, 0.027), F(-0.043, -0.06, -0.14, 0.054, 0.052, 0.0245)], THUMB = [[0.048, 0.004, 0.012], [0.086, 0.01, -0.026], [0.104, 0.012, -0.072], 0.027];
export const MITT = [['palm', [0, 0, 0.09], [0, 0, -0.03], 0.06], ...[...FING, THUMB].flatMap(([a, b, c, r], i) => [[`f${i}a`, a, b, r], [`f${i}b`, b, c, r]])];
export const mitt = (x, y, z) => {
  let d = ell(x, y, z, 0, -0.002, -0.012, 0.074, 0.031, 0.072); d = smin(d, cap(x, y, z, [0, -0.002, 0.03], [0, -0.004, 0.12], 0.045, 0.05), 0.03);
  d = smin(d, ell(x, y, z, 0.04, 0.012, 0.012, 0.033, 0.026, 0.045), 0.02); d = smin(d, ell(x, y, z, -0.044, 0.01, 0.0, 0.026, 0.02, 0.045), 0.02); // the pads
  for (const [a, b, c, r] of [...FING, THUMB]) { let f = cap(x, y, z, a, b, r * 1.02, r * 0.94); f = smin(f, cap(x, y, z, b, c, r * 0.94, r * 0.9), 0.008); f = smax(f, -(Math.hypot(x - b[0], (y - r * 1.28) * 1, z - b[2]) - r * 0.42), 0.012); d = smin(d, f, 0.014); }
  return smax(d, -ell(x, y, z, 0, 0.062, -0.012, 0.05, 0.044, 0.05), 0.02);                  // the hollow of the palm
};

// ---------- a yeti somebody built out of snow ----------
// Two big balls and a head, the arms brought round in front, both hands cupped and empty. Faces -z, like Lofi.
export const NECK = 1.42, SHOULDER = 1.25, BOWL = [0, 1.135, -0.49];
export const snowBody = (x, y, z) => smin(smin(ell(x, y, z, 0, 0.42, 0.03, 0.50, 0.47, 0.46), ell(x, y, z, 0, 1.07, 0.02, 0.365, 0.365, 0.32), 0.09), ell(x, y, z, 0, 0.0, 0.02, 0.62, 0.10, 0.60), 0.2);
export const snowman = (x, y, z) => {
  const m = Math.abs(x); let arm = smin(cap(m, y, z, [0.27, SHOULDER, 0], [0.42, 1.04, -0.16], 0.125, 0.112), cap(m, y, z, [0.42, 1.04, -0.16], [0.13, 1.03, -0.44], 0.11, 0.09), 0.05);
  arm = smin(arm, ell(x, y, z, 0, 1.02, -0.485, 0.205, 0.095, 0.145), 0.05); arm = smax(arm, -ell(x, y, z, 0, 1.135, -0.49, 0.14, 0.11, 0.088), 0.035);
  let h = ell(x, y, z, 0, 1.69, 0, 0.305, 0.29, 0.28); h = smin(h, ell(x, y, z, 0, 1.6, -0.2, 0.175, 0.105, 0.115), 0.05); h = smin(h, cap(m, y, z, [0.03, 1.812, -0.25], [0.17, 1.785, -0.215], 0.04, 0.03), 0.04); // muzzle and brow
  const c = Math.cos(0.45), s = Math.sin(0.45), ex = (m - 0.35) * c + (z - 0.01) * s, ez = -(m - 0.35) * s + (z - 0.01) * c; let ear = ell(ex, y, ez, 0, 1.735, 0, 0.135, 0.125, 0.058); ear = smax(ear, -ell(ex, y, ez, 0.02, 1.735, -0.06, 0.082, 0.078, 0.045), 0.02); h = smin(h, ear, 0.025);
  return smin(smin(snowBody(x, y, z), arm, 0.045), h, 0.05) + 0.030 * noise(x * 3.1 + 2, y * 3.1, z * 3.1) + 0.013 * noise(x * 8.5, y * 8.5 + 4, z * 8.5);
};
