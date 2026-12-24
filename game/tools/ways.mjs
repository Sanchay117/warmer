// A walk from the start to some lanterns, in order, and on to where he stood at the end: for our first valley and for made-up ones.
// It uses the same rules for getting round things as the game does.
import { SPOT } from '../src/hands/ground.js';
import { goRound, keepOut } from '../src/hands/place.js';
import { makePath } from '../src/hands/path.js';

export const ORDER = ['whale', 'light', 'ship', 'door', 'tree', 'yetis', 'carousel', 'water', 'town', 'phone']; // as the contract counts them
const R = { light: 5.1, door: 1.15, tree: 1.5, carousel: 5.35, water: 5.7 }, NEAR = { whale: 5, light: 11, ship: 13, door: 4, tree: 5, yetis: 8, carousel: 7.5, water: 12 }; // how big they are, and how close he comes
const solid = [...Object.entries(R).map(([k, r]) => ({ x: SPOT[k][0], z: SPOT[k][1], r })), ...[-9.5, -3.2, 3.2, 9.5].map(t => ({ x: SPOT.ship[0] - t * 0.56, z: SPOT.ship[1] - t * 0.83, r: 6.4 }))];

export const wayThrough = (lanterns, x, z) => {
  const p = { x: SPOT.start[0], z: SPOT.start[1] }, v = { x: 0, z: 0 }, dt = 1 / 30, path = makePath(); let time = lanterns.reduce((a, k) => a * 11 + k, x * 3 + z); path.add(p.x, p.z);
  for (const [tx, tz, near] of [...lanterns.map(k => [...SPOT[ORDER[k]], NEAR[ORDER[k]] ?? 3]), [x, z, 1]]) {
    const mem = { side: 0, free: 0 };
    for (let t = 0; t < 90; t += dt) {
      const dx = tx - p.x, dz = tz - p.z, d = Math.hypot(dx, dz); if (d < near) break; time += dt; const off = 0.45 * Math.sin(time * 0.31) * Math.min(1, d / 20), c = Math.cos(off), s = Math.sin(off), want = { x: (dx * c - dz * s) / d * 5, z: (dx * s + dz * c) / d * 5 }; // nobody walks quite straight
      goRound(p, want, solid, mem, dt); const k = 1 - Math.exp(-dt * 5); v.x += (want.x - v.x) * k; v.z += (want.z - v.z) * k; p.x += v.x * dt; p.z += v.z * dt; keepOut(p, solid); path.add(p.x, p.z);
    }
  }
  return path.packed;
};
