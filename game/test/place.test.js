// Nobody may get stuck behind something big. And wherever a player stood, and whatever is lit, nothing big may be in front of the moon when it
// blinks, in front of him when the sky opens, or between him and the camera in the last picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSpot, lastPlace, keepOut, goRound, between, sees, inFront } from '../src/hands/place.js';
import { SPOT, ROAM } from '../src/hands/ground.js';
import { ODD } from '../src/hands/plan.js';

const names = ['light', 'ship', 'door', 'tree', 'yetis', 'carousel', 'water'], R = { light: 5.1, door: 1.15, tree: 1.5, carousel: 8, water: 5.7 };
// The things he can't walk through, roughly as the game has them: one ring for most, a row for the ship, a crowd for the snow yetis
const blocks = [...Object.entries(R).map(([k, r]) => ({ x: SPOT[k][0], z: SPOT[k][1], r })), ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] + t * 0.7, z: SPOT.ship[1] + t * 0.7, r: 4 })), ...Array.from({ length: 40 }, (_, i) => ({ x: SPOT.yetis[0] + Math.sin(i * 2.4) * Math.sqrt(i) * 1.4, z: SPOT.yetis[1] + Math.cos(i * 2.4) * Math.sqrt(i) * 1.4, r: 0.44 })), ...names.map(k => ({ x: SPOT[k][0] + 4, z: SPOT[k][1] + 7, r: 0.2 })), { x: ODD.flake[0], z: ODD.flake[1], r: 0.9 }, { x: ODD.bug[0], z: ODD.bug[1], r: 9.4 }, { x: ODD.seed[0], z: ODD.seed[1], r: 0.2 }];
const way = p => Math.atan2(p.x, p.z + 354), off = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI, seed = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(11);
const anywhere = () => { const a = seed() * 2 * Math.PI, r = Math.sqrt(seed()) * ROAM; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };

// Somebody who only ever presses forward, straight at a place. Gives back how much longer it took than an empty valley would, or null when he never got there.
const [cx, cz] = SPOT.carousel, solid = [{ x: cx, z: cz, r: 5.35 }, { x: cx - 0.5, z: cz + 6.4, r: 0.95, corner: true }, ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] - t * 0.56, z: SPOT.ship[1] - t * 0.83, r: 6.4 })), ...['light', 'door', 'tree', 'water'].map(k => ({ x: SPOT[k][0], z: SPOT[k][1], r: R[k] })), { x: ODD.bug[0], z: ODD.bug[1], r: 9.4 }];
const walk = (from, to, help = true) => { const p = { ...from }, v = { x: 0, z: 0 }, mem = { side: 0, free: 0 }, dt = 1 / 60, far = Math.hypot(to.x - p.x, to.z - p.z); for (let t = 0; t < far / 4.5 * 1.5 + 8; t += dt) { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz); if (d < 1.5) return t - (far - 1.5) / 4.5; const want = { x: dx / d * 4.5, z: dz / d * 4.5 }; if (help) goRound(p, want, solid, mem, dt); const k = 1 - Math.exp(-dt * 5); v.x += (want.x - v.x) * k; v.z += (want.z - v.z) * k; p.x += v.x * dt; p.z += v.z * dt; keepOut(p, solid); } return null; };
const open = p => solid.every(b => Math.hypot(b.x - p.x, b.z - p.z) > b.r + 2), somewhere = () => { for (;;) { const p = anywhere(); if (open(p)) return p; } };

test('somebody who only presses forward gets round everything big', () => {
  let alone = 0; for (let i = 0; i < 120; i++) { const a = i / 120 * 2 * Math.PI, from = { x: cx + Math.sin(a) * 20, z: cz + Math.cos(a) * 20 }, to = { x: cx - Math.sin(a) * 20, z: cz - Math.cos(a) * 20 }, late = walk(from, to); assert.ok(late !== null && late < 6, `stuck at the merry-go-round, coming from ${(a * 180 / Math.PI).toFixed(0)} degrees`); if (walk(from, to, false) === null) alone++; }
  assert.ok(alone > 5, 'without help some do get stuck, or this test proves nothing');
  for (let i = 0; i < 400; i++) { const from = somewhere(), to = somewhere(), late = walk(from, to); assert.ok(late !== null, `stuck between ${from.x.toFixed(0)}, ${from.z.toFixed(0)} and ${to.x.toFixed(0)}, ${to.z.toFixed(0)}`); }
});

test('he only turns when something big is close ahead', () => {
  const turn = (p, want, blocks = solid) => { const w = { ...want }; goRound(p, w, blocks, { side: 0, free: 0 }, 1 / 60); assert.ok(Math.abs(Math.hypot(w.x, w.z) - Math.hypot(want.x, want.z)) < 1e-9, 'as fast as before'); return Math.hypot(w.x - want.x, w.z - want.z) > 1e-9; };
  assert.equal(turn({ x: cx, z: cz + 14 }, { x: 0, z: -4.5 }), false, 'not from far away'); assert.equal(turn({ x: cx + 6.5, z: cz }, { x: 4.5, z: 0 }), false, 'not when he walks away from it');
  assert.equal(turn({ x: cx + 7, z: cz }, { x: -4.5, z: 0 }), true, 'but right in front of it he does'); assert.equal(turn({ x: 0, z: 0 }, { x: 0, z: 4.5 }, [{ x: 0, z: 1, r: 0.44 }]), false, 'and never for a snow yeti or a lantern'); assert.equal(turn({ x: cx + 7, z: cz }, { x: 0, z: 0 }), false, 'standing still is fine too');
  assert.equal(between({ x: cx - 20, z: cz }, { x: cx + 20, z: cz }, solid), true); assert.equal(between({ x: cx - 20, z: cz }, { x: cx - 9, z: cz }, solid), false);
});

test('nothing hides the moon when it blinks', () => {
  const moon = { x: 176, y: 226, z: -322 }, H = () => 0, posts = names.map(k => ({ x: SPOT[k][0] + 4, z: SPOT[k][1] + 7 })), camera = (p, side, back = 4.8, y = 1) => { const a = Math.atan2(p.x - moon.x, p.z - moon.z); return { x: p.x + Math.cos(a) * side + Math.sin(a) * back, y, z: p.z - Math.sin(a) * side + Math.cos(a) * back }; };
  // The camera starts behind him and ends up close to his head, a little differently on an upright phone. The moon has to be in sight from both.
  const wide = [0.62, 3.4, 0.62], tall = [0.25, 4.6, 0.85], seen = (p, [near, back, y] = wide) => [-0.9, 0.9, -1.6, 1.6, -2.3, 2.3].some(side => sees(camera(p, side), moon, { posts, H }) && sees(camera(p, Math.sign(side) * near, back, y), moon, { posts, H }));
  assert.equal(seen({ x: cx - 3.6, z: cz + 6.1 }), false, 'the roof of the merry-go-round is in front of it'); assert.equal(sees({ x: posts[0].x - 0.48 * 3, y: 1, z: posts[0].z + 0.88 * 3 }, moon, { posts, H }), false, 'so is a lantern');
  for (let i = 0; i < 300; i++) { const a = seed() * 2 * Math.PI, p = somewhere(); let steps = 0; while (!seen({ x: p.x + Math.sin(a) * steps, z: p.z + Math.cos(a) * steps }, i % 2 ? tall : wide) && steps < 60) steps++; assert.ok(steps < 45, `hidden for ${steps} m from ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`); }
  assert.equal(inFront({ x: 0, z: 5 }, { x: 0, z: 0 }, [{ x: 0.2, z: 2, r: 0.4 }, { x: 3, z: 2, r: 0.4 }, { x: 0, z: -2, r: 0.4 }]), 1);
});

test('the sky opens with nothing big in front of him', () => {
  for (let i = 0; i < 400; i++) {
    const from = anywhere(), gone = seed() < 0.5 ? ['ship'] : [], p = openSpot(from, { way, blocks, gone }), w = way(p); assert.ok(Math.hypot(p.x, p.z) < ROAM, 'he is still in the valley');
    for (const [k, wide] of [['tree', 13], ['light', 5], ['water', 7], ['ship', 15], ['bug', 10], ['flake', 6.5]]) if (!gone.includes(k)) { const [x, z] = SPOT[k] ?? ODD[k], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 45) assert.ok(off(Math.atan2(-dx, -dz) - w) > 26 || d < wide * 0.2, `${k} is ${d.toFixed(0)} m away, right in front of him, from ${from.x.toFixed(0)}, ${from.z.toFixed(0)}`); }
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
