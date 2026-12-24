// A lantern does the same whenever it is lit: before the ending, after it, or when somebody else's valley just had it burning.
import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { makeBirds, BURST } from '../src/hands/birds.js';
import { makeLighthouse } from '../src/hands/lighthouse.js';
import { SKY } from '../src/hands/sky.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), sound = new Proxy({}, { get: () => () => { } }), land = { H: () => 0 }, cam = { position: V(14, 1.8, 22.6) }, him = V(3, 0, 4);

test('robins that slept through the ending still fly to the moon', () => {
  const nests = Array.from({ length: 190 }, (_, i) => ({ p: V(Math.sin(i) * 5, 6 + (i % 7), Math.cos(i) * 5), path: i % 11 })), make = () => makeBirds(new THREE.Scene(), nests, 11, { x: 0, y: 0, z: 0 }, V, cam.position);
  const run = (b, from, to, crowd = 0) => { b.crowd = crowd; for (let t = from; t < to; t += 1 / 30) b.update(1 / 30, from < 0 ? 0 : t, cam, sound, him); }, up = b => b.list.filter(q => q.kind !== 'home').length, light = b => { run(b, 0.01, BURST + 3); return up(b); };
  const first = make(); run(first, -1, 0); const all = light(first); assert.ok(all > 180, `they all go up, not ${all}`);
  const later = make(); run(later, -40, 0, 2); run(later, -5, 0); assert.equal(up(later), 0, 'nobody wakes them during the ending'); assert.equal(light(later), all, 'and afterwards all of them go up');
  const seen = make(); run(seen, 0.01, 60); run(seen, 60, 90, 2); run(seen, 90, 140); assert.ok(up(seen) < 12, 'those who were in the ending live in the tree from then on');
  const lent = make(); run(lent, 60, 100, 2); run(lent, 100, 101); lent.reset(); run(lent, -2, 0); assert.equal(light(lent), all, 'and those of the player before you go back to sleep in between');
});

test('the beam of the lighthouse always starts in the same place', () => {
  const w = makeLighthouse(new THREE.Scene(), land, [30, -40]), turn = seconds => { for (let t = 0; t < seconds; t += 1 / 30) { w.lit += 1 / 30; w.update(1 / 30, t, cam); } return SKY.uBeamTo.value.clone(); };
  const first = turn(16); w.lit = 60; turn(40); w.lit = 0; w.reset(); const again = turn(16); assert.ok(again.sub(first).length() < 1e-6, 'and turns the same way');
});
