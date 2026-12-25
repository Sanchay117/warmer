// Plays the whole game in a real Chrome, in real time, with real key presses, and says how smooth it was.
// Usage: node test/play.mjs [--url=http://127.0.0.1:5199/] [--level=3] [--goal=4] [--shots=name] [--size=1280x720] [--at=play] [--until=mirror] [--phone] [--sound=name] [--to=flake,ship,water] [--then=map,fall,on] [--deep] [--sui=slow|lost|gone|off]
// The game has to be running already (pnpm dev). A whole game takes four minutes, and with --then=on it goes on to light the other six and brings the summer, which takes about four more; --at and --until play one part of it (--until=2 stops after the second lantern). Pictures go to .shots/, which git ignores. They cost a few frames, so take them in a separate run from the timing. --sound keeps what it sounded like there too, as a file anyone can play. Left to itself it always walks to the nearest dark lantern, but to the two hidden ones only after the ending. --to picks the lanterns it walks to first: whale, light, ship, door, tree, yetis, carousel, water, town or phone. Between those it can also walk to what else lies about: flake, bug, seed (and that one carries it off) or hair. --then says what it presses on the last screen, one after the other: fall (Look closer), on (Walk on, and first it looks at the map, as it is told to), map (Walk on, and from the map it falls into its own valley). --deep falls all the way to the first valley before it comes back up. --phone plays in a phone-sized window, with two thumbs instead of keys. --sui makes every answer about the valleys take 7 seconds (slow), stop coming after the first (lost), never come (gone), or say that this copy isn't on Sui (off).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const opt = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')).map(([k, ...v]) => [k, v.join('=') || true]));
const [w, h] = (opt.size ?? (opt.phone ? '390x844' : '1280x720')).split('x').map(Number), goal = +(opt.goal ?? 4), wait = ms => new Promise(r => setTimeout(r, ms));
const url = new URL(opt.url ?? 'http://127.0.0.1:5199/'); url.searchParams.set('fps', ''); for (const k of ['level', 'at', 'lit']) if (opt[k]) url.searchParams.set(k, opt[k]);
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'warmer-')), chrome = spawn(process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, `--window-size=${w},${h}`, '--use-angle=metal', '--no-first-run', '--no-default-browser-check', '--mute-audio', '--autoplay-policy=no-user-gesture-required', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
process.on('exit', () => { chrome.kill(); try { fs.rmSync(home, { recursive: true, force: true }); } catch { /* Chrome is still writing there */ } }); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1)); // also when this script itself fails, or is stopped
const stop = code => { chrome.kill(); setTimeout(() => { fs.rmSync(home, { recursive: true, force: true, maxRetries: 5 }); process.exit(code); }, 600); };

const socket = await new Promise((ok, no) => { let text = ''; chrome.stderr.on('data', d => { text += d; const m = text.match(/DevTools listening on (ws:\S+)/); if (m) ok(m[1]); }); setTimeout(() => no(new Error('Chrome did not start')), 15000); });
const ws = new WebSocket(socket); await new Promise(r => { ws.onopen = r; });
let id = 0, asked = 0, session; const waiting = new Map(), problems = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data); if (m.id) { const { ok, no } = waiting.get(m.id); waiting.delete(m.id); return m.error ? no(new Error(m.error.message)) : ok(m.result); }
  if (m.method === 'Fetch.requestPaused') { const { requestId } = m.params; asked++; if (opt.sui === 'gone' || (opt.sui === 'lost' && asked > 1)) send('Fetch.failRequest', { requestId, errorReason: 'ConnectionFailed' }); else if (opt.sui === 'off') send('Fetch.fulfillRequest', { requestId, responseCode: 501, body: Buffer.from('{"error":"not on Sui"}').toString('base64') }); else setTimeout(() => send('Fetch.continueRequest', { requestId }), opt.sui === 'slow' ? 7000 : 0); }
  if (opt.sui && /api\/valley|Failed to load resource/.test(m.params?.entry?.text + m.params?.entry?.url)) return; // Chrome says so itself when an answer doesn't come, and here that is on purpose
  if (m.method === 'Runtime.exceptionThrown') problems.push('crash: ' + (m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text));
  if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) problems.push(m.params.type + ': ' + m.params.args.map(a => a.value ?? a.description).join(' ').slice(0, 300));
  if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') problems.push('page: ' + m.params.entry.text);
};
const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params, sessionId: session })); });
const { targetId } = await send('Target.createTarget', { url: 'about:blank' }); ({ sessionId: session } = await send('Target.attachToTarget', { targetId, flatten: true }));
await send('Runtime.enable'); await send('Log.enable'); await send('Page.enable'); await send('Emulation.setFocusEmulationEnabled', { enabled: true }); if (opt.sui) await send('Fetch.enable', { patterns: [{ urlPattern: '*/api/valley*' }] });
await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: opt.phone ? 3 : 2, mobile: !!opt.phone }); if (opt.phone) await send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
const ask = async expression => { const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; };

const CODE = { w: ['KeyW', 'w', 87], a: ['KeyA', 'a', 65], s: ['KeyS', 's', 83], d: ['KeyD', 'd', 68], hold: ['Space', ' ', 32] }, down = new Set();
const keys = async want => { for (const k of Object.keys(CODE)) { const [code, key, n] = CODE[k]; if (want.includes(k) && !down.has(k)) { down.add(k); await send('Input.dispatchKeyEvent', { type: 'keyDown', code, key, windowsVirtualKeyCode: n }); } else if (!want.includes(k) && down.has(k)) { down.delete(k); await send('Input.dispatchKeyEvent', { type: 'keyUp', code, key, windowsVirtualKeyCode: n }); } } };
// A phone has no keys: the left thumb walks, the right one holds the round button
let fingers = 0, before = ''; const touch = async pts => { if (pts.length || fingers) await send('Input.dispatchTouchEvent', { type: !pts.length ? 'touchEnd' : fingers ? 'touchMove' : 'touchStart', touchPoints: pts }); fingers = pts.length; };
const thumbs = async want => {
  const now = want.join(); if (now === before) return; const walked = /[wasd]/.test(before.replace('hold', '')), dx = want.includes('d') - want.includes('a'), dy = want.includes('s') - want.includes('w'), at = { id: 1, x: w * 0.25, y: h * 0.72 }; before = now;
  const right = want.includes('hold') ? [{ id: 2, ...await ask("(({ x, y, width, height }) => ({ x: x + width / 2, y: y + height / 2 }))(document.getElementById('hold').getBoundingClientRect())") }] : [];
  if (dx || dy) { if (!walked) await touch([at, ...right]); await touch([{ ...at, x: at.x + dx * 60, y: at.y + dy * 60 }, ...right]); } else await touch(right);
};
const press = opt.phone ? thumbs : keys;
// Once, early on: drag the mouse or the right thumb, and see that the camera turns
const lookAround = async () => {
  const from = await ask('W.rig.yaw'), y = h * 0.4, x0 = w * 0.62, mouse = (type, x) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1 }); await press([]);
  for (let i = 0; i <= 10; i++) { const x = x0 + i * w * 0.02; if (opt.phone) await touch([{ id: 3, x, y }]); else await mouse(i ? 'mouseMoved' : 'mousePressed', x); await wait(16); } if (opt.phone) await touch([]); else await mouse('mouseReleased', x0 + w * 0.2);
  const turned = (await ask('W.rig.yaw') - from) * 180 / Math.PI; console.log(`${since().padStart(6)} s    dragging the ${opt.phone ? 'right thumb' : 'mouse'} turned the camera ${turned.toFixed(0)} degrees`); if (Math.abs(turned) < 3) problems.push('looking around did nothing');
};
let shots = 0, looked = false; const shoot = async name => { if (!opt.shots) return; const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 88 }); fs.mkdirSync('.shots', { recursive: true }); fs.writeFileSync(`.shots/${opt.shots}-${String(++shots).padStart(2, '0')}-${name}.jpg`, Buffer.from(data, 'base64')); };

const t0 = Date.now(), since = () => ((Date.now() - t0) / 1000).toFixed(1); await send('Page.navigate', { url: url.href });
for (let i = 0; !(await ask('!!window.W?.ready').catch(() => false)); i++) { if (i > 300) { console.log('never got ready', problems); stop(1); } await wait(100); }
console.log(`ready after ${since()} s, ${await ask("W.view.size.join(' x ') + ', level ' + W.view.level + ', ' + (() => { const g = W.view.renderer.getContext(), e = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(e.UNMASKED_RENDERER_WEBGL); })()")}`);
// Every frame's length, kept by scene. The first frames of a scene are kept apart: that is where stutters hide.
await ask(`{ const seen = window.seen = {}, now = () => { const g = W.G; return g.state === 'play' ? (g.glide ? 'at the ' + g.glide.w.name : g.map ? 'the map' : W.odd.seed.held ? 'in the air' : 'walking') : g.state; }; const long = window.long = []; let last = 0; const tick = t => { requestAnimationFrame(tick); if (last) { (seen[now()] ??= []).push(t - last); if (t - last > 40) long.push(now() + ' at ' + W.G.t.toFixed(1) + ' s, ' + W.G.n + ' lit: ' + Math.round(t - last) + ' ms'); } last = t; }; requestAnimationFrame(tick); 0 }`);
// What isn't a lantern: where to stand, how close is close enough, and how many seconds to stay
await ask(`{ const { flake, bug, seed, hair } = W.odd, b = bug.group.position, n = bug.nose, far = Math.hypot(n.x - b.x, n.z - b.z), out = 1.9 / far, foot = hair.feet[0]; window.odds = { flake: [{ x: flake.block[0].x, z: flake.block[0].z }, 1.7, 4], bug: [{ x: n.x + (n.x - b.x) * out, z: n.z + (n.z - b.z) * out }, 0.8, 9], seed: [seed.at, 1.5, 4], hair: [{ x: foot.x, z: foot.z }, 1.2, 5] }; 0 }`);
if (opt.shots) await ask("document.getElementById('fps').style.display = 'none'"); // no numbers in the pictures
if (opt.sound) { await ask(`{ W.sound.start(); const to = W.sound.ctx.createMediaStreamDestination(), parts = []; W.sound.out.connect(to); const tape = window.tape = new MediaRecorder(to.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 }); tape.ondataavailable = e => parts.push(e.data); window.taped = new Promise(ok => { tape.onstop = () => { const f = new FileReader(); f.onload = () => ok(f.result.split(',')[1]); f.readAsDataURL(new Blob(parts)); }; }); tape.start(1000); 0 }`); console.log(`${since().padStart(6)} s  the recording starts`); }

// What somebody new would do: hold when told to, walk to the nearest dark lantern, look around
const LOOK = `(() => { const G = W.G, p = W.lofi.pos, near = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), out = { state: G.state, t: G.t, n: G.n, glide: G.glide?.w.name ?? '', omen: G.omen?.n ?? 0, hint: document.getElementById('hint').classList.contains('on') ? document.getElementById('hint').textContent : '', keys: [], level: W.view.level, map: G.map?.t ?? 0, air: W.odd.seed.held };
  const list = window.list ??= ${JSON.stringify((opt.to ?? '').split(',').filter(Boolean))}; while (W.by[list[0]]?.lit) list.shift(); const odd = window.odds[list[0]], walk = to => { const c = W.rig.yaw, dx = to.x - p.x, dz = to.z - p.z, l = near(to, p), x = (dx * Math.cos(c) - dz * Math.sin(c)) / l, y = (-dx * Math.sin(c) - dz * Math.cos(c)) / l; if (y > 0.38) out.keys.push('w'); if (y < -0.38) out.keys.push('s'); if (x > 0.38) out.keys.push('d'); if (x < -0.38) out.keys.push('a'); };
  out.who = document.getElementById('who').classList.contains('on') ? document.getElementById('who').innerText.replace(/\\s+/g, ' ') : '';
  if (G.state === 'shut') out.keys = G.t > 1.6 ? ['hold'] : []; else if (G.state === 'fall') out.keys = G.t > ${opt.deep ? 56 : 24} && G.t < ${opt.deep ? 57.5 : 25.5} ? ['hold'] : []; else if (G.state === 'mirror') out.keys = G.t > 8.4 ? ['hold'] : G.t > 6 ? [Math.sin(G.t * 1.4) > 0 ? 'd' : 'a'] : [];
  else if (G.state === 'play' && G.after && window.look && !G.glide && !G.omen) { const M = G.map; out.keys = G.t > 1.5 ? ['hold'] : []; if (M?.t > 2.6 && M.t < 3.4) out.keys.push('d'); if (M?.t > 4.2) { if (window.look === 'map') out.keys.push('w'); else { window.look = ''; out.keys = []; } } }
  else if (G.state === 'play' && odd && !G.glide && !G.omen) { const [to, close, stay] = odd; if (out.air) window.since ??= -1e9; else if (window.since < -1) { list.shift(); window.since = null; } else if (near(to, p) > close && window.since == null) walk(to); else if (G.time - (window.since ??= G.time) > stay) { list.shift(); window.since = null; } else if (G.time - window.since < 1.2) walk(to); }
  else if (G.state === 'play' && !G.glide && !(G.omen?.n === 2 && G.omen.a)) { const w = W.by[list[0]] ?? W.wonders.filter(q => !q.lit && (G.after || !q.hidden)).sort((a, b) => near(a.at, p) - near(b.at, p))[0]; if ((G.n >= ${goal} && !G.after) || !w || near(w.at, p) < 2.6) out.keys = ['hold']; else walk(w.at); }
  if (G.state === 'fall') window.look = ''; return out; })()`;
let scene = '', hint = '', stuck = 0, at = 0; const PICS = { shut: [1.4], wake: [1.2, 5.5, 8.2], play: [2.5, 6], look: [2.6, 5, 9, 12], sky: [4, 8, 12, 16, 20, 25, 30], mirror: [3.4, 5, 7.6, 11, 14], dark: [4], out: [2, 4.8, 6.2, 8, 13], thaw: [1.8, 4, 7, 10, 13, 16.5, 19, 22, 25, 28], end: [2.5], fall: [4, 8, 11, 14, 17, 20, 23] }, taken = new Set();
const BEATS = { tree: [2, 5, 8.3, 10, 11.5, 13, 15, 17.1, 18.4], water: [1.6, 3.6, 5.8, 7.6, 9.2, 11.4, 14.5, 19], carousel: [2, 5, 9, 10.4, 12, 14], yetis: [2, 5, 8, 11, 14], town: [2, 5, 9, 13, 17], phone: [2, 5, 9, 13, 17] }, then = (opt.then ?? '').split(',').filter(Boolean); let named = '';
// Press one of the buttons on the last screen, with a real click or a real tap
const click = async button => {
  const { x, y, text } = await ask(`(e => { const { x, y, width, height } = e.getBoundingClientRect(); return { x: x + width / 2, y: y + height / 2, text: e.textContent }; })(document.getElementById('${button}'))`); console.log(`${since().padStart(6)} s    pressing "${text}"`);
  if (opt.phone) { await touch([{ id: 4, x, y }]); await touch([]); } else for (const type of ['mousePressed', 'mouseReleased']) await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' ? 1 : 0, clickCount: 1 });
};
for (;;) {
  const s = await ask(LOOK), name = s.glide ? 'at the ' + s.glide : s.map ? 'the map' : s.air ? 'in the air' : s.state; if (name !== scene) { console.log(`${since().padStart(6)} s  ${name}${s.n ? `, ${s.n} lit` : ''}, level ${s.level}`); scene = name; at = Date.now(); stuck = 0; }
  if (s.hint !== hint) { hint = s.hint; if (hint) { console.log(`${since().padStart(6)} s    on screen: ${hint}`); if (opt.shots && s.state !== 'shut') { await wait(700); await shoot('hint'); } } }
  if (s.who !== named) { named = s.who; if (named) console.log(`${since().padStart(6)} s    in the picture: ${named}`); }
  if (s.state === 'end' && s.t > 3.5 && then.length) { console.log(`${since().padStart(6)} s    the last screen says: ${(await ask("document.getElementById('end').innerText")).replace(/\s*\n\s*/g, ' / ')}`); taken.delete('end2.5'); await press([]); const next = then.shift(); await ask(`window.look = '${next}'`); await click(next === 'fall' ? 'deeper' : 'on'); await wait(400); continue; }
  if (!looked && s.state === 'play' && !s.glide && s.t > 1.5) { looked = true; await lookAround(); continue; }
  await press(s.keys); for (const t of PICS[s.state] ?? []) if (s.t >= t && !taken.has(s.state + t)) { taken.add(s.state + t); if (!(s.state === 'play' && s.n)) await shoot(s.state); }
  for (const t of [1.2, 2.4, 3.9]) if (s.map > t && !taken.has('map' + t)) { taken.add('map' + t); await shoot('map'); }
  if (s.air) for (const t of [2, 6, 11, 17]) if ((Date.now() - at) / 1000 > t && !taken.has('air' + t)) { taken.add('air' + t); await shoot('air'); }
  if (s.glide) for (const t of BEATS[s.glide] ?? [2, 6, 11]) if ((Date.now() - at) / 1000 > t && !taken.has(s.glide + t)) { taken.add(s.glide + t); await shoot(s.glide); }
  if ((s.state === 'end' && s.t > 3.5) || (opt.until && s.state === opt.until && s.t > 0.3) || (+opt.until === s.n && s.state === 'play' && !s.glide)) break; if ((Date.now() - at) / 1000 > 150) { stuck = 1; break; } if (problems.some(p => p.startsWith('crash'))) break; await wait(60);
}
if (opt.sound) { const heard = await ask('window.tape.stop(); window.taped'); fs.mkdirSync('.shots', { recursive: true }); fs.writeFileSync(`.shots/${opt.sound}.webm`, Buffer.from(heard, 'base64')); }
await press([]); if (scene === 'end') console.log(`${since().padStart(6)} s    the last screen says: ${(await ask("document.getElementById('end').innerText")).replace(/\s*\n\s*/g, ' / ')}`); if (opt.sui) console.log(`${since().padStart(6)} s    asked about the valleys ${asked} times, with Sui ${opt.sui}`); const seen = await ask('window.seen'), pick = (a, q) => a[Math.min(a.length - 1, Math.floor(a.length * q))];
console.log(`\n${stuck ? 'STUCK in ' + scene : 'finished'} after ${since()} s\n`); let frames = 0, slow = 0;
for (const [k, a] of Object.entries(seen)) { const s = [...a].sort((x, y) => x - y), sum = a.reduce((x, y) => x + y, 0); frames += a.length; slow += a.filter(x => x > 40).length; console.log(`${k.padEnd(14)} ${(1000 * a.length / sum).toFixed(0).padStart(4)} fps   middle ${pick(s, 0.5).toFixed(1)} ms, slowest 1 in 100 ${pick(s, 0.99).toFixed(1)} ms, worst ${s[s.length - 1].toFixed(0)} ms, over 40 ms: ${a.filter(x => x > 40).length} of ${a.length}`); }
const long = await ask('window.long'); if (long.length) console.log(`\nSlow frames: ${long.slice(0, 24).join('; ')}${long.length > 24 ? '; and more' : ''}`);
console.log(`\n${slow} of ${frames} frames took over 40 ms. ${problems.length ? 'Problems:\n' + [...new Set(problems)].join('\n') : 'No errors or warnings.'}`); stop(stuck || problems.some(p => p.startsWith('crash')) ? 1 : 0);
