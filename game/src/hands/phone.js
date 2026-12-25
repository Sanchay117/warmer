// A telephone box, far out in the snow, and it rings. It needs no light, somebody only has to pick up.
// At the other end somebody is breathing, and that is the wind: it stops while he listens, and then it begins again in the receiver.
import * as THREE from 'three';
import { V, TAU, put, lump, box, rod, worn, solid, makeHalo, clamp, lerp, smooth, noise } from './stuff.js';
import { makeBank } from './ground.js';
import { SKY } from './sky.js';
import { only } from './summer.js';
import { makeThread } from './thread.js';
import { flow } from './rig.js';

// When he has the receiver in his hand, when somebody breathes out, in, and out again. One breath is as long as the wind takes (main.js).
export const LIFT = 2, SPEAK = 4.6, HALF = Math.PI / 0.72, IN = SPEAK + HALF, AGAIN = IN + HALF, DONE = AGAIN + HALF;
const SIZE = 1.15, ROUND = 3.4, rings = c => { const t = c % ROUND; return smooth(0, 0.07, t) * smooth(0.55, 0.40, t) + smooth(0.6, 0.67, t) * smooth(1.15, 1.0, t); }; // twice, then a pause
const Q = () => new THREE.Quaternion(), M4 = () => new THREE.Matrix4(), UP = V(0, 1, 0), ONE = V(1, 1, 1);
// How his right hand holds the receiver, measured from the receiver itself: the handle lies slantwise across his palm, his fingers go round it, and his thumb is at the end where his ear is. The hand is what moves; the receiver is stuck to it.
const SLANT = 0.5, TO = V(Math.cos(SLANT), Math.sin(SLANT), 0), HOLD = M4().makeBasis(V(0, 0, 1).cross(TO), V(0, 0, -1), TO.clone().negate()).setPosition(V(0, 0, 0.110).addScaledVector(TO, -0.040)), IT = { p: V(), q: Q() }; HOLD.clone().invert().decompose(IT.p, IT.q, V());

// One glazed side, standing on the middle of its foot: eight rows of three panes
const glazed = (w, h, foot = 0.34) => [box(0.075, h, 0.06, 0.0375 - w / 2, h / 2, 0), box(0.075, h, 0.06, w / 2 - 0.0375, h / 2, 0), box(w, foot, 0.055, 0, foot / 2, 0), box(w, 0.07, 0.06, 0, h - 0.035, 0), ...[-1, 1].map(s => box(0.022, h - foot, 0.04, s * w * 0.27, (h + foot) / 2, 0)), ...Array.from({ length: 7 }, (_, i) => box(w - 0.1, 0.022, 0.04, 0, foot + (h - foot - 0.07) * (i + 1) / 8, 0))];
const sign = () => { const c = document.createElement('canvas'); c.width = 512; c.height = 112; const q = c.getContext('2d'); q.fillStyle = '#efe9da'; q.fillRect(0, 0, 512, 112); q.fillStyle = '#16130f'; q.font = '700 66px Georgia, "Times New Roman", serif'; q.textAlign = 'center'; q.textBaseline = 'middle'; const word = 'TELEPHONE', w = [...word].map(l => q.measureText(l).width + 7), all = w.reduce((a, b) => a + b, 0); let x = 256 - all / 2; [...word].forEach((l, i) => { q.fillText(l, x + w[i] / 2, 60); x += w[i]; }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

export const makePhone = (scene, land, [x, z], sky) => {
  const yaw = Math.atan2(-x, -z), y = land.H(x, z), g = new THREE.Group(), glow = { value: [new THREE.Vector4(0, 1.95, 0.1, 0)] }; g.position.set(x, y - 0.05, z); g.quaternion.setFromAxisAngle(UP, yaw).multiply(Q().setFromEuler(new THREE.Euler(-0.045, 0, 0.065))); g.scale.setScalar(SIZE); scene.add(g); g.updateMatrixWorld(true);
  // out: metres from the middle of the box, over the ground there. a: to the right, seen from the open side. b: out of the door
  const c0 = Math.cos(yaw), s0 = Math.sin(yaw), out = (a, u, b) => { const X = x + a * c0 + b * s0, Z = z - a * s0 + b * c0; return V(X, land.H(X, Z) + u, Z); }, L = (a, u, b) => V(a, u, b).applyMatrix4(g.matrixWorld);
  const red = worn(0xb3190f, { rough: 0.5, drift: 0.34, snow: 1, grain: [0.5, 0.5, 0.5], glow, more: { key: 'paint', light: 'outgoingLight += diffuseColor.rgb * vec3(.10,.09,.09) * (1. - gB);' } }), black = worn(0x15171c, { rough: 0.4, metal: 0.2, snow: 0, drift: 0.05, glow }), chrome = worn(0x9a9ea6, { rough: 0.38, metal: 0.7, snow: 0, drift: 0, glow }), white = only(new THREE.MeshStandardMaterial({ color: 0xdde6f5, roughness: 1 }), 'snow');
  { // the box
    const arch = () => { const s = new THREE.Shape(); s.moveTo(-0.5, 0); s.lineTo(0.5, 0); s.lineTo(0.5, 0.05); s.quadraticCurveTo(0, 0.24, -0.5, 0.05); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: false, curveSegments: 14 }).translate(0, 2.4, 0.445); };
    const dome = (r, h, y0) => { const n = 16, q = new THREE.PlaneGeometry(2, 2, n, n).rotateX(-Math.PI / 2), p = q.attributes.position; for (let i = 0; i < p.count; i++) { const a = p.getX(i), b = p.getZ(i); p.setXYZ(i, a * r, y0 + h * (Math.max(0, 1 - Math.abs(a) ** 3) * Math.max(0, 1 - Math.abs(b) ** 3)) ** 0.55, b * r); } q.computeVertexNormals(); return q; };
    const quarter = k => q => q.rotateY(k * Math.PI / 2), side = s => glazed(0.78, 1.94).map(q => q.rotateY(Math.PI / 2).translate(s * 0.44, 0.13, 0)), leaf = glazed(0.76, 1.92).map(q => q.translate(-0.38, 0.14, 0).rotateY(2.86).translate(0.41, 0, 0.47)); // the door stands open, as far as it goes
    solid(g, lump([...[-1, 1].flatMap(a => [-1, 1].map(b => box(0.11, 2.0, 0.11, a * 0.425, 1.1, b * 0.425))), box(0.78, 1.95, 0.05, 0, 1.1, -0.44), box(0.98, 0.31, 0.98, 0, 2.225, 0), box(1.05, 0.05, 1.05, 0, 2.065, 0), box(1.05, 0.05, 1.05, 0, 2.395, 0), ...[0, 1, 2, 3].map(k => quarter(k)(arch())), dome(0.5, 0.2, 2.42), ...side(-1), ...side(1), ...leaf]), red);
    solid(g, lump([box(1.0, 0.16, 1.0, 0, 0.05, 0), box(0.46, 0.92, 0.03, 0, 1.36, -0.40), box(0.30, 0.46, 0.20, -0.05, 1.24, -0.29), box(0.27, 0.22, 0.15, -0.05, 1.55, -0.30, -0.42), box(0.56, 0.03, 0.26, 0, 0.93, -0.29), rod(V(0, 2.5, -0.2), V(0, 2.95, -0.2), 0.022, 0.014)]), black);
    const wheel = new THREE.TorusGeometry(0.064, 0.019, 8, 28).rotateX(-0.42).translate(-0.05, 1.585, -0.222); solid(g, lump([wheel, rod(V(0.08, 1.47, -0.28), V(0.19, 1.49, -0.2), 0.012), rod(V(0.15, 1.50, -0.26), V(0.21, 1.545, -0.14), 0.011), ...[-0.13, 0.04].map(a => put(new THREE.CylinderGeometry(0.026, 0.026, 0.05, 14), a, 1.38, -0.18, Math.PI / 2)), box(0.12, 0.09, 0.03, -0.05, 1.12, -0.18), put(new THREE.SphereGeometry(0.03, 12, 8), 0.0, 2.80, -0.2), rod(V(-0.37, 1.0, 0.475 + 0.07), V(-0.37, 1.24, 0.475 + 0.07), 0.013)]), chrome);
    const cap = dome(0.53, 0.24, 2.44); solid(g, cap, white); solid(g, new THREE.SphereGeometry(0.4, 18, 10, 0, TAU, 0, Math.PI / 2).scale(1, 0.3, 1).translate(0.06, 0.12, -0.02), white, false);
  }
  const opal = new THREE.MeshStandardMaterial({ map: sign(), roughness: 0.4, emissive: 0xffffff, emissiveIntensity: 0 }); opal.emissiveMap = opal.map; for (let k = 0; k < 4; k++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 0.166).translate(0, 2.23, 0.4925).rotateY(k * Math.PI / 2), opal); m.receiveShadow = true; g.add(m); }
  const paneM = new THREE.MeshBasicMaterial({ color: 0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }), panes = new THREE.Mesh(lump([-1, 1].map(s => new THREE.PlaneGeometry(0.66, 1.56).rotateY(Math.PI / 2).translate(s * 0.44, 1.26, 0))), paneM); g.add(panes);
  const bulbM = new THREE.MeshBasicMaterial({ color: 0x0b0a08 }); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 0.035, 20).translate(0, 2.03, 0), bulbM));
  // snow blown against its back
  makeBank(scene, land, (q, a) => { const s = Math.sin(a), c = Math.cos(a), r = 0.5 / Math.max(Math.abs(s), Math.abs(c)) + q * 3.1 * (0.9 + 0.25 * noise(s * 1.5, 2, c * 1.5)), deep = 0.05 + 1.22 * smooth(-0.35, 0.95, Math.cos(a - 2.45)) * (1 + 0.2 * noise(s * 2 + 5, 1, c * 2)), u = s * r, v = c * r; return [x + u * c0 + v * s0, z - u * s0 + v * c0, deep * (1 - q * q) ** 2.4]; }, { only: 'snow', ns: 96 });

  // ---------- the receiver ----------
  // Along y, the end for his ear on top. What he hears comes out towards -z.
  const receiver = solid(scene, lump([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(0, 0.15, 0), V(0, 0.12, 0.045), V(0, 0.04, 0.062), V(0, -0.04, 0.062), V(0, -0.12, 0.045), V(0, -0.15, 0)]), 24, 0.022, 10), put(new THREE.CylinderGeometry(0.034, 0.050, 0.055, 22), 0, 0.15, -0.012, Math.PI / 2), put(new THREE.CylinderGeometry(0.030, 0.052, 0.062, 22), 0, -0.152, -0.014, Math.PI / 2 - 0.22)]), new THREE.MeshStandardMaterial({ color: 0x101218, roughness: 0.32, metalness: 0.1 })); receiver.matrixAutoUpdate = false; receiver.frustumCulled = false;
  const hook = { p: L(0.215, 1.40, -0.17), q: g.getWorldQuaternion(Q()).multiply(Q().setFromAxisAngle(UP, Math.PI / 2)) }, tie = L(-0.05, 1.01, -0.2), now = { p: hook.p.clone(), q: hook.q.clone() };
  const EAR = V(0.362, 0.006, -0.02), MOUTH = V(0.225, -0.185, -0.285), atEar = M => { const a = EAR.clone().applyMatrix4(M), b = MOUTH.clone().applyMatrix4(M), p = a.clone().lerp(b, 0.5), Y = a.sub(b).normalize(), Z = p.clone().sub(V(0, -0.03, 0.01).applyMatrix4(M)); Z.addScaledVector(Y, -Z.dot(Y)).normalize(); return { p, q: Q().setFromRotationMatrix(M4().makeBasis(Y.clone().cross(Z), Y, Z)) }; };
  // the cord: hangs in a bow between the box and the receiver
  const NC = 22, NR = 6, cg = new THREE.BufferGeometry(), cp = new Float32Array((NC + 1) * NR * 3), cn = new Float32Array((NC + 1) * NR * 3), ci = []; for (let i = 0; i < NC; i++) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR; ci.push(a, b, a + NR, b, b + NR, a + NR); } cg.setAttribute('position', new THREE.BufferAttribute(cp, 3)); cg.setAttribute('normal', new THREE.BufferAttribute(cn, 3)); cg.setIndex(ci);
  const cord = solid(scene, cg, new THREE.MeshStandardMaterial({ color: 0x15161b, roughness: 0.7 })); cord.frustumCulled = false; const hang = (a, b, long) => { const d = a.distanceTo(b), low = Math.sqrt(Math.max(0.004, 0.375 * d * Math.max(0, long - d)) + 0.0001), P = t => a.clone().lerp(b, t).add(V(0, -4 * low * t * (1 - t), 0)), floor = land.H(a.x, a.z) + 0.05; for (let i = 0; i <= NC; i++) { const p = P(i / NC), t = P(Math.min(1, i / NC + 0.02)).sub(P(Math.max(0, i / NC - 0.02))).normalize(), s = Math.abs(t.y) > 0.98 ? V(1, 0, 0) : V().crossVectors(t, UP).normalize(), u = V().crossVectors(s, t); p.y = Math.max(p.y, floor); for (let k = 0; k < NR; k++) { const e = k / NR * TAU, o = (i * NR + k) * 3, n = s.clone().multiplyScalar(Math.cos(e)).addScaledVector(u, Math.sin(e)); n.toArray(cn, o); p.clone().addScaledVector(n, 0.0095).toArray(cp, o); } } cg.attributes.position.needsUpdate = cg.attributes.normal.needsUpdate = true; };

  // ---------- the wire ----------
  // From its roof up into the sky and over to one of his fingertips. From the front that is right behind the box.
  const wire = makeThread(scene, { wide: 0.012, thin: 0.0012 }), a0 = L(0, 2.8, -0.2), tip = sky.touch(1, 0.815); wire.lay(Array.from({ length: 160 }, (_, i) => { const u = (i / 159) ** 2; return a0.clone().lerp(tip.p, u).add(V(0, -22 * u * (1 - u), 0)); })); /* it sags a little, like any long wire */ wire.own.uSoft.value = 0.5;

  const at = L(0, 1.96, 0.5), halo = makeHalo(scene), inside = V().copy(L(0.05, 1.35, -0.1)), close = out(-0.03, 0, 0.62), stand = out(0.02, 0, 1.14), valley = out(1.9, 1.7, 9), yawAt = (a, b) => Math.atan2(a.x - b.x, a.z - b.z); // close: from where his arm is long enough
  const lantern = { at, group: g, heat: 0, power: 0,
    set(k, cam) { const on = land.over ? 0 : k * smooth(LIFT, LIFT + 0.35, w.lit), blink = w.lit < LIFT ? w.bell : 0, d = at.distanceTo(cam.position), far = smooth(12, 60, d); this.heat = on; this.power = on * 0.52 + blink * 0.26; glow.value[0].w = this.power * 0.75; opal.emissiveIntensity = 0.46 * on + 0.34 * blink; paneM.color.setRGB(0.20, 0.096, 0.032).multiplyScalar(this.power); bulbM.color.setRGB(0.04 + 5.5 * this.power, 0.035 + 2.9 * this.power, 0.03 + 0.95 * this.power); halo.set(at, on * (0.16 + 0.84 * far) + blink * (0.25 + 0.75 * far) * smooth(95, 60, d), lerp(1.1 + d * 0.03, 1.2 + d * 0.035, k)); } };

  let k = 0, grip = 0, fall = 0, clock = 0.9, held = false, puff = 0, does = null, slip = null, from = null; const swing = { a: 0, v: 0 }, block = [{ x: x - 0.24 * s0, z: z - 0.24 * c0, w: 1.12, d: 0.62, yaw, r: 1.05 }], drift = [...block, (p => ({ x: p.x, z: p.z, r: 1.45, corner: true }))(out(0.95, 0, -1.2))];
  const w = { name: 'phone', hidden: true, quiet: true, ask: 'pick it up', reach: 1.05, lantern, at, lit: 0, bell: 0, rings: false, still: false, gale: 0, near: 0, wire, receiver, out, get block() { return land.over ? block : drift; }, leaf: (p => ({ x: p.x, z: p.z, w: 0.76 * SIZE, d: 0.06, yaw: yaw + 2.86 }))(L(0.775, 0, 0.576)), /* its open door, for the camera */
    shots: () => flow([[0, out(-2.7, 2.1, 2.3), out(0, 1.65, 0.3), 48], [LIFT - 0.3, out(-1.98, 1.78, 0.04), out(0.05, 1.62, 0.12), 44], [LIFT + 0.6, out(-1.98, 1.80, 0.10), out(0.03, 1.66, 0.16), 43], [LIFT + 2.4, out(-1.45, 1.95, 3.35), out(0, 1.66, 1.0), 43], /* through the panes while he takes it off its hook, then round to his face */ [SPEAK + 2.8, out(-1.1, 1.9, 2.95), out(0, 1.70, 0.84), 41], [IN + 0.2, out(-1.7, 1.7, 4.0), out(0, 2.0, 0.6), 47], [IN + 2.6, out(-3.4, 1.2, 9.5), out(-0.4, 4.4, 0), 58], [AGAIN + 0.6, out(-5.0, 2.4, 16), out(-1.4, 7.4, 0), 65], [DONE + 0.4, out(-5.8, 3.0, 19), out(-1.8, 8.0, 0), 66]]), long: DONE + 0.4,
    get stand() { return w.lit < LIFT + 0.9 ? close : stand; }, exact: 0.06, inside: true, least: AGAIN + 0.9,
    // Once he has it at his ear he turns round, to the right, and looks out over the valley. His head goes a little ahead of him.
    turn(t = w.lit) { if (t < LIFT + 0.8) return null; const a = yawAt(close, inside), b = yawAt(stand, valley); let d = Math.atan2(Math.sin(b - a), Math.cos(b - a)); if (d > 0) d -= TAU; return a + d * smooth(LIFT + 0.8, LIFT + 2.2, t); },
    get gaze() { const t = w.lit, a = t < LIFT + 2.4 ? w.turn(t + 0.2) : null; return a != null ? V(stand.x - Math.sin(a) * 9, stand.y + 1.75, stand.z - Math.cos(a) * 9) : t < LIFT + 1 ? inside : t < IN + 1.5 ? valley : V(valley.x, valley.y + 7, valley.z); },
    light(sound) { k = grip = fall = 0; slip = null; held = true;
      for (const [m, a] of [[38, 0], [45, 0.06], [50, 0.12]]) sound.note(m, { v: 0.13, warm: 1, long: 3.4, at: AGAIN + 0.1 + a }); sound.rumble(0.22, 5); [90, 93, 98].forEach((m, i) => sound.note(m, { v: 0.03, long: 1.6, at: AGAIN - 0.35 + i * 0.12 })); sound.hum([[57, 0], [62, 0.84], [66, 1.68], [64, 2.52], [62, 2.94], [64, 3.36]], AGAIN + 0.15, 0.84); },
    // His right hand. mine: he is listening
    hold(dt, pose, lofi, mine) {
      const t = w.lit, had = grip; w.still = mine && t > LIFT && t < SPEAK; w.gale = mine ? smooth(SPEAK, SPEAK + 1, t) : Math.max(0, w.gale - dt / 3); k = clamp(k + (mine && t > LIFT - 0.7 ? dt / 0.55 : -dt / 0.4), 0, 1); if (mine) held = true;
      if (mine && t > LIFT) grip = Math.min(1, grip + dt / 0.9); else if (!mine && grip > 0) { grip = 0; slip = null; from = { p: now.p.clone(), q: now.q.clone() }; fall = 1e-3; swing.a = 0.5; swing.v = 0; } w.took = !had && grip > 0;
      const forth = smooth(LIFT - 1, LIFT - 0.2, t) * smooth(LIFT + 0.8, LIFT + 0.1, t) * (mine ? 1 : 0); pose.lean = 0.34 * forth; pose.twist = 0.32 * forth; pose.spin = mine && t > LIFT + 0.8 && t < LIFT + 2.5; if (k <= 0) return;
      // Where the receiver should be by now: on its hook, on its way, or at his ear. His hand goes where it can hold it there. When he lets go, his hand comes back from where it was.
      pose.tel = { k: smooth(0, 1, k), hand(head, own, back) {
        if (!mine) return does ??= { at: own(now.p), to: V(0, 1, 0), palm: V(-1, 0, 0), elbow: V(1, -0.75, 0.5) }; const u = smooth(0, 1, grip), shut = smooth(LIFT - 0.12, LIFT + 0.1, t), p = own(hook.p), q = back.clone().multiply(hook.q); if (u > 0) { const e = atEar(head); p.lerp(e.p, u); p.y -= 0.10 * Math.sin(u * Math.PI); q.slerp(e.q, u); }
        const M = M4().compose(p, q, ONE).multiply(HOLD), X = V(), Y = V(), Z = V(); M.extractBasis(X, Y, Z); return does = { at: V().setFromMatrixPosition(M).addScaledVector(Z, 0.075).addScaledVector(Y, -0.03 * (1 - shut)), to: Z.negate(), palm: Y, elbow: V(0.2, -1, 0.3).lerp(V(lerp(0.05, 0.3, smooth(LIFT + 1.2, LIFT + 2.2, t)), -0.6, -0.8), u), /* close to him while he is in the box */ curl: lerp(0.22, 0.72, shut), thumb: lerp(0.05, 0.5, shut) };
      } };
      if (mine && t > LIFT + 0.6) { pose.roll = -0.10 * smooth(LIFT + 0.6, LIFT + 1.6, t); lofi.face.lid = lerp(1, 1.42, smooth(SPEAK + 0.1, SPEAK + 0.5, t) * smooth(IN + 1, IN - 1, t)); lofi.face.open = 0.28 * smooth(SPEAK + 0.5, SPEAK + 1.2, t) * smooth(IN + 0.5, IN - 0.8, t); }
    },
    update(dt, T, cam, sparks, sound, lofi) {
      const t = w.lit, breath = w.breath ?? 0, d = at.distanceTo(cam.position);
      if (dt > 0) { // the bell
        const was = clock % ROUND; clock += dt; const c = clock % ROUND, starts = (was > c && c >= 0) || (was < 0.6 && c >= 0.6); w.bell = w.rings && t < LIFT ? rings(clock) : 0;
        if (w.rings && t < LIFT && starts && d < 92) { const to = V().subVectors(at, cam.position).normalize(), side = to.dot(V(1, 0, 0).applyQuaternion(cam.quaternion)); sound.ring({ v: 0.34 * (1 - smooth(4, 92, d)) ** 2.2, pan: side * 0.85 * smooth(1, 6, d), dull: lerp(7500, 900, smooth(4, 60, d)), wet: 0.25 + 0.5 * smooth(5, 50, d) }); }
        if (w.took) { w.took = false; sound.unhook(); }
      }
      // where the receiver is: on its hook, at his ear, or hanging down on its cord
      const long = 0.66, a = swing.a, low = { p: tie.clone().add(V(Math.sin(a) * long * c0, -Math.cos(a) * long, -Math.sin(a) * long * s0)), q: Q().setFromAxisAngle(UP, yaw).multiply(Q().setFromEuler(new THREE.Euler(0, 0.7, Math.PI + a))) };
      if (dt > 0) { swing.v += (-14 * Math.sin(swing.a) + 0.9 * breath - 0.5 * swing.v) * dt; swing.a += swing.v * dt; if (fall > 0) fall += dt; }
      if (!t || (held && !grip && !fall)) { now.p.copy(hook.p); now.q.copy(hook.q); if (w.bell > 0.05) now.p.y += 0.006 * Math.sin(T * 95) * w.bell; }
      else if (grip > 0) { // in his hand: where he took hold of it (slip), and a moment later where it lies best
        const hand = M4().multiplyMatrices(lofi.group.matrixWorld, lofi.mitts[0].root.matrix), u = smooth(LIFT, LIFT + 0.3, t); if (!slip) { slip = { p: V(), q: Q() }; hand.clone().invert().multiply(M4().compose(hook.p, hook.q, ONE)).decompose(slip.p, slip.q, V()); }
        hand.multiply(M4().compose(slip.p.clone().lerp(IT.p, u), slip.q.clone().slerp(IT.q, u), ONE)).decompose(now.p, now.q, V());
      }
      else { const u = fall > 0 ? Math.min(1, fall / 0.42) : 1; if (u < 1) { now.p.lerpVectors(from.p, low.p, u * u); now.q.slerpQuaternions(from.q, low.q, u * u); } else { now.p.copy(low.p); now.q.copy(low.q); } } // it falls until the cord catches it
      receiver.matrix.compose(now.p, now.q, V(1, 1, 1)); receiver.matrixWorldNeedsUpdate = true; const end = V(0, -0.185, 0.0).applyQuaternion(now.q).add(now.p); if (d < 60) hang(tie, end, 1.75);
      // what comes out of it
      w.near = !t || t < SPEAK ? 0 : grip > 0 ? 1 : 0.5 * smooth(7, 1.2, Math.hypot(lofi.pos.x - x, lofi.pos.z - z)); if (dt > 0 && t > SPEAK && d < 16 && breath > 0.12 && !land.over) for (puff += dt * (grip > 0 ? 34 : 12) * breath; puff > 1; puff--) { const o = V((Math.random() - 0.5) * 0.05, 0.15 + (Math.random() - 0.5) * 0.05, -0.05).applyQuaternion(now.q).add(now.p), f = V(0, 0, -1).applyQuaternion(now.q); if (grip > 0) f.multiplyScalar(-0.35).add(V(0, 0.5, 0)); sparks.spawn(o, V(f.x * 0.5 + (Math.random() - 0.5) * 0.3, f.y * 0.5 + 0.12 * Math.random(), f.z * 0.5 + 0.45 * breath), 0.9 + Math.random() * 0.8, 0.14 + 0.24 * Math.random(), [0.10, 0.12, 0.15], 0.1); }
      // the light on its way up the wire, and the wire in the moonlight
      const u = clamp((t - IN - 0.4) / (AGAIN - IN - 0.5), 0, 1), day = 1 - Math.min(1, SKY.uOut.value + SKY.uReal.value), o = wire.own, high = smooth(420, 160, d); wire.m.visible = day * high > 0.01; o.uTo.value = u > 0 ? wire.long * u ** 4 + 0.02 : 0; o.uLong.value = 0.35 + 0.05 * o.uTo.value; o.uSoft.value = 0.2 + 0.1 * o.uTo.value; o.uBead.value = 2.2 * day * high * smooth(0, 0.05, u) * smooth(AGAIN + 0.5, AGAIN - 0.1, t); o.uK.value = day * high * (0.95 + 0.45 * breath) * smooth(0, 0.1, u) * lerp(1, 0.4, smooth(DONE + 0.4, DONE + 6, t)); o.uBase.value = day * high * 0.8;
      // It ends at a fingertip, and there his light spreads, brighter and darker with every breath. Some of it stays.
      SKY.uCall.value.set(tip.p.x, tip.p.y, tip.p.z, lerp(10, 70, smooth(AGAIN - 0.15, AGAIN + 1.8, t))); SKY.uCallK.value = day * smooth(AGAIN - 0.15, AGAIN + 0.9, t) * lerp(1, 0.2, smooth(DONE + 0.4, DONE + 6, t)) * (0.62 + 0.46 * breath);
    },
    reset() { k = grip = fall = swing.a = swing.v = 0; does = slip = null; held = false; w.gale = 0; w.still = false; } };
  return w;
};
