// The server piece against a private Sui network: what players, bad connections and troublemakers might send it.
// Skipped unless there is one (tools/valley.mjs local). It never runs against a public network.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { WORDS, ourWalk, pack, unpack, fromText, toText } from '../src/footprints.js';

const file = new URL('../.env.local', import.meta.url); if (fs.existsSync(file)) process.loadEnvFile(file);
const ready = process.env.WARMER_NET === 'localnet' && await fetch(process.env.WARMER_URL).then(() => true, () => false), skip = ready ? false : 'no private network is running';
const { GET, POST } = ready ? await import('../api/valley.js') : {};

const ticket = () => toText(crypto.getRandomValues(new Uint8Array(16))), print = steps => toText(pack(steps)); let door = 0;
const see = async me => (await GET(new Request(`http://x/api/valley${me == null ? '' : `?me=${me}`}`))).json();
const stay = async (body, headers = {}) => { const r = await POST(new Request('http://x/api/valley', { method: 'POST', headers: { 'content-type': 'application/json', 'x-real-ip': `10.0.0.${door++}`, ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) })); return { status: r.status, ...(await r.json()) }; };
const walk = (over = {}) => ({ ticket: ticket(), valley: process.env.WARMER_VALLEY, reached: null, footprints: print(ourWalk()), words: 1, ...over });

test('a player is told whose footprints to follow', { skip }, async () => {
  const v = await see(); assert.equal(v.walk.number, v.first); assert.ok(WORDS.includes(v.walk.words)); assert.ok(v.now >= v.walk.satDown); assert.equal(v.me, null);
  const steps = unpack(fromText(v.walk.footprints)); assert.ok(steps.length > 60); assert.ok(Math.hypot(steps.at(-1)[0], steps.at(-1)[1]) < 6, 'they end by the first fire');
});

test('staying for someone frees them, and leaves you waiting', { skip }, async () => {
  const a = await see(), me = await stay(walk({ reached: a.first, words: 3 })); assert.deepEqual([me.status, me.found, me.number, me.words], [200, a.first, a.total, WORDS[3]]); assert.equal(me.ahead, a.total - a.first - 1);
  const b = await see(me.number); assert.deepEqual([b.first, b.me.number, b.me.foundBy], [a.first + 1, me.number, null]);
  const c = await see(a.first); assert.deepEqual([c.me.foundBy, c.me.foundAt], [me.number, me.satDown]);
});

test('eight players reach the same person at once: one frees them, and nobody is lost', { skip }, async () => {
  const a = await see(), all = await Promise.all(Array.from({ length: 8 }, () => stay(walk({ reached: a.first })))); assert.deepEqual(all.map(r => r.status), Array(8).fill(200));
  assert.equal(all.filter(r => r.found === a.first).length, 1); assert.equal(all.filter(r => r.found == null).length, 7); assert.equal(new Set(all.map(r => r.number)).size, 8);
  const b = await see(); assert.deepEqual([b.total, b.first], [a.total + 8, a.first + 1]);
});

test('a walk that is sent three times is kept once', { skip }, async () => {
  const a = await see(), w = walk(), three = await Promise.all([stay(w), stay(w), stay(w)]), later = await stay(w); assert.deepEqual([...three, later].map(r => [r.status, r.number]), Array(4).fill([200, a.total])); assert.equal((await see()).total, a.total + 1);
});

test('someone from another valley is nobody here', { skip }, async () => {
  const a = await see(), r = await stay(walk({ reached: a.first, valley: '0x1' })); assert.deepEqual([r.status, r.found], [200, null]); assert.equal((await see()).first, a.first);
});

test('what is not a walk is refused, and nothing is kept', { skip }, async () => {
  const a = await see(), leap = ourWalk(), late = ourWalk().slice(20); leap[50][0] += 4;
  const tries = { 'a step of four metres': [walk({ footprints: print(leap) }), 422], 'half a walk': [walk({ footprints: print(ourWalk().slice(0, 100)) }), 422], 'one that starts far from the third fire': [walk({ footprints: print(late) }), 422], 'words of their own': [walk({ words: 9 }), 400], 'no ticket': [walk({ ticket: undefined }), 400], 'a short ticket': [walk({ ticket: 'AAAA' }), 400], 'a number below zero': [walk({ reached: -3 }), 400], 'no footprints': [walk({ footprints: '' }), 400], 'not JSON': ['{oops', 400], 'null': ['null', 400], 'far too long': ['x'.repeat(7000), 413], 'a web form': ['a=1', 415, { 'content-type': 'text/plain' }] };
  await Promise.all(Object.entries(tries).map(async ([name, [body, status, headers]]) => assert.equal((await stay(body, headers)).status, status, name))); assert.equal((await see()).total, a.total);
});

test('nobody can fill the valley from one address', { skip }, async () => {
  const flood = []; for (let k = 0; k < 14; k++) flood.push((await stay({}, { 'x-real-ip': '9.9.9.9' })).status); assert.deepEqual(flood, [...Array(12).fill(400), 429, 429]);
});
