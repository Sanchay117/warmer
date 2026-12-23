import * as THREE from 'three';
import { U } from './glsl.js';
import { makeView } from './view.js';
import { makeLand } from './land.js';
import { loadYeti, makeYeti, freeze, sitPose } from './lofi.js';
import { makePrints, makeSledLines, makeFire, makeRelics, makeFlame, makeHalo, makeSitter, makeWall, makeShards, makeHut, makeSled, makeSnow, makeSparks } from './props.js';
import { PLACE, MARK, STRIDE, way, wayAt, nearest, clamp, lerp, smooth, noise } from './shape.js';
import { makeSound, TUNE, CHORDS } from './sound.js';
import { makeInput } from './input.js';
import { WORDS } from './footprints.js';
import { meet, leave, again, visiting, long } from './walks.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), $ = id => document.getElementById(id), params = new URLSearchParams(location.search);
const near = (a, b, r) => (a.x - b.x) ** 2 + (a.z - b.z) ** 2 < r * r, ease = (a, b, dt, k) => a + (b - a) * (1 - Math.exp(-dt * k)), angle = a => Math.atan2(Math.sin(a), Math.cos(a));
const mark = n => import.meta.env.DEV && performance.mark(n); mark('code');
const met = meet(); let before = null; // whoever has waited longest. Asked for now, needed once the valley is built.
const view = makeView($('c')), { scene, cam, air, grade } = view, sound = makeSound(), input = makeInput($('c'), $('hold'));

// ---------- the valley ----------
const [land, skin, small] = await Promise.all([makeLand(scene), loadYeti('lofi'), loadYeti('crowd')]), H = (x, z) => land.H(x, z); mark('models');
const seated = freeze(skin, sitPose()), seatedSmall = freeze(small, sitPose());
const beside = (s, side) => { const p = wayAt(s); return [p.x - p.fz * side, p.z + p.fx * side]; }; // side > 0 is to the right, going up

const fires = [makeFire(scene, land, PLACE.fire1, { heat: 1 }), makeFire(scene, land, PLACE.fire2, { heat: 0.1, fallen: 0.6 }), makeFire(scene, land, PLACE.fire3, { heat: 0, fallen: 1 })];
const hump = makeSitter(scene, land, seated, PLACE.hump, { shells: 12 }), drift = makeSitter(scene, land, seated, PLACE.drift, { scale: 1.85, tint: 1, shells: 10 });
const others = [[41, 2.1, 0.95], [63.5, -2.2, 1.15], [93, 3.1, 1.0], [112, 3.3, 1.3], [131, 2.9, 0.9]].map(([s, side, scale]) => makeSitter(scene, land, seated, beside(s, side), { scale, tint: 0.7, shells: 7 }));
const wall = makeWall(scene, land, seatedSmall), shards = makeShards(scene, land, seated), hut = makeHut(scene, land), sled = makeSled(scene), snow = makeSnow(scene), sparks = makeSparks(scene);
const lines = makeSledLines(scene, land, MARK.fire3 + 3, MARK.sled + 1), lofi = makeYeti(skin, land), other = makeYeti(skin, land); scene.add(lofi.group, other.group); other.group.visible = false; other.own.uTint.value = 0.5;
const flame = makeFlame(scene, 0.5), lampFlame = makeFlame(scene, 0.32), halos = [0, 1, 2, 3].map(() => makeHalo(scene));
makeRelics(scene, land);
// What he takes from the hut
const onChest = new THREE.Group(), onHead = new THREE.Group(); onChest.matrixAutoUpdate = onHead.matrixAutoUpdate = false; lofi.group.add(onChest, onHead);
const red = new THREE.MeshStandardMaterial({ color: 0xb02a2c, roughness: 1, side: THREE.DoubleSide }), scarf = new THREE.Group(), loop = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.085, 10, 24).rotateX(Math.PI / 2).scale(1, 1.1, 0.92), red), tailGeo = new THREE.PlaneGeometry(0.2, 1.05, 1, 12).translate(0, -0.52, 0), tail = new THREE.Mesh(tailGeo, red), staff = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.042, 2.2, 8), new THREE.MeshStandardMaterial({ color: 0x5a3f28, roughness: 1 }));
loop.position.set(0, 1.57, 0); tail.position.set(-0.12, 1.56, 0.3); staff.position.set(0.05, 1.3, 0.36); staff.rotation.z = 0.62; for (const m of [loop, tail, staff]) m.castShadow = true; scarf.add(loop, tail); onChest.add(scarf, staff);

// ---------- footprints ----------
const ICE = [0.20, 0.31, 0.52], theirs = makePrints(scene, land, { max: 420, blur: 0.5, ice: ICE, rough: 0.3 }), clear = makePrints(scene, land, { max: 40, blur: 0.02, ice: ICE, rough: 0.3 });
const mine = makePrints(scene, land, { max: 400, blur: 0.1 }), kept = makePrints(scene, land, { max: 600, blur: 0.06, ice: ICE, rough: 0.3 });
const trail = (() => {
  const list = [], N = TUNE.length;
  let used = [];
  return { list, last: -1,
    lay(steps) { steps.forEach(([x, z, yaw, side, time], i) => { const n = (((i - steps.length) % N) + N) % N; list.push(Object.assign(theirs.add(x, z, yaw, side, 0.95), { i, long: time, note: TUNE[n], bar: Math.floor(n / 8) })); }); },
    // Where a foot that would land at x, z should go instead. Only a footprint on its own side and within easy reach will do. When he is out of step with them, a slightly longer or shorter step brings him in.
    snap(x, z, dx, dz) {
      let best = null, d = 0.8; for (const p of list) { const a = p.x - x, b = p.z - z, across = Math.abs(b * dx - a * dz), along = Math.abs(a * dx + b * dz); if (across < 0.17 && along < d && !used.includes(p)) { d = along; best = p; } }
      if (!best) return null; if (d > 0.42) { const k = ((best.x - x) * dx + (best.z - z) * dz) / 2; return { x: x + dx * k, z: z + dz * k }; } used.push(best); if (used.length > 3) used.shift(); return { x: best.x, z: best.z, print: best };
    },
    // The way back to the middle of them, for someone walking along them
    pull(x, z, dx, dz) {
      let k = -1, d = 1.3; for (let i = 0; i < list.length; i++) { const q = (list[i].x - x) ** 2 + (list[i].z - z) ** 2; if (q < d) { d = q; k = i; } } if (k < 0) return 0;
      const p = list[k], a = list[k - 1] ?? p, b = list[k + 1] ?? p, L = Math.hypot(b.x - a.x, b.z - a.z) || 1, ux = (b.x - a.x) / L, uz = (b.z - a.z) / L, same = Math.abs(ux * dx + uz * dz); return clamp((((a.x + 2 * p.x + b.x) / 4 - x) * -dz + ((a.z + 2 * p.z + b.z) / 4 - z) * dx) * 2.6, -0.8, 0.8) * smooth(0.75, 0.92, same);
    },
    at(x, z, r = 1.8) { let best = null, d = r * r; for (const p of list) { const q = (p.x - x) ** 2 + (p.z - z) ** 2; if (q < d) { d = q; best = p; } } return best; } };
})();
const out = []; for (let s = MARK.door + 0.1; s > MARK.sled + 0.6; s -= STRIDE) { const p = wayAt(Math.min(s, MARK.door - 0.2)), side = out.length & 1, o = -0.72 + (side ? 0.16 : -0.16); out.push(clear.add(p.x - p.fz * o, p.z + p.fx * o, Math.atan2(p.fx, p.fz), side, 0.8)); }

// ---------- wind ----------
const lees = [hump, drift, ...others].map(s => ({ x: s.at.x, z: s.at.z, w: 1.15 * s.scale + 0.35, l: 6.5 * s.scale })).concat([0.12, 0.31, 0.5, 0.69, 0.88].map(u => { const q = wall.line(u); return { x: q.x, z: q.z, w: 5.4, l: 13 }; }));
const calmAt = (x, z) => { if (hut.inside(x, z)) return 1; let c = 0; for (const q of lees) { const a = q.z - z; if (a < -0.6 || a > q.l) continue; c = Math.max(c, smooth(-0.6, 0.5, a) * smooth(q.l, q.l * 0.55, a) * smooth(q.w * 1.35, q.w * 0.75, Math.abs(x - q.x))); } return c; };

// ---------- where he may walk ----------
const blocks = [[PLACE.hump, 1.25], [PLACE.drift, 2.2], [PLACE.fire1, 0.62], [PLACE.fire2, 0.62], [PLACE.fire3, 0.62], [[-3.15, -1.6], 0.95], [[-5, -4.2], 1.9]].map(([p, r]) => ({ x: p[0], z: p[1], r })).concat(others.map(s => ({ x: s.at.x, z: s.at.z, r: 1.05 * s.scale })), Array.from({ length: 26 }, (_, i) => { const q = wall.line((i + 0.5) / 26); return { x: q.x + q.nx * 0.9, z: q.z + q.nz * 0.9, r: 2.3 }; }));
const boxes = (() => { const { cx, cz, half: h, f, dw } = hut, d = PLACE.door[0] - cx; return [[-h, d - dw, f, f], [d + dw, h, f, f], [-h, h, -f, -f], [-h, -h, -f, f], [h, h, -f, f], [-1.4, -0.05, -1.68, -1.02]].map(([a, b, c, e]) => [cx + a - 0.42, cx + b + 0.42, cz + c - 0.42, cz + e + 0.42]); })();
const bury = hours => { hump.grow(hours); blocks[0].r = 1.25 + 0.65 * hump.big; }; // the longer someone has waited, the more snow is on them
const keepIn = (p, v) => {
  for (const b of blocks) { const dx = p.x - b.x, dz = p.z - b.z, r = b.r + 0.3, d = Math.hypot(dx, dz); if (d < r && d > 1e-3) { p.x = b.x + dx / d * r; p.z = b.z + dz / d * r; } }
  for (const [x0, x1, z0, z1] of boxes) if (p.x > x0 && p.x < x1 && p.z > z0 && p.z < z1) { const m = [p.x - x0, x1 - p.x, p.z - z0, z1 - p.z], i = m.indexOf(Math.min(...m)); if (i === 0) p.x = x0; else if (i === 1) p.x = x1; else if (i === 2) p.z = z0; else p.z = z1; }
  const e = 0.5, gx = (H(p.x + e, p.z) - H(p.x - e, p.z)) / (2 * e), gz = (H(p.x, p.z + e) - H(p.x, p.z - e)) / (2 * e), g = Math.hypot(gx, gz); // too steep to climb, or to go down safely
  if (g > 1.0) { const k = Math.min(1, (g - 1) * 2.2), a = (v.x * gx + v.z * gz) / g; v.x -= gx / g * a * k; v.z -= gz / g * a * k; }
  const n = nearest(p.x, p.z), far = p.z > -13 ? Math.hypot(p.x, p.z) - 14 : p.z < -163 ? n.d - 7 : n.d - (n.s > MARK.fire3 - 14 && n.s < MARK.fire3 + 9 ? 9 : 5.5);
  if (far > 0) { const q = p.z > -13 ? { x: 0, z: 0 } : way[n.i], L = Math.hypot(q.x - p.x, q.z - p.z) || 1; p.x += (q.x - p.x) / L * Math.min(far, 0.12); p.z += (q.z - p.z) / L * Math.min(far, 0.12); }
};

// ---------- camera ----------
// The camera goes over anyone sitting in its way, and stays out of the hut
const sitters = [hump, drift, ...others], tall = (x, z) => { let y = H(x, z); for (const s of sitters) { const q = Math.hypot((x - s.at.x) / (1.12 + 0.34 * s.big), (z - s.at.z) / (1.17 + 0.5 * s.big)) / s.scale; if (q < 1.95) y = Math.max(y, s.at.y + 1.55 * (1 + 0.6 * s.big) * s.scale * (1 - smooth(0.2, 1.95, q))); } return Math.max(y, wall.top(x, z)); };
const beforeHut = (a, b) => { const X = hut.half + 0.5, Z = hut.f + 0.55, x = a.x - hut.cx, z = a.z - hut.cz, dx = b.x - a.x, dz = b.z - a.z; if (Math.abs(x) < X && Math.abs(z) < Z) return 1; let lo = 0, hi = 1; for (const [o, d, R] of [[x, dx, X], [z, dz, Z]]) { if (Math.abs(d) < 1e-6) { if (Math.abs(o) > R) return 1; continue; } const p = (-R - o) / d, q = (R - o) / d; lo = Math.max(lo, Math.min(p, q)); hi = Math.min(hi, Math.max(p, q)); } return lo < hi ? lo : 1; };
const rig = { yaw: 0, pitch: 0.1, at: V(), idle: 9, shot: null, from: null, k: 0, kTo: 0, speed: 1, pos: V(), q: new THREE.Quaternion(), fov: 56, dist: 4.5, side: 0.5 };
const lookAt = (() => { const m = new THREE.Matrix4(), up = V(0, 1, 0); return (p, l) => new THREE.Quaternion().setFromRotationMatrix(m.lookAt(p, l, up)); })();
const upright = () => cam.aspect < 1; // a phone held upright needs some shots framed again
const cut = (p, l, fov = 50) => ({ p, q: lookAt(p, l), fov });
const show = (fn, seconds = 1.5) => { rig.from = rig.k > 0.01 ? { p: cam.position.clone(), q: cam.quaternion.clone(), fov: cam.fov } : null; rig.mix = 0; rig.shot = fn; rig.kTo = 1; rig.speed = 1 / Math.max(0.01, seconds); if (seconds === 0) { rig.k = 1; rig.from = null; } };
const follow = (seconds = 2) => { rig.kTo = 0; rig.speed = 1 / seconds; };
const path = keys => { let t = 0; return d => { t += d; let k = 0; while (k < keys.length - 2 && t > keys[k + 1][0]) k++; const [t0, p0, l0, f0] = keys[k], [t1, p1, l1, f1] = keys[k + 1], e = smooth(t0, t1, t); return { p: p0.clone().lerp(p1, e), q: lookAt(p0, l0).slerp(lookAt(p1, l1), e), fov: lerp(f0, f1, e) }; }; }; // keys: [time, from, to, field of view]
// A short look at whoever a fire has just uncovered. He stays sitting; walking on ends it early.
const reveal = (keys, yaw, least = 4.5) => { G.reveal = { t: 0, end: keys.at(-1)[0] + 0.8, least, yaw }; show(path(keys), 1.8); };
const moveCam = (dt, i, moving) => {
  const touchy = i.dx || i.dy; rig.idle = touchy ? 0 : rig.idle + dt; rig.yaw -= i.dx * 0.0028; rig.pitch = clamp(rig.pitch + i.dy * 0.0022, -0.75, 0.8);
  // With no hand on the camera it drifts round behind him and along the trail, so one key is enough to follow the footprints
  if (moving && i.y > 0.2 && rig.idle > 0.9 && !lofi.ride) {
    const n = nearest(lofi.pos.x, lofi.pos.z), here = wayAt(n.s), sign = -Math.sin(rig.yaw) * here.fx - Math.cos(rig.yaw) * here.fz + (G.back ? -0.4 : 0.4) >= 0 ? 1 : -1, there = wayAt(n.s + sign * 5.5), walkYaw = Math.atan2(-lofi.vel.x, -lofi.vel.z);
    const along = n.d < 4.5 && n.s > 1 && n.s < MARK.door - 3, goal = along ? Math.atan2(-(there.x - lofi.pos.x), -(there.z - lofi.pos.z)) : walkYaw, off = angle(goal - rig.yaw), k = (along ? 1.5 : Math.abs(off) > 2.4 ? 0 : 0.8) * smooth(0.9, 1.8, rig.idle); rig.yaw += clamp(off * k, -1.3, 1.3) * dt;
  }
  if (lofi.ride) { rig.yaw += angle(lofi.ride.back - rig.yaw) * (1 - Math.exp(-dt * 2.2)); }
  if (rig.aim != null) { const a = angle(rig.aim - rig.yaw); rig.yaw += a * (1 - Math.exp(-dt * 2.4)); if (touchy || Math.abs(a) < 0.03) rig.aim = null; } // swing round to face something, until the player looks elsewhere
  const fx = -Math.sin(rig.yaw), fz = -Math.cos(rig.yaw), ahead = clamp((H(lofi.pos.x + fx * 4, lofi.pos.z + fz * 4) - H(lofi.pos.x - fx * 3, lofi.pos.z - fz * 3)) / 7, -0.8, 0.8); if (rig.idle > 1.2) rig.pitch = ease(rig.pitch, (lofi.ride ? 0.2 : 0.13) - ahead * 0.5, dt, moving || lofi.ride ? 1.3 : 0.25);
  rig.far = ease(rig.far ?? 0, lofi.ride ? 1 : 0, dt, 2); const dist = lerp(lerp(rig.dist, 3.7, lofi.sit), 4.9, rig.far), goal = V(lofi.pos.x, lofi.pos.y + lerp(1.62, 1.05, lofi.sit), lofi.pos.z); rig.at.x = ease(rig.at.x, goal.x, dt, 14); rig.at.z = ease(rig.at.z, goal.z, dt, 14); rig.at.y = ease(rig.at.y, goal.y, dt, 6);
  const c = Math.cos(rig.pitch), p = V(rig.at.x - fx * dist * c - fz * rig.side, rig.at.y + Math.sin(rig.pitch) * dist + 0.12, rig.at.z - fz * dist * c + fx * rig.side); rig.room = Math.min(Math.max(0.28, beforeHut(rig.at, p) * 0.97), ease(rig.room ?? 1, 1, dt, 3)); p.lerpVectors(rig.at, p, rig.room);
  let need = 0; for (const t of [0.4, 0.7, 1]) need = Math.max(need, (tall(lerp(rig.at.x, p.x, t), lerp(rig.at.z, p.z, t)) + 0.5 - lerp(rig.at.y, p.y, t)) / Math.max(t, 0.6)); const lift = rig.lift = ease(rig.lift ?? 0, need, dt, need > (rig.lift ?? 0) ? 9 : 2.5); p.y = Math.max(p.y + lift, tall(p.x, p.z) + 0.35);
  const own = { p, q: lookAt(p, V(rig.at.x - fz * rig.side + fx * 3, rig.at.y - Math.sin(rig.pitch) * 3 + 0.12 + lift * 0.35, rig.at.z + fx * rig.side + fz * 3)), fov: 58 + 12 * rig.far * (G.slide ?? 0) };
  rig.k = clamp(rig.k + Math.sign(rig.kTo - rig.k) * dt * rig.speed, 0, 1); rig.mix = clamp((rig.mix ?? 1) + dt * rig.speed, 0, 1);
  let k = smooth(0, 1, rig.k), shot = rig.shot && k > 0 ? rig.shot(dt) : own; if (rig.from && rig.mix < 1) { const m = smooth(0, 1, rig.mix); shot = { p: rig.from.p.clone().lerp(shot.p, m), q: rig.from.q.clone().slerp(shot.q, m), fov: lerp(rig.from.fov, shot.fov, m) }; k = 1; }
  cam.position.lerpVectors(own.p, shot.p, k); cam.quaternion.slerpQuaternions(own.q, shot.q, k); cam.fov = lerp(own.fov, shot.fov, k) * (cam.aspect < 1 ? 1.25 : 1);
  if (shake > 0.001) { cam.position.x += (Math.random() - 0.5) * shake; cam.position.y += (Math.random() - 0.5) * shake; shake *= Math.exp(-dt * 6); }
  if (rig.free) { const [a, b, f] = rig.free; cam.position.set(...a); cam.lookAt(...b); cam.fov = f ?? 55; } // for looking around while building
};
let shake = 0;

// The last screen. This is the first time the game mentions Sui, and it only says what has really happened.
const ending = () => {
  const { state, walk } = G.saved ?? {}, next = state === 'kept' && walk.ahead === 0, n = walk?.ahead, wait = walk?.found != null ? (walk.satDown - before.satDown) / 36e5 : before.hours; // if he freed them, their wait ended when he sat down
  const line = !G.stayed ? 'The fire is still burning.' : next ? 'Whoever plays next wakes by your fire, and walks in your footprints.' : state === 'kept' || state === 'sending' ? 'Someone will wake by your fire, and walk in your footprints.' : 'Your fire is lit.';
  const theirs = before.own ? `The footprints you followed were your own, from ${long(wait)} ago.` : !before.sui ? 'We could not reach Sui this time, so the footprints you followed were ours.' : before.ours ? 'The footprints you followed were ours, left there to begin with.' : `The footprints you followed were a real player's. They had waited ${long(wait)}.`;
  const yours = !G.stayed ? '' : { sending: 'Saving yours...', short: 'You started partway down, so yours were not saved.', refused: 'Yours could not be saved.', later: 'Yours could not reach Sui either. They are safe in this browser, and go up the next time you open the game.', kept: `${before.sui && walk?.found == null && !before.own ? 'Someone else reached them just before you, so now you are waiting too. ' : ''}Yours are now kept on Sui, a public blockchain${walk?.net === 'testnet' ? ' (its test network)' : ''}, with your words and the moment you sat down, ${walk && new Date(walk.satDown).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}${walk?.see ? `. <a href="${walk.see}" target="_blank" rel="noopener">See them there</a>` : ''}. ${n > 0 ? `${n === 1 ? 'One person is' : `${n} people are`} waiting ahead of you. ` : ''}Come back later to find out if anyone came for you.` }[state];
  return `<h1>Warmer</h1><p>${line}</p><button id="again">${next ? 'Wake up as them' : 'Wake again'}</button><small>${theirs}</small>${yours && `<small>${yours}</small>`}`;
};

// ---------- the story ----------
const G = { beat: '', t: 0, flame: 0, has: { flame: false, scarf: false, staff: false }, free: false, hold: false, forced: 0, veil: 1, dawn: 0, moon: 0, wide: 0, fade: 1, wind: 0.55, gust: 0, exposed: 0, lit: [false, false, false], tend: 0, kept: 0, song: 0, choir: 0, hush: 0, steps: [], stepT: 0, back: false, speed: 1, look: null, time: 0, chosen: 0 };
const hint = (text, show = true) => { const e = $('hint'); if (show && e.dataset.t !== text) { e.dataset.t = text; e.innerHTML = text; } e.classList.toggle('on', !!show && !!text); };
const say = (id, on, html) => { if (html != null) $(id).innerHTML = html; $(id).classList.toggle('on', on); };
const HOLD = to => `Hold ${input.touch ? '<b class="dot"></b>' : '<b>Space</b>'} to ${to}`, WALK = () => input.touch ? 'Left thumb to walk. Right thumb to look.' : '<b>W A S D</b> to walk. Mouse to look.';
const spare = V(PLACE.sled[0], 0, PLACE.sled[1]); spare.y = H(spare.x, spare.z);
const go = b => { G.beat = b; G.t = 0; enter[b]?.(); };

const enter = {
  ice() { grade.uIce.value = 1; grade.uBreak.value = 0; grade.uCrack.value.forEach(c => c.set(0, 0, 0)); G.taps = 0; G.free = false; lofi.put(-2.0, -2.5, -0.62); rig.yaw = -0.25; rig.at.copy(lofi.pos); const m = hump.big; show(() => upright() ? cut(V(4.3 + m, H(4.3, 9.2) + 2.6 + 0.9 * m, 9.2), V(0.57, H(0, 0) + 4.2, -6.35), 64) : cut(V(4.9 + 1.2 * m, H(4.9, 8) + 2.3 + 0.9 * m, 8), V(-0.4, H(0, 0) + 4.4, -7), 54), 0); }, // the fire, the footprints and the lit window all have to fit, however big the mound has grown
  wake() { sound.crack(1); shake = 0.12; say('title', true); G.hush = 0; },
  up() { G.free = true; say('title', false); follow(2.6); },
  hut() { show(() => cut(V(hut.cx + hut.half - 0.4, hut.y + 1.8, hut.cz + hut.f - 0.35), V(hut.cx - 0.95, hut.y + 1.12, hut.cz - 1.15), 70), 1.1); sound.creak(); }, // low enough to see the first light through the window
  door() { show(() => cut(V(9.7, hut.y + 1.7, -160.9), V(8.0, hut.y + 0.95, -170), 44), 1.3); G.look = null; },
  turn() { G.free = false; sound.whoosh(0.35, 3); G.back = true; },
  down() { G.free = true; },
  ride() { G.free = false; const s = nearest(spare.x, spare.z).s, q = wayAt(s); G.r = { s, v: 0, side: (spare.x - q.x) * q.fz - (spare.z - q.z) * q.fx, lean: 0, y: spare.y, vy: 0, jolt: 0, jv: 0 }; lofi.leap(() => { }, 0.4, 0.6); follow(1.6); sound.thud(0.3); sound.whoosh(0.3, 1.5); },
  choice() { G.kept = 0; },
  words() { G.free = false; document.exitPointerLock?.(); input.lock = false; $('words').innerHTML = '<p>Leave a few words for whoever comes next</p>' + WORDS.map((w, i) => `<button data-i="${i}">${w}</button>`).join(''); say('words', true); G.focus = '#words button'; show(() => cut(V(3.4, H(0, 0) + 1.5, -5.4), V(upright() ? 1 : 0.2, H(0, 0) + 2.6, 2), 58), 4); },
  after() { say('words', false); G.saved = leave({ steps: G.steps, words: G.chosen, reached: before.sui ? before.number : null, valley: before.valley }); G.has.flame = false; const a = V(4.6, H(4.6, 7.4) + 2.3, 7.4), b = V(-0.5, H(0, 0) + 2.7, -7), c = V(3.4, H(3.4, 10.5) + 3, 10.5), d = V(-0.13, H(0, 0) + 2.2, -6.1); show(() => upright() ? cut(c, d, 58) : cut(a, b, 54), 5); },
  leave() { G.free = false; },
  end() { G.free = false; document.exitPointerLock?.(); input.lock = false; const tell = () => { $('end').innerHTML = ending(); $('again').onclick = again; }; tell(); say('end', true); G.focus = '#again'; G.saved?.done?.then(() => { const had = document.activeElement?.id === 'again'; tell(); if (had) $('again').focus(); }); },
  visit() { // his own mound, or whoever sits there now because they came for him
    const { foundBy, hours, since } = before.me, back = foundBy != null, small = upright(); Object.assign(G, { veil: 0, wide: 1, moon: 1, fade: 0, free: false, gone: 0 }); grade.uIce.value = 0; lofi.group.visible = false; bury(back ? since : hours);
    $('visit').innerHTML = back ? `<p>Someone turned around for you.</p><small>You had waited ${long(hours)}.${before.me.stillThere ? ' Now they are the one sitting here.' : ''}</small>` : `<p>You are still sitting here.</p><small>${long(hours)[0].toUpperCase() + long(hours).slice(1)} now. Nobody has come yet.</small>`; const a = small ? V(4.2, H(4.2, -8.4) + 1.5, -8.4) : V(4.4, H(4.4, -4.6) + 1.3, -4.6), b = V(small ? 0.1 : -0.2, H(0, 0) + 2.2, 2.4); show(() => cut(a, b, small ? 58 : 52), 0);
  },
};
$('words').addEventListener('click', e => { const i = e.target.dataset?.i; if (i != null && G.beat === 'words') { G.chosen = +i; go('after'); } });

const SEAT = V(1.95, 0, 1.25); // beside the one who waited, on the side the wind comes from
// Lighting a fire again on the way back. Each takes one thing he carried down.
const relight = i => {
  G.lit[i] = true; fires[i].target = 1; sound.flare(); shake = 0.03; for (let k = 0; k < 40; k++) sparks.spawn(fires[i].at.clone().add(V((Math.random() - 0.5) * 0.4, 0.3, 0)), V((Math.random() - 0.5) * 1.2, 1.5 + Math.random() * 2.6, -0.6 - Math.random()), 1.2 + Math.random(), 0.05, [6, 2, 0.4], -0.4);
  const { x, y, z } = fires[i].at;
  if (i === 2) { sled.position.copy(fires[2].at).add(V(0, 0.15, 0)); sled.rotation.set(0.5, 0.8, 0.35); wall.light(); G.song = Math.max(G.song, 0.35); reveal([[0, V(x + 1.9, y + 1.9, z - 6.6), V(x - 1.6, y + 1.9, z + 5), 50], [2, V(x + 1.9, y + 1.9, z - 6.6), V(x - 1.6, y + 1.9, z + 5), 50], [8.5, V(x - 2, H(x - 2, z - 11) + 2.5, z - 11), V(x - 9.5, y + 13, z + 32), 63]], Math.PI + 0.35, 5.5); }
  if (i === 1) { G.has.staff = false; G.song = 0.65; const d = drift.at; reveal([[0, V(d.x + 3.4, d.y + 1.7, d.z - 9.6), V(d.x + 0.1, d.y + 1.9, d.z), 46], [2.2, V(d.x + 3.2, d.y + 1.6, d.z - 9.1), V(d.x + 0.1, d.y + 1.9, d.z), 46], [7.5, V(d.x + 1.9, d.y + 1.0, d.z - 8.2), V(d.x - 0.6, d.y + 3.4, d.z), 64]], Math.PI - 0.1); }
  if (i === 0) { G.has.scarf = false; G.song = 1; go('choice'); const h = hump.at; reveal([[0, V(h.x + 2.9, h.y + 1.5, h.z - 7.4), V(h.x + 0.4, h.y + 0.9, h.z), 46], [7, V(h.x + 1.9, h.y + 1.2, h.z - 6.6), V(h.x + 0.8, h.y + 0.95, h.z), 38], [14, ...(upright() ? [V(h.x + 3.2, h.y + 1.6, h.z - 13.5), V(h.x - 3.2, h.y + 6.6, h.z + 2.3)] : [V(h.x + 1.7, h.y + 1.0, h.z - 10.8), V(h.x - 3.4, h.y + 6.4, h.z + 3.2)]), 70]], Math.PI + 0.1, 9.5); G.reveal.seat = SEAT; }
};

const beats = {
  visit(dt, i) { if (!G.gone) { G.fade = smooth(0.3, 3, G.t); say('visit', G.t > 1.4); hint(`${input.touch ? 'Tap' : 'Click, or press any key,'} to wake as someone new`, G.t > 4.5); if (i.taps.length && G.t > 1.5) { G.gone = 1; G.t = 0; sound.start(); hint('', false); say('visit', false); } } else { G.fade = 1 - smooth(0, 0.9, G.t); if (G.t > 1) { Object.assign(G, { veil: 1, wide: 0, moon: 0, fade: 1, gone: 0 }); lofi.group.visible = true; bury(before.hours); go('ice'); } } },
  ice(dt, i) {
    const b = Math.sin(U.uTime.value * 0.72); grade.uIceGlow.value = 0.55 + 0.35 * b + G.taps * 0.22; hint(input.touch ? 'Tap' : 'Click, or press any key', G.t > 2.4 && G.taps === 0);
    for (const [x, y] of i.taps) if (G.taps < 3) { const c = grade.uCrack.value[G.taps]; c.set((x - 0.5) * cam.aspect, 0.5 - y, 0.05); c.goal = 0.42 + G.taps * 0.38; G.taps++; sound.start(); sound.crack(G.taps * 0.3); shake = 0.02; hint('', false); if (G.taps === 3) G.t = 100; }
    grade.uCrack.value.forEach(c => { if (c.goal) c.z = ease(c.z, c.goal, dt, 14); }); if (G.t > 100.45 && G.t < 1e4 && G.taps === 3) go('wake');
  },
  wake(dt, i) { input.lock = G.t > 2.6; grade.uBreak.value = smooth(0, 1.1, G.t); if (G.t > 1.3) grade.uIce.value = 0; if (G.t > 5.5) hint(WALK()); if (G.t > 2.8 && (i.x || i.y)) go('up'); },
  up(dt) {
    const p = lofi.pos, n = nearest(p.x, p.z); if (n.s < 9 && G.t < 9) hint(WALK(), G.t < 6); else if (near(p, fires[1].at, 5.2) && fires[1].heat < 0.5 && !G.tended) hint(HOLD('shelter the embers')); else hint('', false);
    if (lofi.sit > 0.5 && near(p, fires[1].at, 2.6)) { fires[1].heat = Math.min(0.75, fires[1].heat + dt * 0.3); if (fires[1].heat > 0.4) G.tended = true; } else fires[1].heat = Math.max(0.1, fires[1].heat - dt * 0.02);
    const by = lofi.sit > 0.4 && near(p, fires[1].at, 2.8); if (by && !G.aside) { G.aside = true; const f = fires[1].at; show(() => cut(V(f.x + 5.0, H(f.x + 5, f.z - 4.2) + 1.7, f.z - 4.2), V(f.x + 0.3, f.y + 0.95, f.z + 0.8), 46), 2.2); } else if (!by && G.aside && lofi.sit < 0.3) { G.aside = false; follow(1.6); } // from the side, so the embers can be seen coming back
    if (lofi.sit > 0.6 && near(p, fires[2].at, 2.6) && Math.random() < dt * 9) sparks.spawn(fires[2].at.clone().add(V((Math.random() - 0.5) * 0.5, 0.12, 0)), V((Math.random() - 0.5) * 0.3, 0.35, -0.7), 1.4, 0.16, [0.035, 0.038, 0.045]);
    if (hut.inside(p.x, p.z, 0.35)) go('hut');
  },
  hut(dt) {
    const p = lofi.pos, by = near(p, hut.table, 1.75); if (!G.has.flame) { hint(by ? HOLD('take the flame') : 'Walk to the lamp', G.t > 1); if (by && lofi.sit > 0.7) { G.has = { flame: true, scarf: true, staff: true }; G.flame = 0.9; hut.scarf.visible = hut.staff.visible = false; sound.flare(); G.took = G.t; } } else hint('Carry it outside', G.t - G.took > 1.5);
    if (!hut.inside(p.x, p.z, -0.1)) { if (G.has.flame) go('door'); else { go('up'); follow(1.2); } }
  },
  door(dt, i) {
    const p = lofi.pos, L = G.look; G.wind = ease(G.wind, p.z > -168.6 ? 1.5 : 0.8, dt, 2);
    if (!L) { if (p.z > -168.7) { G.flame = Math.max(0.1, G.flame - dt * 0.3); hint(HOLD('shelter the flame')); } else hint('', false); if (p.z > -166) p.z = -166; if (hut.inside(p.x, p.z, 0.3)) return go('hut'); if (lofi.sit > 0.35 || (G.flame < 0.11 && G.t > 7)) { G.look = { t: 0, n: 0 }; hint('', false); const a = lofi.pos.clone(); show(() => cut(V(a.x + 0.5, hut.y + 4.7, a.z + 2.5), V(a.x - 0.25, hut.y - 0.1, a.z - 1.75), 50), 2.4); } return; }
    // The light falls on the footprints: theirs, one after another, walking out
    L.t += dt; G.free = false; G.flame = Math.min(1, G.flame + dt * 0.4); G.forced = 0.3; while (L.n < out.length && L.t > 2.1 + L.n * 0.3) { out[L.n].hot = 1; sound.note(TUNE[L.n * 2 + 32] || TUNE[L.n * 2 + 33], { v: 0.12, warm: 0.3, long: 1.6 }); L.n++; }
    if (L.t > 2.2 + out.length * 0.3 + 0.9 && !i.hold) go('turn');
  },
  turn(dt, i) {
    G.face = Math.PI; G.veil = 1 - smooth(1.2, 6, G.t); G.moon = smooth(0, 6, G.t); G.wide = smooth(0.4, 2.2, G.t); G.wind = ease(G.wind, 0.7, dt, 0.7); G.giant = 1 + 0.8 * smooth(1, 5, G.t);
    // First his face, then round behind him to what he sees, as he walks out to the edge
    if (!G.arc) { G.arc = 1; let t = 0; const L = lofi.pos.clone(), tallScreen = cam.aspect < 1, line = new THREE.CatmullRomCurve3([V(L.x + 1.2, hut.y + 1.7, L.z + 3.9), V(L.x + 4.6, hut.y + 2.5, L.z + 1.2), V(tallScreen ? 6.6 : 10.2, hut.y + 5.5, -169.2)]), far = V(tallScreen ? -30 : -14, 56, 40); show(d => { t += d; const e = smooth(0.2, 6.2, t), p = line.getPoint(e), him = lofi.pos.clone().add(V(0, 1.4, 0)); return { p, q: lookAt(p, him).slerp(lookAt(p, far), smooth(0.45, 0.97, e)), fov: lerp(46, 67, e) }; }, 1.2); }
    G.stroll = G.t > 2.8 && Math.hypot(lofi.pos.x - 4.5, lofi.pos.z + 160.9) > 0.5 && G.t < 7.4 ? V(4.5 - lofi.pos.x, 0, -160.9 - lofi.pos.z).setLength(1.75) : null; if (G.t > 2.8) G.face = G.stroll ? null : Math.PI - 0.13;
    if (G.t > 2.6 && !G.boom) { G.boom = 1; sound.chord(CHORDS[0], 0.1); [38, 50, 57, 62, 66].forEach((m, k) => sound.note(m, { v: 0.16, warm: 1, long: 3, at: k * 0.12 })); G.song = 0.3; }
    if (G.t > 8) { G.free = true; if (i.x || i.y || G.t > 16) { G.face = G.stroll = null; rig.yaw = Math.PI - 0.1; rig.pitch = 0.05; follow(2.6); go('down'); } }
  },
  down(dt) {
    const p = lofi.pos; if (!G.rode && near(p, spare, 1.9)) return go('ride'); let h = null;
    for (const i of [2, 1, 0]) if (!G.lit[i] && near(p, fires[i].at, 3.4)) { h = HOLD('light the fire'); if (lofi.sit > 0.75 && near(p, fires[i].at, 2.7)) { G.tend += dt; if (G.tend > 0.5) { G.tend = 0; relight(i); if (G.beat !== 'down') return; } } }
    if (!h && G.flame < 0.35 && lofi.sit < 0.3) h = HOLD('shelter the flame'); hint(h, !!h && G.t > 1);
  },
  ride(dt, i) {
    const r = G.r, q = wayAt(r.s), drop = (H(q.x + q.fx, q.z + q.fz) - H(q.x - q.fx, q.z - q.fz)) / 2, stop = MARK.fire3 + 4, off = G.t - 0.7; // he hops on first, then it goes
    r.v = clamp(r.v + (drop * 7.5 - 0.055 * r.v * r.v - 0.2) * dt, Math.min(1.4, Math.max(0, off) * 2.2), off > 0 ? 12 : 0); if (r.s < stop + 9) r.v = Math.min(r.v, 0.8 + (r.s - stop) * 0.95); r.s -= r.v * dt;
    const steer = i.x * Math.min(1, r.v / 4), soon = wayAt(r.s - 3), bend = angle(Math.atan2(-soon.fx, -soon.fz) - Math.atan2(-q.fx, -q.fz)); r.side = clamp(r.side + steer * 2.4 * dt, -1.7, 1.7); r.lean = ease(r.lean, clamp(bend * r.v * 0.3 - steer * 0.8, -1, 1), dt, 4.5);
    const x = q.x + q.fz * r.side, z = q.z - q.fx * r.side, y = H(x, z), n = land.N(x, z, 0.7), f = V(q.fx, 0, q.fz), s = V().crossVectors(f, n).normalize(); f.crossVectors(n, s);
    // Bumps throw him about a little, as if he sat on a spring
    const vy = (y - r.y) / Math.max(dt, 1e-3), push = clamp((vy - r.vy) / Math.max(dt, 1e-3), -26, 26) + (Math.random() - 0.5) * r.v * 5; r.y = y; r.vy = vy; r.jv += (-push * 0.55 - 170 * r.jolt - 13 * r.jv) * dt; r.jolt = clamp(r.jolt + r.jv * dt, -0.07, 0.11);
    sled.position.set(x, y, z); sled.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(s, n, f.clone().negate())).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r.lean * 0.16, -r.lean * 0.09))), 1 - Math.exp(-dt * 14));
    lofi.ride = { pos: V(x, y, z).addScaledVector(n, 0.27), yaw: Math.atan2(-q.fx, -q.fz), back: Math.atan2(q.fx, q.fz), q: sled.quaternion, lean: r.lean, jolt: r.jolt, up: Math.asin(clamp(f.y, -1, 1)) };
    for (let k = 0; k < r.v * dt * 12; k++) { const e = Math.random() < 0.5 + r.lean * 0.4 ? -0.32 : 0.32, a = V(x, y + 0.04, z).addScaledVector(s, e).addScaledVector(f, 0.75 * Math.random()); sparks.spawn(a, V(s.x * e * 4 + f.x * 1.5 + (Math.random() - 0.5), 0.5 + Math.random() * (0.8 + r.v * 0.14), s.z * e * 4 + f.z * 1.5 + (Math.random() - 0.5)), 0.7, 0.16, [0.07, 0.085, 0.12], -3.5); } shake = Math.max(shake, r.v * 0.0006);
    G.slide = r.v / 12; if (r.s < stop + 0.35) { lofi.leap(() => { lofi.ride = null; lofi.put(x + 0.95, z - 0.2, lofi.yaw); }); G.rode = true; G.slide = 0; rig.aim = Math.PI * 0.92; go('down'); sound.thud(0.25); }
  },
  choice(dt) {
    const p = lofi.pos, by = near(p, fires[0].at, 3), t = G.t; G.dawn = smooth(7, 42, t); if (by && lofi.sit > 0.7) { if (!G.reveal) G.kept += dt; G.away = 0; } else { G.kept = Math.max(0, G.kept - dt * 0.6); G.away = (G.away ?? 0) + dt; }
    hump.set(ease(hump.cover, G.away > 1.5 ? 0.75 : 0.16, dt, G.away > 1.5 ? 0.12 : 0.55)); if (t > 3.4 && (G.snore ?? 0) < t) { G.snore = t + 6.6; if (hump.cover < 0.5) sound.snore(); }
    if (upright() && !G.reveal) { const on = G.kept > 1.2 && lofi.sit > 0.7, y = hump.at.y; if (on !== !!G.near) { G.near = on; on ? show(() => cut(V(2.7, y + 2.2, -6.6), V(0.28, y + 1.4, 3.1), 54), 3) : follow(1.8); } }
    say('left', t > 8.2 && t < 21 && by, `<q>${before.words}</q><small>Left for you by ${before.sui ? `the last player, who has been sitting here for ${long(before.hours)}` : 'the first one who sat here'}</small>`); hint(`${HOLD('stay with them')}, or walk away`, by && lofi.sit < 0.3 && !G.reveal && t > 16);
    snowOn(smooth(5, 24, G.kept)); if (G.kept > 25) return go('words'); if (p.z < -31) go('leave');
  },
  words(dt) { G.fade = ease(G.fade, 0.36, dt, 1); G.forced = 0.3; G.kept += dt; snowOn(smooth(5, 34, G.kept)); G.dawn = ease(G.dawn, 1, dt, 0.3); hump.set(ease(hump.cover, 0.12, dt, 0.5)); },
  after(dt) {
    const t = G.t; G.forced = 0.3; snowOn(Math.min(1, 0.7 + t * 0.12)); if (!G.deep) G.fade = ease(G.fade, 1, dt, 1.4); G.dawn = 1 - smooth(1.5, 6, t); lofi.group.visible = t < 3; G.stayed = true;
    if (t > 7 && !other.group.visible) { other.group.visible = true; other.put(PLACE.hump[0], PLACE.hump[1], 0); other.sit = 1; hump.root.visible = false; sound.whoosh(0.2, 1); for (let k = 0; k < 50; k++) sparks.spawn(V(0.1 + (Math.random() - 0.5) * 1.3, hump.at.y + 0.4 + Math.random() * 0.9, 2.8 + (Math.random() - 0.5)), V((Math.random() - 0.5) * 1.5, Math.random() * 1.2, -Math.random()), 0.9, 0.2, [0.1, 0.12, 0.16], -4); }
    if (other.group.visible) { // wakes, looks at the broken ice, is glad, and goes up the hill
      let want = V(), o = { sit: t < 8.4 }; if (t > 10) { const goal = t < 13.6 ? V(-1.75, 0, 0.3) : null; if (goal) { const d = goal.sub(other.pos); d.y = 0; if (d.length() > 0.3 && t < 12.6) want = d.setLength(1.3); other.lookYaw = ease(other.lookYaw, 0.7, dt, 3); } else { const n = nearest(other.pos.x, other.pos.z), q = wayAt(Math.max(4, n.s) + 3); want = V(q.x - other.pos.x, 0, q.z - other.pos.z).setLength(1.75); other.lookYaw = ease(other.lookYaw, 0, dt, 3); } }
      other.update(dt, { ...o, want }); const p = other.pos; for (const b of blocks) if (b.x !== PLACE.hump[0]) { const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), r = b.r + 0.3; if (d < r) { p.x = b.x + dx / d * r; p.z = b.z + dz / d * r; } }
    }
    if (t > 24 && !G.deep) { G.deep = 1; const a = shards.at, f = fires[0].at; show(path([[0, V(f.x + 1.6, f.y + 1.5, f.z - 6.2), V(f.x - 1.6, f.y + 0.9, f.z - 1.2), 48], [1.5, V(f.x + 1.6, f.y + 1.5, f.z - 6.2), V(f.x - 1.6, f.y + 0.9, f.z - 1.2), 48], [10, V(a.x + 3.0, a.y + 0.25, a.z - 1.75), V(a.x, a.y - 0.12, a.z), 38]]), 3); }
    if (G.deep) { const k = smooth(27, 32, t), b = 0.55 + 0.45 * Math.sin(U.uTime.value * 1.25); shards.glow.uK.value = k * (0.3 + 0.7 * b) * 3.2; shards.inner.emissive.setRGB(0.006 + 0.012 * k * b, 0.022 + 0.008 * k * b, 0.055); if (t < 35.6) G.fade = 1 - 0.55 * smooth(27, 34, t); }
    if (t > 35.2 && !G.last) { G.last = 1; sound.crack(0.5); shake = 0.05; shards.crack.visible = true; } if (t > 35.6) { G.fade = 0; G.quiet = 1; } if (t > 38) go('end');
  },
  leave(dt) { // the wind is at his back the whole way
    const t = G.t; G.dawn = ease(G.dawn, 1, dt, 0.5); if (!G.gone) { G.fade = 1 - smooth(1.2, 3.4, t); if (t > 3.6) { G.gone = 1; G.t = 0; lofi.put(4.6, -178.4, 0.1); const a = V(7.6, H(7.6, -178) + 2.5, -177.5), b = V(6.6, H(6.6, -181) + 3.6, -181); let u = 0; show(d => { u += d; const e = smooth(0, 10, u); return cut(a.clone().lerp(b, e), V(-8, lerp(44, 34, e), -245), 60); }, 0); G.dawn = 1; } return; }
    if (G.gone === 1) { G.fade = smooth(0, 2.4, t) * (1 - smooth(9, 11, t)); if (t > 11.4) { G.gone = 2; G.t = 0; hump.set(0.93); lofi.group.visible = false; G.dawn = 0.35; const a = V(4.4, H(4.4, -4.6) + 1.3, -4.6); show(() => cut(a, V(-0.2, H(0, 0) + 2.2, 2.4), 52), 0); } } else { G.fade = smooth(0, 2, t) * (1 - smooth(6.5, 9, t)); if (t > 9.4) { G.quiet = 1; go('end'); } }
  },
};
// Snow settling on Lofi himself while he stays
const shroud = makeSitter(scene, land, seatedSmall, [1.6, -1.9], { cover: 1, shells: 0 }); shroud.root.visible = false; shroud.set(0);
const snowOn = k => { lofi.own.uCover.value = k * 0.95; if (k > 0.03 && lofi.sit > 0.8) { if (!shroud.root.visible || shroud.root.position.distanceTo(lofi.pos) > 0.3) shroud.root.position.set(lofi.pos.x, H(lofi.pos.x, lofi.pos.z), lofi.pos.z); shroud.root.visible = true; shroud.mound.visible = true; shroud.root.children[1].visible = false; shroud.set(k); shroud.root.children[1].visible = false; } else if (k < 0.02) shroud.root.visible = false; };

// ---------- steps ----------
lofi.snap = (x, z, dx, dz) => G.back ? null : trail.snap(x, z, dx, dz);
lofi.onStep = s => {
  const inside = hut.inside(s.x, s.z), icy = G.has.flame; if (inside) return sound.step('wood');
  sound.step(s.print || icy ? 'ice' : 'snow', 0.6 + 0.4 * Math.min(1, s.speed / 2)); const v = Math.random; for (let k = 0; k < 3; k++) sparks.spawn(V(s.x, H(s.x, s.z) + 0.06, s.z), V((v() - 0.5) * 0.7, 0.4 + v() * 0.4, (v() - 0.5) * 0.7 - G.wind), 0.5, 0.09, [0.05, 0.06, 0.085], -1.5);
  if (s.print) { s.print.hot = 1; sound.note(s.print.note, { v: 0.15, long: s.print.long }); return; }
  (icy ? kept : mine).add(s.x, s.z, s.yaw, s.side);
  if (icy && G.rode && !G.lit[0]) { const now = G.time; G.steps.push([+s.x.toFixed(2), +s.z.toFixed(2), +angle(s.yaw).toFixed(2), s.side, +clamp((now - G.stepT) / 0.4, 0.6, 2.5).toFixed(1)]); G.stepT = now; }
};

// ---------- every frame ----------
const lamp = { at: hut.lamp, power: 0 }, lights = Array.from({ length: 3 }, () => { const l = new THREE.PointLight(0xff9c52, 0, 0, 2); scene.add(l); return l; }), airTo = { cloud: new THREE.Vector4(), haze: V() }, moonA = V(-0.8, 0.5, 0.3).normalize(), moonB = V(-0.74, 0.56, -0.3).normalize();
const A = { cloud: [15, 12, 0.016, 0.032], haze: [0.0042, 26, 6] }, B = { cloud: [17, 26, 0.045, 0.017], haze: [0.0016, 150, 0] };
const step = (dt, raw = input.read()) => {
  U.uTime.value += dt; G.time += dt; G.t += dt; const T = U.uTime.value, i = raw; G.hold = i.hold && G.free;
  beats[G.beat]?.(dt, i); G.forced = Math.max(0, G.forced - dt);
  if (G.focus && !i.hold) { if (!input.touch) document.querySelector(G.focus)?.focus({ preventScroll: true }); G.focus = null; } // keyboard players get the buttons once they let go
  if (G.reveal) { const r = G.reveal; r.t += dt; G.stroll = null; if (r.seat && r.t > 1.2 && r.t < 8 && Math.hypot(r.seat.x - lofi.pos.x, r.seat.z - lofi.pos.z) > 0.25) { const p = lofi.pos, to = p.z < -0.2 && p.x < 1.3 ? V(1.6, 0, -0.8) : r.seat; G.stroll = V(to.x - p.x, 0, to.z - p.z).setLength(1.4); G.forced = 0; } else G.forced = 0.2; if (r.t > r.end || (r.t > r.least && (i.x || i.y))) { G.reveal = G.stroll = null; rig.yaw = r.yaw; rig.pitch = 0.06; rig.idle = 0; follow(2.4); } }

  // wind: a steady push with gusts you can hear coming
  const g = smooth(0.42, 0.8, 0.5 + 0.5 * noise(T * 0.21, 3, 3) + 0.18 * noise(T * 0.6, 8, 1)), base = { ice: 0, wake: 0.35, up: 0.5, hut: 0.5, door: G.wind, turn: G.wind, choice: lerp(0.6, 0.25, G.dawn), words: 0.2, after: 0.35, leave: 0.7 }[G.beat] ?? 0.72; G.gust = g;
  G.wind = ease(G.wind, base, dt, 1.2); const now = G.wind * (0.72 + 0.6 * g), calm = calmAt(lofi.pos.x, lofi.pos.z), home = hut.inside(lofi.pos.x, lofi.pos.z); G.exposed = (1 - calm) * now;

  // walking, in the direction the camera faces
  const c = rig.k > 0.5 ? (() => { const f = V(0, 0, -1).applyQuaternion(cam.quaternion); return Math.atan2(-f.x, -f.z); })() : rig.yaw, sit = (G.hold || G.forced > 0) && !lofi.ride && !G.stroll, want = V();
  if (G.free && !sit && (i.x || i.y)) { want.set(-Math.sin(c) * i.y + Math.cos(c) * i.x, 0, -Math.cos(c) * i.y - Math.sin(c) * i.x); const into = want.z / (want.length() || 1); want.multiplyScalar((home ? 1.5 : 2.15) * G.speed * (into > 0 ? 1 - 0.26 * into * Math.min(1, G.exposed) : 1 - 0.13 * into * now)); }
  if (!G.back && want.lengthSq() > 1) { const L = want.length(), dx = want.x / L, dz = want.z / L, k = trail.pull(lofi.pos.x, lofi.pos.z, dx, dz); want.x -= dz * k; want.z += dx * k; } // his whole body drifts over the footprints, not just his feet
  if (G.stroll && (G.beat === 'turn' || G.reveal)) want.copy(G.stroll); if (G.beat === 'leave') want.set(G.gone ? -0.22 : 0, 0, -1).setLength(G.gone ? 1.25 : 2.4);
  const upwind = clamp(lofi.vel.z / 2, -1, 1); if (G.beat !== 'leave' && !G.place) keepIn(lofi.pos, lofi.vel);
  lofi.own.uBlow.value.set(Math.sin(lofi.yaw), 0, -Math.cos(lofi.yaw)).multiplyScalar((1 - calm) * now * (0.9 + 0.25 * Math.sin(T * 9))); lofi.lookYaw = ease(lofi.lookYaw, G.beat === 'wake' ? Math.sin(G.t * 1.1) * 0.6 : 0, dt, 2);
  lofi.update(dt, { want, sit, carry: G.has.flame, lean: Math.max(0, upwind) * 0.26 * Math.min(1.2, G.exposed), face: G.beat === 'turn' && G.t > 0.5 && !sit ? G.face : null });
  onChest.matrix.copy(lofi.group.children[0].skeleton.bones[1].matrixWorld); onChest.matrixWorldNeedsUpdate = true; scarf.visible = G.has.scarf; staff.visible = G.has.staff;
  if (G.has.scarf) { const p = tailGeo.attributes.position; for (let k = 0; k < p.count; k++) { const v = (k >> 1) / 12, f = now * (1 - calm * 0.8); p.setXYZ(k, (k & 1 ? 0.1 : -0.1) + Math.sin(T * 7 - v * 5) * 0.12 * v * f, -v * 1.05 * (1 - 0.75 * Math.min(1, f)), v * 0.95 * Math.min(1.1, f) * -Math.cos(lofi.yaw) + 0.03 * Math.sin(T * 9 - v * 8) * v); } p.needsUpdate = true; tailGeo.computeVertexNormals(); }

  // the flame: shrinks in the open, recovers behind someone or when he curls round it
  if (G.has.flame) {
    if (lofi.sit > 0.6) G.flame = Math.min(1, G.flame + dt * 0.36); else if (G.beat === 'down' || G.beat === 'choice') G.flame += dt * (calm > 0.6 ? 0.11 : home ? 0.1 : -(0.012 + 0.052 * G.exposed)); if (lofi.ride) G.flame = Math.max(G.flame, 0.75);
    if (G.flame < 0.08) G.forced = 1.6; G.flame = clamp(G.flame, 0.06, 1); // the last ember: he sits down to save it whether you ask or not
    if (Math.random() < dt * (3 + 26 * G.exposed * (1 - lofi.sit))) sparks.spawn(lofi.flame.clone(), V((Math.random() - 0.5) * 0.7, 0.4 + Math.random() * 0.6, -1.5 - 3.5 * G.exposed), 0.8 + Math.random() * 0.5, 0.035, [5, 1.7, 0.35], -0.2);
  }
  const warm = p => G.has.flame ? smooth(5.6, 2.9, Math.hypot(p.x - lofi.pos.x, p.z - lofi.pos.z)) * smooth(0.05, 0.4, G.flame) : 0;
  for (const s of others) { const w = G.back ? warm(s.at) : 0; if (w > 0.02 || s.cover < 0.995) s.set(ease(s.cover, w > 0.02 ? lerp(1, 0.3, w) : 1, dt, w > 0.02 ? 1.6 : 0.25)); }
  if (G.lit[1]) drift.set(ease(drift.cover, 0.3, dt, 0.5)); for (const s of [hump, drift, ...others]) s.update(dt, cam.position, view.fur); for (const y of [lofi, other]) y.thin(cam.position.distanceTo(y.pos), view.fur); wall.update(dt);

  // fires, and which lights matter from here
  fires.forEach(f => { if (f.target) f.heat = ease(f.heat, f.target, dt, 1.4); f.update(cam, 0.34 * (0.5 + 0.5 * now)); if (f.heat > 0.4 && Math.random() < dt * 7 * f.heat) sparks.spawn(f.at.clone().add(V((Math.random() - 0.5) * 0.3, 0.4, 0)), V((Math.random() - 0.5) * 0.5, 0.9 + Math.random() * 0.9, -0.5 - now * 0.8), 1.4, 0.04, [5, 1.7, 0.35]); });
  const fl = 1 + 0.1 * Math.sin(T * 13) * Math.sin(T * 7.1), hand = G.has.flame ? smooth(0.02, 1, G.flame) * 0.85 + 0.12 : 0; flame.set(lofi.flame, G.has.flame ? (0.25 + 0.75 * G.flame) * fl : 0, cam, 0.1 + 0.5 * G.exposed * (1 - lofi.sit)); lamp.power = (G.has.flame ? 0.22 : 0.8) * fl; lampFlame.set(lamp.at, lamp.power, cam, 0);
  const held = V(-Math.sin(lofi.yaw), 0, -Math.cos(lofi.yaw)).multiplyScalar(lerp(0.85, 0.95, lofi.sit)).add(lofi.flame).add(V(0, lerp(0.42, 0.34, lofi.sit), 0)); // a little in front of him, or it burns out his face
  // A fire's light sits a little to its open side, so it doesn't bleach whoever is behind it
  const all = [...fires.map(f => ({ at: V(f.at.x, f.at.y + lerp(0.4, 0.95, smooth(0.16, 0.6, f.heat)), f.at.z - 0.4), w: f.power * 7, r: 1 })), { at: held, w: hand * lerp(3.6, 2.1, lofi.sit) * fl, r: 1.6 }, { at: V(lamp.at.x, lamp.at.y + 0.35, lamp.at.z), w: lamp.power * (home ? 13 : 5), r: 1, c: 0xffb981 }], focus = lofi.pos; for (const l of all) l.k = l.w * l.r / (14 + l.at.distanceToSquared(focus));
  const farOff = fires[0].at.distanceTo(cam.position); U.uFar.value = fires[0].power * smooth(38, 105, farOff) * 1.5 * (1 - G.dawn);
  [[V(hut.window.x, hut.window.y + 0.011 * hut.window.distanceTo(cam.position), hut.window.z), 1.1 * smooth(0.1, 0.8, lamp.power) * (cam.position.z > hut.window.z ? 1 : 0), 14, 90, 0.08], ...fires.map(f => [V(f.at.x, f.at.y + 0.6, f.at.z), 0.8 * f.power, 26, 90, 0.05])].forEach(([at, k, a, b, size], n) => { const d = at.distanceTo(cam.position); halos[n].set(at, k * smooth(a, b, d), d * size); });
  const top = [...all].sort((a, b) => b.k - a.k); lights.forEach((l, k) => { const s = top[k]; l.position.copy(s.at); l.intensity = s.w; l.color.setHex(s.c ?? 0xff9c52); }); for (let k = 0; k < 4; k++) { const s = top[k], far = s.at.distanceTo(cam.position); U.uGlow.value[k].set(s.at.x, s.at.y, s.at.z, s.w * (0.011 + 0.004 * Math.min(far, 220) * (far > 40 ? 1 : 0))); }
  U.uPalm.value.set(fires[0].at.x, fires[0].at.y + 3, fires[0].at.z, fires[0].power * 0.55 * (1 - G.veil) * (1 - G.dawn));

  // footprints cool after each step; soft ones blow away
  for (const p of trail.list) if (p.hot > 0) { p.hot = Math.max(0, p.hot - dt * 1.3); theirs.set(p, p.show, p.hot * 0.5); } for (const p of out) if (p.hot > 0) { p.hot = Math.max(0.12, p.hot - dt * 0.5); clear.set(p, 1, p.hot * 1.1); }
  for (const p of mine.list) if (p) { const age = T - p.born, keep = near(p, hut.door, 9) || G.beat === 'door' || G.beat === 'turn' ? 1 : smooth(34, 18, age); if (Math.abs(keep - p.show) > 0.02) mine.set(p, keep); }
  if (G.back && G.free && !lofi.ride) { const p = trail.at(lofi.pos.x, lofi.pos.z); if (p && p.i !== trail.last) { if (p.i > trail.last || trail.last - p.i > 6) { p.hot = 0.8; sound.note(p.note, { v: 0.15, warm: 0.35 + 0.65 * G.song, long: p.long }); if (p.bar !== trail.bar) { trail.bar = p.bar; const c2 = CHORDS[p.bar % CHORDS.length]; sound.chord(c2); if (G.song > 0.5) sound.bass(c2[0] - 12, 0.12 * G.song); } } trail.last = p.i; } }

  // air, moon, dawn
  const m = G.wide, mixA = (k, out_) => k.map((v, n) => lerp(v, out_[n], m)); air.uCloud.value.set(...mixA(A.cloud, B.cloud)); air.uHaze.value.set(...mixA(A.haze, B.haze)); if (G.gone === 1) { air.uCloud.value.z *= 0.1; air.uCloud.value.x = 8; air.uHaze.value.x *= 0.8; } air.uVeil.value = G.veil; air.uVeilZ.value = Math.min(26, lofi.pos.z + lerp(40, 14, smooth(-30, -80, lofi.pos.z))); U.uFirst.value = smooth(-88, -158, lofi.pos.z) * (1 - G.dawn); air.uClear.value.set(0, fires[0].at.y + 1, 0, lerp(26, 58, m)); if (G.place) air.uClear.value.copy(G.place);
  U.uMoon.value.copy(moonA).lerp(moonB, G.moon).normalize(); U.uDawn.value = G.dawn; U.uGust.value = 0.25 + now * 0.75; view.moon.intensity = lerp(lerp(0.62, 1.3, m), 1.5, G.dawn); view.moon.color.setHex(0x9dbcf2).lerp(new THREE.Color(0xffc9a0), G.dawn * 0.75); view.hemi.intensity = lerp(0.2, 1.1, G.dawn); grade.uExp.value = 1.24;
  moveCam(dt, i, want.lengthSq() > 0.05); view.shade(G.beat === 'turn' || (G.beat === 'down' && !G.rode) ? V(-20, 80, 0).lerp(lofi.pos, 1 - m) : lofi.pos, G.beat === 'turn' || (G.beat === 'down' && !G.rode) ? lerp(44, 330, m) : lofi.ride ? 90 : G.place ? 150 : 44);
  grade.uFade.value = G.fade; grade.uFrost.value = ease(grade.uFrost.value, G.has.flame && G.beat !== 'turn' ? smooth(0.45, 0.06, G.flame) * 0.9 : 0, dt, 3);

  // snow, and the lulls behind whoever is sitting there
  const S = snow.uniforms; S.uAt.value.copy(cam.position).add(V(0, 0, -9).applyQuaternion(cam.quaternion)); S.uTravel.value += dt * (3 + 15 * now); S.uWind.value = 3 + 15 * now; S.uAmt.value = home ? 0 : (0.35 + 0.75 * now) * (1 - G.dawn * 0.4); const L = S.uLight.value, src = hand > 0.05 ? lofi.flame : fires[0].at; L.set(src.x, src.y + 0.3, src.z, hand > 0.05 ? hand : fires[0].power * 1.3);
  const lee = lees.map(q => ({ ...q, d: (q.x - cam.position.x) ** 2 + (q.z - cam.position.z) ** 2 })).sort((a, b) => a.d - b.d); S.uLee.value[0].set(lofi.pos.x, lofi.pos.z + 0.3, 0.7, 3.5); for (let k = 1; k < 8; k++) { const q = lee[k - 1]; S.uLee.value[k].set(q.x, q.z, q.w, q.l); } sparks.update(dt, view.size[1]);

  // what you hear
  if (sound.on) {
    const f = fires.reduce((s, q) => s + q.power / (1 + q.at.distanceToSquared(lofi.pos) * 0.12), 0) + hand * 0.35 + (home ? 0.25 * lamp.power : 0), crowd = wall.lit ? smooth(34, 6, Math.hypot(lofi.pos.x + 2, lofi.pos.z + 120)) : 0; G.choir = ease(G.choir, crowd * smooth(0.5, 5, wall.uniforms.uLit.value), dt, 0.8); const inIce = G.beat === 'ice';
    sound.mix(dt, { wind: inIce ? 0.12 : clamp((1 - calm * 0.62) * now * (home ? 0.6 : 1), 0, 1), gust: g, muffled: home || inIce ? 1 : 0, giant: (inIce ? 1.5 : 0.5) * (G.giant ?? 1), phase: T * 0.72, fire: inIce ? 0.12 : f, slide: G.slide ?? 0, pad: G.back ? G.song * 0.42 * (G.free || lofi.ride ? 1 : 0.8) : 0, choir: G.choir * 0.7, bright: G.song * 0.7 + G.dawn * 0.5, quiet: G.quiet ? 1 : 0 });
  }
  $('hold').classList.toggle('on', input.touch && G.free); $('hold').style.setProperty('--f', G.has.flame ? G.flame : 0);
};

// ---------- run ----------
const START = { ice: () => go('ice'), wake: () => { go('ice'); grade.uIce.value = 0; G.t = 3; G.beat = 'wake'; }, up: () => { START.wake(); go('up'); }, fire2: () => { START.up(); put(MARK.fire2 - 9); }, fire3: () => { START.up(); put(MARK.fire3 - 12); }, top: () => { START.up(); put(MARK.door - 14); }, hut: () => { START.up(); put(MARK.door - 3); },
  door: () => { START.up(); G.has = { flame: true, scarf: true, staff: true }; G.flame = 0.9; hut.scarf.visible = hut.staff.visible = false; for (let s = MARK.door - 9; s < MARK.door; s += STRIDE) { const p = wayAt(s), k = Math.round((s - MARK.door + 9) / STRIDE) & 1; mine.add(p.x - p.fz * (0.35 + (k ? 0.16 : -0.16)), p.z + p.fx * (0.35 + (k ? 0.16 : -0.16)), Math.atan2(-p.fx, -p.fz), k); } lofi.put(8.2, -170.6, Math.PI); go('door'); },
  back: () => { START.door(); G.veil = 0; G.moon = G.wide = 1; G.back = true; G.look = null; go('down'); G.song = 0.3; put(MARK.sled + 5, -1); }, ride: () => { START.back(); go('ride'); }, light3: () => { START.back(); G.rode = true; sled.position.set(9, H(9, -123), -123); put(MARK.fire3 + 3, -1); }, light2: () => { START.light3(); relight(2); go('down'); put(MARK.fire2 + 9, -1); }, light1: () => { START.light2(); relight(1); go('down'); put(16, -1); }, choice: () => { START.light1(); put(2.4, -1); relight(0); } };
const put = (s, dir = 1) => { const p = wayAt(s), yaw = Math.atan2(-p.fx * dir, -p.fz * dir); lofi.put(p.x, p.z, yaw); rig.yaw = yaw; rig.pitch = 0.1; rig.at.copy(lofi.pos).y += 1.6; rig.k = rig.kTo = 0; };
sled.position.copy(spare); { const p = wayAt(MARK.sled - 0.5); sled.rotation.y = Math.atan2(p.fx, p.fz); }
(START[params.get('at')] ?? START.ice)();
const meter = params.has('fps') ? $('fps') : null; let last = 0, slow = 0, seen = 0, n = 0, busy = 0;
const frame = now => {
  requestAnimationFrame(frame); if (W.paused) return; const dt = Math.min(0.05, (now - last) / 1000 || 0.016), gap = now - last; last = now; const t0 = performance.now(); step(dt); view.draw(); busy += performance.now() - t0; seen += gap; n++;
  if (gap < 120) slow = gap > 24 ? slow + gap : Math.max(0, slow - gap * 0.5); 
  // Battery savers hold pages at 30 fps. A plainer picture would not help then, so first check that drawing really is the slow part.
  if (slow > 1400 && view.level > 0) { if (view.cost(2) > 15) { view.level--; slow = -1500; } else slow = -8000; }
  if (meter && seen > 500) { meter.textContent = `${Math.round(n * 1000 / seen)} fps, ${(busy / n).toFixed(1)} ms of work, ${view.size.join(' x ')}, level ${view.level}, ${view.renderer.info.render.triangles.toLocaleString()} triangles`; seen = n = busy = 0; }
};
const W = { THREE, G, U, view, cam, lofi, other, rig, step, go, start: START, fires, wall, hump, drift, others, trail, bury, get before() { return before; }, set before(v) { before = v; }, land, input, sound, put, hut, grade, air, snow, paused: params.has('hold') }; if (import.meta.env.DEV || params.has('fps')) window.W = W;
// Match the detail to the machine while the screen is still dark
mark('built');
{ const want = params.get('level'); await view.warm(); mark('shaders'); view.cost(4); mark('first frames'); if (want != null) view.level = +want; else { let ms = view.cost(6); if (ms < 5 && !input.touch) { view.level = 4; if (view.cost(6) > 8) view.level = 3; } while (ms > 14 && view.level > 0) { view.level--; ms = view.cost(6); } } }
mark('level picked');
if (import.meta.env.DEV) W.dev = (await import('./dev.js')).makeDev(W);
before = await met; trail.lay(before.steps); bury(before.hours); mark('walk'); if (!params.has('at')) go(visiting(before.me) ? 'visit' : 'ice');
if (import.meta.env.DEV && params.get('at') === 'whale') { (await import('./whale.js')).tryWhale({ W, beats, hint, HOLD, reveal, sparks, kept }); await view.warm(); } // a test, not part of the game yet
document.addEventListener('visibilitychange', () => { if (!document.hidden && performance.now() > 6e5 && (G.beat === 'visit' || (G.beat === 'ice' && !G.taps))) location.reload(); }); // left open for a while: someone else may be first in line by now
$('load').classList.add('done'); document.title = 'Warmer'; requestAnimationFrame(t => { last = t; frame(t); });
