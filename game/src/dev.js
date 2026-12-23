// Only in development: a robot that plays the game, a camera that keeps contact sheets of it, and a stopwatch
import { PLACE, MARK, way, nearest } from './shape.js';

export const makeDev = W => {
  const { G, lofi, fires, hut, view } = W, mem = {};
  const toward = (x, z) => { const f = new W.THREE.Vector3(0, 0, -1).applyQuaternion(W.rig.k > 0.5 ? W.cam.quaternion : new W.THREE.Quaternion().setFromEuler(new W.THREE.Euler(0, W.rig.yaw, 0))), a = Math.atan2(-f.x, -f.z), dx = x - lofi.pos.x, dz = z - lofi.pos.z, L = Math.hypot(dx, dz) || 1; return { x: (dx * Math.cos(a) - dz * Math.sin(a)) / L, y: (-dx * Math.sin(a) - dz * Math.cos(a)) / L, d: L }; };
  const along = dir => { const n = nearest(lofi.pos.x, lofi.pos.z), i = Math.max(0, Math.min(way.length - 1, n.i + dir * 6)); return toward(way[i].x, way[i].z); };
  const once = (k, secs) => { mem[k] ??= G.time; return G.time - mem[k] < secs; };
  // stay: which ending. keys: true plays with one key only on the way up, leaning on the camera's help
  const bot = ({ stay = true, keys = true } = {}) => {
    const p = lofi.pos, n = nearest(p.x, p.z), B = G.beat, still = { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [] };
    if (B === 'visit') return { ...still, taps: G.t > 5 ? [[0.5, 0.5]] : [] };
    if (B === 'ice') return { ...still, taps: G.t > 1.2 + G.taps * 0.9 ? [[0.4 + G.taps * 0.12, 0.45]] : [] };
    if (B === 'wake') return { ...still, y: G.t > 4 ? 1 : 0 };
    if (B === 'up') {
      if (n.s > MARK.fire2 - 3 && !mem.f2done) { const t = { x: PLACE.fire2[0] + 1.3, z: PLACE.fire2[1] - 0.9 }; if (Math.hypot(p.x - t.x, p.z - t.z) > 0.7) return { ...still, ...toward(t.x, t.z) }; if (once('f2', 4)) return { ...still, hold: true }; mem.f2done = true; }
      if (n.s > MARK.fire3 - 3 && !mem.f3done) { const t = { x: PLACE.fire3[0] + 0.6, z: PLACE.fire3[1] - 1.5 }; if (Math.hypot(p.x - t.x, p.z - t.z) > 0.7) return { ...still, ...toward(t.x, t.z) }; if (once('f3', 3)) return { ...still, hold: true }; mem.f3done = true; }
      if (keys && n.d < 3 && n.s < MARK.door - 6) return { ...still, y: 1 }; if (n.s < 5 || (n.s > MARK.door - 4)) { if (p.z < -168.4) return { ...still, ...toward(PLACE.door[0], -172.4) }; return { ...still, ...toward(n.s < 5 ? 1.4 : PLACE.door[0], n.s < 5 ? -7 : -170.2) }; } return { ...still, ...along(1) };
    }
    if (B === 'hut') { if (!G.has.flame) { const t = toward(hut.table.x + 0.1, hut.table.z + 1.1); return t.d > 0.55 ? { ...still, ...t } : { ...still, hold: true }; } if (once('leaveHut', 1)) return still; if (Math.abs(p.x - PLACE.door[0]) > 0.3 && p.z < -171.2) return { ...still, ...toward(PLACE.door[0], -171.4) }; return { ...still, ...toward(PLACE.door[0], -165) }; }
    if (B === 'door') return G.look || p.z > -167.4 ? { ...still, hold: !G.look || G.look.t < 6 } : { ...still, ...toward(PLACE.door[0], -165) };
    if (B === 'turn') return { ...still, y: G.t > 9 ? 1 : 0 };
    if (B === 'ride') return { ...still, x: Math.sin(G.t * 1.7) * 0.8 };
    if (B === 'down') {
      if (!G.rode) return { ...still, ...toward(PLACE.sled[0], PLACE.sled[1]) }; const k = [2, 1, 0].find(i => !G.lit[i]), f = fires[k]; if (G.flame < 0.3) mem.rest = true; if (G.flame > 0.92) mem.rest = false; if (mem.rest) return { ...still, hold: true };
      const spot = [f.at.x + [0.4, 1.4, 0.9][k], f.at.z - [1.8, 0.9, 1.5][k]]; if (Math.hypot(p.x - spot[0], p.z - spot[1]) < 0.6) return { ...still, hold: true }; if (Math.hypot(p.x - spot[0], p.z - spot[1]) < 7) return { ...still, ...toward(...spot) }; return { ...still, ...along(-1) };
    }
    if (B === 'choice') return stay ? { ...still, hold: true } : G.t < 14 ? { ...still, hold: G.t < 12 } : p.z > -5 && Math.abs(p.x - 1.4) > 0.6 ? { ...still, ...toward(1.4, -6) } : { ...still, ...along(1) };
    if (B === 'words' && G.t > 3) document.querySelector('#words button[data-i="2"]')?.click();
    return still;
  };
  const post = async (canvas, name) => { const b = await new Promise(r => canvas.toBlob(r, 'image/jpeg', 0.88)); return (await fetch('/__save?name=' + name, { method: 'POST', body: b })).text(); };

  // Play at real speed, silently, and keep frame times and loudness for each part of the story
  const play = (opts = {}) => {
    const log = dev.log = { parts: [], done: false }, buf = new Float32Array(2048), buf2 = new Float32Array(2048); let ear = null, ear2 = null, last = 0, part = null; W.paused = false; W.input.bot = () => bot(opts);
    const tick = t => {
      if (log.done) return; requestAnimationFrame(tick);
      // ear hears everything; ear2 only what small speakers can play, above 150 Hz
      if (W.sound.out && !ear) { const c = W.sound.ctx, hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 150; ear = c.createAnalyser(); ear2 = c.createAnalyser(); ear.fftSize = ear2.fftSize = 2048; W.sound.out.connect(ear); W.sound.out.connect(hp).connect(ear2); if (!opts.loud) W.sound.out.disconnect(c.destination); }
      if (part?.beat !== G.beat) log.parts.push(part = { beat: G.beat, from: +G.time.toFixed(1), gaps: [], sum: 0, sum2: 0, n: 0, peak: 0, level: view.level }); if (last) part.gaps.push(t - last); last = t; part.level = Math.min(part.level, view.level);
      if (ear) { ear.getFloatTimeDomainData(buf); ear2.getFloatTimeDomainData(buf2); let s = 0, s2 = 0; for (let i = 0; i < buf.length; i++) { s += buf[i] ** 2; s2 += buf2[i] ** 2; part.peak = Math.max(part.peak, Math.abs(buf[i])); } part.sum += s / buf.length; part.sum2 += s2 / buf.length; part.n++; }
      if (G.beat === 'end' && G.t > 3) { log.done = true; W.input.bot = null; }
    }; requestAnimationFrame(tick);
  };
  const db = v => v > 0 ? Math.round(20 * Math.log10(v)) : null;
  const report = () => ({ done: dev.log.done, now: [G.beat, +G.time.toFixed(1)], parts: dev.log.parts.map(p => { const g = [...p.gaps].sort((a, b) => a - b), at = q => +(g[Math.min(g.length - 1, Math.floor(g.length * q))] ?? 0).toFixed(1), n = p.n || 1; return `${p.beat} @${p.from}s: ${Math.round(1000 * g.length / g.reduce((a, b) => a + b, 1e-9))} fps, worst 1% ${at(0.99)} ms, longest ${at(1)} ms, level ${p.level}, sound ${db(Math.sqrt(p.sum / n))} dB (small speakers ${db(Math.sqrt(p.sum2 / n))}), peak ${db(p.peak)} dB`; }) });

  // How long one frame takes when frames are drawn back to back. The graphics chip slows down when idle, so single frames can't be timed.
  const burst = (n = 40) => { const gl = view.renderer.getContext(), px = new Uint8Array(4), fin = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); for (let i = 0; i < 12; i++) view.draw(); fin(); let best = 1e9; for (let k = 0; k < 3; k++) { const s = performance.now(); for (let i = 0; i < n; i++) view.draw(); fin(); best = Math.min(best, (performance.now() - s) / n); } return +best.toFixed(2); };
  const still = { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [] };
  const costs = (name, levels = [0, 1, 2, 3, 4]) => { const was = view.level, r = levels.map(l => { view.level = l; W.step(1e-4, still); return burst(); }), i = view.renderer.info.render; view.level = was; W.step(1e-4, still); return `${name}: ${r.join(' / ')} ms, ${i.calls} draws, ${Math.round(i.triangles / 1000)}k triangles`; };

  const dev = {
    bot, mem, play, report, burst, costs, save: name => { view.draw(); return post(view.renderer.domElement, name); },
    // Look at the world as it is now from several places: [from, to, field of view]
    async sheet(name, views, { cols = 2, w = 960 } = {}) {
      W.paused = true; const h = Math.round(w / W.cam.aspect), s = document.createElement('canvas'); s.width = cols * w; s.height = Math.ceil(views.length / cols) * h; const c = s.getContext('2d');
      views.forEach((v, k) => { W.rig.free = v[0] ? v : null; for (let i = 0; i < 2; i++) W.step(1e-4, still); W.rig.free = null; view.draw(); c.drawImage(view.renderer.domElement, (k % cols) * w, Math.floor(k / cols) * h, w, h); });
      return post(s, name);
    },
    // Play forward without waiting for the clock. until: a beat to stop at.
    run(seconds, opts = {}) { W.paused = true; const dt = 1 / 30, log = []; let b = G.beat; for (let t = 0; t < seconds; t += dt) { W.step(dt, bot(opts)); if (G.beat !== b) { b = G.beat; log.push(`${G.time.toFixed(1)}s ${b}`); if (b === opts.until) break; } } return log; },
    // near: a camera that keeps its place beside him, as [to his right, up, ahead of him, field of view]
    async film(name, { seconds = 30, every = 2, cols = 4, w = 480, near = null, ...opts } = {}) {
      W.paused = true; const dt = 1 / 30, n = Math.floor(seconds / every), h = Math.round(w / W.cam.aspect), s = document.createElement('canvas'); s.width = cols * w; s.height = Math.ceil(n / cols) * h; const c = s.getContext('2d'); c.font = '13px monospace'; const log = []; let b = G.beat;
      for (let k = 0; k < n; k++) { for (let t = 0; t < every - 1e-6; t += dt) { W.step(dt, opts.input ? opts.input(G) : bot(opts)); if (G.beat !== b) { b = G.beat; log.push(`${G.time.toFixed(1)}s ${b}`); } } if (near) { const [r, u, f, fov = 40] = near, a = lofi.yaw, p = lofi.pos; W.rig.free = [[p.x + Math.cos(a) * r - Math.sin(a) * f, p.y + u, p.z - Math.sin(a) * r - Math.cos(a) * f], [p.x, p.y + 0.95, p.z], fov]; W.step(1e-5, { x: 0, y: 0, dx: 0, dy: 0, hold: false, taps: [] }); W.rig.free = null; } view.draw(); const x = (k % cols) * w, y = Math.floor(k / cols) * h; c.drawImage(view.renderer.domElement, x, y, w, h); c.fillStyle = '#9fd'; c.fillText(`${G.time.toFixed(0)}s ${G.beat} flame ${G.flame.toFixed(2)} (${lofi.pos.x.toFixed(0)},${lofi.pos.z.toFixed(0)})`, x + 6, y + 15); if (k % 6 === 5) await new Promise(r => setTimeout(r)); }
      return [await post(s, name), ...log];
    },
  };
  return dev;
};
