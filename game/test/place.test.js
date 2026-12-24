// Wherever the last player stood, and whatever is lit, nothing big may be in front of him when the sky opens, or between him and the camera in the last picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSpot, lastPlace } from '../src/hands/place.js';
import { SPOT, ROAM } from '../src/hands/ground.js';

const names = ['light', 'ship', 'door', 'tree', 'yetis', 'carousel', 'water'], R = { light: 5.1, door: 1.15, tree: 1.5, carousel: 8, water: 5.7 };
// The things he can't walk through, roughly as the game has them: one ring for most, a row for the ship, a crowd for the snow yetis
const blocks = [...Object.entries(R).map(([k, r]) => ({ x: SPOT[k][0], z: SPOT[k][1], r })), ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] + t * 0.7, z: SPOT.ship[1] + t * 0.7, r: 4 })), ...Array.from({ length: 40 }, (_, i) => ({ x: SPOT.yetis[0] + Math.sin(i * 2.4) * Math.sqrt(i) * 1.4, z: SPOT.yetis[1] + Math.cos(i * 2.4) * Math.sqrt(i) * 1.4, r: 0.44 })), ...names.map(k => ({ x: SPOT[k][0] + 4, z: SPOT[k][1] + 7, r: 0.2 }))];
const way = p => Math.atan2(p.x, p.z + 354), off = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI, seed = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(11);
const anywhere = () => { const a = seed() * 2 * Math.PI, r = Math.sqrt(seed()) * ROAM; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };

test('the sky opens with nothing big in front of him', () => {
  for (let i = 0; i < 400; i++) {
    const from = anywhere(), gone = seed() < 0.5 ? ['ship'] : [], p = openSpot(from, { way, blocks, gone }), w = way(p); assert.ok(Math.hypot(p.x, p.z) < ROAM, 'he is still in the valley');
    for (const [k, wide] of [['tree', 13], ['light', 5], ['water', 7], ['ship', 15]]) if (!gone.includes(k)) { const dx = SPOT[k][0] - p.x, dz = SPOT[k][1] - p.z, d = Math.hypot(dx, dz); if (d < 45) assert.ok(off(Math.atan2(-dx, -dz) - w) > 26 || d < wide * 0.2, `${k} is ${d.toFixed(0)} m away, right in front of him, from ${from.x.toFixed(0)}, ${from.z.toFixed(0)}`); }
  }
});

test('in the last picture nothing stands between him and the camera', () => {
  for (let i = 0; i < 200; i++) for (const [aspect, part] of [[16 / 9, 1], [9 / 19.5, 1], [844 / 390, 0.56]]) { // a laptop, a phone, a phone held sideways
    const from = anywhere(), p = lastPlace(from, { blocks, lit: names.filter(() => seed() < 0.5), aspect, part }); assert.ok(p, 'there is always somewhere');
    const f = { x: -Math.sin(p.yaw), z: -Math.cos(p.yaw) }; for (let t = 0; t <= 7.6; t += 0.4) for (const b of blocks) assert.ok(Math.hypot(p.x + f.x * t - b.x, p.z + f.z * t - b.z) > b.r + 0.4, 'something is in the way');
  }
});

test('he stays put when it is fine where he is', () => {
  const from = { x: 108, z: -50 }, p = openSpot(from, { way, blocks }); assert.deepEqual([p.x, p.z], [from.x, from.z]);
});
