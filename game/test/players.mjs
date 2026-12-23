// Robot players, each with their own browser storage, play the real game against a private Sui network. Sui goes slow and
// falls over on the way. First, in another window: sui start --with-faucet --force-regenesis. Then: node test/players.mjs
// It makes a new valley, starts its own copy of the game, and runs Firefox without a window in a throwaway profile.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'vite';

const game = path.resolve(import.meta.dirname, '..'), wait = ms => new Promise(r => setTimeout(r, ms)), began = performance.now();
execFileSync('node', ['tools/valley.mjs', 'local'], { cwd: game, stdio: ['ignore', 'ignore', 'inherit'] });

// Everything the game's server says to Sui goes through here, so Sui can be made slow, or unreachable
let mode = 'up'; const open = new Set(), sui = m => { mode = m; for (const s of open) s.destroy(); open.clear(); };
const relay = net.createServer(c => {
  if (mode === 'down') return c.destroy(); const s = net.connect(9000, '127.0.0.1');
  for (const [a, b] of [[c, s], [s, c]]) { open.add(a); a.on('error', () => {}).on('close', () => { open.delete(a); b.destroy(); }).on('data', d => mode === 'slow' ? setTimeout(() => b.writable && b.write(d), 5000) : b.write(d)); }
}).listen(9100, '127.0.0.1');
process.env.WARMER_URL = 'http://127.0.0.1:9100';
const site = await createServer({ root: game, logLevel: 'error', server: { port: 5201, strictPort: true } }); await site.listen(); const url = 'http://127.0.0.1:5201/';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-')), prefs = { 'media.volume_scale': '0.0', 'browser.shell.checkDefaultBrowser': false, 'datareporting.policy.dataSubmissionEnabled': false, 'app.update.enabled': false, 'browser.aboutwelcome.enabled': false, 'dom.min_background_timeout_value': 4, 'dom.timeout.enable_budget_timer_throttling': false, 'layout.throttled_frame_rate': 60 }; // the last three keep tabs in the background at full speed
fs.writeFileSync(path.join(dir, 'user.js'), Object.entries(prefs).map(([k, v]) => `user_pref("${k}", ${JSON.stringify(v)});`).join('\n'));
const firefox = spawn(process.env.FIREFOX ?? '/Applications/Firefox.app/Contents/MacOS/firefox', ['--headless', '--no-remote', '--profile', dir, '--remote-debugging-port', '9334', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
let said = ''; firefox.stderr.on('data', d => { said += d; }); for (let k = 0; k < 100 && !said.includes('WebDriver BiDi listening'); k++) await wait(150);
const ws = new WebSocket('ws://127.0.0.1:9334/session'), waiting = new Map(), complaints = []; let id = 0; await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(Error('Firefox did not start')); });
ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { waiting.get(m.id)?.(m); waiting.delete(m.id); } else if (m.method === 'log.entryAdded' && m.params.level === 'error') complaints.push(m.params.text); };
const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, m => m.type === 'error' ? no(Error(`${method}: ${m.message}`)) : ok(m.result)); ws.send(JSON.stringify({ id, method, params })); });
await send('session.new', { capabilities: {} }); await send('session.subscribe', { events: ['log.entryAdded'] });

const player = async () => {
  const { userContext } = await send('browser.createUserContext'), { context } = await send('browsingContext.create', { type: 'tab', userContext });
  const js = async code => { const r = await send('script.evaluate', { expression: `(async () => { const sleep = ms => new Promise(r => setTimeout(r, ms)), text = id => document.getElementById(id).innerText.replace(/\\s+/g, ' ').trim(); ${code} })().then(JSON.stringify)`, target: { context }, awaitPromise: true, resultOwnership: 'none' }); if (r.type === 'exception') throw Error(r.exceptionDetails.text); return r.result.value && JSON.parse(r.result.value); };
  return {
    js, go: to => send('browsingContext.navigate', { context, url: to, wait: 'complete' }),
    // at: 'ride' starts at the sled, which is all a walk needs. Without it he plays from the ice.
    async open(at) { await this.go(`${url}?hold&level=0${at ? `&at=${at}` : ''}`); return js(`for (let k = 0; !(window.W?.dev && W.before); k++) { if (k > 400) throw Error('did not start'); await sleep(50); } const b = W.before; return { beat: W.G.beat, follows: b.number ?? null, sui: b.sui, ours: !!b.ours, own: !!b.own, steps: b.steps.length, prints: W.trail.list.length, visit: W.G.beat === 'visit' ? text('visit') : null };`); },
    walk: () => js(`return W.dev.run(430, { until: 'words' });`), // all the way back, up to the moment before he sits down for good
    stay: () => js(`const log = W.dev.run(430, { until: 'after' }), words = text('left'); return { log, words, beat: W.G.beat };`),
    end: hurry => js(`if (${!!hurry}) { const st = window.setTimeout; window.setTimeout = (f, ms) => st(f, ms / 20); } for (let k = 0; k < 600 && W.G.saved.state === 'sending'; k++) await new Promise(r => requestAnimationFrame(r)); W.dev.run(60, { until: 'end' }); await sleep(200); const { state, walk } = W.G.saved; return { state, number: walk?.number ?? null, found: walk?.found ?? null, ahead: walk?.ahead ?? null, line: document.querySelector('#end p').innerText, button: text('again'), small: [...document.querySelectorAll('#end small')].map(e => e.innerText).join(' ') };`),
  };
};
const valley = async () => (await fetch(`${url}api/valley`)).json(), told = [], check = async (name, fn) => { const t = performance.now(); let why = ''; try { await fn(); } catch (e) { why = e.message; } sui('up'); told.push(!why); console.log(`${why ? 'NOT OK' : 'ok    '} ${name} (${((performance.now() - t) / 1000).toFixed(1)} s)${why ? '\n       ' + why.replaceAll('\n', '\n       ') : ''}`); };

const [ann, bo, cy, di, ed, flo] = await Promise.all(Array.from({ length: 6 }, player));
await check('Ann plays from the ice, follows our walk and stays', async () => {
  const o = await ann.open(); assert.deepEqual([o.beat, o.follows, o.ours, o.prints], ['ice', 0, true, o.steps]);
  const s = await ann.stay(); assert.equal(s.beat, 'after', s.log.join(', ')); assert.match(s.words, /I kept it lit for you.*waited/);
  const e = await ann.end(); assert.deepEqual([e.state, e.number, e.found, e.ahead, e.button], ['kept', 1, 0, 0, 'Wake up as them']); assert.match(e.line, /^Whoever plays next/); assert.match(e.small, /were ours, left there to begin with.*kept on Sui/);
});
await check('Ann comes back and sees her own mound. Bo follows her footprints and frees her', async () => {
  const [a, b] = await Promise.all([ann.open(), bo.open('ride')]); assert.deepEqual([a.beat, a.follows, a.own], ['visit', 1, true]); assert.match(a.visit, /You are still sitting here.*Nobody has come yet/); assert.deepEqual([b.follows, b.ours, b.own], [1, false, false]);
  const [on, s] = await Promise.all([ann.js(`W.dev.run(12, { until: 'ice' }); return [W.G.beat, W.lofi.group.visible];`), bo.stay()]); assert.deepEqual(on, ['ice', true]); assert.match(s.words, /Someone did this for me/);
  const e = await bo.end(); assert.deepEqual([e.state, e.number, e.found, e.ahead], ['kept', 2, 1, 0]); assert.match(e.small, /a real player's\. They had waited/);
});
await check('Ann hears once that someone came. Cy and Di both reach Bo: Di sits down first, so Cy waits behind her', async () => {
  const [a, ...both] = await Promise.all([ann.open(), cy.open('ride'), di.open('ride')]); assert.equal(a.beat, 'visit'); assert.match(a.visit, /Someone turned around for you.*You had waited.*Now they are the one sitting here/); assert.deepEqual(both.map(o => o.follows), [2, 2]);
  const [twice] = await Promise.all([ann.open(), cy.walk(), di.walk()]); assert.equal(twice.beat, 'ice'); await di.stay(); const d = await di.end(); await cy.stay(); const c = await cy.end();
  assert.deepEqual([d.number, d.found, d.ahead], [3, 2, 0]); assert.deepEqual([c.number, c.found, c.ahead, c.button], [4, null, 1, 'Wake again']); assert.match(c.line, /^Someone will wake/); assert.match(c.small, /just before you.*One person is waiting ahead of you/);
});
await check('Ed plays while Sui is slow, then gone. His walk goes up when he comes back', async () => {
  sui('slow'); const o = await ed.open('ride'); assert.deepEqual([o.sui, o.prints > 150], [false, true]); sui('down'); await ed.stay(); const e = await ed.end(true);
  assert.equal(e.state, 'later'); assert.match(e.small, /could not reach Sui this time.*safe in this browser/); assert.equal(e.line, 'Your fire is lit.');
  sui('up'); const b = await ed.open(); assert.equal(b.beat, 'visit'); assert.deepEqual([(await valley()).total, await ed.js(`return [localStorage['warmer.left'] ?? null, W.before.me.number];`)], [6, [null, 5]]);
});
await check('Flo closes the page the moment she sits down, and her walk is there, once. Bo walks on and leaves nothing', async () => {
  await Promise.all([flo.open('ride'), bo.open('ride')]); const on = bo.js(`W.dev.run(430, { stay: false, until: 'end' }); return [W.G.beat, W.G.saved ?? null, text('end')];`); await flo.stay(); await flo.go('about:blank'); const [beat, saved, text] = await on;
  assert.deepEqual([beat, saved], ['end', null]); assert.match(text, /The fire is still burning/); await wait(800); const v = await valley(); assert.deepEqual([v.total, v.first], [7, 4]);
  const o = await flo.open(); assert.equal(o.beat, 'visit'); assert.deepEqual([(await valley()).total, await flo.js('return W.before.me.number;')], [7, 6]);
});
await check('no errors in the browser', async () => assert.deepEqual([...new Set(complaints)].filter(c => !/api\/valley|Cross-Origin|NetworkError/.test(c)), []));

console.log(`${told.filter(Boolean).length} of ${told.length} in ${((performance.now() - began) / 1000).toFixed(0)} s`);
ws.close(); firefox.kill(); relay.close(); sui('down'); await site.close(); await wait(700); fs.rmSync(dir, { recursive: true, force: true }); process.exit(told.every(Boolean) ? 0 : 1);
