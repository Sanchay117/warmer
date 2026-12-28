// A town, asleep under the snow. All that shows is one chimney with a little smoke, a few stumps, and a weathercock no higher than his knee.
// Its houses are really down there. In winter their light comes up through the snow (ground.js), and in summer he can walk between them.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, TAU, put, box, rod, lump, worn, solid, ironwork, makeLantern, HANG, clamp, lerp, smooth } from './stuff.js';
import { U } from '../glsl.js';
import { SUM, GATE } from './summer.js';
import { GROUND, WAKES } from './ground.js';
import { SKY, seeded } from './sky.js';
import { flow } from './rig.js';
import { HOUSES, CHAPEL, LONE, WELL, WALLS, YAW, fromTown } from './plan.js';

// Many shapes, each with its colour, as one
const tint = (g, hex) => { const o = g.index ? g.toNonIndexed() : g, c = new THREE.Color(hex), n = o.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); for (const k of Object.keys(o.attributes)) if (k !== 'position' && k !== 'normal') o.deleteAttribute(k); return o.setAttribute('color', new THREE.BufferAttribute(a, 3)); };
const COLOR = { key: 'colored', color: 'diffuseColor.rgb *= vColor.rgb;' };
// Rows of tiles, each a little different. Which way the roof falls is in its normal.
const TILES = { key: 'tiles', color: `diffuseColor.rgb *= vColor.rgb; { vec2 down = normalize(wn.xz + 1e-4); float row = vP.y * 5.6, id = floor(row), across = dot(vP.xz, vec2(-down.y, down.x)) * 4.4 + .5 * mod(id, 2.), c = floor(across), e = abs(fract(across) - .5) * 2., far = clamp(fwidth(row) * 1.2, 0., 1.); diffuseColor.rgb *= mix(mix(.62, 1.12, fract(row)) * mix(1., .72, smoothstep(.82, 1., e)) * (.80 + .4 * h31(vec3(id, c, 1.))), .9, far); }` };

const prism = (w, d, eaves, ridge, deep = 0.9) => new THREE.ExtrudeGeometry(new THREE.Shape([[-d / 2, -deep], [d / 2, -deep], [d / 2, eaves], [0, ridge], [-d / 2, eaves]].map(p => new THREE.Vector2(...p))), { depth: w, bevelEnabled: false }).translate(0, 0, -w / 2).rotateY(Math.PI / 2);
const PLASTER = [0xe6dcc4, 0xd8b47a, 0xe9e6dc, 0xd29a84, 0xb9c6c4, 0xdccb9c], ROOF = [0x9c4a30, 0x7f3d2c, 0xa85a38, 0x5f5a5c], SHUT = [0x3d6b5c, 0x2f5a7d, 0x8c3a2e, 0x556b3a], WOOD = 0x5a3e28, STONE = 0x8d877c, BLOOM = [0xd8344a, 0xf08a9c, 0xf4efe6, 0xe8a020];

export const makeTown = (scene, land, [x, z]) => {
  const rnd = seeded(23), one = list => list[Math.floor(rnd() * list.length)], walls = [], roofs = [], panes = [], tops = [], up = (a, b) => land.H(a, b), y = up(x, z);
  const place = (h, v) => { const [a, b] = fromTown(h.u, h.v); return new THREE.Matrix4().makeTranslation(a, v, b).multiply(new THREE.Matrix4().makeRotationY(YAW - (h.turn ? Math.PI / 2 : 0))); };
  // A window in a wall: at u along it and v up, w and hh its size. wall(u, v, out): from there to the house
  const windowIn = (add, glass, wall, u, v, w, hh, shut, sill = true) => {
    glass(wall(new THREE.PlaneGeometry(w, hh), u, v, 0.02)); const b = (bw, bh, bd, du, dv, dz, hex) => add(wall(new THREE.BoxGeometry(bw, bh, bd), u + du, v + dv, dz), hex);
    b(w + 0.2, 0.1, 0.12, 0, hh / 2 + 0.05, 0.03, WOOD); b(0.1, hh, 0.12, -w / 2 - 0.05, 0, 0.03, WOOD); b(0.1, hh, 0.12, w / 2 + 0.05, 0, 0.03, WOOD); b(w + 0.3, 0.09, 0.2, 0, -hh / 2 - 0.05, 0.06, WOOD); b(0.045, hh, 0.05, 0, 0, 0.03, 0xe9e2d2); b(w, 0.045, 0.05, 0, hh * 0.16, 0.03, 0xe9e2d2);
    if (shut) for (const s of [-1, 1]) b(w * 0.48, hh + 0.06, 0.05, s * (w * 0.74 + 0.1), 0, 0.05, shut);
    if (sill) { b(w + 0.1, 0.16, 0.2, 0, -hh / 2 - 0.02, 0.2, 0x7a5636); for (let i = 0; i < 7; i++) { const g = new THREE.IcosahedronGeometry(0.07 + rnd() * 0.04, 0), q = rnd(); add(wall(g, u + (i / 6 - 0.5) * w, v - hh / 2 + 0.09 + rnd() * 0.08, 0.17 + rnd() * 0.1), q < 0.45 ? 0x4d7a34 : one(BLOOM)); } }
  };
  const build = h => {
    const M = place(h, 0), [cx, cz] = fromTown(h.u, h.v), hw = h.w / 2, hd = h.d / 2; let base = 1e9; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) { const p = V(a * hw, 0, b * hd).applyMatrix4(M); base = Math.min(base, land.summerH(p.x, p.z)); } M.setPosition(cx, base, cz);
    const add = (g, hex) => walls.push(tint(g, hex).applyMatrix4(M)), tile = (g, hex) => roofs.push(tint(g, hex).applyMatrix4(M)), glass = g => panes.push(g.toNonIndexed().applyMatrix4(M)), P = (a, b, c) => V(a, b, c).applyMatrix4(M);
    const side = -Math.sign(h.v) * (h.turn ? 1 : 1), wash = h === CHAPEL ? 0xe9e6dc : one(PLASTER), shut = one(SHUT), roof = h === CHAPEL ? 0x5b6470 : one(ROOF), rise = h.ridge - h.eaves, over = 0.40, drop = rise * (hd + over) / hd, long = Math.hypot(hd + over, drop), lean = Math.atan2(drop, hd + over);
    add(prism(h.w, h.d, h.eaves, h.ridge - 0.02), wash); add(box(h.w + 0.18, 1.35, h.d + 0.18, 0, -0.3, 0), STONE);
    for (const s of [-1, 1]) tile(box(h.w + 0.66, 0.13, long, 0, h.ridge + 0.07 - drop / 2, s * (hd + over) / 2, s * lean), roof); tile(box(h.w + 0.7, 0.13, 0.26, 0, h.ridge + 0.11, 0), roof);
    // walls: along the ridge (long), and the gables. u to the right as somebody in front of it sees it
    const eave = s => (g, u, v, o) => { if (s < 0) g.rotateY(Math.PI); return g.translate(s * u, v, s * (hd + o)); }, gable = s => (g, u, v, o) => g.rotateY(s * Math.PI / 2).translate(s * (hw + o), v, -s * u);
    if (h === CHAPEL) {
      for (const s of [-1, 1]) for (const u of [-1.9, 0, 1.9]) windowIn(add, glass, eave(s), u, 1.9, 0.6, 1.7, 0, false);
      const t = h.tower, tx = hw - 0.1; add(box(t, 6.3, t, tx, 2.05, 0), wash); add(box(t + 0.2, 0.18, t + 0.2, tx, 5.2, 0), STONE); for (const [a, b, r] of [[1, 0, Math.PI / 2], [-1, 0, -Math.PI / 2], [0, 1, 0], [0, -1, Math.PI]]) add(put(new THREE.PlaneGeometry(0.62, 0.95), tx + a * (t / 2 + 0.02), 4.45, b * (t / 2 + 0.02), 0, r), 0x15110e);
      const tip = P(tx, 0, 0), top = Math.max(base + h.spire, up(tip.x, tip.z) + 0.42), tall = top - base - 5.2; tile(put(new THREE.ConeGeometry(t * 0.82, tall, 4, 1, true).rotateY(Math.PI / 4), tx, 5.2 + tall / 2, 0), roof);
      add(box(1.05, 2.1, 0.12, 0, 1.2, 0).rotateY(Math.PI / 2).translate(tx + t / 2 + 0.02, 0, 0), 0x6a4a2c); add(put(new THREE.CircleGeometry(0.34, 20), tx + t / 2 + 0.03, 3.25, 0, 0, Math.PI / 2), 0xece4cf); add(put(new THREE.TorusGeometry(0.36, 0.05, 6, 24), tx + t / 2 + 0.03, 3.25, 0, 0, Math.PI / 2), WOOD); for (const [a, l] of [[-1.05, 0.20], [0.35, 0.29]]) add(box(0.03, l, 0.035, 0, l / 2, 0).rotateX(-a).translate(tx + t / 2 + 0.05, 3.25, 0), 0x1d1712); // it stopped at ten
      return { tip: V(tip.x, top, tip.z) };
    }
    // beams
    for (const a of [-1, 1]) { for (const b of [-1, 1]) add(box(0.17, h.eaves, 0.17, a * hw, h.eaves / 2, b * hd), WOOD); add(box(h.w + 0.12, 0.16, 0.12, 0, h.eaves - 0.08, a * hd), WOOD); add(box(0.12, 0.16, h.d + 0.1, a * hw, h.eaves, 0), WOOD); for (const b of [-1, 1]) add(box(0.1, 0.11, h.eaves * 0.42, a * (hw + 0.01), h.eaves * 0.79, b * hd * 0.80, b * 0.95), WOOD); }
    // the front: a door and windows. The other sides: windows
    const door = (wall, u) => { add(wall(new THREE.BoxGeometry(1.0, 2.05, 0.1), u, 1.12, 0.03), shut); add(wall(new THREE.BoxGeometry(1.26, 0.13, 0.16), u, 2.2, 0.05), WOOD); for (const s of [-1, 1]) add(wall(new THREE.BoxGeometry(0.13, 2.1, 0.16), u + s * 0.57, 1.12, 0.05), WOOD); add(wall(new THREE.BoxGeometry(1.5, 0.2, 0.7), u, 0.02, 0.35), STONE); add(wall(new THREE.SphereGeometry(0.045, 8, 6), u + 0.36, 1.1, 0.1), 0xb98b3a); };
    const low = 1.58, W = 0.78, HH = 0.98; if (h.turn) { door(gable(side), 0); for (const s of [-1, 1]) windowIn(add, glass, gable(side), s * h.d * 0.335, low, 0.6, HH, 0); windowIn(add, glass, gable(-side), 0, low, W, HH, shut, false); for (const s of [-1, 1]) for (const u of [-0.25, 0.25]) windowIn(add, glass, eave(s), u * h.w, low, W, HH, shut); }
    else { const at = one([-1, 0, 1]); for (const k of [-1, 0, 1]) if (k === at) door(eave(side), k * h.w * 0.31); else windowIn(add, glass, eave(side), k * h.w * 0.31, low, W, HH, at === 0 ? shut : 0); for (const u of [-0.25, 0.25]) windowIn(add, glass, eave(-side), u * h.w, low, W, HH, shut, false); for (const s of [-1, 1]) windowIn(add, glass, gable(s), 0, low, W, HH, shut, false); }
    for (const s of [-1, 1]) windowIn(add, glass, gable(s), 0, h.eaves + rise * 0.30, 0.52, 0.6, 0, false);
    // the chimney. Those that reach through the snow in winter come out just so far that somebody can trip over them, except one.
    const c = P(hw - 0.85, 0, 0.35), shows = h === LONE ? 1.15 : 0.20 + 0.16 * rnd(), top = h.stack > 6.3 ? Math.max(base + h.stack, up(c.x, c.z) + shows) : base + h.stack, t = top - base; add(box(0.58, t - h.eaves, 0.58, hw - 0.85, (t + h.eaves) / 2, 0.35), 0x8f5b48); add(box(0.74, 0.12, 0.74, hw - 0.85, t - 0.12, 0.35), 0x7d7468); for (const s of [-1, 1]) add(put(new THREE.CylinderGeometry(0.085, 0.11, 0.26, 10), hw - 0.85 + s * 0.15, t + 0.08, 0.35), 0xa8573a);
    tops.push({ p: V(c.x, top + 0.2, c.z), when: WAKES(h), base: h === LONE ? 0.75 : 0, h }); return { chimney: V(c.x, top, c.z) };
  };
  for (const h of HOUSES) h === LONE ? null : build(h); const { chimney } = build(LONE), { tip } = build(CHAPEL);
  { // the well
    const [a, b] = fromTown(WELL.u, WELL.v), v = land.summerH(a, b), M = new THREE.Matrix4().makeTranslation(a, v, b).multiply(new THREE.Matrix4().makeRotationY(YAW)), add = (g, hex) => walls.push(tint(g, hex).applyMatrix4(M)); add(new THREE.LatheGeometry([[0.9, -0.4], [0.88, 0.78], [0.96, 0.8], [0.96, 0.92], [0.68, 0.92], [0.66, 0.1]].map(p => new THREE.Vector2(...p)), 28), STONE); add(new THREE.CircleGeometry(0.68, 24).rotateX(-Math.PI / 2).translate(0, 0.35, 0), 0x12242a); for (const s of [-1, 1]) add(box(0.12, 2.0, 0.12, s * 0.78, 1.72, 0), WOOD); add(new THREE.CylinderGeometry(0.09, 0.09, 1.5, 10).rotateZ(Math.PI / 2).translate(0, 1.95, 0), WOOD); for (const s of [-1, 1]) roofs.push(tint(box(2.1, 0.09, 0.86, 0, 2.86, s * 0.34, s * 0.62), 0x7f3d2c).applyMatrix4(M)); add(new THREE.CylinderGeometry(0.17, 0.14, 0.3, 12).translate(0.1, 1.2, 0), 0x7a5636); add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 5).translate(0.1, 1.65, 0), 0xb09a70); }

  const glow = { value: [new THREE.Vector4(0, -99, 0, 0)] }, join = list => mergeGeometries(list), wallM = worn(0xffffff, { drift: 0.25, snow: 0.95, grain: [0.55, 0.45, 0.55], glow, more: COLOR }), roofM = worn(0xffffff, { drift: 0.2, snow: 1, grain: [0.6, 0.6, 0.6], rough: 0.85, more: TILES }), glassM = new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.16, metalness: 0.1, emissive: 0xff8a30, emissiveIntensity: 0 }); wallM.vertexColors = roofM.vertexColors = true;
  solid(scene, join(walls), wallM); solid(scene, join(roofs), roofM); solid(scene, mergeGeometries(panes.map(g => { g.deleteAttribute('uv'); return g; })), glassM, false);

  // The weathercock. The wind here turns every few seconds, because it is somebody breathing, and it turns with it.
  const cock = new THREE.Group(), brass = worn(0xa8812e, { rough: 0.45, metal: 0.55, drift: 0.1, snow: 0.5, glow: null }); cock.position.copy(tip); scene.add(cock);
  { const s = new THREE.Shape(); s.moveTo(0.30, 0.10); s.quadraticCurveTo(0.22, 0.02, 0.05, 0.03); s.quadraticCurveTo(-0.16, 0.02, -0.20, 0.16); s.quadraticCurveTo(-0.24, 0.30, -0.42, 0.26); s.quadraticCurveTo(-0.40, 0.44, -0.26, 0.46); s.quadraticCurveTo(-0.10, 0.44, -0.04, 0.27); s.quadraticCurveTo(0.08, 0.24, 0.13, 0.38); s.lineTo(0.12, 0.47); s.lineTo(0.17, 0.45); s.lineTo(0.19, 0.51); s.lineTo(0.23, 0.46); s.lineTo(0.27, 0.48); s.quadraticCurveTo(0.29, 0.43, 0.27, 0.40); s.lineTo(0.35, 0.37); s.lineTo(0.27, 0.34); s.quadraticCurveTo(0.27, 0.22, 0.30, 0.10);
    const bird = new THREE.ExtrudeGeometry(s, { depth: 0.022, bevelEnabled: false, curveSegments: 6 }).translate(0, 0.16, -0.011), parts = [bird, new THREE.CylinderGeometry(0.014, 0.02, 0.5, 6).translate(0, 0.02, 0), box(0.86, 0.022, 0.022, 0, 0.12, 0), put(new THREE.ConeGeometry(0.05, 0.13, 4), 0.47, 0.12, 0, 0, 0, -Math.PI / 2), box(0.13, 0.12, 0.012, -0.42, 0.12, 0), new THREE.SphereGeometry(0.05, 10, 8).translate(0, -0.12, 0)]; solid(cock, mergeGeometries(parts.map(g => { const o = g.index ? g.toNonIndexed() : g; o.deleteAttribute('uv'); return o; })), brass); }

  // Smoke. Every chimney has its own few puffs, and they have no memory: where one is follows from the time.
  const NP = 30, sp = [], ss = []; for (const t of tops) for (let i = 0; i < NP; i++) { sp.push(t.p.x, t.p.y, t.p.z); ss.push((i + rnd() * 0.6) / NP, rnd(), t.when, t.base); }
  const sg = new THREE.BufferGeometry(), puff = { uTime: U.uTime, uLit: { value: 0 }, uH: U.uTall, uBlow: { value: 0 }, uOut: SKY.uOut, ...SUM }; sg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); sg.setAttribute('aS', new THREE.Float32BufferAttribute(ss, 4));
  const smoke = new THREE.Points(sg, new THREE.ShaderMaterial({ uniforms: puff, transparent: true, depthWrite: false, vertexShader: `attribute vec4 aS; uniform float uTime, uLit, uH, uBlow, uOut; varying vec4 vC; varying float vS; ${GATE}
    void main(){ float age = fract(uTime * .072 + aS.x), a = aS.y * 40., on = max(aS.w, .9 * smoothstep(0., 2.5, uLit - aS.z)); vec3 p = position + vec3(0., age * (3.6 + 1.2 * aS.y), 0.); p.xz += vec2(sin(a + age * 4.), cos(a * 1.3 + age * 3.4)) * (.03 + .40 * age * age) + vec2(.10, .85) * uBlow * age * age * 2.6;
      float b = beyond(p), day = max(b, uOut), warm = smoothstep(.16, 0., age) * smoothstep(0., 1., uLit - aS.z); vC = vec4(mix(vec3(.115,.150,.235), vec3(.74,.78,.84), day) + vec3(.55,.24,.07) * warm * (1. - day), on * smoothstep(0., .05, age) * pow(1. - age, 1.3) * mix(.34, .26, day)); vS = a;
      vec4 v = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * v; gl_PointSize = min((.17 + 1.25 * age) * uH * projectionMatrix[1][1] * .5 / max(-v.z, .3), 400.); if (vC.a < .003) gl_Position = vec4(2., 2., 2., 1.); }`,
    fragmentShader: `varying vec4 vC; varying float vS; void main(){ vec2 q = gl_PointCoord * 2. - 1.; float r = length(q), a = atan(q.y, q.x), e = r + .10 * sin(a * 3. + vS) + .07 * sin(a * 5. - vS * 2.); gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(1., .15, e)); }` })); smoke.frustumCulled = false; smoke.renderOrder = 4; scene.add(smoke);

  // The lantern hangs beside the one chimney that smokes. P: from the middle of the town, along the street, up from the snow, across
  const P = (u, h, v) => { const [a, b] = fromTown(u, v); return V(a, y + h, b); }, near = (a, b) => V(chimney.x + a, 0, chimney.z + b), spot = near(1.25, -0.75), lamp = V(spot.x, up(spot.x, spot.z) + HANG * 1.1, spot.z), lantern = makeLantern(scene, lamp, { size: 1.1, turn: 0.4 }), feet = near(2.5, 0.6), first = near(1.7, 1.6); let arm; feet.y = up(feet.x, feet.z); first.y = up(first.x, first.z);
  { // When the snow has gone the street is far below it. Then an iron arm holds it, on two bands round the chimney.
    const foot = V(-0.42, -1.75, 0).multiplyScalar(1.1).applyAxisAngle(V(0, 1, 0), 0.4).add(lamp), at = h => V(chimney.x, foot.y + h, chimney.z), to = h => V(foot.x, foot.y + h, foot.z), out = foot.clone().sub(at(0)).normalize(), turn = YAW - (LONE.turn ? Math.PI / 2 : 0), wall = h => at(h).addScaledVector(out, 0.2), LOW = 0.10, HIGH = 0.82, list = [rod(wall(HIGH), to(HIGH), 0.030, 0.026, 8), rod(wall(LOW), to(LOW), 0.026, 0.022, 8), new THREE.SphereGeometry(0.062, 10, 8).scale(1, 1.5, 1).translate(foot.x, foot.y - 0.04, foot.z)];
    for (const h of [LOW, HIGH]) list.push(put(new THREE.BoxGeometry(0.65, 0.075, 0.65), chimney.x, foot.y + h, chimney.z, 0, turn, 0), new THREE.CylinderGeometry(0.052, 0.052, 0.11, 10).translate(foot.x, foot.y + h, foot.z));
    const curl = new THREE.CatmullRomCurve3(Array.from({ length: 22 }, (_, i) => { const s = i / 21, a = lerp(-1.9, 7.2, s), r = lerp(0.30, 0.055, s); return at(LOW + 0.36 + Math.sin(a) * r).addScaledVector(out, 0.66 - Math.cos(a) * r); })); list.push(new THREE.TubeGeometry(curl, 60, 0.017, 6));
    arm = solid(scene, lump(list), ironwork('thawed')); arm.visible = false; }
  const stumps = tops.filter(t => t.h.stack > 6.3).map(t => ({ x: t.p.x, z: t.p.z, r: 0.4 })); stumps.push({ x: tip.x, z: tip.z, r: 0.34 }); let turned = 0;
  const w = { name: 'town', hidden: true, lantern, arm, at: lamp, lit: 0, cock, smoke, chimney, tip, P, WALLS, get block() { return land.over ? WALLS : stumps; },
    shots: () => flow([[0, V(feet.x + 2.3, feet.y + 1.5, feet.z + 3.0), V(lamp.x - 0.2, lamp.y - 0.65, lamp.z), 48], [1.3, V(feet.x + 2.2, feet.y + 1.6, feet.z + 2.9), V(lamp.x - 0.1, lamp.y - 0.8, lamp.z), 48], [3.6, V(feet.x + 2.5, feet.y + 4.2, feet.z + 3.7), V(first.x + 0.4, first.y - 0.8, first.z - 0.4), 54], [6, P(12.5, 7, 9), P(3.5, -2.5, 1.5), 56], [11, P(19.5, 16.5, 5.5), P(-1.5, -4, -0.2), 52], [17, P(22, 20.5, 2), P(-2, -5, -0.3), 50]]), long: 17,
    stand: feet, gaze: first, least: 11.6,
    light(sound) { for (const t of tops) { const m = [62, 66, 69, 71, 74, 78, 81][Math.floor(t.when * 1.7) % 7]; sound.note(m, { v: 0.085, warm: 0.7, long: 2.2, at: t.when }); } for (let i = 0; i < 4; i++) sound.bell(10.2 + i * 2.1, i ? 0.8 : 1); },
    update(dt, T, cam) {
      GROUND.uTown.value.set(y, w.lit); puff.uLit.value = w.lit; const wind = GROUND.breath; puff.uBlow.value = wind; glow.value[0].set(lamp.x, lamp.y, lamp.z, lantern.power * 2.2); glassM.emissiveIntensity = 0.28 * smooth(1, 4, w.lit);
      turned = lerp(turned, clamp(wind * 3, -1, 1), 1 - Math.exp(-dt * 2.2)); cock.rotation.y = turned * Math.PI / 2 + 0.16 * Math.sin(T * 3.1) * (1 - Math.abs(turned) * 0.6);
    } };
  return w;
};
