// A walk back down the valley, as a list of footprints: [x, z, which way it points, left or right, how long it took].
// This is the only format the page, the server and the contract share. contract/sources/valley.move checks the same limits.
import { way, wayAt, MARK, STRIDE, noise } from './shape.js';

// The only words anyone can leave. The contract holds the same list, in the same order.
export const WORDS = ['I kept it lit for you.', 'Rest first. Then walk.', 'Someone did this for me.', 'It is green over there. Go.', 'You were never far.'];
export const MOST = 400, BYTES = 6;
const CORNER = 32768, TURN = Math.PI * 2, apart = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// Six bytes a footprint: x and z in centimetres (two bytes each), the direction, then the foot and the time in tenths
export const pack = steps => {
  const b = new Uint8Array(steps.length * BYTES), v = new DataView(b.buffer);
  steps.forEach(([x, z, yaw, side, long], i) => { const o = i * BYTES; v.setUint16(o, Math.round(x * 100) + CORNER, true); v.setUint16(o + 2, Math.round(z * 100) + CORNER, true); b[o + 4] = Math.round(yaw / TURN * 256) & 255; b[o + 5] = (side ? 128 : 0) | Math.min(127, Math.round(long * 10)); });
  return b;
};
export const unpack = b => {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  return Array.from({ length: Math.floor(b.length / BYTES) }, (_, i) => { const o = i * BYTES; return [(v.getUint16(o, true) - CORNER) / 100, (v.getUint16(o + 2, true) - CORNER) / 100, b[o + 4] / 256 * TURN, b[o + 5] >> 7, (b[o + 5] & 127) / 10]; });
};
export const toText = b => btoa(String.fromCharCode(...b));
export const fromText = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));

// Whoever wandered in circles still leaves a path that can be followed: back where he has been before, forget everything since.
const cut = (steps, r) => { const out = []; for (const s of steps) { const k = out.findIndex(p => apart(p, s) < r); if (k >= 0 && k < out.length - 3) out.length = k + 1; out.push(s); } return out; };
export const tidy = steps => {
  let out = steps;
  for (const r of [0.7, 1, 1.5, 2.3]) if ((out = cut(steps, r)).length <= MOST) return out;
  const few = [out[0]]; for (let i = 1; i < out.length; i++) if (i === out.length - 1 || apart(few.at(-1), out[i + 1]) > 2.3) few.push(out[i]); // he walked every metre of the hill
  return few;
};

// Our own walk, for when nobody else's can be reached
export const ourWalk = () => {
  const steps = []; let side = 0;
  for (let s = MARK.fire3 - 1.5; s > 0.2; s -= STRIDE) { const p = wayAt(s), o = 0.22 * noise(s * 0.11, 2, 7) + (side ? 0.15 : -0.15) + (s < 3 ? 0 : 0.1 * noise(s * 0.5, 9, 1)); steps.push([p.x - p.fz * o, p.z + p.fx * o, Math.atan2(p.fx, p.fz) + 0.1 * noise(s, 4, 4), side, 1]); side = 1 - side; }
  return steps;
};
