// The way whoever played before you went through their valley, as a thread of light on the snow. It starts where everybody starts, goes from
// lantern to lantern in the order they lit them, and ends at their feet. Nothing about it is made up: Sui keeps the steps with the valley.
import { V, clamp, lerp, smooth } from './stuff.js';
import { makeThread } from './thread.js';
import { unpack, soften, passes } from './path.js';

const LAST = 0.7; // when it has reached the last lantern. The rest of the time it takes to come to his feet

export const makeTrails = (scene, land, wonders, time) => {
  const two = [0, 1].map(() => Object.assign(makeThread(scene, { wide: 0.018, thin: 0.0017, lift: 0.5 }), { of: '', when: [], at: [], end: 0, to: 0, shown: false }));
  const lay = (T, b, at, summer) => {
    const p = unpack(b.path); T.when = []; T.at = []; T.long = T.end = 0; if (p.length < 2) return; const pts = soften([...p, [at.x, at.z]], 1.25, 4), H = summer ? land.summerH : land.winterH, { when } = passes(pts, b.lanterns, wonders.map(w => [w.at.x, w.at.z]));
    T.lay(pts.map(([x, z]) => V(x, H(x, z) + 0.05, z))); T.when = when; T.end = Math.max(0, ...when.filter(v => v != null)); T.own.uMeadow.value = summer ? 1 : 0;
  };
  const T = {
    out: null, in: null, // round the camera, and in his hands
    // b: whose. at: where he stands in it. k: how far it has got, 0 to 1. glow: how bright. d: how far away the camera is
    set(place, b, at, k, glow, d, summer = false) {
      const of = `${b.number} ${summer} ${at.x.toFixed(1)} ${at.z.toFixed(1)}`, other = T[place === 'in' ? 'out' : 'in']; let t = two.find(q => q.of === of); if (!t || t === other) t = two.find(q => q !== other); T[place] = t; if (t.of !== of) { t.of = of; lay(t, b, at, summer); }
      const o = t.own, u = clamp(k, 0, 1); t.to = u < LAST ? t.end * smooth(0, LAST, u) : lerp(t.end, t.long, smooth(LAST, 1, u)); o.uTo.value = u >= 1 ? t.long + 30 : t.to; o.uSoft.value = clamp(d * 0.006, 1.5, 12); o.uLong.value = clamp(d * 0.010, 2.5, 22); o.uK.value = glow * lerp(1.5, 3.4, smooth(8, 500, d)); o.uBead.value = glow * smooth(0, 0.04, u) * smooth(1, 0.93, u); t.shown = t.long > 0 && glow > 0.002 && u > 0; t.when.forEach((s, j) => { if (t.to < s - 1) t.at[j] = null; else t.at[j] ??= time.value; }); T.view(false);
    },
    off(place) { if (place) T[place] = null; else T.out = T.in = null; T.view(false); },
    // Seconds since the thread came to lantern k in the valley he holds, less than 0 before that. Without a thread they all burn at once
    since: k => !T.in || !T.in.long || T.in.when[k] == null ? 1e3 : T.in.at[k] == null ? -1 : time.value - T.in.at[k],
    view(inside) { const t = inside ? T.in : T.out; for (const q of two) q.m.visible = q === t && q.shown; }, // inside: for the picture of the valley in his hands
  };
  return T;
};
