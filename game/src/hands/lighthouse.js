// The lighthouse. Its windows light one after another, then the great lamp, and the beam goes round the inside of the sky.
import * as THREE from 'three';
import { V, TAU, put, lump, box, rod, boulder, worn, solid, makeLantern, makeHalo, HANG, clamp, lerp, smooth } from './stuff.js';
import { SKY } from './sky.js';

const NOTES = [50, 57, 62, 66, 69, 74], TOP = 30.1;
export const makeLighthouse = (scene, land, [x, z]) => {
  const y = land.H(x, z) - 0.2, g = new THREE.Group(), glow = { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, -99, 0, 0)) }; g.position.set(x, y, z); g.rotation.y = Math.atan2(-x, -z); scene.add(g); g.updateMatrixWorld(true);
  const plaster = worn(0xd9d4c6, { glow, drift: 0.55 }), red = worn(0x8f2a22, { glow, drift: 0.5 }), dark = worn(0x23272f, { rough: 0.6, metal: 0.4, drift: 0.2, glow }), stone = worn(0x5b606b, { glow, grain: [0.7, 0.7, 0.7] });
  const R = h => lerp(3.75, 2.25, Math.pow(clamp(h / 27.4, 0, 1), 0.82)), ring = (a, b) => { const pts = []; for (let i = 0; i <= 12; i++) { const h = lerp(a, b, i / 12); pts.push(new THREE.Vector2(R(h), h)); } return new THREE.LatheGeometry(pts, 56); };
  solid(g, lump([ring(0.9, 7), ring(12.6, 18.2), ring(23.4, 27.4)]), plaster); solid(g, lump([ring(7, 12.6), ring(18.2, 23.4)]), red);
  solid(g, lump([new THREE.LatheGeometry([[5, -2.5], [4.7, 0.2], [4.55, 0.6], [4.1, 0.62], [4.05, 1.0], [3.7, 1.02]].map(p => new THREE.Vector2(...p)), 56), ...Array.from({ length: 9 }, (_, i) => { const a = i / 9 * TAU + 0.7; return put(boulder(0.9 + 0.5 * Math.sin(i * 7.1), i), Math.sin(a) * 5.6, 0.1, Math.cos(a) * 5.6); }).filter((_, i) => i !== 7)]), stone);
  // the gallery round the lamp, and its rail
  solid(g, lump([new THREE.LatheGeometry([[2.2, 26.9], [2.5, 27.3], [3.35, 27.75], [3.4, 28.1], [1.6, 28.12]].map(p => new THREE.Vector2(...p)), 56), put(new THREE.TorusGeometry(3.25, 0.045, 6, 56), 0, 29.15, 0, Math.PI / 2), put(new THREE.TorusGeometry(3.25, 0.03, 6, 56), 0, 28.65, 0, Math.PI / 2), ...Array.from({ length: 18 }, (_, i) => { const a = i / 18 * TAU; return put(new THREE.CylinderGeometry(0.035, 0.035, 1.05, 5), Math.sin(a) * 3.25, 28.62, Math.cos(a) * 3.25); }),
    ...Array.from({ length: 8 }, (_, i) => { const a = i / 8 * TAU + 0.39; return put(new THREE.CylinderGeometry(0.06, 0.06, 2.7, 6), Math.sin(a) * 1.72, 29.5, Math.cos(a) * 1.72); }), put(new THREE.CylinderGeometry(1.86, 1.9, 0.5, 32), 0, 28.35, 0), put(new THREE.TorusGeometry(1.76, 0.07, 6, 40), 0, 30.85, 0, Math.PI / 2)]), dark);
  solid(g, lump([put(new THREE.LatheGeometry([[2.25, 0], [2.2, 0.16], [1.75, 0.85], [0.9, 1.5], [0.3, 1.78], [0.26, 2.1], [0.36, 2.3], [0.26, 2.55], [0.05, 2.65], [0.03, 3.9]].map(p => new THREE.Vector2(...p)), 32), 0, 30.8, 0)]), red);
  const glassM = new THREE.MeshBasicMaterial({ color: 0x05070a, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), glass = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.7, 2.6, 32, 1, true).translate(0, 29.6, 0), glassM); g.add(glass);
  const lensM = new THREE.MeshBasicMaterial({ color: 0x0a0d12 }), lens = new THREE.Mesh(new THREE.SphereGeometry(0.75, 24, 18).scale(1, 1.25, 1).translate(0, 29.55, 0), lensM); g.add(lens);
  // the door, and seven windows winding up to the lamp
  solid(g, lump([box(1.7, 3, 0.5, 0, 2.3, R(2.3) + 0.02), box(2.2, 0.3, 1.4, 0, 0.85, R(1) + 0.5)]), stone); solid(g, box(1.2, 2.4, 0.2, 0, 2.15, R(2.3) + 0.24), red);
  const panes = Array.from({ length: 7 }, (_, i) => {
    const h = 5.2 + i * 3.25, a = 0.62 * Math.sin(i * 1.25 + 0.4), r = R(h), at = V(Math.sin(a) * r, h, Math.cos(a) * r), m = new THREE.MeshBasicMaterial({ color: 0x04060a }), p = new THREE.Mesh(put(new THREE.PlaneGeometry(0.72, 1.25), Math.sin(a) * (r + 0.09), h, Math.cos(a) * (r + 0.09), 0, a, 0), m), s = (w, H, d, u, v) => { const q = new THREE.BoxGeometry(w, H, d).translate(u, v, 0); return put(q, Math.sin(a) * (r + 0.06), h, Math.cos(a) * (r + 0.06), 0, a, 0); };
    g.add(p); solid(g, lump([s(1.06, 0.16, 0.36, 0, 0.72), s(1.2, 0.18, 0.5, 0, -0.74), s(0.17, 1.4, 0.36, -0.44, 0), s(0.17, 1.4, 0.36, 0.44, 0), s(0.05, 1.25, 0.12, 0, 0), s(0.72, 0.05, 0.12, 0, 0.1)]), stone);
    glow.value[i].set(Math.sin(a) * (r + 0.5), h - 0.1, Math.cos(a) * (r + 0.5), 0); return { m, at, halo: makeHalo(scene), world: V(Math.sin(a) * (r + 0.2), h, Math.cos(a) * (r + 0.2)).applyMatrix4(g.matrixWorld), k: 0 };
  });
  const spot = V(2.1, 0, 9.5).applyMatrix4(g.matrixWorld), lamp = V(spot.x, land.H(spot.x, spot.z) + HANG * 1.25, spot.z), lantern = makeLantern(scene, lamp, { size: 1.25, turn: g.rotation.y }), top = V(0, 29.6, 0).applyMatrix4(g.matrixWorld), bloom = makeHalo(scene), P = (a, b, c) => V(a, b, c).applyMatrix4(g.matrixWorld);
  const w = { name: 'light', lantern, at: lamp, lit: 0, top, group: g, beam: 0, angle: g.rotation.y,
    block: [{ x, z, r: 5.1 }],
    shots: () => [[0, P(5.6, 1.5, 15.5), P(-0.6, 8, 0), 58], [1.2, P(5.6, 1.5, 15.5), P(-0.6, 10, 0), 58], [5.4, P(4.4, 2.2, 14), P(0, 27, 0), 62], [6.6, P(4.4, 2.2, 14), P(0, 27, 0), 62], [11.5, P(20, 4, 44), P(-7, 32, -30), 66], [18, P(23, 4.6, 48), P(-9, 33, -30), 66]],
    stand: P(3.3, 0, 10.5), gaze: top, least: 15.4,
    light(sound) { NOTES.forEach((m, i) => sound.note(m, { v: 0.15, warm: 0.5, long: 2, at: 0.9 + i * 0.55 })); sound.note(78, { v: 0.15, warm: 0.6, long: 2, at: 0.9 + 6 * 0.55 }); for (const [m, a] of [[38, 5], [50, 5], [57, 5.06], [62, 5.1], [69, 5.15]]) sound.note(m, { v: 0.2, warm: 1, long: 3.4, at: a }); },
    update(dt, T, cam) {
      const t = w.lit; panes.forEach((p, i) => { p.k = t ? smooth(0.9 + i * 0.55, 1.25 + i * 0.55, t) * (0.9 + 0.1 * Math.sin(T * (3 + i) + i * 9)) : 0; p.m.color.setRGB(0.015 + 4.6 * p.k, 0.02 + 2.1 * p.k, 0.03 + 0.62 * p.k); glow.value[i].w = p.k * 0.85; const d = p.world.distanceTo(cam.position); p.halo.set(p.world, p.k * 0.55, 0.9 + d * 0.018); });
      glow.value[7].set(-2.1, 1.7, 9.5, lantern.power * 5); const k = smooth(4.9, 5.4, t), b = w.beam = smooth(5.2, 7.2, t); lensM.color.setRGB(0.02 + 16 * k, 0.03 + 10 * k, 0.04 + 4.4 * k); glassM.color.setRGB(0.02 + 1.3 * k, 0.027 + 0.72 * k, 0.04 + 0.27 * k);
      const d = top.distanceTo(cam.position); w.angle += dt * 0.36 * smooth(7, 9, t); const tilt = lerp(lerp(0.12, 0.62, smooth(5.4, 9.5, t)), 0.24, smooth(18, 26, t)), a = w.angle, c = Math.cos(tilt); SKY.uBeamTo.value.set(Math.sin(a) * c, Math.sin(tilt), Math.cos(a) * c, 0.045); SKY.uBeamAt.value.set(top.x, top.y, top.z, b);
      const facing = V(SKY.uBeamTo.value.x, SKY.uBeamTo.value.y, SKY.uBeamTo.value.z).dot(cam.position.clone().sub(top).normalize()); bloom.set(top, k * (0.9 + 5 * Math.pow(Math.max(0, facing), 24)), 2.4 + d * 0.05);
    },
    reset() { w.angle = g.rotation.y; } }; // the camera counts on where the beam starts
  return w;
};
export { TOP };
