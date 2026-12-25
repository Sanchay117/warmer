// The frozen lake, and who is asleep under it
import { makeWhale } from '../whale.js';
import { V, makeLantern, HANG, clamp, smooth } from './stuff.js';
import { snowfield, SPOT } from './ground.js';
import { RIM } from './plan.js';
import { SKY } from './sky.js';

export const makeLake = (scene, land, [x, z]) => {
  const whale = makeWhale(scene, land, [x, z], -0.16, { shore: snowfield({ steep: 0.2, main: true }), summer: { mat: snowfield({ steep: 0.2, only: 'summer' }), near: (a, b) => Math.hypot(a - SPOT.town[0], b - SPOT.town[1]) < RIM + 3 }, hang: HANG * 1.25, post: false }), { top, at, uniforms: u } = whale, lantern = makeLantern(scene, at, { size: 1.25 }), P = (a, b, c) => V(x + a, top + b, z + c); let blink = 6; u.uHand.value = SKY.uLamp.value[0]; u.uAur = SKY.uAur;
  const w = { name: 'whale', lantern, at, lit: 0, top, uniforms: u, block: [], eye: V(x + 0.4, top - 2.9, z + 3),
    shots: () => [[0, P(3.2, 2.3, 9), P(-2.2, 0.1, 0.6), 50], [1.6, P(3.2, 2.3, 9), P(-2.2, 0.1, 0.6), 50], [7.6, P(1.4, 12.5, 16.5), P(2.6, -2.5, -0.6), 54], [9.2, P(1.4, 12.5, 16.5), P(2.6, -2.5, -0.6), 54], [13.2, P(1.8, 4.6, 9.4), P(0.5, -2, 2.9), 42], [16.2, P(1.8, 4.6, 9.4), P(0.5, -2, 2.9), 40]],
    stand: P(-4.9, 0, 1.4), gaze: P(0.4, -1, 3), least: 14.2,
    light(sound) { for (const [m, a] of [[38, 0.8], [45, 0.9], [50, 1.4], [57, 2.2], [62, 3]]) sound.note(m, { v: 0.15, warm: 1, long: 4, at: a }); },
    call(sound) { const tone = (f, slideTo, at, d, v = 0.26) => { for (const [k, q, dry] of [[1, 1, 0.4], [2.01, 0.55, 0.3], [3.02, 0.2, 0.15]]) sound.tone({ f: f * k, slideTo: slideTo * k, v: v * q, a: d * 0.4, d, at, wet: 1, dry }); }; tone(104, 156, 0, 1.7); tone(156, 98, 1.6, 2.8); tone(196, 131, 5.2, 2.4, 0.17); },
    update(dt, T, cam, sparks, sound, lofi) {
      const t = w.lit, p = lofi.pos, shut = smooth(0.22, 0, Math.abs(t - blink + 0.4)); u.uHeat.value = lantern.power * 1.1; u.uMelt.value = smooth(0.4, 7.4, t); u.uFoot.value.copy(p); u.uMoonK.value = SKY.uMoonK.value * (1 - 0.93 * SKY.uLid.value) * (1 - SKY.uOut.value); u.uDay.value = SKY.uOut.value * (0.10 + 0.9 * SKY.uOpen.value);
      if (t > 8.4 && !w.called) { w.called = true; w.call(sound); } if (t > blink) blink = t + 5 + Math.random() * 6;
      u.uOpen.value = smooth(11, 13.4, t) * (1 - shut); const k = 1 - Math.exp(-dt * 1.6), n = smooth(13.6, 15, t); // once awake, it watches him
      u.uLook.value.x += (clamp((p.x - w.eye.x) / 9, -1, 1) * 0.19 * n - u.uLook.value.x) * k; u.uLook.value.y += (clamp((w.eye.z - p.z) / 9, -1, 1) * 0.10 * n - u.uLook.value.y) * k;
    },
    reset() { blink = 6; } };
  return w;
};
