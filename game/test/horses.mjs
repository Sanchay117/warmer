// Do the twelve horses move without a jolt, and never through each other? Open the game with ?hold, then in the console:
//   (await import('/test/horses.mjs')).check()
// They are worked out from the time alone (carousel.js, ride), so this needs no picture. Before 25 December they jumped from 46 up to 218 metres a second faster or slower within one frame and tipped by 19 degrees, twice in every leap.
const W = window.W, c = W.wonders[6], dt = 1 / 60, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), at = (h, t) => c.ride(h, t, {}), herd = [...c.horses].sort((a, b) => a.k - b.k);
// The hardest jolt (how much the speed changes from one frame to the next) and the quickest tip of each horse, from just before its leap until some seconds after it
export const jolts = (from = -0.8, to = 6) => herd.map(h => {
  const r = { horse: h.k, jolt: 0, at: 0, tip: 0, turn: 0, fast: 0 };
  for (let u = from; u < to; u += dt) {
    const t = h.off + u, [a, b, d] = [at(h, t - dt), at(h, t), at(h, t + dt)], v = q => (d[q] - b[q]) / dt, w = q => (b[q] - a[q]) / dt, k = Math.hypot(v('x') - w('x'), v('y') - w('y'), v('z') - w('z')); if (k > r.jolt) { r.jolt = k; r.at = u; }
    r.tip = Math.max(r.tip, Math.abs(d.pitch - b.pitch) * 57.3); r.turn = Math.max(r.turn, Math.abs(wrap(d.yaw - b.yaw)) * 57.3); r.fast = Math.max(r.fast, Math.hypot(v('x'), v('z')));
  }
  for (const q of ['jolt', 'at', 'tip', 'turn', 'fast']) r[q] = +r[q].toFixed(2); return r;
});
// Pairs that come closer than their bodies are long, wide and high. room below 1: they overlap
export const meet = (seconds = 80) => { const res = []; herd.forEach((a, i) => herd.slice(i + 1).forEach(b => {
  let best = { room: 9 }; for (let t = b.off; t < b.off + seconds; t += 1 / 30) { const p = at(a, t), q = at(b, t), dx = q.x - p.x, dz = q.z - p.z, fx = -Math.sin(p.yaw), fz = -Math.cos(p.yaw), room = Math.max(Math.abs(dx * fx + dz * fz) / 2.3, Math.abs(dz * fx - dx * fz) / 0.62, Math.abs(q.y - p.y) / 1.9); if (room < best.room) best = { room: +room.toFixed(2), a: a.k, b: b.k, after: +(t - b.off).toFixed(2) }; }
  if (best.room < 1.1) res.push(best);
})); return res; };
export const check = () => { const j = jolts(), late = jolts(6, 90), m = meet(), worst = (l, q) => Math.max(...l.map(r => r[q])); return { ok: worst(j, 'jolt') < 2.5 && worst(late, 'jolt') < 2.5 && worst(j, 'tip') < 3 && !m.length, leap: { jolt: worst(j, 'jolt'), tip: worst(j, 'tip'), turn: worst(j, 'turn') }, round: { jolt: worst(late, 'jolt'), tip: worst(late, 'tip'), fast: worst(late, 'fast') }, through: m }; };
