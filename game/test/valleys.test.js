// What the page does with good answers, slow ones and none at all. No network here: the server is a function that says what it is told to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeValleys, ago, lanterns } from '../src/hands/valleys.js';

const NOW = 1_800_000_000_000, H = 36e5, of = (number, over = {}) => ({ number, id: `0x${number}`, see: null, lanterns: [0, 1, 2, 3, 4], x: 10, z: -20, since: NOW - 2 * H, ours: number === 1, heldSince: null, ...over });
const world = (answer, saved = {}) => { // answer(method, query, body) gives [status, body], or throws like a dead connection
  const asked = [], slept = []; let kept = saved; const store = { get: () => structuredClone(kept), set: v => { kept = structuredClone(v); } };
  const v = makeValleys({ store, clock: () => NOW, pause: async s => { slept.push(s); }, ask: async (url, opt = {}) => { const q = url.replace('/api/valley', ''), body = opt.body && JSON.parse(opt.body); asked.push([opt.method ?? 'GET', q, body]); const [status, json] = await answer(opt.method ?? 'GET', q, body, asked.length); return new Response(JSON.stringify(json), { status }); } });
  return { v, asked, slept, get kept() { return kept; } };
};
const base = { net: 'testnet', sky: '0xa', now: NOW, total: 13 }, dead = () => { throw TypeError('fetch failed'); };

test('the first visit: the newest valley is in his hands, and nothing is said', async () => {
  const w = world(() => [200, { ...base, newest: of(13), me: null }]); await w.v.start(); assert.equal(w.v.below.number, 13); assert.equal(w.v.welcome, ''); assert.equal(w.v.ending, ''); assert.deepEqual(w.asked, [['GET', '', undefined]]);
});

test('closing your hands sends the lanterns in order and whole metres, and the end says whose valley you hold', async () => {
  const w = world((m, q, b) => m === 'GET' ? [200, { ...base, newest: of(13), me: null }] : [200, { ...base, total: 15, me: of(15, { lanterns: b.lanterns }), below: of(14, { lanterns: [0, 1, 2, 3], since: NOW - 5 * 6e4 }) }]);
  await w.v.start(); await w.v.keep([4, 0, 7, 2], 12.4, -33.6); const [, , sent] = w.asked[1]; assert.deepEqual([sent.lanterns, sent.x, sent.z, atob(sent.ticket).length], [[4, 0, 7, 2], 12, -34, 16]);
  assert.equal(w.v.ending, 'Your valley is number 15. In your hands is number 14. Somebody lit four lanterns there, 5 minutes ago. Whoever plays next will hold yours.', 'somebody finished in between, so it is 14 and not 13'); assert.match(w.v.where, /^Every valley is kept on Sui, on its test network, and belongs to the one that came after it\.$/); assert.deepEqual(w.kept, { sky: '0xa', number: 15 });
});

test('holding ours, or your own from before, is said as it is', async () => {
  const at = async (below, was) => { const w = world(m => m === 'GET' ? [200, { ...base, newest: below, me: was ? of(was, { holder: null }) : null }] : [200, { ...base, me: of(below.number + 1), below }], was ? { sky: '0xa', number: was } : {}); await w.v.start(); await w.v.keep([0, 1, 2, 3], 0, 0); return w.v.ending; };
  assert.match(await at(of(1)), /In your hands is number 1\. We lit that one ourselves/); assert.match(await at(of(9), 9), /In your hands is number 9, your own, from 2 hours ago\./);
});

test('coming back: somebody holds yours, or nobody does yet', async () => {
  const back = async holder => { const w = world(() => [200, { ...base, newest: of(13), me: of(12, { holder }) }], { sky: '0xa', number: 12 }); await w.v.start(); assert.deepEqual(w.asked[0].slice(0, 2), ['GET', '?me=12']); return w.v.welcome; };
  assert.equal(await back(of(13, { lanterns: [0, 1, 2, 3, 4, 5] })), 'Somebody is holding your valley now. They lit six lanterns of their own, 2 hours ago.'); assert.equal(await back(null), 'Your valley is still here. The next one to play will hold it.');
});

test('a new contract: an old number is not looked up in a sky it was never in', async () => {
  const w = world(() => [200, { ...base, newest: of(13), me: of(12, { holder: of(13) }) }], { sky: '0xold', number: 12 }); await w.v.start(); assert.equal(w.v.welcome, ''); assert.equal(w.v.was, 0); assert.equal(w.kept.number, undefined);
});

test('Sui is gone the whole time: the game is told nothing, tries for a while, and sends it on the next visit', async () => {
  const w = world(dead); await w.v.start(); assert.equal(w.v.below, null); await w.v.keep([0, 1, 2, 3], 5, 5); assert.equal(w.v.state, 'later'); assert.match(w.v.ending, /could not be kept just now/); assert.equal(w.v.where, ''); assert.deepEqual(w.slept, [1, 3, 8, 1, 2, 4, 8, 15]); const { waiting } = w.kept; assert.deepEqual(waiting.lanterns, [0, 1, 2, 3]);
  const next = world((m, q, b) => m === 'GET' ? [200, { ...base, newest: of(13), me: null }] : [200, { ...base, total: 14, me: of(14, { lanterns: b.lanterns }), below: of(13) }], w.kept); await next.v.start();
  assert.equal(next.asked[1][2].ticket, waiting.ticket, 'the same ticket, so it can never be kept twice'); assert.equal(next.v.below.number, 13, 'and the light in his hands stays somebody else\'s'); assert.equal(next.v.welcome, 'Your valley is still here. The next one to play will hold it.'); assert.deepEqual(next.kept, { sky: '0xa', number: 14 });
});

test('Sui is slow: it asks again, and the answer that comes in the end counts', async () => {
  const w = world((m, q, b, n) => n < 3 ? [503, { error: 'Sui is out of reach.' }] : m === 'GET' ? [200, { ...base, newest: of(13), me: null }] : n < 6 ? dead() : [200, { ...base, total: 14, me: of(14), below: of(13) }]);
  await w.v.start(); assert.equal(w.v.below.number, 13); await w.v.keep([0, 1, 2, 3], 0, 0); assert.equal(w.v.state, 'kept'); assert.equal(new Set(w.asked.filter(a => a[0] === 'POST').map(a => a[2].ticket)).size, 1);
});

test('a copy of the game that is not on Sui says nothing about it, and stops asking', async () => {
  const w = world(() => [501, { error: 'The game is not on testnet yet.' }]); await w.v.start(); await w.v.keep([0, 1, 2, 3], 0, 0); assert.deepEqual([w.v.state, w.v.ending, w.v.where, w.asked.length], ['off', '', '', 1]); assert.equal(w.kept.waiting, undefined);
});

test('what the contract refuses is not sent again', async () => {
  const w = world(m => m === 'GET' ? [200, { ...base, newest: of(13), me: null }] : [422, { error: 'no' }]); await w.v.start(); await w.v.keep([0, 1, 2], 0, 0); assert.equal(w.v.state, 'refused'); assert.equal(w.asked.length, 2); assert.equal(w.kept.waiting, undefined);
});

test('the way down starts with the one you hold and ends with the first', async () => {
  const w = world((m, q) => q.startsWith('?from') ? [200, { ...base, valleys: Array.from({ length: Math.min(16, +q.slice(6)) }, (_, k) => +q.slice(6) - k).map(n => n === 9 ? null : of(n)) }] : [200, { ...base, total: 20, newest: of(20), me: null }]);
  await w.v.start(); await w.v.more(); assert.equal(w.v.bottom, false); await w.v.more(); await w.v.more(); assert.equal(w.v.bottom, true); assert.deepEqual(w.v.list.map(b => b.number), Array.from({ length: 20 }, (_, k) => 20 - k).filter(n => n !== 9), 'one that can\'t be read is left out'); assert.equal(w.asked.length, 3);
  assert.equal(w.v.about(of(3)), 'Five lanterns, 2 hours ago'); assert.equal(w.v.about(of(3, { lanterns: [0, 1, 2, 3, 4, 5, 6, 7] })), 'All eight lanterns, 2 hours ago');
});

test('when there are a great many, he falls past most of them, and still ends at the first', async () => {
  const w = world((m, q) => q.startsWith('?from') ? [200, { ...base, valleys: Array.from({ length: Math.min(16, +q.slice(6)) }, (_, k) => of(+q.slice(6) - k)) }] : [200, { ...base, total: 900, newest: of(900), me: null }]);
  await w.v.start(); while (!w.v.list.length || !w.v.bottom) await w.v.more(); assert.deepEqual(w.v.list.map(b => b.number), [...Array.from({ length: 17 }, (_, k) => 900 - k), ...Array.from({ length: 12 }, (_, k) => 12 - k)]);
});

test('how long ago', () => {
  assert.deepEqual([-5, 2e4, 4e4, 9e4, 59 * 6e4, 59.6 * 6e4, 1.4 * H, 23 * H, 25 * H, 80 * H].map(ago), ['a moment ago', 'a moment ago', 'a minute ago', '2 minutes ago', '59 minutes ago', 'an hour ago', 'an hour ago', '23 hours ago', 'a day ago', '3 days ago']); assert.equal(lanterns(1), 'one lantern');
});
