// Turns the distance functions of the valley-in-his-hands version into small files. Usage: node tools/bake-hands.mjs head|trunk|mitt|snowman|horse ...
import fs from 'node:fs';
import zlib from 'node:zlib';
import { head, trunk, mitt, fluff, snowman, horse, MITT, BONES, clamp } from '../src/hands/shape.js';

const out = new URL('../public/m/', import.meta.url);
const save = (name, arrays, extra = {}) => {
  let at = 0; const parts = [], list = {};
  for (const [k, [a, size, norm]] of Object.entries(arrays)) { list[k] = { type: a.constructor.name, at, n: a.length, size, norm: !!norm }; const pad = -a.byteLength & 3; parts.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength), Buffer.alloc(pad)); at += a.byteLength + pad; }
  let head = JSON.stringify({ ...extra, list }); head += ' '.repeat(-(head.length + 4) & 3);
  const n = Buffer.alloc(4); n.writeUInt32LE(head.length); const z = zlib.gzipSync(Buffer.concat([n, Buffer.from(head), ...parts]), { level: 9 });
  fs.writeFileSync(new URL(name + '.bin', out), z); console.log(name, `${(z.length / 1024).toFixed(0)} KB to download`, Object.entries(list).map(([k, v]) => `${k} ${v.n / v.size}`).join(', '));
};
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
  const [nx, ny, nz] = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / s) + 1), v = new Float32Array(nx * ny * nz), at = (i, j, k) => i + nx * (j + ny * k);
  for (let k = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) v[at(i, j, k)] = f(lo[0] + i * s, lo[1] + j * s, lo[2] + k * s);
  const id = new Int32Array(nx * ny * nz).fill(-1), pos = [], idx = [], E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = []; let inside = 0; for (let q = 0; q < 8; q++) { c[q] = v[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; if (c[q] < 0) inside++; } if (!inside || inside === 8) continue;
    let x = 0, y = 0, z = 0, m = 0; for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); x += (a & 1) + ((b & 1) - (a & 1)) * t; y += (a >> 1 & 1) + ((b >> 1 & 1) - (a >> 1 & 1)) * t; z += (a >> 2) + ((b >> 2) - (a >> 2)) * t; m++; }
    id[at(i, j, k)] = pos.length / 3; pos.push(lo[0] + (i + x / m) * s, lo[1] + (j + y / m) * s, lo[2] + (k + z / m) * s);
  }
  // pull every point on to the true surface, or thin tufts come out in steps
  for (let n = 0; n < 3; n++) for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], e = s * 0.25, d = f(x, y, z), a = (f(x + e, y, z) - f(x - e, y, z)) / (2 * e), b = (f(x, y + e, z) - f(x, y - e, z)) / (2 * e), c = (f(x, y, z + e) - f(x, y, z - e)) / (2 * e), k = clamp(d / Math.max(0.2, a * a + b * b + c * c), -s * 0.4, s * 0.4); pos[i] -= a * k; pos[i + 1] -= b * k; pos[i + 2] -= c * k; }
  const step = [1, nx, nx * ny];
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = at(i, j, k), a0 = v[o]; for (let a = 0; a < 3; a++) { const a1 = v[o + step[a]]; if (a0 < 0 === a1 < 0) continue; const b = step[(a + 1) % 3], c = step[(a + 2) % 3], q = [id[o], id[o - b], id[o - b - c], id[o - c]]; if (q.some(e => e < 0)) continue; if (a0 < 0) idx.push(q[0], q[1], q[2], q[0], q[2], q[3]); else idx.push(q[0], q[2], q[1], q[0], q[3], q[2]); }
  }
  const nor = [], e = s * 0.7; for (let i = 0; i < pos.length; i += 3) { const [x, y, z] = [pos[i], pos[i + 1], pos[i + 2]], a = f(x + e, y, z) - f(x - e, y, z), b = f(x, y + e, z) - f(x, y - e, z), c = f(x, y, z + e) - f(x, y, z - e), l = Math.hypot(a, b, c) || 1; nor.push(a / l, b / l, c / l); }
  return { pos, nor, idx };
};
// How much each bone moves each point: nearest first, blended where they meet
const skin = (pos, bones, sharp, allowed = () => true, solid = () => -1) => {
  const n = pos.length / 3, bone = new Uint8Array(n * 4), weight = new Uint8Array(n * 4);
  for (let v = 0; v < n; v++) {
    const [x, y, z] = pos.slice(v * 3, v * 3 + 3), one = solid(x, y, z); if (one >= 0) { bone[v * 4] = one; weight[v * 4] = 255; continue; }
    const w = bones.map(([name, a, b, r], i) => { if (!allowed(name, x)) return [i, 0]; const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], t = clamp(((x - a[0]) * d[0] + (y - a[1]) * d[1] + (z - a[2]) * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2), 0, 1); return [i, Math.exp(-(Math.hypot(x - a[0] - d[0] * t, y - a[1] - d[1] * t, z - a[2] - d[2] * t) - r) * sharp)]; }).sort((p, q) => q[1] - p[1]).slice(0, 4), sum = w.reduce((s, q) => s + q[1], 0);
    let left = 255; w.forEach(([i, q], j) => { bone[v * 4 + j] = i; weight[v * 4 + j] = Math.round(q / sum * 255); left -= weight[v * 4 + j]; }); weight[v * 4] += left;
  }
  return { skinIndex: [bone, 4], skinWeight: [weight, 4, true] };
};
const longs = (pos, f) => { const k = new Uint8Array(pos.length / 3); for (let v = 0; v < k.length; v++) k[v] = Math.round(255 * f(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])); return [k, 1, true]; };
const kinds = (pos, f) => { const k = new Uint8Array(pos.length / 3); for (let v = 0; v < k.length; v++) k[v] = f(pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2])[1]; return [k, 1]; };

for (const what of process.argv.slice(2)) {
  const t0 = Date.now();
  if (what.startsWith('head')) { const m = mesh((x, y, z) => head(x, y, z)[0], [-0.46, -0.4, -0.38], [0.46, 0.42, 0.34], what === 'head' ? 0.0085 : 0.017), [a, e] = pack(m); save(what, { ...a, kind: kinds(m.pos, head), fluff: longs(m.pos, fluff) }, e); }
  if (what === 'trunk') {
    const m = mesh((x, y, z) => trunk(x, y, z)[0], [-0.78, -0.08, -0.5], [0.78, 1.8, 0.42], 0.03), [a, e] = pack(m), kind = kinds(m.pos, trunk), at = Object.fromEntries(BONES.map(([k], i) => [k, i]));
    save(what, { ...a, kind, fluff: longs(m.pos, () => 1), ...skin(m.pos, BONES, 20, (name, x) => name !== 'head' && (!/[LR]$/.test(name) || name.endsWith(x > 0 ? 'R' : 'L')), (x, y, z) => trunk(x, y, z)[1] && y < 0.25 ? at['foot' + (x > 0 ? 'R' : 'L')] : -1) }, e);
  }
  if (what === 'snowman') { const [a, e] = pack(mesh(snowman, [-0.86, -0.16, -0.82], [0.86, 2.12, 0.86], 0.068)); save(what, a, e); }
  if (what === 'horse') { const [a, e] = pack(mesh(horse, [-0.34, -0.06, -1.32], [0.34, 2.22, 1.16], 0.034)); save(what, a, e); }
  if (what === 'mitt') { const m = mesh(mitt, [-0.14, -0.07, -0.24], [0.16, 0.08, 0.19], 0.0048), [a, e] = pack(m); save(what, { ...a, ...skin(m.pos, MITT, 95) }, e); } // not much sharper than this, or his fingers fold like paper
  console.log(what, ((Date.now() - t0) / 1000).toFixed(1) + 's');
}
