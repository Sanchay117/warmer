// A seat for somebody who can only look at pictures: they play one move at a time, and the game stands still in between.
// Made for tests with somebody who has never seen the game: a fresh AI. It gets what a person gets: the screen, the keys and mouse (or two thumbs), and the sounds written down, since it can't hear. Nothing about how the game works inside.
//   node test/seat.mjs open --port=6001 [--url=http://127.0.0.1:5198/] [--size=1280x720] [--phone] [--out=folder] [--log=file]   opens a seat in a fresh Chrome and keeps it open until Ctrl+C. What the game was really doing goes to the log (moves.log in the folder), for whoever runs the test. The person in the seat shouldn't read it.
//   node test/seat.mjs 6001 "hold 2" "walk w 3 turn 200" "wait 5"   makes a few moves, one after the other, and gives back one picture and what happened
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { isReal, kept, PATTERNS } from './real.mjs';

if (/^\d+$/.test(process.argv[2] ?? '')) { // somebody in the seat makes a move
  const r = await fetch(`http://127.0.0.1:${process.argv[2]}/`, { method: 'POST', body: JSON.stringify(process.argv.slice(3)), signal: AbortSignal.timeout(110000) }).catch(e => ({ text: () => `The seat did not answer: ${e.message}` }));
  console.log(await r.text()); process.exit(0);
}

const opt = Object.fromEntries(process.argv.slice(3).map(a => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true])), wait = ms => new Promise(r => setTimeout(r, ms));
const phone = !!opt.phone, [w, h] = (opt.size ?? (phone ? '390x844' : '1280x720')).split('x').map(Number), port = +(opt.port ?? 6001), out = path.resolve(opt.out === true || !opt.out ? `.shots/seat-${port}` : opt.out), log = path.resolve(opt.log === true || !opt.log ? path.join(out, 'moves.log') : opt.log); fs.mkdirSync(out, { recursive: true }); fs.mkdirSync(path.dirname(log), { recursive: true });
const url = new URL(opt.url ?? 'http://127.0.0.1:5198/'); url.searchParams.set('hold', ''); url.searchParams.set('fps', ''); // hold: it starts standing still. fps: gives this script a way in. The numbers themselves are hidden below.

const real = await isReal(url); if (real) console.log('This may be the real sky, where only people belong. Whoever sits here can play, but their valley is not sent, and the last screen knows no number.');

// ---------- a Chrome nobody has used before ----------
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-seat-')), chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, `--window-size=${w},${h}`, '--use-angle=metal', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const stop = () => { chrome.kill(); setTimeout(() => { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); process.exit(0); }, 600); }; for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, stop); process.on('exit', () => chrome.kill());
const socket = await new Promise((ok, no) => { let text = ''; chrome.stderr.on('data', d => { text += d; const m = text.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('Chrome did not start')), 15000); });
const ws = new WebSocket(socket); await new Promise(r => { ws.onopen = r; }); let id = 0; const waiting = new Map(), problems = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data); if (m.id) { const { ok, no } = waiting.get(m.id); waiting.delete(m.id); return m.error ? no(new Error(m.error.message)) : ok(m.result); }
  if (m.method === 'Fetch.requestPaused' && !(real && kept(send, m.params))) send('Fetch.continueRequest', { requestId: m.params.requestId });
  if (m.method === 'Runtime.exceptionThrown') problems.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text); if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push(m.params.args.map(a => a.value ?? a.description).join(' ')); if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' && !(real && /api\/valley/.test(m.params.entry.url))) problems.push(m.params.entry.text);
};
const call = (method, params, sessionId) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const tab = async () => { const { targetId } = await call('Target.createTarget', { url: 'about:blank' }), { sessionId } = await call('Target.attachToTarget', { targetId, flatten: true }); return (method, params = {}) => call(method, params, sessionId); };
const run = (send, expression) => send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }).then(r => { if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; });
const send = await tab(), desk = await tab(), ask = x => run(send, x); // desk: an empty page to lay the pictures out on
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); if (real) await send('Fetch.enable', PATTERNS);
await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: phone ? 3 : 2, mobile: phone }); if (phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });

// ---------- what they hear, in words ----------
const EAR = `(() => { if (!window.W?.ready) return false; if (window.ear) return true; const s = W.sound, ear = window.ear = { list: [], bed: {}, n: 0 }; document.getElementById('fps').style.display = 'none';
  for (const k of ['note', 'step', 'crack', 'whoosh', 'thud', 'flare', 'creak', 'rumble', 'breathe', 'glitter', 'flutter', 'tone']) { const f = s[k]; s[k] = (...a) => { const o = a[a.length - 1]; ear.list.push([W.G.time + (typeof o?.at === 'number' ? o.at : 0), k, ...a]); return f(...a); }; }
  const mix = s.mix; s.mix = (dt, m) => { ear.n++; for (const k of ['wind', 'giant', 'fire', 'pad', 'choir', 'falls']) ear.bed[k] = (ear.bed[k] ?? 0) + (m[k] ?? 0); return mix(dt, m); }; return true; })()`;
const TAKE = `(() => { const { list, bed, n } = window.ear, now = W.G.time; window.ear.list = list.filter(a => a[0] > now); const b = Object.fromEntries(Object.entries(bed).map(([k, v]) => [k, v / Math.max(1, n)])); window.ear.bed = {}; window.ear.n = 0; return { list: list.filter(a => a[0] <= now), bed: b }; })()`;
const words = ({ list, bed }) => {
  const n = {}, add = k => { n[k] = (n[k] ?? 0) + 1; }; for (const [, k, a, b, c] of list) {
    if (k === 'note') { if (a) add((b?.warm ?? 0) > 0.55 ? 'note, low and warm' : (b?.warm ?? 0) > 0.2 ? 'note, soft' : 'note, thin and glassy'); } else if (k === 'step') add(a === 'ice' ? 'footstep on ice' : 'footstep in snow'); else if (k === 'crack') add(a > 0.6 ? 'a loud crack, like ice breaking' : 'a small crack, like ice'); else if (k === 'whoosh') add('a whoosh'); else if (k === 'thud') add('a thud'); else if (k === 'flare') add('a flame catching'); else if (k === 'creak') add('wood creaking');
    else if (k === 'rumble') add(a > 0.6 ? 'a deep, loud rumble that you feel more than hear' : 'a deep rumble'); else if (k === 'breathe') add(`a slow rush of air, ${c === false ? 'inwards' : 'outwards'}`); else if (k === 'glitter') add('a shower of tiny chimes'); else if (k === 'flutter') add('a great many wings beating'); else if (k === 'tone') { const { f, d = 1, type } = a; add(d > 1.2 && f < 700 ? 'a long, sliding call' : f < 160 ? (d > 0.45 ? 'a deep, soft boom' : 'a soft, low thump') : type === 'square' ? 'a tick' : type === 'sawtooth' ? 'something winding' : d < 0.1 && f > 1200 ? 'a small chirp' : d < 0.1 ? 'a drop of water' : 'a dull pat'); } }
  const many = Object.entries(n).map(([k, c]) => c === 1 || /call|wings|chimes/.test(k) ? k.replace(/^note/, 'one note').replace(/^footstep/, 'a footstep') : `${k} (${c} times)`), under = [bed.wind > 0.5 ? 'strong wind' : bed.wind > 0.12 ? 'wind' : 'hardly any wind']; if (bed.giant > 0.12) under.push('something slow and deep that swells and fades about every nine seconds'); if (bed.falls > 0.06) under.push('falling water'); if (bed.fire > 0.35) under.push('a small fire crackling'); if (bed.pad > 0.16) under.push('a soft held chord'); if (bed.choir > 0.08) under.push('distant voices singing');
  return `${under.join(', ')}. ${many.length ? 'Over it: ' + many.join('; ') + '.' : ''}`;
};

// ---------- hands ----------
const KEYS = { w: ['KeyW', 'w', 87], a: ['KeyA', 'a', 65], s: ['KeyS', 's', 83], d: ['KeyD', 'd', 68], up: ['ArrowUp', 'ArrowUp', 38], down: ['ArrowDown', 'ArrowDown', 40], left: ['ArrowLeft', 'ArrowLeft', 37], right: ['ArrowRight', 'ArrowRight', 39], space: ['Space', ' ', 32], enter: ['Enter', 'Enter', 13], tab: ['Tab', 'Tab', 9], escape: ['Escape', 'Escape', 27] };
const key = (k, type) => { const [code, name, n] = KEYS[k]; return send('Input.dispatchKeyEvent', { type, code, key: name, windowsVirtualKeyCode: n, ...(type === 'keyDown' && k === 'enter' ? { text: '\r' } : type === 'keyDown' && k === 'space' ? { text: ' ' } : {}) }); };
const mouse = (type, x, y, buttons = 0) => send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 });
const fingers = new Map(), touch = type => send('Input.dispatchTouchEvent', { type, touchPoints: [...fingers.values()] }), WAY = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] };
const at = async (a, b) => { // where to press: two numbers in percent of the screen, or the words on a button
  if (b != null && !Number.isNaN(+a)) return { x: +a / 100 * w, y: +b / 100 * h }; const text = a.toLowerCase(); return ask(`(() => { const e = [...document.querySelectorAll('button, a')].find(e => e.offsetParent && getComputedStyle(e).pointerEvents !== 'none' && e.textContent.toLowerCase().includes(${JSON.stringify(text)})); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
};

// ---------- time ----------
const SEEN = `({ words: [['load', 'not'], ['title'], ['word'], ['hint'], ['who'], ['end']].map(([i, not]) => { const e = document.getElementById(i); return (not ? !e.classList.contains('done') : e.classList.contains('on')) ? (() => { const c = e.querySelector('.dot'); if (c) c.textContent = '●'; const t = e.innerText; if (c) c.textContent = ''; return t.replace(/\\s*\\n\\s*/g, ' / ').replace(' ● ', ' (an orange dot) ').trim(); })() : ''; }).filter(Boolean), state: window.W ? W.G.state + (W.G.glide ? ' ' + W.G.glide.w.name : '') + (W.G.omen ? ' omen ' + W.G.omen.n : '') : 'loading', lit: window.W?.G.n ?? 0, at: window.W ? [W.lofi.pos.x, W.lofi.pos.z].map(Math.round) : [], round: document.getElementById('hold').classList.contains('on') })`;
let clock = 0, count = 0, frames = [], texts = []; const mmss = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const ready = async () => { const t = Date.now(); for (let i = 0; !(await ask(EAR).catch(() => false)); i++) { if (i > 400) throw new Error('The game did not start.'); await wait(50); } return (Date.now() - t) / 1000; };
const shoot = async () => { const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); const s = await ask(SEEN); frames.push({ data, t: clock }); for (const x of s.words) if (!texts.some(q => q.x === x)) texts.push({ x, t: clock }); return s; };
// The game runs for so many seconds at its real speed, and is stopped for every picture. during: what the hands do meanwhile, called about 30 times a second.
const pass = async (seconds, every, during) => {
  let left = seconds; while (left > 0.02) { const part = Math.min(every, left), t0 = Date.now(); await ask('W.paused = false'); if (during) while (Date.now() - t0 < part * 1000) { await during((Date.now() - t0) / 1000 + seconds - left); await wait(30); } else await wait(part * 1000); const gone = (Date.now() - t0) / 1000; await ask('W.paused = true'); clock += gone; left -= gone; if (left > 0.02) await shoot(); }
};

const HELP = phone
  ? 'thumb up|down|left|right|up-left|up-right 3 [turn 100]: drag your left thumb that way and keep it there for 3 seconds, and with turn also drag the right thumb 100 pixels sideways (negative: to the left). swipe 100 0: drag the right thumb 100 pixels right and 0 down. press 85 90 2: put a finger at 85% across and 90% down the screen for 2 seconds. tap 50 40, or tap "words on a button". wait 5. look: one sharp picture of the screen. refresh: load the page again.'
  : 'hold 2: hold the space bar for 2 seconds. walk w 3 [turn 200]: hold W (or a, s, d, wa, wd...) for 3 seconds, and with turn also move the mouse 200 pixels sideways meanwhile (negative: to the left). mouse 200 0: move the mouse 200 pixels right and 0 down. click 50 40: click at 50% across and 40% down, or click "words on a button". key enter|tab|escape|space. wait 5. look: one sharp picture of the screen. refresh: load the page again.';
const move = async text => {
  const [verb, ...a] = text.match(/"[^"]*"|\S+/g).map(x => x.replace(/^"|"$/g, '')), secs = v => Math.max(0.1, Math.min(12, +v || 1)), px = i => { const k = a.indexOf('turn'); return k >= 0 ? +a[k + 1] || 0 : 0; }, step = s => Math.max(0.75, s / (phone ? 8.5 : 6.5));
  if (verb === 'look') return 'look'; if (verb === 'refresh') { await send('Page.reload'); await wait(300); await ready(); await ask('W.paused = true'); return; }
  if (verb === 'wait') { const s = secs(a[0]); return pass(s, step(s)); }
  if (!phone && verb === 'hold') { const s = secs(a[0]); await key('space', 'keyDown'); await pass(s, step(s)); return key('space', 'keyUp'); }
  if (!phone && verb === 'key' && KEYS[a[0]]) { await key(a[0], 'keyDown'); await pass(0.15, 1); await key(a[0], 'keyUp'); return pass(0.8, 1); }
  if (!phone && (verb === 'mouse' || verb === 'walk')) { // the mouse is dragged, which works whether or not the browser has taken it
    const s = verb === 'walk' ? secs(a[1]) : 0.6, dx = verb === 'walk' ? px() : +a[0] || 0, dy = verb === 'walk' ? 0 : +a[1] || 0, held = verb === 'walk' ? (KEYS[a[0]] ? [a[0]] : [...(a[0] ?? 'w')].filter(k => KEYS[k])) : []; for (const k of held) await key(k, 'keyDown'); const x0 = w / 2 - dx / 2, y0 = h / 2 - dy / 2; if (dx || dy) await mouse('mousePressed', x0, y0, 1);
    await pass(s, verb === 'walk' ? Math.max(1.6, s / 3.5) : 1, dx || dy ? t => { const e = Math.min(1, t / (s * 0.9)); return mouse('mouseMoved', x0 + dx * e, y0 + dy * e, 1); } : null); if (dx || dy) { await mouse('mouseMoved', x0 + dx, y0 + dy, 1); await mouse('mouseReleased', x0 + dx, y0 + dy, 0); } for (const k of held) await key(k, 'keyUp'); return pass(0.15, 1);
  }
  if (!phone && verb === 'click') { const p = await at(a[0], a[1]); if (!p) return `There is no button that says "${a[0]}".`; await mouse('mouseMoved', p.x, p.y); await mouse('mousePressed', p.x, p.y, 1); await pass(0.1, 1); await mouse('mouseReleased', p.x, p.y, 0); await wait(700); await ready(); await ask('W.paused = true'); return pass(1, 1); }
  if (phone && (verb === 'press' || verb === 'tap')) { const p = await at(a[0], a[1]); if (!p) return `There is no button that says "${a[0]}".`; const s = verb === 'press' ? secs(a[2]) : 0.12; fingers.set(1, { id: 1, x: p.x, y: p.y }); await touch('touchStart'); await pass(s, step(s)); fingers.delete(1); await touch('touchEnd'); await wait(700); await ready(); await ask('W.paused = true'); return pass(0.6, 1); }
  if (phone && (verb === 'thumb' || verb === 'swipe')) {
    const s = verb === 'thumb' ? secs(a[1]) : 0.6, dx = verb === 'thumb' ? px() : +a[0] || 0, dy = verb === 'thumb' ? 0 : +a[1] || 0, way = verb === 'thumb' ? (a[0] ?? 'up').split('-').reduce((q, k) => [q[0] + (WAY[k]?.[0] ?? 0), q[1] + (WAY[k]?.[1] ?? 0)], [0, 0]) : null, l = way ? Math.hypot(...way) || 1 : 1, L = { id: 1, x: w * 0.25, y: h * 0.72 }, R = { id: 2, x: w * 0.72 - dx / 2, y: h * 0.42 - dy / 2 };
    if (way) { fingers.set(1, L); await touch('touchStart'); fingers.set(1, { ...L, x: L.x + way[0] / l * 60, y: L.y + way[1] / l * 60 }); await touch('touchMove'); } if (dx || dy) { fingers.set(2, R); await touch('touchStart'); }
    await pass(s, way ? Math.max(1.6, s / 3.5) : 1, dx || dy ? t => { const e = Math.min(1, t / (s * 0.9)); fingers.set(2, { ...R, x: R.x + dx * e, y: R.y + dy * e }); return touch('touchMove'); } : null); fingers.clear(); await touch('touchEnd'); return pass(0.15, 1);
  }
  return `"${text}" is not a move. ${HELP}`;
};

// ---------- one picture for what happened ----------
// Small pictures of how it went, in order, and the screen as it is now in large. The number is how long they have been playing.
const lay = async (list, only) => {
  const wide = w > h, big = only ? (wide ? 1560 : 720) : wide ? 1024 : 400, bh = Math.round(big * h / w), most = wide ? 6 : 8, past = list.slice(0, -1), small = past.length <= most ? past : Array.from({ length: most }, (_, k) => past[Math.round(k * (past.length - 1) / (most - 1))]), sw = only ? 0 : wide ? 512 : 200, sh = Math.round(sw * h / w), cols = wide ? 2 : 4, rows = only ? 0 : Math.ceil(small.length / cols);
  const W = only || wide ? big : (rows ? cols * sw : 0) + big, H = only ? bh : wide ? rows * sh + bh : Math.max(rows * sh, bh), all = [...(only ? [] : small.map((f, k) => ({ ...f, x: (k % cols) * sw, y: Math.floor(k / cols) * sh, w: sw, h: sh }))), { ...list.at(-1), x: only || wide ? 0 : rows ? cols * sw : 0, y: only || !wide ? 0 : rows * sh, w: big, h: bh, now: true }].map(({ t, ...f }) => ({ ...f, label: mmss(t) + (f.now ? ' now' : '') }));
  return run(desk, `(async () => { const c = document.createElement('canvas'); c.width = ${W}; c.height = ${H}; const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); for (const f of ${JSON.stringify(all)}) { const i = new Image(); i.src = 'data:image/jpeg;base64,' + f.data; await i.decode(); g.imageSmoothingQuality = 'high'; g.drawImage(i, f.x, f.y, f.w, f.h); g.strokeStyle = '#555'; g.strokeRect(f.x + 0.5, f.y + 0.5, f.w - 1, f.h - 1); g.font = '13px sans-serif'; g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(f.x + 1, f.y + 1, g.measureText(f.label).width + 10, 19); g.fillStyle = '#fff'; g.fillText(f.label, f.x + 6, f.y + 15); } return c.toDataURL('image/jpeg', 0.84).split(',')[1]; })()`);
};
const turn = async moves => {
  if (!moves.length) return HELP; frames = []; texts = []; const said = []; let only = false, before = await ask(SEEN).catch(() => ({ state: '?' })); for (const [k, m] of moves.slice(0, 5).entries()) { if (k) await shoot(); const r = await move(m); if (r === 'look') only = moves.length === 1; else if (typeof r === 'string') said.push(r); } if (moves.length > 5) said.push('Only the first five moves were made.');
  await wait(500); const s = await shoot(), heard = await ask(TAKE), file = path.join(out, `${String(++count).padStart(3, '0')}.jpg`); fs.writeFileSync(file, Buffer.from(await lay(frames, only), 'base64')); fs.copyFileSync(file, path.join(out, 'now.jpg')); // half a second for words that are fading in or out
  fs.appendFileSync(log,`${mmss(clock)}  ${moves.join(' | ')}\n        ${before.state} -> ${s.state}, ${s.lit} lit, at ${s.at}${texts.length ? '\n        ' + texts.map(q => `[${mmss(q.t)}] ${q.x}`).join('\n        ') : ''}${problems.length ? '\n        PROBLEMS ' + problems.splice(0).join(' ; ') : ''}\n`);
  return [...said, `Picture ${path.basename(file, '.jpg')}, which is now ${path.join(out, 'now.jpg')}`,`Time played: ${mmss(clock)}`, texts.length ? `Words on the screen: ${texts.map(q => `[${mmss(q.t)}] ${q.x}`).join('  ')}` : 'No words on the screen.', only ? '' : `What you hear: ${words(heard)}`].filter(Boolean).join('\n');
};

await send('Page.navigate', { url: url.href }); const took = await ready(); await ask('W.paused = true'); fs.writeFileSync(log,`${new Date().toISOString()}  ${url.origin}  ${w} x ${h}${phone ? ' phone' : ''}, loaded in ${took.toFixed(1)} s, level ${await ask('W.view.level')}\n`);
let busy = Promise.resolve(); http.createServer((req, res) => { let b = ''; req.on('data', d => { b += d; }).on('end', () => { busy = busy.then(async () => { let t; try { t = await turn(JSON.parse(b || '[]')); } catch (e) { t = `Something went wrong in the seat, not in the game: ${e.message}`; } res.end(t + '\n'); }); }); }).listen(port, '127.0.0.1', () => console.log(`The seat is open on ${port}. The page said "Loading" for ${took.toFixed(1)} s.`));
