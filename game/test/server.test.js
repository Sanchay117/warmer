// The server piece against a private Sui network: what players, bad connections and troublemakers might send it.
// Skipped unless there is one (see tools/valley.mjs). It makes its own sky there, and never touches a public network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createHash } from 'node:crypto';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { ownSky, running } from './own-valley.js';
import { pack, unpack } from '../src/hands/path.js';
import { wayThrough } from '../tools/ways.mjs';

const ready = await running(), skip = ready ? false : 'no private network is running'; if (ready) fs.rmSync(ownSky(), { recursive: true });
const { GET, POST } = ready ? await import('../api/valley.js') : {};

const ticket = () => Buffer.from(crypto.getRandomValues(new Uint8Array(16))).toString('base64'); let door = 0;
const see = async (q = '') => (await GET(new Request(`http://x/api/valley${q}`))).json();
const keep = async (body, headers = {}) => { const r = await POST(new Request('http://x/api/valley', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': `10.0.0.${door++}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const valley = (over = {}) => ({ ticket: ticket(), lanterns: [0, 1, 2, 3], x: 12, z: 50, path: WAY, ...over }), WAY = pack([[3, 86], [8, 40], [-70, -10], [12, 50]]), ALL = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
// Who owns something, asked of Sui itself and not of our own code
const ownerOf = async id => { const { objects: [o] } = await new SuiGrpcClient({ network: 'localnet', baseUrl: process.env.WARMER_URL }).getObjects({ objectIds: [id] }); return o.owner; };

test('the first player holds a valley of ours, and it says so', { skip }, async () => {
  const { newest, total, now, me } = await see(); assert.deepEqual([total, newest.number, newest.ours, me], [1, 1, true, null]); assert.ok(newest.lanterns.length >= 4 && !newest.lanterns.includes(-1)); assert.ok(now >= newest.since); assert.deepEqual([newest.x, newest.z], [12, 50]);
  assert.deepEqual([...newest.lanterns].sort((a, b) => a - b), ALL); assert.equal(newest.summer, newest.since, 'all ten burn in ours, so it is summer there'); const way = unpack(newest.path); assert.ok(way.length > 10); assert.deepEqual(way[0], [3, 86]);
});

test('closing your hands makes a valley and puts the last one in them', { skip }, async () => {
  const a = await see(), r = await keep(valley({ lanterns: [7, 5, 6, 4], x: -76, z: -24 })); assert.equal(r.status, 200);
  assert.deepEqual([r.me.number, r.me.lanterns, r.me.x, r.me.z, r.me.ours, r.me.heldSince], [a.total + 1, [7, 5, 6, 4], -76, -24, false, null]); assert.deepEqual([r.below.number, r.below.id, r.below.heldSince], [a.total, a.newest.id, r.me.since]);
  assert.deepEqual([r.me.path, r.me.summer, r.me.early], [WAY, null, 4], 'and it knows the way he walked');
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
  const a = await see(), tries = { 'three lanterns': [valley({ lanterns: [0, 1, 2] }), 422], 'an eleventh lantern': [valley({ lanterns: [0, 1, 2, 10] }), 422], 'one lit twice': [valley({ lanterns: [0, 1, 2, 2] }), 422], 'far outside': [valley({ x: 120, z: 120 }), 422], 'further than a byte': [valley({ x: 400 }), 400], 'half a metre': [valley({ x: 1.5 }), 400], 'eleven lanterns': [valley({ lanterns: [...ALL, 0] }), 400], 'half a step': [valley({ path: btoa('abc') }), 422], 'a walk out of the valley': [valley({ path: btoa(String.fromCharCode(128, 128, 255, 255)) }), 422], 'too many steps': [valley({ path: btoa(String.fromCharCode(...Array(242).fill(128))) }), 400], 'a walk in words': [valley({ path: 'to the left!' }), 400], 'lanterns by name': [valley({ lanterns: 'whale' }), 400], 'no ticket': [valley({ ticket: undefined }), 400], 'a short ticket': [valley({ ticket: 'AAAA' }), 400], 'not JSON': ['{oops', 400], 'null': ['null', 400], 'far too long': ['x'.repeat(900), 413], 'a web form': ['a=1', 415, { 'content-type': 'text/plain' }] };
  await Promise.all(Object.entries(tries).map(async ([name, [body, status, headers]]) => assert.equal((await keep(body, headers)).status, status, name))); assert.equal((await see()).total, a.total);
});

test('the longest walk the page can send fits', { skip }, async () => {
  const long = pack(Array.from({ length: 5000 }, (_, k) => [Math.cos(k * 0.05) * (20 + k * 0.02), Math.sin(k * 0.05) * (20 + k * 0.02)])), r = await keep(valley({ path: long, lanterns: ALL })); assert.equal(r.status, 200); assert.equal(r.me.path, long); assert.ok(unpack(long).length > 100); assert.equal(r.me.summer, r.me.since, 'all ten at once is summer at once');
});

test('all ten lanterns bring summer, once, and also to a valley somebody holds by now', { skip }, async () => {
  const v = valley({ lanterns: [7, 0, 9, 2] }), mine = (await keep(v)).me, next = (await keep(valley())).me, late = [1, 3, 4, 5, 6, 8]; assert.equal(mine.summer, null);
  const few = await keep({ ticket: v.ticket, summer: [1, 3, 4] }); assert.equal(few.status, 422, 'not before all ten burn'); assert.equal((await see(`?me=${mine.number}`)).me.summer, null);
  const r = await keep({ ticket: v.ticket, summer: late }); assert.equal(r.status, 200); assert.deepEqual([r.me.number, r.me.lanterns, r.me.early], [mine.number, [7, 0, 9, 2, ...late], 4]); assert.ok(r.me.summer > mine.since); assert.equal(r.me.heldSince, next.since);
  const again = await keep({ ticket: v.ticket, summer: late.toReversed() }); assert.deepEqual([again.status, again.me.lanterns, again.me.summer], [200, r.me.lanterns, r.me.summer], 'sent twice, it comes once'); const seen = (await see(`?from=${mine.number}`)).valleys[0]; assert.deepEqual([seen.number, seen.summer], [mine.number, r.me.summer], 'and everybody sees it');
});

test('nobody else can bring summer to your valley', { skip }, async () => {
  const v = valley(), mine = (await keep(v)).me, rest = [4, 5, 6, 7, 8, 9]; assert.equal((await keep({ ticket: ticket(), summer: rest })).status, 422, 'a ticket nobody has');
  const { objects: [sky] } = await new SuiGrpcClient({ network: 'localnet', baseUrl: process.env.WARMER_URL }).getObjects({ objectIds: [process.env.WARMER_SKY], include: { json: true } }), print = createHash('sha256').update(Buffer.from(v.ticket, 'base64')).digest().subarray(0, 16).toString('base64');
  assert.ok(sky.json); assert.equal((await keep({ ticket: print, summer: rest })).status, 422, 'what can be read on Sui is not the ticket'); assert.equal((await see(`?me=${mine.number}`)).me.summer, null);
  for (const [name, body] of Object.entries({ 'no ticket': { summer: rest }, 'no list': { ticket: v.ticket, summer: 'all' }, 'far too many': { ticket: v.ticket, summer: [...ALL, 0] } })) assert.equal((await keep(body)).status, 400, name); assert.equal((await keep({ ticket: v.ticket, summer: [4, 5, 6, 7, 8, 8] })).status, 422, 'one lit twice');
});

test('nobody can fill it from one address', { skip }, async () => {
  const flood = []; for (let k = 0; k < 14; k++) flood.push((await keep({}, { 'x-real-ip': '9.9.9.9' })).status); assert.deepEqual(flood, [...Array(12).fill(400), 429, 429]);
});
