// The way he walked, on its way to Sui and back
import test from 'node:test';
import assert from 'node:assert/strict';
import { STEPS, makePath, pack, unpack, soften, straighten } from '../src/hands/path.js';

// How far p is from a line of points
const off = (p, line) => Math.min(...line.slice(1).map((b, k) => { const a = line[k], dx = b[0] - a[0], dz = b[1] - a[1], l = dx * dx + dz * dz || 1, t = Math.min(1, Math.max(0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / l)); return Math.hypot(p[0] - a[0] - dx * t, p[1] - a[1] - dz * t); }));
const walk = (n, f) => { const p = makePath(); for (let k = 0; k < n; k++) p.add(...f(k)); return p; };

test('a straight walk is two corners, and comes back as the same walk', () => {
  const p = walk(600, k => [3, 86 - k * 0.1]); assert.ok(p.pts.length < 45); assert.deepEqual(unpack(p.packed), [[3, 86], [3, 27]]);
  const back = soften(unpack(p.packed)); assert.equal(back.length, 60); assert.ok(back.every(([x]) => x === 3));
});

test('a long, winding walk fits, starts and ends where it did, and stays close to where he went', () => {
  const p = walk(60000, k => { const a = k * 0.0016; return [Math.cos(a * 0.37) * (60 + 50 * Math.sin(a)), Math.sin(a * 0.61) * (60 + 50 * Math.cos(a * 0.7))]; }), kept = unpack(p.packed);
  assert.ok(kept.length <= STEPS && kept.length > 60, `${kept.length} corners`); const end = p.pts.at(-1); assert.deepEqual([kept[0], kept.at(-1)], [p.pts[0].map(Math.round), end.map(Math.round)]);
  const worst = Math.max(...p.pts.filter((_, k) => k % 7 === 0).map(q => off(q, soften(kept)))); assert.ok(worst < 12, `${worst.toFixed(1)} m off`);
});

test('a usual play stays within two metres', () => {
  const stops = [[3, 86], [8, 36], [-22, 2], [24, -8], [60, -36], [64, 46]], at = k => { const u = Math.min(k / 400, stops.length - 1.001), i = Math.floor(u), t = u - i; return [0, 1].map(j => stops[i][j] + (stops[i + 1][j] - stops[i][j]) * t + 3 * Math.sin(t * Math.PI) * (j ? 1 : -1)); }, p = walk(2000, at), kept = soften(unpack(p.packed));
  assert.ok(unpack(p.packed).length < 40); assert.ok(Math.max(...p.pts.map(q => off(q, kept))) < 2);
});

test('standing still, one step and no step at all', () => {
  assert.deepEqual(unpack(walk(500, () => [5, 5]).packed), [[5, 5]]); assert.equal(makePath().packed, ''); assert.deepEqual(unpack(''), []); assert.deepEqual(unpack(undefined), []); assert.deepEqual(unpack('%%'), []); assert.deepEqual(soften([]), []); assert.deepEqual(soften([[1, 2]]), [[1, 2]]);
});

test('the very edge of the valley still fits into a byte', () => { assert.deepEqual(unpack(pack([[128.4, 0], [-128.4, 0], [0, 127.9]])), [[127, 0], [-128, 0], [0, 127]]); });

test('soft corners do not swing out next to a short piece', () => {
  const back = soften([[0, 0], [100, 0], [101, 0], [101, 100]], 0.5); for (const [x, z] of back) assert.ok(x > -1 && x < 103 && z > -2 && z < 101, `${x}, ${z}`); assert.deepEqual(straighten([[0, 0], [1, 0], [2, 0]], 0.1), [[0, 0], [2, 0]]);
});
