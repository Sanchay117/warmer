// Going through the door. He is on one side or the other, and so is the camera. When it goes through the doorway after him, nothing in the picture
// changes at that moment, because it already showed the other side in there. If it can't follow him that way, the other side comes to him: it runs out of the door over the whole valley.
import { SUM, EVER } from './summer.js';
import { V, clamp, lerp, smooth } from './stuff.js';

const EDGE = 1100; // metres: further than anything that can be seen
export const makeCrossing = ({ lofi, cam, rig }) => {
  const g = SUM.uGate.value, box = SUM.uGateBox.value, off = p => (p.x - g.x) * g.z + (p.z - g.y) * g.w, along = p => (p.x - g.x) * g.w - (p.z - g.y) * g.z;
  // Does the way from a to b go through the doorway? tall: whether it has to fit under the lintel, too
  const goes = (a, b, tall, slack = 0) => { const p = off(a), q = off(b); if (p * q > 0 || p === q) return false; const m = a.clone().lerp(b, p / (p - q)); return Math.abs(along(m)) < box.y + slack && (!tall || (m.y > box.x && m.y < box.x + box.z)); };
  const c = { over: false, eye: false, times: 0, since: 0, away: 0, run: 0, him: V().copy(lofi.pos), at: V().copy(cam.position), off, along,
    get open() { return box.w > 0.5; },
    // Straight to one side, without a way there: after a cut, or when somebody else's valley is around the camera
    put(over = false) { c.over = c.eye = over; c.away = c.run = 0; SUM.uSide.value = over ? EVER : 0; c.him.copy(lofi.pos); c.at.copy(cam.position); },
    // He finds the middle of the doorway by himself when he is nearly there
    guide(want) {
      const v = Math.hypot(want.x, want.z); if (!c.open || v < 0.5) return; const d = off(lofi.pos), a = along(lofi.pos), to = (want.x * g.z + want.z * g.w) / v; if (Math.abs(d) > 3.4 || Math.abs(a) > 1.9 || d * to > 0 || Math.abs(to) < 0.55) return;
      const k = clamp(-a * 1.1, -0.75, 0.75) * smooth(0.12, 0.3, Math.abs(a)); want.x += g.w * k * v; want.z -= g.z * k * v; want.setLength(v);
    },
    // After he has moved
    walk(dt) {
      if (c.open && lofi.pos.distanceTo(c.him) < 1.5 && goes(c.him, lofi.pos, false, 0.35)) { c.over = !c.over; c.since = 0; if (c.over) c.times++; } c.him.copy(lofi.pos); c.since += dt;
      const near = c.open ? smooth(8, 4, Math.hypot(off(lofi.pos), along(lofi.pos))) : 0; rig.dist = lerp(5.1, 3.5, near); rig.side = lerp(0.62, 0, near); // close to the door the camera stays close behind him, or it would not fit through
    },
    // After the camera has
    look(dt, cut) {
      const s = SUM.uSide; if (!c.run && c.open && cam.position.distanceTo(c.at) < 3 && goes(c.at, cam.position, true)) { c.eye = !c.eye; s.value = c.eye ? EVER : 0; } c.at.copy(cam.position);
      if (c.run) { c.run += dt; const r = 1.5 + 34 * c.run + 420 * c.run ** 2.4; if (r > EDGE) { c.run = 0; s.value = c.eye ? EVER : 0; } else s.value = c.eye ? r : -r; return; }
      c.away = c.eye !== c.over && !goes(cam.position, V(lofi.pos.x, lofi.pos.y + 1.1, lofi.pos.z), true, -0.1) ? c.away + dt : 0; if (c.away > 0.12 || (c.eye !== c.over && !c.open)) { c.eye = c.over; c.away = 0; if (cut) c.put(c.over); else c.run = 1e-3; }
    } };
  return c;
};
