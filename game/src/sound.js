// Every sound is made here, from noise and simple tones. Nothing is downloaded.

// One note (or rest) per footprint, in the order they were walked: from the third fire down to the first.
const N = { D4: 62, E4: 64, F4: 66, G4: 67, A4: 69, B4: 71, C5: 73, D5: 74, E5: 76, F5: 78, G5: 79, A5: 81, B5: 83 }; // key of D, so F and C are sharp
const bars = t => t.trim().split(/\s+/).map(k => N[k] ?? 0);
const A1 = bars(`A4 . D5 . F5 . E5 D5   E5 . . A4 . . . .   B4 . D5 . F5 . A5 F5   E5 . . . D5 . . .
                 A4 . D5 . F5 . E5 D5   E5 . C5 . A4 . . .  B4 . D5 . G4 . B4 .    A4 . . . . . . .`);
const A2 = bars(`A4 . D5 . F5 . E5 D5   E5 . . A4 . . D5 E5 F5 . D5 . B4 . D5 F5   E5 . . . D5 . . .
                 A4 . D5 . F5 . A5 F5   E5 . C5 . A4 . . .  B4 . D5 . G5 . F5 E5   E5 . . . . . . .`);
const B1 = bars(`F5 . . E5 D5 . . .     B4 . D5 . E5 . . .  F5 . . E5 D5 . A4 .    E5 . . . . . A4 .
                 A4 . D5 . F5 . E5 D5   F5 . A5 . B5 . A5 . F5 . E5 . D5 . E5 .    D5 . . . . . . .`);
export const TUNE = [...A1, ...A2, ...B1];
const CH = { D: [50, 57, 62, 66], A: [49, 57, 61, 64], B: [47, 54, 62, 66], G: [43, 55, 59, 62], E: [45, 57, 62, 64] };
export const CHORDS = 'D A B G D A G E D A B G D A G E B G D A D B G D'.split(' ').map(k => CH[k]);

export const makeSound = () => {
  let ctx = null, S = null; const hz = m => 440 * 2 ** ((m - 69) / 12), clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const start = () => {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC();
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; if (to) n.connect(to); return n; }, filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n; };
    // Loud moments are held down by the limiter; the last gain keeps peaks a few dB under clipping
    const out = g(0.56, ctx.destination), limit = ctx.createDynamicsCompressor(); limit.threshold.value = -14; limit.knee.value = 8; limit.ratio.value = 12; limit.attack.value = 0.002; limit.release.value = 0.18; limit.connect(out);
    const master = g(0.62, limit), len = ctx.sampleRate * 4, ir = ctx.createBuffer(2, len, ctx.sampleRate), noise = ctx.createBuffer(1, ctx.sampleRate * 7, ctx.sampleRate), nd = noise.getChannelData(0);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { const t = i / len; lp += ((Math.random() * 2 - 1) - lp) * (0.55 - 0.45 * t); d[i] = lp * (1 - t) ** 3.2; } }
    let b0 = 0, b1 = 0, b2 = 0; for (let i = 0; i < nd.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.997 * b0 + w * 0.029; b1 = 0.985 * b1 + w * 0.032; b2 = 0.95 * b2 + w * 0.048; nd[i] = (b0 + b1 + b2 + w * 0.05) * 1.6; } // roughly pink
    for (let i = 0; i < 4000; i++) nd[i] = nd[i] * (i / 4000) + nd[nd.length - 4000 + i] * (1 - i / 4000);
    const verb = ctx.createConvolver(); verb.buffer = ir; verb.connect(g(0.9, master)); const wet = g(1, verb), dry = g(1, master);
    const loop = (to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = noise; n.loop = true; n.loopEnd = noise.duration - 0.1; n.playbackRate.value = rate; n.connect(to); n.start(0, Math.random() * 5); return n; };
    const muffle = filt('lowpass', 18000, 0.3, master); // the hut shuts the weather out
    const low = g(0, muffle), high = g(0, muffle), whistle = g(0, muffle), lowF = filt('bandpass', 170, 0.6, low), highF = filt('bandpass', 700, 0.8, high), whF = filt('bandpass', 1500, 9, whistle); loop(lowF, 0.8); loop(highF); loop(whF, 1.1);
    const breath = g(0, muffle), airy = g(0, muffle), brF = filt('lowpass', 210, 0.7, breath), aiF = filt('bandpass', 620, 0.9, airy); loop(brF, 0.6); loop(aiF, 0.9); const sub = ctx.createOscillator(); sub.frequency.value = 46; sub.connect(g(0.35, breath)); sub.start();
    const fire = g(0, dry), fiF = filt('bandpass', 420, 0.5, fire); loop(fiF, 0.7); const slide = g(0, muffle), slF = filt('bandpass', 900, 0.7, slide); loop(slF, 1.3); const falls = g(0, muffle), faF = filt('bandpass', 1050, 0.35, falls), faL = filt('lowpass', 260, 0.5, falls); loop(faF, 1.4); loop(faL, 0.9);
    const pad = g(0, dry), padW = g(0.7, wet), padF = filt('lowpass', 520, 0.4, pad); pad.connect(padW); const voices = [0, 1, 2, 3].map(i => [-6, 6].map(d => { const o = ctx.createOscillator(); o.type = i ? 'triangle' : 'sine'; o.detune.value = d + i; o.frequency.value = hz(CH.D[i]); o.connect(g(i ? 0.13 : 0.2, padF)); o.start(); return o; }));
    const choir = g(0, wet), form = [[430, 5, 1], [820, 7, 0.6], [2500, 8, 0.12]].map(([f, q, v]) => filt('bandpass', f, q, g(v, choir))); const sing = [0, 1, 2, 3].flatMap(i => [-9, 0, 9].map(d => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.detune.value = d; o.frequency.value = hz(CH.D[i] + (i ? 12 : 0)); const v = g(0.05); o.connect(v); form.forEach(f => v.connect(f)); o.start(); return [i, o]; }));
    const tel = g(1, dry); tel.connect(g(0.12, wet)); const telF = filt('bandpass', 1250, 0.75, tel), telH = filt('highpass', 380, 0.7, telF), telN = g(0, telH); loop(telN, 1.05); // what comes through a receiver
    const bells = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 1.7), ctx.sampleRate), bd = bells.getChannelData(0); { const strike = f => { const n = Math.floor(ctx.sampleRate * 1.25), a = new Float32Array(n); for (const [m, v, d] of [[1, 1, 0.24], [2.03, 0.2, 0.16], [2.76, 0.55, 0.12], [5.4, 0.3, 0.05]]) for (let i = 0, w = 2 * Math.PI * f * m / ctx.sampleRate; i < n; i++) a[i] += v * Math.sin(w * i) * Math.exp(-i / ctx.sampleRate / d); return a; }, two = [strike(1568), strike(1244)]; for (let k = 0; k < 10; k++) { const o = Math.floor(k * 0.042 * ctx.sampleRate), a = two[k % 2]; for (let i = 0; i < a.length && o + i < bd.length; i++) bd[o + i] += a[i] * 0.22; } } // a hammer going back and forth between two small bells
    document.addEventListener('visibilitychange', () => document.hidden ? ctx.suspend() : ctx.resume()); // silent in the background
    S = { g, filt, loop, out, master, wet, dry, muffle, low, high, whistle, lowF, highF, whF, breath, airy, fire, slide, slF, falls, pad, padF, voices, choir, sing, noise, telH, telN, bells, crackle: 0 };
  };
  const to = (p, v, k = 0.12) => p.setTargetAtTime(v, ctx.currentTime, k);
  const burst = ({ f = 1200, q = 1, type = 'bandpass', v = 0.3, a = 0.002, d = 0.08, at = 0, wet = 0.15, rate = 1, sweep }) => {
    if (!ctx) return; const t = ctx.currentTime + at, n = ctx.createBufferSource(), e = S.g(0, S.dry), fl = S.filt(type, f, q, e); n.buffer = S.noise; n.playbackRate.value = rate; n.connect(fl); if (wet) e.connect(S.g(wet, S.wet));
    if (sweep) fl.frequency.exponentialRampToValueAtTime(sweep, t + a + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + a); e.gain.exponentialRampToValueAtTime(0.0004, t + a + d); n.start(t, Math.random() * 6, a + d + 0.05);
  };
  const tone = ({ f, v = 0.1, a = 0.004, d = 1, type = 'sine', at = 0, wet = 0.5, dry = 1, slideTo }) => {
    if (!ctx) return; const t = ctx.currentTime + at, o = ctx.createOscillator(), e = S.g(0, dry ? S.g(dry, S.dry) : null); o.type = type; o.frequency.setValueAtTime(f, t); if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + a + d); o.connect(e); if (wet) e.connect(S.g(wet, S.wet));
    e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + a); e.gain.exponentialRampToValueAtTime(0.0002, t + a + d); o.start(t); o.stop(t + a + d + 0.05);
  };
  return {
    start, tone, get on() { return !!ctx; }, get ctx() { return ctx; }, get out() { return S?.out; },
    // warm 0: a thin glassy note, alone. warm 1: the same note with body and an octave under it.
    note(m, { v = 0.16, warm = 0, long = 1, at = 0 } = {}) { if (!m) return; const f = hz(m); tone({ f, v, d: 1.5 * long + warm * 0.6, wet: 0.9 - warm * 0.3, at }); tone({ f: f * 2.756, v: v * 0.16 * (1 - warm * 0.5), d: 0.35, wet: 0.6, at }); tone({ f: f * 2, v: v * (0.22 - warm * 0.05), d: 0.8 * long, wet: 0.7, at }); if (warm > 0.05) { tone({ f: f / 2, v: v * 0.6 * warm, a: 0.012, d: 1.7, type: 'triangle', wet: 0.4, at }); } },
    bass(m, v = 0.12) { tone({ f: hz(m), v, a: 0.03, d: 2.2, type: 'triangle', wet: 0.25 }); },
    chord(c, k = 0.5) { if (!ctx || !c) return; S.voices.forEach((p, i) => p.forEach(o => to(o.frequency, hz(c[i]), k))); S.sing.forEach(([i, o]) => to(o.frequency, hz(c[i] + (i ? 12 : 0)), k)); },
    step(kind = 'snow', v = 1) { if (kind === 'wood') { burst({ f: 190, q: 1.5, v: 0.32 * v, d: 0.09, wet: 0.05 }); burst({ f: 900, v: 0.05 * v, d: 0.03, wet: 0 }); return; } const r = 0.9 + Math.random() * 0.25; if (kind === 'grass') { burst({ f: 2100 * r, q: 0.6, v: 0.065 * v, a: 0.03, d: 0.10, wet: 0.02 }); burst({ f: 5200 * r, q: 0.7, v: 0.022 * v, a: 0.04, d: 0.12, at: 0.03, wet: 0.02 }); burst({ f: 210, q: 1, v: 0.10 * v, a: 0.006, d: 0.07, wet: 0 }); return; } burst({ f: 1500 * r, q: 0.8, v: 0.13 * v, a: 0.012, d: 0.07, wet: 0.03 }); burst({ f: 3400 * r, q: 0.7, v: 0.055 * v, a: 0.02, d: 0.11, at: 0.03, wet: 0.03 }); if (kind === 'ice') burst({ f: 5200 * r, q: 5, v: 0.05 * v, d: 0.05, wet: 0.25 }); burst({ f: 260, q: 1, v: 0.12 * v, a: 0.004, d: 0.06, wet: 0 }); },
    crack(big = 0) { for (let i = 0; i < 5 + big * 9; i++) burst({ f: 1800 + Math.random() * 5200, q: 6, v: (0.16 + big * 0.12) * Math.random(), d: 0.03 + Math.random() * 0.06, at: Math.random() * (0.16 + big * 0.4), wet: 0.5 }); burst({ f: 340, q: 1, v: 0.35 + big * 0.3, d: 0.14 + big * 0.2, wet: 0.4 }); tone({ f: 95, v: 0.22 + big * 0.2, d: 0.25 + big * 0.4, slideTo: 42, wet: 0.3 }); },
    whoosh(v = 0.3, d = 1.4) { burst({ f: 260, sweep: 1500, q: 0.8, v, a: d * 0.4, d, wet: 0.5 }); }, thud(v = 0.4) { tone({ f: 80, v, d: 0.3, slideTo: 38, wet: 0.2 }); burst({ f: 500, v: v * 0.5, d: 0.12, wet: 0.1 }); },
    flare() { burst({ f: 300, sweep: 900, q: 0.6, v: 0.5, a: 0.12, d: 1.3, wet: 0.3 }); for (let i = 0; i < 14; i++) burst({ f: 2500 + Math.random() * 3000, q: 3, v: 0.12 * Math.random(), d: 0.02, at: 0.1 + Math.random() * 1.2, wet: 0.05 }); },
    creak() { for (let i = 0; i < 7; i++) tone({ f: 210 + i * 9 + Math.random() * 20, v: 0.02, d: 0.06, type: 'sawtooth', at: i * 0.055, wet: 0.3 }); }, snore() { burst({ f: 150, q: 2, v: 0.4, a: 0.7, d: 0.6, wet: 0.1, rate: 0.6 }); for (let i = 0; i < 16; i++) burst({ f: 240, q: 3, v: 0.05 + 0.06 * Math.sin(i / 16 * Math.PI), d: 0.03, at: 0.15 + i * 0.055, wet: 0.05 }); },
    ping() { tone({ f: hz(86), v: 0.03, d: 0.5, wet: 0.8 }); },
    // Something very large moving, a long way up
    rumble(v = 0.5, d = 4) { burst({ f: 95, q: 0.7, type: 'lowpass', v: v * 1.5, a: d * 0.35, d, wet: 0.5, rate: 0.45 }); burst({ f: 240, q: 0.6, v: v * 0.35, a: d * 0.45, d: d * 0.8, wet: 0.8, rate: 0.6 }); tone({ f: 41, v: v * 0.5, a: d * 0.3, d, slideTo: 33, wet: 0.2 }); for (let i = 0; i < 7; i++) burst({ f: 500 + Math.random() * 1400, q: 3, v: v * 0.10 * Math.random(), d: 0.05 + Math.random() * 0.1, at: d * (0.15 + 0.7 * Math.random()), wet: 0.9 }); },
    // One bird, some way off: a cuckoo, a trill, a few falling notes, a question
    bird(v = 1) {
      const kind = Math.floor(Math.random() * 5), f = 2300 + Math.random() * 1500, q = v * (0.35 + 0.65 * Math.random()), sing = (f0, f1, at, d, k = 1) => tone({ f: f0, slideTo: f1, v: 0.022 * q * k, a: d * 0.25, d, at, wet: 0.75, dry: 0.5 });
      if (kind === 0) for (let i = 0; i < 2 + Math.random() * 3; i++) { tone({ f: 662, slideTo: 656, v: 0.03 * v, a: 0.04, d: 0.17, at: i * 1.15, wet: 0.95, dry: 0.12 }); tone({ f: 526, slideTo: 520, v: 0.03 * v, a: 0.04, d: 0.24, at: i * 1.15 + 0.33, wet: 0.95, dry: 0.12 }); }
      else if (kind === 1) for (let i = 0; i < 11; i++) sing(f * 1.3, f * 1.12, i * 0.062, 0.045, 0.5 + 0.5 * Math.sin(i / 11 * Math.PI));
      else if (kind === 2) for (let i = 0; i < 5; i++) sing(f * (1.35 - i * 0.09), f * (1.2 - i * 0.09), i * 0.15, 0.09);
      else if (kind === 3) { sing(f, f * 1.04, 0, 0.12); sing(f * 0.86, f * 1.3, 0.2, 0.16); }
      else for (let i = 0; i < 3; i++) { sing(f * 1.5, f * 1.1, i * 0.26, 0.07); sing(f * 1.05, f * 1.4, i * 0.26 + 0.1, 0.06, 0.7); }
    },
    // The telephone. pan: -1 left, 1 right. dull: how much of it the air and the snow have swallowed on the way
    ring({ v = 0.2, pan = 0, dull = 9000, wet = 0.3 } = {}) { if (!ctx || v < 0.0015) return; const n = ctx.createBufferSource(), e = S.g(v), p = ctx.createStereoPanner?.(); n.buffer = S.bells; n.connect(S.filt('lowpass', dull, 0.4, e)); if (p) { p.pan.value = clamp(pan, -1, 1); e.connect(p); p.connect(S.dry); } else e.connect(S.dry); e.connect(S.g(wet, S.wet)); n.start(); S.last = e; },
    // Picked up: the bell stops in the middle of it
    unhook() { if (!ctx) return; S.last?.gain.setTargetAtTime(0, ctx.currentTime, 0.02); burst({ f: 1500, q: 1.5, v: 0.30, d: 0.03, wet: 0.1 }); burst({ f: 420, q: 1.2, v: 0.22, d: 0.05, at: 0.05, wet: 0.1 }); tone({ f: 1568, v: 0.018, d: 0.6, at: 0.02, wet: 0.5 }); burst({ f: 2600, q: 2, v: 0.10, d: 0.02, at: 0.22, wet: 0.05 }); },
    // Somebody humming at the other end of the line. list: [which note, when]
    hum(list, at = 0, long = 0.8) { if (!ctx) return; for (const [m, t] of list) for (const [k, v] of [[1, 0.5], [2, 0.34], [3, 0.16], [4, 0.07]]) { const o = ctx.createOscillator(), e = S.g(0, S.telH), t0 = ctx.currentTime + at + t; o.frequency.setValueAtTime(hz(m) * k * 0.985, t0); o.frequency.exponentialRampToValueAtTime(hz(m) * k, t0 + 0.12); o.connect(e); e.gain.setValueAtTime(0, t0); e.gain.linearRampToValueAtTime(v * 0.5, t0 + 0.14); e.gain.setTargetAtTime(0, t0 + long * 0.8, 0.12); o.start(t0); o.stop(t0 + long + 0.7); } },
    // A church bell under six metres of snow
    bell(at = 0, v = 1) { for (const [k, a, d] of [[0.5, 0.5, 5], [1, 1, 3.6], [1.19, 0.55, 2.6], [1.5, 0.35, 2], [2, 0.42, 1.6], [2.74, 0.12, 0.8]]) tone({ f: 146.8 * k, v: 0.15 * v * a, a: 0.012, d, at, wet: 0.9, dry: 0.6 }); burst({ f: 420, q: 1.2, v: 0.10 * v, a: 0.004, d: 0.07, at, wet: 0.6 }); },
    // One breath, in or out
    breathe(v = 0.4, d = 2, out = true) { burst({ f: out ? 900 : 420, sweep: out ? 260 : 1100, q: 0.5, v, a: d * 0.4, d, wet: 0.35, rate: 0.8 }); },
    // Frost coming down in the sun
    glitter(v = 0.05, d = 6) { for (let i = 0; i < 42; i++) { const m = [74, 78, 81, 86, 90, 93, 98][Math.floor(Math.random() * 7)]; tone({ f: hz(m), v: v * (0.3 + 0.7 * Math.random()), d: 0.5 + Math.random() * 0.8, at: d * Math.random() ** 0.8, wet: 0.9, dry: 0.4 }); } },
    // A whole flock going up at once: many pairs of wings, each at its own pace, getting further away
    flutter(v = 0.2, d = 2.8) { burst({ f: 420, sweep: 1100, q: 0.5, v: v * 0.9, a: 0.25, d: d * 0.6, wet: 0.4 }); for (let k = 0; k < 9; k++) { const beat = 0.075 + Math.random() * 0.045, at = Math.random() * 0.7, n = Math.floor((d - at) / beat * (0.5 + 0.5 * Math.random())), f = 420 + Math.random() * 900; for (let i = 0; i < n; i++) { const e = i / n; burst({ f: f * (1 + 0.4 * e), q: 0.55, v: v * 0.6 * (1 - e) ** 1.2 * (0.6 + 0.4 * Math.random()), a: 0.014, d: 0.06, at: at + i * beat * (1 + 0.25 * e), wet: 0.3 + 0.4 * e }); } } },
    // Somebody with wings as long as a house starts up, and flies off
    whirr(v = 0.2, d = 8) { if (!ctx) return; const t = ctx.currentTime, e = S.g(0, S.dry), f = S.filt('lowpass', 460, 0.8, e), shake = S.g(0.6, f), l = ctx.createOscillator(), osc = (o, f0, f1, f2, to, k) => { o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 1.4); o.frequency.exponentialRampToValueAtTime(f2, t + d); o.connect(S.g(k, to)); o.start(t); o.stop(t + d + 0.1); }; e.connect(S.g(0.35, S.wet)); osc(l, 7, 13, 12, shake.gain, 0.38); for (const [k, x] of [[1, 0.42], [1.008, 0.42], [2.01, 0.24], [3.03, 0.10]]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; osc(o, 38 * k, 58 * k, 50 * k, shake, x); }
      f.frequency.setValueAtTime(180, t); f.frequency.exponentialRampToValueAtTime(620, t + 1.6); f.frequency.exponentialRampToValueAtTime(170, t + d); e.gain.setValueAtTime(0, t); e.gain.linearRampToValueAtTime(v, t + 1.3); e.gain.setValueAtTime(v, t + 2); e.gain.exponentialRampToValueAtTime(0.0004, t + d); burst({ f: 380, sweep: 900, q: 0.5, v: v * 1.3, a: 1.2, d: 2.6, wet: 0.3 }); },
    // A whale breathes out, and later all of it falls back into the water
    blow(v = 0.3) { burst({ f: 1500, sweep: 520, q: 0.45, v, a: 0.05, d: 1.0, wet: 0.35 }); burst({ f: 3600, sweep: 1800, q: 0.5, v: v * 0.35, a: 0.09, d: 0.8, wet: 0.3 }); tone({ f: 128, slideTo: 84, v: v * 0.45, a: 0.06, d: 0.55, type: 'triangle', wet: 0.4 }); },
    splash(v = 0.4, high = 1) { burst({ f: 320 * high, sweep: 130, q: 0.5, type: 'lowpass', v: v * 1.5, a: 0.03, d: 1.1, wet: 0.35, rate: 0.7 }); burst({ f: 1700 * high, sweep: 620, q: 0.4, v, a: 0.05, d: 1.7, wet: 0.4 }); burst({ f: 4200, sweep: 2400, q: 0.5, v: v * 0.3, a: 0.16, d: 1.9, wet: 0.35 }); for (let i = 0; i < 9; i++) tone({ f: 520 + Math.random() * 900, slideTo: 900 + Math.random() * 900, v: v * 0.05 * Math.random(), a: 0.006, d: 0.05, at: 0.7 + Math.random() * 1.7, wet: 0.5 }); },
    // The flame going low
    gutter(v = 0.12) { burst({ f: 500, sweep: 180, q: 0.8, v, a: 0.05, d: 0.5, wet: 0.2 }); },
    // Called every frame with how loud each layer should be
    mix(dt, { wind = 0.5, gust = 0, muffled = 0, giant = 0, phase = 0, fire = 0, slide = 0, pad = 0, choir = 0, bright = 0, quiet = 0, falls = 0, phone = 0 }) {
      if (!ctx) return; const w = clamp(wind) * (1 - quiet), out = 1 - quiet * 0.85; to(S.muffle.frequency, muffled > 0.5 ? 380 : 18000, 0.25);
      to(S.low.gain, (0.12 + 0.5 * w) * w * 1.5, 0.3); to(S.high.gain, (0.02 + 0.32 * w * (0.4 + gust)) * w, 0.25); to(S.whistle.gain, 0.16 * w * gust * gust, 0.3); to(S.lowF.frequency, 130 + 150 * w, 0.4); to(S.highF.frequency, 420 + 800 * (0.35 * w + 0.65 * gust * w), 0.35); to(S.whF.frequency, 1050 + 900 * gust, 0.5);
      const b = Math.sin(phase), up = Math.max(0, b) ** 1.4, down = Math.max(0, -b) ** 1.2; to(S.breath.gain, giant * (0.05 + 0.9 * up * 0.55 + down) * 0.7, 0.2); to(S.airy.gain, giant * (up * 0.12 + down * 0.2), 0.2);
      to(S.fire.gain, fire * 0.5 * out, 0.1); S.crackle -= dt; if (fire > 0.02 && S.crackle < 0) { S.crackle = 0.03 + Math.random() * 0.22; burst({ f: 1400 + Math.random() * 4200, q: 4, v: fire * 0.3 * Math.random() ** 2, d: 0.012 + Math.random() * 0.03, wet: 0.06 }); }
      to(S.telN.gain, phone * 0.5, 0.09); if (phone > 0.02 && Math.random() < dt * 5) burst({ f: 2600, q: 2, v: 0.03 * phone * Math.random(), d: 0.006, wet: 0 }); to(S.falls.gain, falls * 0.5, 0.35); to(S.slide.gain, slide * 0.5, 0.08); to(S.slF.frequency, 500 + slide * 1500, 0.1); to(S.pad.gain, pad * 0.5, 0.8); to(S.padF.frequency, 380 + bright * 900, 0.8); to(S.choir.gain, choir * 0.5, 1.2);
    },
    fade(v, k = 0.6) { if (ctx) to(S.master.gain, v * 0.62, k); },
  };
};
