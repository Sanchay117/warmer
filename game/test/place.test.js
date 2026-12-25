// Nobody may get stuck behind something big. And wherever a player stood, and whatever is lit, nothing big may be in front of the moon when it
// blinks, in front of him when the sky opens, or between him and the camera in the last picture.
import test from 'node:test';
import assert from 'node:assert/strict';
import { openSpot, openSide, lastPlace, keepOut, goRound, between, sees, inFront } from '../src/hands/place.js';
import { SPOT, ROAM } from '../src/hands/ground.js';
import { ODD } from '../src/hands/plan.js';

const names = ['light', 'ship', 'door', 'tree', 'yetis', 'carousel', 'water'], R = { light: 5.1, door: 1.15, tree: 1.5, carousel: 8, water: 5.7 };
// The things he can't walk through, roughly as the game has them: one ring for most, a row for the ship, a crowd for the snow yetis
const blocks = [...Object.entries(R).map(([k, r]) => ({ x: SPOT[k][0], z: SPOT[k][1], r })), ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] + t * 0.7, z: SPOT.ship[1] + t * 0.7, r: 4 })), ...Array.from({ length: 40 }, (_, i) => ({ x: SPOT.yetis[0] + Math.sin(i * 2.4) * Math.sqrt(i) * 1.4, z: SPOT.yetis[1] + Math.cos(i * 2.4) * Math.sqrt(i) * 1.4, r: 0.44 })), ...names.map(k => ({ x: SPOT[k][0] + 4, z: SPOT[k][1] + 7, r: 0.2 })), { x: ODD.flake[0], z: ODD.flake[1], r: 0.9 }, { x: ODD.bug[0], z: ODD.bug[1], r: 9.4 }, { x: ODD.seed[0], z: ODD.seed[1], r: 0.2 }];
const way = p => Math.atan2(p.x, p.z + 354), off = a => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) * 180 / Math.PI, seed = (s => () => (s = s * 16807 % 2147483647) / 2147483647)(11);
const anywhere = () => { const a = seed() * 2 * Math.PI, r = Math.sqrt(seed()) * ROAM; return { x: Math.sin(a) * r, z: Math.cos(a) * r }; };

// Somebody who only ever presses forward, straight at a place. Gives back how much longer it took than an empty valley would, or null when he never got there.
const [cx, cz] = SPOT.carousel, solid = [{ x: cx, z: cz, r: 5.35 }, { x: cx - 0.5, z: cz + 6.4, r: 0.95, corner: true }, ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] - t * 0.56, z: SPOT.ship[1] - t * 0.83, r: 6.4 })), ...['light', 'door', 'tree', 'water'].map(k => ({ x: SPOT[k][0], z: SPOT[k][1], r: R[k] }))];
// What else lies about, as the game has it: the ladybird is five rings, the snowflake stands on a flat box, and the hair comes out of the snow as a row of small rings
const at = (k, ...list) => list.map(([x, z, r, box]) => ({ x: ODD[k][0] + x, z: ODD[k][1] + z, r, ...box })), hair = [[-0.73, -57.38, 0.35], [-0.06, -57.28, 0.62], [0.61, -57.18, 0.63], [1.28, -57.09, 0.57], [1.96, -57, 0.46], [2.64, -56.91, 0.34]].map(([x, z, r]) => ({ x, z, r }));
const small = { bug: at('bug', [1.2, 0.4, 7.5], [-2.9, -0.8, 9.4], [8.7, 2.5, 3.6], [6.2, 5.2, 1.9], [8, -1.1, 1.9]), flake: at('flake', [0.16, 0.88, 0.9, { w: 2.7, d: 0.5, yaw: -0.44 }]), hair, seed: at('seed', [0, 0, 0.2]) }; solid.push(...Object.values(small).flat());
const walk = (from, to, help = true) => { const p = { ...from }, v = { x: 0, z: 0 }, mem = { side: 0, free: 0 }, dt = 1 / 60, far = Math.hypot(to.x - p.x, to.z - p.z); for (let t = 0; t < far / 4.5 * 1.5 + 8; t += dt) { const dx = to.x - p.x, dz = to.z - p.z, d = Math.hypot(dx, dz); if (d < 1.5) return t - (far - 1.5) / 4.5; const want = { x: dx / d * 4.5, z: dz / d * 4.5 }; if (help) goRound(p, want, solid, mem, dt); const k = 1 - Math.exp(-dt * 5); v.x += (want.x - v.x) * k; v.z += (want.z - v.z) * k; p.x += v.x * dt; p.z += v.z * dt; keepOut(p, solid); } return null; };
const open = p => solid.every(b => Math.hypot(b.x - p.x, b.z - p.z) > b.r + 2), somewhere = () => { for (;;) { const p = anywhere(); if (open(p)) return p; } };

test('somebody who only presses forward gets round everything big', () => {
  let alone = 0; for (let i = 0; i < 120; i++) { const a = i / 120 * 2 * Math.PI, from = { x: cx + Math.sin(a) * 20, z: cz + Math.cos(a) * 20 }, to = { x: cx - Math.sin(a) * 20, z: cz - Math.cos(a) * 20 }, late = walk(from, to); assert.ok(late !== null && late < 6, `stuck at the merry-go-round, coming from ${(a * 180 / Math.PI).toFixed(0)} degrees`); if (walk(from, to, false) === null) alone++; }
  assert.ok(alone > 5, 'without help some do get stuck, or this test proves nothing');
  for (let i = 0; i < 400; i++) { const from = somewhere(), to = somewhere(), late = walk(from, to); assert.ok(late !== null, `stuck between ${from.x.toFixed(0)}, ${from.z.toFixed(0)} and ${to.x.toFixed(0)}, ${to.z.toFixed(0)}`); }
});

test('he may walk into small things, and still gets past them', () => {
  for (const [k, list] of Object.entries(small)) { const x = list.reduce((s, b) => s + b.x, 0) / list.length, z = list.reduce((s, b) => s + b.z, 0) / list.length; for (const off of [0, 0.6, 2, 4, 6]) for (let i = 0; i < 36; i++) { const a = i / 36 * 2 * Math.PI, s = Math.sin(a), c = Math.cos(a), from = { x: x + s * 17 + c * off, z: z + c * 17 - s * off }, to = { x: x - s * 17 + c * off, z: z - c * 17 - s * off }; if (open(from) && open(to)) assert.ok(walk(from, to) !== null, `stuck at the ${k}, coming from ${i * 10} degrees, ${off} m beside the middle`); } }
  const p = { x: 0, z: -1.2 }, mem = { side: 0, free: 0 }, post = [{ x: 0, z: 0, r: 0.86 }], want = () => ({ x: 0, z: 4.5 }); let w; for (let i = 0; i < 12; i++) goRound(p, w = want(), post, mem, 1 / 60); assert.deepEqual(w, want(), 'at first he just pushes'); for (let i = 0; i < 60; i++) goRound(p, w = want(), post, mem, 1 / 60); assert.ok(Math.abs(w.x) > 3, 'and after a moment he goes round it');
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
  let long = 0; for (let i = 0; i < 1000; i++) { const a = seed() * 2 * Math.PI, p = somewhere(); let steps = 0; while (!seen({ x: p.x + Math.sin(a) * steps, z: p.z + Math.cos(a) * steps }, i % 2 ? tall : wide) && steps < 90) steps++; assert.ok(steps < 90, `hidden for ${steps} m from ${p.x.toFixed(0)}, ${p.z.toFixed(0)}`); if (steps > 30) long++; }
  assert.ok(long < 40, `it waits for the moon for more than 30 m on ${long} of 1000 ways`);
  assert.equal(inFront({ x: 0, z: 5 }, { x: 0, z: 0 }, [{ x: 0.2, z: 2, r: 0.4 }, { x: 3, z: 2, r: 0.4 }, { x: 0, z: -2, r: 0.4 }]), 1);
});

test('the sky opens with nothing big in front of him', () => {
  for (let i = 0; i < 400; i++) {
    const from = anywhere(), gone = seed() < 0.5 ? ['ship'] : [], p = openSpot(from, { way, blocks, gone }), w = way(p); assert.ok(Math.hypot(p.x, p.z) < ROAM, 'he is still in the valley');
    for (const [k, wide] of [['tree', 13], ['light', 5], ['water', 7], ['ship', 15], ['bug', 10], ['flake', 6.5]]) if (!gone.includes(k)) { const [x, z] = SPOT[k] ?? ODD[k], dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d < 45) assert.ok(off(Math.atan2(-dx, -dz) - w) > 26 || d < wide * 0.2, `${k} is ${d.toFixed(0)} m away, right in front of him, from ${from.x.toFixed(0)}, ${from.z.toFixed(0)}`); }
  }
});

test('he looks into his hands, and nothing stands between them and the camera', () => {
  // The box of the telephone with its door open: a thing with corners and a thin one beside it, and he stands right in the angle between the two
  const box = { x: 0, z: 0, w: 1.12, d: 0.62, yaw: 0, r: 1.05 }, leaf = { x: 0.9, z: 0.9, w: 0.87, d: 0.06, yaw: 2.86 }, all = [...blocks, box, leaf]; let turned = 0, n = 0;
  const clear = (p, yaw) => { for (let t = 0.35; t <= 1.1; t += 0.05) for (const b of all) { const dx = p.x - Math.sin(yaw) * t - b.x, dz = p.z - Math.cos(yaw) * t - b.z, c = Math.cos(b.yaw ?? 0), s = Math.sin(b.yaw ?? 0); if (b.w ? Math.abs(dx * c - dz * s) < b.w / 2 && Math.abs(dx * s + dz * c) < b.d / 2 : Math.hypot(dx, dz) < b.r) return false; } return true; };
  for (let i = 0; i < 600; i++) {
    const b = i % 3 ? all[Math.floor(seed() * all.length)] : box, a = seed() * 7, r = (b.w ? 0.75 : b.r + 0.36) + seed() * 0.9, p = { x: b.x + Math.sin(a) * r, z: b.z + Math.cos(a) * r }, q = { ...p }; keepOut(q, all); if (Math.hypot(p.x - q.x, p.z - q.z) > 0.01) continue; n++;
    const c = seed() * 7, from = { x: p.x + Math.sin(c) * 5.1, z: p.z + Math.cos(c) * 5.1 }, yaw = openSide(p, from, way(p), all); assert.ok(clear(p, yaw), `something is in front of him at ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`); if (off(yaw - way(p)) > 1) turned++;
  }
  assert.ok(n > 150 && turned > 5, `${turned} of ${n}`); let open = 0;
  for (let i = 0; i < 400; i++) { const p = anywhere(), c = seed() * 7; if (all.some(b => Math.hypot(b.x - p.x, b.z - p.z) < (b.r ?? b.w) + 5.6)) continue; open++; assert.equal(openSide(p, { x: p.x + Math.sin(c) * 5.1, z: p.z + Math.cos(c) * 5.1 }, way(p), all), way(p), 'out in the open he looks where the sky will open'); } assert.ok(open > 100);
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
