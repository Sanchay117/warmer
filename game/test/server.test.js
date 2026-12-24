// The server piece against a private Sui network: what players, bad connections and troublemakers might send it.
// Skipped unless there is one (see tools/valley.mjs). It makes its own sky there, and never touches a public network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { ownSky, running } from './own-valley.js';

const ready = await running(), skip = ready ? false : 'no private network is running'; if (ready) fs.rmSync(ownSky(), { recursive: true });
const { GET, POST } = ready ? await import('../api/valley.js') : {};

const ticket = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64'); let door = 0;
const see = async (q = '') => (await GET(new Request(`http://x/api/valley${q}`))).json();
const keep = async (body, headers = {}) => { const r = await POST(new Request('http://x/api/valley', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': `10.0.0.${door++}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const valley = (over = {}) => ({ ticket: ticket(), lanterns: [0, 1, 2, 3], x: 12, z: 50, ...over });
// Who owns something, asked of Sui itself and not of our own code
const ownerOf = async id => { const { objects: [o] } = await new SuiGrpcClient({ network: 'localnet', baseUrl: process.env.WARMER_URL }).getObjects({ objectIds: [id] }); return o.owner; };

test('the first player holds a valley of ours, and it says so', { skip }, async () => {
  const { newest, total, now, me } = await see(); assert.deepEqual([total, newest.number, newest.ours, me], [1, 1, true, null]); assert.ok(newest.lanterns.length >= 4 && !newest.lanterns.includes(-1)); assert.ok(now >= newest.since); assert.deepEqual([newest.x, newest.z], [12, 50]);
});

test('closing your hands makes a valley and puts the last one in them', { skip }, async () => {
  const a = await see(), r = await keep(valley({ lanterns: [7, 5, 6, 4], x: -76, z: -24 })); assert.equal(r.status, 200);
  assert.deepEqual([r.me.number, r.me.lanterns, r.me.x, r.me.z, r.me.ours, r.me.heldSince], [a.total + 1, [7, 5, 6, 4], -76, -24, false, null]); assert.deepEqual([r.below.number, r.below.id, r.below.heldSince], [a.total, a.newest.id, r.me.since]);
  const b = await see(); assert.deepEqual([b.newest.number, b.newest.id], [r.me.number, r.me.id]);
  const owner = await ownerOf(r.below.id); assert.equal(owner.AddressOwner, r.me.id, 'on Sui, the last valley belongs to this one');
});

test('someone who comes back sees who holds theirs', { skip }, async () => {
  const mine = (await keep(valley())).me, before = await see(`?me=${mine.number}`); assert.deepEqual([before.me.number, before.me.holder], [mine.number, null]);
  const next = (await keep(valley({ lanterns: [4, 3, 2, 1, 0], z: -30 }))).me, after = await see(`?me=${mine.number}`); assert.deepEqual([after.me.holder.number, after.me.holder.lanterns, after.me.holder.z, after.me.heldSince], [next.number, [4, 3, 2, 1, 0], -30, next.since]);
});

test('eight players finish at once: eight valleys, one chain', { skip }, async () => {
  const a = await see(), all = await Promise.all(Array.from({ length: 8 }, () => keep(valley()))); assert.deepEqual(all.map(r => r.status), Array(8).fill(200));
  assert.equal((await see()).total, a.total + 8); assert.equal(new Set(all.map(r => r.me.number)).size, 8); for (const r of all) assert.equal(r.below.number, r.me.number - 1, 'each holds the one before it');
  const { valleys } = await see(`?from=${a.total + 8}`); for (let k = 1; k < valleys.length; k++) assert.equal((await ownerOf(valleys[k].id)).AddressOwner, valleys[k - 1].id);
});

test('a valley that is sent three times is kept once', { skip }, async () => {
  const a = await see(), v = valley(), three = await Promise.all([keep(v), keep(v), keep(v)]), later = await keep({ ...v, lanterns: [7, 6, 5, 4] }); assert.deepEqual([...three, later].map(r => [r.status, r.me.number, r.me.lanterns]), Array(4).fill([200, a.total + 1, v.lanterns])); assert.equal((await see()).total, a.total + 1);
});

test('the way down goes to the very first, a page at a time', { skip }, async () => {
  await Promise.all(Array.from({ length: 6 }, () => keep(valley()))); const { total } = await see(), all = []; for (let n = total; n > 0;) { const { valleys } = await see(`?from=${n}`); assert.ok(valleys.length); all.push(...valleys); n -= valleys.length; }
  assert.deepEqual(all.map(v => v.number), Array.from({ length: total }, (_, k) => total - k)); assert.ok(all.at(-1).ours); assert.deepEqual((await see('?from=0')).valleys, []); assert.equal((await see('?from=999999')).valleys[0].number, total);
});

test('what is not a valley is refused, and nothing is kept', { skip }, async () => {
  const a = await see(), tries = { 'three lanterns': [valley({ lanterns: [0, 1, 2] }), 422], 'a ninth lantern': [valley({ lanterns: [0, 1, 2, 8] }), 422], 'one lit twice': [valley({ lanterns: [0, 1, 2, 2] }), 422], 'far outside': [valley({ x: 120, z: 120 }), 422], 'further than a byte': [valley({ x: 400 }), 400], 'half a metre': [valley({ x: 1.5 }), 400], 'nine lanterns': [valley({ lanterns: [0, 1, 2, 3, 4, 5, 6, 7, 0] }), 400], 'lanterns by name': [valley({ lanterns: 'whale' }), 400], 'no ticket': [valley({ ticket: undefined }), 400], 'a short ticket': [valley({ ticket: 'AAAA' }), 400], 'not JSON': ['{oops', 400], 'null': ['null', 400], 'far too long': ['x'.repeat(700), 413], 'a web form': ['a=1', 415, { 'content-type': 'text/plain' }] };
  await Promise.all(Object.entries(tries).map(async ([name, [body, status, headers]]) => assert.equal((await keep(body, headers)).status, status, name))); assert.equal((await see()).total, a.total);
});

test('nobody can fill it from one address', { skip }, async () => {
  const flood = []; for (let k = 0; k < 14; k++) flood.push((await keep({}, { 'x-real-ip': '9.9.9.9' })).status); assert.deepEqual(flood, [...Array(12).fill(400), 429, 429]);
});
