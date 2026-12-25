// Somebody who only ever walks straight at the next place, in the real game: where does he get stuck?
// Open the game with pnpm dev and ?hold&at=many&lit=4 (or ?hold&at=summer), and in the console: const Q = await import('/test/walks.mjs'); Q.all()
// It walks every way between every two places, much faster than real time. test/place.test.js does the same without the game, for fewer places.
const W = window.W, G = W.G, L = W.lofi;
export const places = () => {
  const list = W.wonders.map(w => ({ name: w.name, x: w.at.x, z: w.at.z })), { flake, bug, seed, hair } = W.odd, f = flake.block[0];
  list.push({ name: 'flake', x: f.x, z: f.z, near: 3.2 }, { name: 'bug', x: bug.nose.x, z: bug.nose.z, near: 5 }, { name: 'seed', x: seed.at.x, z: seed.at.z }, { name: 'hair', x: hair.feet[0].x, z: hair.feet[0].z }, { name: 'start', x: 3, z: 86 }); return list;
};
// after: at the pace he has after the ending. near: how close counts as there.
export const walkTo = (from, to, { secs = 60, after = true } = {}) => {
  G.after = after; L.put(from.x, from.z, 0); W.rig.follow(0); W.rig.behind(Math.atan2(from.x - to.x, from.z - to.z)); const p = L.pos, near = to.near ?? 2.8; let t = 0, still = 0, x0 = p.x, z0 = p.z;
  while (t < secs) {
    const c = W.rig.yaw, dx = to.x - p.x, dz = to.z - p.z, l = Math.hypot(dx, dz); if (l < near) return { ok: true, t }; const x = (dx * Math.cos(c) - dz * Math.sin(c)) / l, y = (-dx * Math.sin(c) - dz * Math.cos(c)) / l;
    W.step(1 / 30, { x: (x > 0.38) - (x < -0.38), y: (y > 0.38) - (y < -0.38), dx: 0, dy: 0, hold: false, taps: [] }); t += 1 / 30; if (G.glide || W.odd.seed.held) return { ok: true, t };
    if (Math.hypot(p.x - x0, p.z - z0) > 1) { still = 0; x0 = p.x; z0 = p.z; } else if ((still += 1 / 30) > 4) return { ok: false, t, at: `${p.x.toFixed(1)}, ${p.z.toFixed(1)}` };
  }
  return { ok: false, t, at: `${p.x.toFixed(1)}, ${p.z.toFixed(1)}`, moving: true };
};
// skip: a place nobody can walk to. In summer that is the whale, out on the lake.
export const all = (o = {}) => { const P = places(), bad = []; let n = 0; for (const a of P) for (const b of P) if (a !== b && b.name !== o.skip) { const r = walkTo(a, b, o); n++; if (!r.ok) bad.push(`${a.name} to ${b.name}: stuck at ${r.at}${r.moving ? ', still moving' : ''}`); } return [`${n} ways, ${bad.length} stuck`, ...bad].join('\n'); };
