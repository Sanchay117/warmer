// What the page does with good answers, slow ones and none at all. No network here: the server is a function that says what it is told to.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeValleys, ago, lanterns } from '../src/hands/valleys.js';

const NOW = 1_800_000_000_000, H = 36e5, of = (number, over = {}) => ({ number, id: `0x${number}`, see: null, lanterns: [0, 1, 2, 3, 4], x: 10, z: -20, since: NOW - 2 * H, ours: number === 1, heldSince: null, ...over });
const world = (answer, saved = {}) => { // answer(method, query, body) gives [status, body], or throws like a dead connection
  const asked = [], slept = []; let kept = saved; const store = { get: () => structuredClone(kept), set: v => { kept = structuredClone(v); } };
  const v = makeValleys({ store, clock: () => NOW, pause: async s => { slept.push(s); }, ask: async (url, opt = {}) => { const q = url.replace('/api/valley', ''), body = opt.body && JSON.parse(opt.body); asked.push([opt.method ?? 'GET', q, body]); const [status, json] = await answer(opt.method ?? 'GET', q, body, asked.length); return new Response(JSON.stringify(json), { status }); } });
  return { v, asked, slept, answer, get kept() { return kept; } };
};
const base = { net: 'testnet', sky: '0xa', now: NOW, total: 13 }, dead = () => { throw TypeError('fetch failed'); };

test('the first visit: the newest valley is in his hands, and nothing is said', async () => {
  const w = world(() => [200, { ...base, newest: of(13), me: null }]); await w.v.start(); assert.equal(w.v.below.number, 13); assert.equal(w.v.welcome, ''); assert.equal(w.v.ending, ''); assert.deepEqual(w.asked, [['GET', '', undefined]]);
});

test('closing your hands sends the lanterns in order and whole metres, and the end says whose valley you hold', async () => {
  const w = world((m, q, b) => m === 'GET' ? [200, { ...base, newest: of(13), me: null }] : [200, { ...base, total: 15, me: of(15, { lanterns: b.lanterns }), below: of(14, { lanterns: [0, 1, 2, 3], since: NOW - 5 * 6e4 }) }]);
  await w.v.start(); await w.v.keep([4, 0, 7, 2], 12.4, -33.6, 'AAAA'); const [, , sent] = w.asked[1]; assert.deepEqual([sent.lanterns, sent.x, sent.z, sent.path, atob(sent.ticket).length], [[4, 0, 7, 2], 12, -34, 'AAAA', 16]);
  assert.equal(w.v.ending, 'Your valley is number 15. In your hands is number 14. Somebody lit four lanterns there, 5 minutes ago. Whoever plays next will hold yours.', 'somebody finished in between, so it is 14 and not 13'); assert.match(w.v.where, /^Every valley is kept on Sui, on its test network, and belongs to the one that came after it\.$/); assert.deepEqual(w.kept, { sky: '0xa', number: 15 });
});

test('holding ours, or your own from before, is said as it is', async () => {
  const at = async (below, was) => { const w = world(m => m === 'GET' ? [200, { ...base, newest: below, me: was ? of(was, { holder: null }) : null }] : [200, { ...base, me: of(below.number + 1), below }], was ? { sky: '0xa', number: was } : {}); await w.v.start(); await w.v.keep([0, 1, 2, 3], 0, 0); return w.v.ending; };
  assert.match(await at(of(1)), /In your hands is number 1\. We lit that one ourselves/); assert.match(await at(of(9), 9), /In your hands is number 9, your own, from 2 hours ago\./);
  assert.match(await at(of(9, { lanterns: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9], summer: NOW })), /Somebody lit all ten lanterns there, 2 hours ago, and then summer came\. Whoever/, 'he has just seen it in the snow');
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
  assert.equal(w.v.about(of(3)), 'Five lanterns, 2 hours ago'); assert.equal(w.v.about(of(3, { lanterns: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] })), 'All ten lanterns, 2 hours ago');
});

test('when there are a great many, he falls past most of them, and still ends at the first', async () => {
  const w = world((m, q) => q.startsWith('?from') ? [200, { ...base, valleys: Array.from({ length: Math.min(16, +q.slice(6)) }, (_, k) => of(+q.slice(6) - k)) }] : [200, { ...base, total: 900, newest: of(900), me: null }]);
  await w.v.start(); while (!w.v.list.length || !w.v.bottom) await w.v.more(); assert.deepEqual(w.v.list.map(b => b.number), [...Array.from({ length: 17 }, (_, k) => 900 - k), ...Array.from({ length: 12 }, (_, k) => 12 - k)]);
});

// A small server with a memory: it keeps valleys and summers the way the real one does
const memory = (first = 13) => { let me = null; return (m, q, b) => { if (m === 'GET') return [200, { ...base, total: first, newest: of(first), me: null }]; if (b.summer) { if (!me || me.ticket !== b.ticket) return [422, { error: 'No valley came from this ticket.' }]; me = { ...me, lanterns: [...me.lanterns, ...b.summer], summer: NOW }; return [200, { ...base, total: first + 1, me }]; } me = of(first + 1, { lanterns: b.lanterns, ticket: b.ticket, summer: null, since: NOW }); return [200, { ...base, total: first + 1, me, below: of(first) }]; }; };

test('all ten: the lanterns lit after the ending bring summer to the valley you left', async () => {
  const w = world(memory()); await w.v.start(); const closing = w.v.keep([4, 0, 7, 2], 0, 0); await w.v.thaw([1, 3, 5, 6, 8, 9]); await closing; // he may be so quick that the valley is still on its way
  assert.deepEqual(w.asked.slice(1).map(a => [a[2].lanterns, a[2].summer]), [[[4, 0, 7, 2], undefined], [undefined, [1, 3, 5, 6, 8, 9]]]); assert.equal(w.asked[1][2].ticket, w.asked[2][2].ticket); assert.match(w.v.ending, /^Your valley is number 14, and it is summer there now\. In your hands is number 13\./); assert.deepEqual(w.kept, { sky: '0xa', number: 14 });
  const none = world(memory()); await none.v.start(); await none.v.keep([4, 0, 7, 2], 0, 0); await none.v.thaw([]); assert.equal(none.asked.length, 2, 'nothing was lit late, so there is nothing to send');
});

test('a summer that could not be sent goes on the next visit', async () => {
  const good = memory(); let down = false; const w = world((...a) => down ? dead() : good(...a)); await w.v.start(); await w.v.keep([4, 0, 7, 2], 0, 0); down = true; await w.v.thaw([1, 3, 5, 6, 8, 9]); assert.equal(w.v.state, 'kept'); const { waiting } = w.kept; assert.deepEqual([waiting.summer, waiting.lanterns], [[1, 3, 5, 6, 8, 9], undefined]);
  down = false; const next = world(good, w.kept); await next.v.start(); assert.deepEqual(next.asked[1][2], waiting); assert.equal(next.kept.waiting, undefined); assert.equal(next.kept.number, 14);
});

test('neither the valley nor its summer could be sent: first the one, then the other', async () => {
  const w = world(dead); await w.v.start(); await w.v.keep([4, 0, 7, 2], 0, 0, 'AAAA'); await w.v.thaw([1, 3, 5, 6, 8, 9]); const next = world(memory(), w.kept); await next.v.start();
  assert.deepEqual(next.asked.slice(1).map(a => [a[2].lanterns, a[2].path, a[2].summer]), [[[4, 0, 7, 2], 'AAAA', undefined], [undefined, undefined, [1, 3, 5, 6, 8, 9]]]); assert.deepEqual(next.kept, { sky: '0xa', number: 14 }); assert.equal(next.v.welcome, 'Your valley is still here. The next one to play will hold it.');
});

test('sent here by somebody: they are greeted, and told where that valley is', async () => {
  const come = async (light, first = 13) => { const w = world(memory(first)), v = makeValleys({ light, store: { get: () => ({}), set() { } }, clock: () => NOW, pause: async () => { }, ask: async (url, opt = {}) => { const [status, json] = await w.answer(opt.method ?? 'GET', url, opt.body && JSON.parse(opt.body)); return new Response(JSON.stringify(json), { status }); } }); await v.start(); const hello = v.welcome; await v.keep([0, 1, 2, 3], 0, 0); return [hello, v.ending, v]; };
  const [hello, ending, v] = await come(13); assert.equal(hello, 'Somebody left a light on for you.'); assert.match(ending, /In your hands is number 13, the light somebody left on for you\. Whoever plays next will hold yours\./); assert.match(v.about(of(13)), /\. The light somebody left on for you\.$/);
  assert.match((await come(11))[1], /The light somebody left on for you is number 11, two valleys further down\./); assert.match((await come(12))[1], /number 12, one valley further down\./); assert.deepEqual([(await come(99))[0], (await come(0))[0], (await come(-4))[0]], ['', '', ''], 'a number that does not exist is not believed');
  assert.equal(v.link('https://warmer.example/?light=3&fps#x'), 'https://warmer.example/?light=14'); const off = world(() => [501, {}]); await off.v.start(); assert.equal(off.v.link('https://warmer.example/?light=3'), 'https://warmer.example/', 'without a valley of your own it is only the game');
});

test('how long ago', () => {
  assert.deepEqual([-5, 2e4, 4e4, 9e4, 59 * 6e4, 59.6 * 6e4, 1.4 * H, 23 * H, 25 * H, 80 * H].map(ago), ['a moment ago', 'a moment ago', 'a minute ago', '2 minutes ago', '59 minutes ago', 'an hour ago', 'an hour ago', '23 hours ago', 'a day ago', '3 days ago']); assert.equal(lanterns(1), 'one lantern');
});
