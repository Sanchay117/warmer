// Turns the distance functions into meshes. Usage: node tools/bake.mjs hand|giant|wake|ledge|lofi1|lofi2
import fs from 'node:fs';
import { lip, world, surface, ground, lofi, fbm, noise, smooth, LEDGE } from '../src/shape.js';

const out = new URL('../public/m/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
const save = (name, pos, nor, idx, extra) => {
  const head = new Uint32Array([pos.length / 3, idx.length, extra ? 1 : 0]);
  const parts = [head, new Float32Array(pos), new Float32Array(nor), new Uint32Array(idx)];
  if (extra) parts.push(new Float32Array(extra));
  fs.writeFileSync(new URL(name + '.bin', out), Buffer.concat(parts.map(p => Buffer.from(p.buffer))));
  console.log(name, pos.length / 3, 'verts', idx.length / 3, 'tris');
};

// Surface nets
const mesh = (f, lo, hi, s) => {
  const n = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), [nx, ny, nz] = n;
  const v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) v[at(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [];
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let inside = 0;
    for (let q = 0; q < 8; q++) { c[q] = v[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) inside++; }
    if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s);
  }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), a0 = v[o];
    for (let a = 0; a < 3; a++) {
      const a1 = v[o + step[a]]; if (a0 < 0 === a1 < 0) continue;
      const b = step[(a + 1) % 3], c = step[(a + 2) % 3], q = [id[o], id[o - b], id[o - b - c], id[o - c]];
      if (q.some(e => e < 0)) continue;
      if (a0 < 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]);
    }
  }
  const nor = [], e = s * 0.5;
  for (let i = 0; i < pos.length; i += 3) {
    const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]];
    let a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e); const l = Math.hypot(a, b, c) || 1;
    nor.push(a / l, b / l, c / l);
  }
  return { pos, nor, idx };
};

// A footprint pressed into the snow. (dx, dz) is the way the toes point. Returns a height change.
const print = (x, z, p) => {
  const u = (x - p.x) * -p.dz + (z - p.z) * p.dx, w = (x - p.x) * p.dx + (z - p.z) * p.dz;
  if (Math.abs(u) > 0.4 || Math.abs(w) > 0.55) return 0;
  const b = p.blur, pit = (cu, cw, ru, rw) => { const q = Math.hypot((u - cu) / (ru + b * 0.05), (w - cw) / (rw + b * 0.05)); return 1 - smooth(0.62 - b * 0.4, 1.12 + b * 0.25, q); };
  let d = Math.max(pit(0, -0.13, 0.085, 0.12), pit(0, 0.06, 0.12, 0.15));
  if (b < 0.6) for (let i = 0; i < 4; i++) d = Math.max(d, pit(-0.095 + i * 0.063, 0.245 - Math.abs(i - 1.2) * 0.018, 0.031, 0.05));
  const rim = Math.hypot(u / 0.2, (w - 0.02) / 0.34);
  return -0.1 * (1 - b * 0.45) * d + 0.022 * Math.exp(-Math.pow((rim - 1.05) / 0.2, 2));
};
const trail = (pts, stride, blur, off = 0.17) => {
  const r = []; let side = 1, carry = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const [a, b] = [pts[i], pts[i + 1]], L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    for (; carry < L; carry += stride) { r.push({ x: a[0] + dx * carry - dz * off * side, z: a[1] + dz * carry + dx * off * side, dx, dz, blur }); side = -side; }
    carry -= L;
  }
  return r;
};
const patch = (name, x0, z0, w, h, s, height) => {
  const nx = Math.round(w / s) + 1, nz = Math.round(h / s) + 1, H = new Float32Array(nx * nz), pos = [], nor = [], idx = [];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * s, z = z0 + k * s, edge = Math.min(i, nx - 1 - i, k, nz - 1 - k) * s;
    H[i + nx * k] = height(x, z) - 0.9 * (1 - smooth(0, 1.6, edge));
  }
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
    const g = (a, b) => H[Math.min(nx - 1, Math.max(0, a)) + nx * Math.min(nz - 1, Math.max(0, b))];
    let a = g(i - 1, k) - g(i + 1, k), c = g(i, k - 1) - g(i, k + 1); const b = 2 * s, l = Math.hypot(a, b, c);
    pos.push(x0 + i * s, H[i + nx * k], z0 + k * s); nor.push(a / l, b / l, c / l);
    if (i < nx - 1 && k < nz - 1) { const o = i + nx * k; idx.push(o, o + nx, o + 1, o + 1, o + nx, o + nx + 1); }
  }
  save(name, pos, nor, idx);
};
const bump = (x, z, cx, cz, rx, rz, h) => { const q = Math.hypot((x - cx) / rx, (z - cz) / (z < cz ? rz * 1.35 : rz)) * (1 + 0.16 * noise(x * 0.8 + 3, 6, z * 0.8)); return q > 2.4 ? 0 : h * Math.exp(-0.6 * q * q * q - 0.45 * q * q); };
// low-resolution cache of an expensive height, read back smoothly
const cached = (f, x0, z0, w, h, s) => {
  const nx = Math.ceil(w / s) + 2, nz = Math.ceil(h / s) + 2, H = new Float32Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) H[i + nx * k] = f(x0 + i * s, z0 + k * s);
  return (x, z) => { const a = (x - x0) / s, b = (z - z0) / s, i = Math.min(nx - 2, Math.max(0, Math.floor(a))), k = Math.min(nz - 2, Math.max(0, Math.floor(b))), u = smooth(0, 1, a - i) * 0.5 + (a - i) * 0.5, v = smooth(0, 1, b - k) * 0.5 + (b - k) * 0.5; const o = i + nx * k; return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + nx] * (1 - u) + H[o + nx + 1] * u) * v; };
};

const what = process.argv[2], t0 = Date.now();
if (what === 'hand') { const m = mesh(world, [-66, -14, -74], [66, 34, 60], 0.85); save('hand', m.pos, m.nor, m.idx); }
if (what === 'giant') { const m = mesh(world, [-215, -14, 54], [125, 262, 330], 2.3); save('giant', m.pos, m.nor, m.idx); }
if (what === 'wake') {
  const base = cached((x, z) => surface(x, z), -15, -18, 30, 28, 0.6);
  // Theirs: down from the hut, past the ice, round the fire, ending at the mound. Nothing leaves it.
  const theirs = trail([[0.9, -18], [1.5, -12], [1.2, -7], [1.35, -3.5], [1.55, -0.6], [1.0, 1.5], [0.35, 2.35]], 0.78, 0.42);
  const his = trail([[-2.35, -1.55], [-1.55, -1.75]], 0.6, 0, 0.13);
  patch('wake', -14.5, -17.5, 29, 26, 0.065, (x, z) => {
    let h = base(x, z) + 0.12 + 0.05 * fbm(x * 0.55, 5, z * 0.32, 3) + 0.008 * noise(x * 5, 2, z * 2.2);
    // the mound on the fire's windy side: a seated back, shoulders and a bowed head, under a drift
    h += bump(x, z, 0.1, 2.85, 1.2, 0.95, 0.98) + bump(x, z, 0.1, 2.6, 0.7, 0.6, 0.12) + bump(x, z, 0.2, 4.0, 1.7, 2.0, 0.3);
    // ordinary drifts, so it does not stand out
    for (const [a, b, r, q, k] of [[-5.2, 1.8, 1.5, 1.2, 0.8], [5.6, -4.5, 1.7, 1.3, 0.95], [-6.5, -7.5, 2.0, 1.4, 1.0], [7.8, 1.2, 1.8, 1.5, 0.8], [-3.6, -10.5, 1.2, 1.0, 0.65], [4.2, -10.8, 1.3, 1.1, 0.7]]) h += bump(x, z, a, b, r, q, k);
    h -= 0.14 * Math.exp(-(x * x + z * z) / 0.55);
    let p = 0; for (const f of theirs) p += print(x, z, f); for (const f of his) p += print(x, z, f);
    return h + p;
  });
}
if (what === 'ledge') {
  const down = trail([[4.0, -161.5], [0.6, -157.6], [-1.6, -154.6], [-2.3, -151.5], [-2.4, -146]], 0.78, 0.12);
  const up = trail([[-4.7, -145.5], [-4.6, -149], [-4.35, -152.9]], 0.7, 0, 0.16);
  patch('ledge', -15, -166, 21, 22, 0.05, (x, z) => {
    let h = ground(x, z) + 0.14 + 0.05 * fbm(x * 0.55, 8, z * 0.4, 3) + 0.008 * noise(x * 4, 2, z * 4);
    h += 0.14 * Math.exp(-Math.pow((z - lip(x) - 0.3) / 0.9, 2));
    let p = 0; for (const f of down) p += print(x, z, f); for (const f of up) p += print(x, z, f);
    return h + p;
  });
}
if (what === 'lofi1' || what === 'lofi2') {
  const pose = what === 'lofi1' ? { turn: -0.35, lean: 0.1, step: 0.09 } : { turn: 0.06, lean: 0.03, step: 0.02 };
  const f = (x, y, z) => lofi(x, y, z, pose)[0], m = mesh(f, [-0.66, -0.06, -0.5], [0.66, 2.1, 0.44], 0.02), kind = [];
  for (let i = 0; i < m.pos.length; i += 3) kind.push(lofi(m.pos[i], m.pos[i + 1], m.pos[i + 2], pose)[1]);
  save(what, m.pos, m.nor, m.idx, kind);
}
console.log(what, ((Date.now() - t0) / 1000).toFixed(1) + 's');
