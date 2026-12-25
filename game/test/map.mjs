// Looking closer in the map, the way people do it: with short taps. In a real Chrome, with real keys and a real thumb.
// Usage: node test/map.mjs [http://127.0.0.1:5199/]   The game has to be running (pnpm dev), and there has to be a valley to look into, so the private network, too.
// On 25 December somebody needed three tries. W had to be held for 0.2 seconds, which a tap isn't, and only counted once the map was all the way up. My own test held it for 0.7 seconds and never noticed.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { isReal, kept, PATTERNS } from './real.mjs';

const url = new URL(process.argv[2] ?? 'http://127.0.0.1:5199/'), wait = ms => new Promise(r => setTimeout(r, ms)); url.search = '?fps&at=after&lit=6'; const real = await isReal(url);
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-map-')), chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--use-angle=metal', '--no-first-run', '--no-default-browser-check', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
process.on('exit', () => { chrome.kill(); try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* Chrome is still writing there */ } }); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
const ws = new WebSocket(await new Promise((ok, no) => { let text = ''; chrome.stderr.on('data', d => { text += d; const m = text.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('Chrome did not start')), 15000); })); await new Promise(r => { ws.onopen = r; });
let id = 0, session; const waiting = new Map(); ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const { ok, no } = waiting.get(m.id); waiting.delete(m.id); if (m.error) no(new Error(m.error.message)); else ok(m.result); } else if (m.method === 'Fetch.requestPaused' && !(real && kept(send, m.params))) send('Fetch.continueRequest', { requestId: m.params.requestId }); };
const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId: session })); });
const ask = async expression => (await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })).result.value;
const open = async phone => {
  session = undefined; const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); ({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true })); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); if (real) await send('Fetch.enable', PATTERNS);
  await send('Emulation.setDeviceMetricsOverride', { width: phone ? 390 : 1024, height: phone ? 664 : 768, deviceScaleFactor: 2, mobile: !!phone }); if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await send('Page.navigate', { url: url.href }); for (let i = 0; i < 300 && !await ask("!!(window.W?.ready && W.G.state === 'play' && W.G.t > 1.2 && W.valleys.below)").catch(() => false); i++) await wait(100); return targetId;
};
const KEY = { W: ['KeyW', 'w', 87], up: ['ArrowUp', 'ArrowUp', 38], Space: ['Space', ' ', 32] }, key = (type, k) => { const [code, name, n] = KEY[k]; return send('Input.dispatchKeyEvent', { type, code, key: name, windowsVirtualKeyCode: n }); }, down = k => key('keyDown', k), up = k => key('keyUp', k), tap = async (k, ms = 80) => { await down(k); await wait(ms); await up(k); };
const thumb = async (type, touchPoints) => send('Input.dispatchTouchEvent', { type, touchPoints });

const cases = [
  ['map open, W tapped for 80 ms', true, async () => { await down('Space'); await wait(2200); await tap('W'); }],
  ['map open, W tapped for 15 ms', true, async () => { await down('Space'); await wait(2200); await tap('W', 15); }],
  ['map open, arrow key', true, async () => { await down('Space'); await wait(2200); await tap('up'); }],
  ['W tapped before the map is open', true, async () => { await down('Space'); await wait(450); await tap('W'); }],
  ['W tapped, and Space let go right after', true, async () => { await down('Space'); await wait(1500); await tap('W', 60); await wait(40); await up('Space'); }],
  ['W tapped early, and Space let go right after', true, async () => { await down('Space'); await wait(500); await tap('W', 60); await wait(40); await up('Space'); }],
  ['W still down from walking: nothing', false, async () => { await down('W'); await wait(700); await down('Space'); await wait(3000); }],
  ['W still down from walking, then pressed again', true, async () => { await down('W'); await wait(700); await down('Space'); await wait(1500); await up('W'); await wait(120); await tap('W'); }],
  ['only Space, held for a while: nothing', false, async () => { await down('Space'); await wait(3000); }],
  ['Space let go, then W to walk on: nothing', false, async () => { await down('Space'); await wait(1600); await up('Space'); await wait(250); await down('W'); await wait(900); await up('W'); }],
  ['phone: right thumb holds, left thumb flicks up', true, async () => { const b = await ask("(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById('hold').getBoundingClientRect())"), R = { id: 2, ...b }, L = { id: 1, x: 100, y: 480 }; await thumb('touchStart', [R]); await wait(2000); await thumb('touchStart', [R, L]); await wait(30); for (const d of [20, 45, 70]) { await thumb('touchMove', [R, { ...L, y: L.y - d }]); await wait(16); } await thumb('touchEnd', [R]); }, true],
];
let wrong = 0; for (const [name, goes, act, phone] of cases) {
  const targetId = await open(phone); await act(); let took = null; const t0 = Date.now(); while (Date.now() - t0 < 2500) { if (await ask("W.G.state === 'fall'")) { took = Date.now() - t0; break; } await wait(20); }
  const ok = goes === (took != null); if (!ok) wrong++; console.log(`${ok ? 'ok   ' : 'WRONG'} ${name}: ${took != null ? `goes in, ${took} ms after the last key` : `stays (${await ask("W.G.state + (W.G.map ? ', map open' : '')")})`}`); const s = session; session = undefined; await send('Target.closeTarget', { targetId }); session = s;
}
console.log(wrong ? `${wrong} wrong` : 'all right'); process.exit(wrong ? 1 : 0);
