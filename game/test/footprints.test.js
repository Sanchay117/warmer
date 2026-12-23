// The page and the contract have to agree on what a walk is. Run with: pnpm test
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WORDS, MOST, BYTES, pack, unpack, toText, fromText, tidy, ourWalk } from '../src/footprints.js';
import { PLACE, way } from '../src/shape.js';

const move = fs.readFileSync(new URL('../../contract/sources/valley.move', import.meta.url), 'utf8');
const number = name => +move.match(new RegExp(`const ${name}: u64 = ([\\d_]+)`))[1].replaceAll('_', '');
const wandering = JSON.parse(fs.readFileSync(new URL('./wandering.json', import.meta.url), 'utf8'));

// The same questions the contract asks, about the same bytes
const wrong = bytes => {
  const v = new DataView(bytes.buffer), at = i => [v.getUint16(i, true), v.getUint16(i + 2, true)], far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  if (bytes.length % number('PRINT') || bytes.length > number('PRINT') * number('MOST_PRINTS')) return 'not footprints';
  let last = [number('THIRD_FIRE_X'), number('THIRD_FIRE_Z')], reach = number('BY_THE_THIRD');
  for (let i = 0; i < bytes.length; i += 6) { if (far(last, at(i)) > reach) return `too far to step, at footprint ${i / 6}`; last = at(i); reach = number('LONGEST_STEP'); }
  return far(last, [number('FIRST_FIRE_X'), number('FIRST_FIRE_Z')]) > number('BY_THE_FIRST') ? 'not back yet' : null;
};

test('the contract knows the same words, fires and limits', () => {
  assert.deepEqual([...move.match(/const WORDS[\s\S]*?\];/)[0].matchAll(/b"(.*?)"/g)].map(m => m[1]), WORDS);
  assert.equal(number('MOST_PRINTS'), MOST);
  assert.equal(number('PRINT'), BYTES);
  assert.deepEqual([number('FIRST_FIRE_X'), number('FIRST_FIRE_Z')], PLACE.fire1.map(v => v * 100 + 32768));
  assert.deepEqual([number('THIRD_FIRE_X'), number('THIRD_FIRE_Z')], PLACE.fire3.map(v => v * 100 + 32768));
});

test('nothing is lost on the way to Sui and back', () => {
  const back = unpack(fromText(toText(pack(wandering))));
  assert.equal(back.length, wandering.length);
  wandering.forEach(([x, z, yaw, side, long], i) => {
    const b = back[i], turn = Math.abs(Math.atan2(Math.sin(yaw - b[2]), Math.cos(yaw - b[2])));
    assert.ok(Math.abs(x - b[0]) < 0.0051 && Math.abs(z - b[1]) < 0.0051 && turn < 0.0125 && side === b[3] && Math.abs(long - b[4]) < 0.051, `footprint ${i}`);
  });
});

test('our own walk is one the contract accepts', () => {
  const w = ourWalk();
  assert.equal(wrong(pack(w)), null);
  assert.ok(w.length > 150 && w.length < 250, `${w.length} footprints`);
});

test('someone who wandered for four minutes leaves a path that can be followed', () => {
  assert.match(wrong(pack(wandering)), /not footprints/); // 431 of them, more than the contract takes
  const w = tidy(wandering);
  assert.equal(wrong(pack(w)), null);
  assert.deepEqual([w[0], w.at(-1)], [wandering[0], wandering.at(-1)]);
});

test('an ordinary walk is left alone', () => assert.deepEqual(tidy(ourWalk()), ourWalk()));

test('even someone who walks every metre of the hillside can be followed', () => {
  // Up and down the whole trail six times, each time two and a half steps further to the side
  const steps = []; const lane = (o, list) => list.forEach((p, i) => { const q = list[Math.min(list.length - 1, i + 1)], a = list[Math.max(0, i - 1)], L = Math.hypot(q.x - a.x, q.z - a.z) || 1; steps.push([p.x - (q.z - a.z) / L * o, p.z + (q.x - a.x) / L * o, 0, i & 1, 1]); });
  const down = way.filter(p => p.s < 158 && p.s > 1).reverse();
  for (let k = 0; k < 6; k++) { lane(-5 + k * 2, down); if (k < 5) lane(5 - k * 2, [...down].reverse()); }
  assert.ok(steps.length > 3000, `${steps.length} footprints`);
  const t = performance.now(), w = tidy(steps), ms = performance.now() - t;
  assert.equal(wrong(pack(w)), null, `${w.length} left`);
  assert.ok(ms < 400, `${ms.toFixed(0)} ms`);
});
