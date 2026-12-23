// Turns the distance functions into small files the page can load. Usage: node tools/bake.mjs hand|giant|land|lofi|crowd
import fs from 'node:fs';
import zlib from 'node:zlib';
import { world, land, lofi, BONES, clamp } from '../src/shape.js';

const out = new URL('../public/m/', import.meta.url);
fs.mkdirSync(out, { recursive: true });

// File layout: a line of JSON naming each array, padded to 4 bytes, then the arrays themselves
const save = (name, arrays, extra = {}) => {
  let at = 0; const parts = [], list = {};
  for (const [k, [a, size, norm]] of Object.entries(arrays)) { list[k] = { type: a.constructor.name, at, n: a.length, size, norm: !!norm }; const pad = -a.byteLength & 3; parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.alloc(pad)); at += a.byteLength + pad; }
  let head = JSON.stringify({ ...extra, list }); head += ' '.repeat(-(head.length + 4) & 3);
  const n = Buffer.alloc(4); n.writeUInt32LE(head.length);
  fs.writeFileSync(new URL(name + '.bin', out), zlib.gzipSync(Buffer.concat([n, Buffer.from(head), ...parts]), { level: 9 })); // hosts don't compress .bin files, so we do
  console.log(name, (at / 1024).toFixed(0) + ' KB', Object.entries(list).map(([k, v]) => `${k} ${v.n}`).join(', '));
};
// Positions as 16-bit steps inside a cube, normals as bytes
const pack = ({ pos, nor, idx }) => {
  const lo = [Infinity, Infinity, Infinity]; let hi = -Infinity;
  for (let i = 0; i < pos.length; i++) lo[i % 3] = Math.min(lo[i % 3], pos[i]);
  for (let i = 0; i < pos.length; i++) hi = Math.max(hi, pos[i] - lo[i % 3]);
  const n = pos.length / 3, p = new Uint16Array(n * 4), m = new Int8Array(n * 4);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { p[i * 4 + k] = Math.round((pos[i * 3 + k] - lo[k]) / hi * 65535); m[i * 4 + k] = Math.round(nor[i * 3 + k] * 127); }
  return [{ position: [p, 4, true], normal: [m, 4, true], index: [n > 65535 ? new Uint32Array(idx) : new Uint16Array(idx), 1] }, { lo, scale: hi }];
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
    const a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1;
    nor.push(a / l, b / l, c / l);
  }
  return { pos, nor, idx };
};

const what = process.argv[2], t0 = Date.now();
if (what === 'hand') save('hand', ...pack(mesh(world, [-66, -14, -74], [66, 34, 60], 0.85)));
if (what === 'giant') save('giant', ...pack(mesh(world, [-215, -14, 54], [125, 266, 330], 2.3)));
if (what === 'land') {
  const x0 = -64, z0 = -204, s = 0.5, nx = 257, nz = 533, h = new Int16Array(nx * nz);
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) h[i + nx * k] = Math.round(land(x0 + i * s, z0 + k * s) * 200);
  save('land', { h: [h, 1] }, { x0, z0, s, nx, nz });
}
if (what === 'lofi' || what === 'crowd') {
  const m = mesh((x, y, z) => lofi(x, y, z)[0], [-0.78, -0.08, -0.5], [0.78, 2.4, 0.42], what === 'lofi' ? 0.03 : 0.085), n = m.pos.length / 3;
  const kind = new Uint8Array(n), bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4), at = Object.fromEntries(BONES.map(([k], i) => [k, i]));
  for (let v = 0; v < n; v++) {
    const [x, y, z] = m.pos.slice(v * 3, v * 3 + 3), k = kind[v] = lofi(x, y, z)[1], R = x > 0 ? 'R' : 'L';
    // Skin that must not stretch follows one bone
    const solid = y > 1.72 || (k && y > 1.5) ? at.head : k && y < 0.25 ? at['foot' + R] : k ? at['fore' + R] : -1;
    if (solid >= 0) { bone[v * 4] = solid; weight[v * 4] = 255; continue; }
    const w = BONES.map(([name, a, b, r], i) => {
      if (/[LR]$/.test(name) && !name.endsWith(R)) return [i, 0];
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1);
      return [i, Math.exp(-(Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - r) * 20)];
    }).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = w.reduce((s, q) => s + q[1], 0);
    let left = 255; w.forEach(([i, q], j) => { bone[v * 4 + j] = i; weight[v * 4 + j] = Math.round(q / sum * 255); left -= weight[v * 4 + j]; }); weight[v * 4] += left;
  }
  const [a, e] = pack(m); save(what, { ...a, kind: [kind, 1], skinIndex: [bone, 4], skinWeight: [weight, 4, true] }, e);
}
console.log(what, ((Date.now() - t0) / 1000).toFixed(1) + 's');
