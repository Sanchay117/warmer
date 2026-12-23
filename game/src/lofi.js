// Lofi, and anyone else who walks or sits like him
import * as THREE from 'three';
import { BONES, STRIDE, clamp, lerp, smooth } from './shape.js';
import { fur } from './glsl.js';
import { loadMesh } from './land.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), M4 = () => new THREE.Matrix4(), turn = (x, y = 0, z = 0) => new THREE.Quaternion().setFromEuler(new THREE.Euler(x, y, z, 'YXZ'));
const ID = Object.fromEntries(BONES.map(([n], i) => [n, i])), A = BONES.map(b => V(...b[1])), DIR = BONES.map(b => V(...b[2]).sub(V(...b[1])).normalize()), AHEAD = V(0, 0, -1), UPW = V(0, 1, 0);
const THIGH = A[ID.shinR].distanceTo(A[ID.thighR]), SHIN = A[ID.footR].distanceTo(A[ID.shinR]), UPPER = A[ID.foreR].distanceTo(A[ID.armR]), FORE = V(...BONES[ID.foreR][2]).distanceTo(A[ID.foreR]);
export const LEG = THIGH + SHIN;

const basis = (d, ref) => { const a = d.clone().normalize(), b = ref.clone().addScaledVector(a, -ref.dot(a)).normalize(); return M4().makeBasis(a, b, V().crossVectors(a, b)); };
const REST = DIR.map((d, i) => basis(BONES[i][0].startsWith('foot') ? AHEAD : d, BONES[i][0].startsWith('foot') ? UPW : AHEAD).transpose());
const place = (out, i, at, rot) => out.copy(rot).setPosition(0, 0, 0).multiply(M4().makeTranslation(-A[i].x, -A[i].y, -A[i].z)).premultiply(M4().makeTranslation(at));
const aim = (out, i, at, dir, ref) => place(out, i, at, basis(dir, ref).multiply(REST[i]));
// Where a knee or elbow goes, given both ends of the limb and the way it should bend. Also pulls the far end within reach.
const bend = (a, c, l1, l2, pole) => {
  const d = c.clone().sub(a); let L = d.length(); const max = (l1 + l2) * 0.999; if (L > max) { c.copy(a).addScaledVector(d, max / L); L = max; } d.normalize();
  const k = clamp((l1 * l1 - l2 * l2 + L * L) / (2 * L), -l1, l1), r = Math.sqrt(Math.max(0, l1 * l1 - k * k));
  return a.clone().addScaledVector(d, k).addScaledVector(pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), r);
};

// Turn a pose (where hips, hands and feet are) into one matrix per bone
export const solve = (p, out) => {
  place(out[ID.hips], ID.hips, p.hips, M4().makeRotationFromQuaternion(p.hipsQ));
  place(out[ID.chest], ID.chest, A[ID.chest].clone().applyMatrix4(out[ID.hips]), M4().makeRotationFromQuaternion(p.chestQ));
  place(out[ID.head], ID.head, A[ID.head].clone().applyMatrix4(out[ID.chest]), M4().makeRotationFromQuaternion(p.headQ));
  for (const [i, s] of [[0, 'R'], [1, 'L']]) {
    const hip = A[ID['thigh' + s]].clone().applyMatrix4(out[ID.hips]), ankle = p.foot[i].clone(), knee = bend(hip, ankle, THIGH, SHIN, p.knee[i]);
    aim(out[ID['thigh' + s]], ID['thigh' + s], hip, knee.clone().sub(hip), p.knee[i]); aim(out[ID['shin' + s]], ID['shin' + s], knee, ankle.clone().sub(knee), p.knee[i]);
    aim(out[ID['foot' + s]], ID['foot' + s], ankle, p.toe[i], UPW);
    const sh = A[ID['arm' + s]].clone().applyMatrix4(out[ID.chest]), hand = p.hand[i].clone(), el = bend(sh, hand, UPPER, FORE, p.elbow[i]), back = p.elbow[i].clone().negate();
    aim(out[ID['arm' + s]], ID['arm' + s], sh, el.clone().sub(sh), back); aim(out[ID['fore' + s]], ID['fore' + s], el, hand.clone().sub(el), back);
  }
  return out;
};

// Sitting curled round something small and warm. The mound, the crowd and the giant all sit like this.
export const LAP = V(0, 0.5, -0.4);
export const sitPose = (breath = 0) => ({
  hips: V(0, 0.27, 0.04), hipsQ: turn(0.1), chestQ: turn(-0.56 + breath * 0.035), headQ: turn(-0.72 + breath * 0.02),
  foot: [V(-0.13, 0.13, -0.36), V(0.14, 0.12, -0.27)], toe: [V(-0.8, 0.05, -0.55), V(0.85, 0.05, -0.4)], knee: [V(1, 0.3, -0.45), V(-1, 0.3, -0.45)],
  hand: [V(0.13, 0.44, -0.38), V(-0.13, 0.44, -0.38)], elbow: [V(1, -0.5, 0.35), V(-1, -0.5, 0.35)],
});
// On the sled, facing back up the hill: heels out in front, one arm round the flame, the other hand holding on
export const ARM = V(0.05, 0.64, -0.3);
export const ridePose = (lean = 0, jolt = 0, breath = 0, up = 0) => ({ // up: how steep the hill is. He leans forward to make up for it.
  hips: V(lean * 0.05, 0.25 + jolt * 0.5, 0.2), hipsQ: turn(0.18 - up * 0.3, 0, -lean * 0.12), chestQ: turn(-0.14 - up * 0.7 - jolt * 1.6 + breath * 0.02, lean * 0.12, -lean * 0.34), headQ: turn(-0.05 - up * 0.45 + jolt * 0.9, 0, lean * 0.18),
  foot: [V(0.19, 0.17 + jolt * 0.2, -0.45), V(-0.2, 0.17 + jolt * 0.2, -0.42)], toe: [V(0.25, 0.85, -0.6), V(-0.25, 0.85, -0.6)], knee: [V(0.4, 1, -0.2), V(-0.4, 1, -0.2)],
  hand: [V(0.4, 0.17, 0.04), V(-0.02, 0.56, -0.24)], elbow: [V(1, -0.1, 0.5), V(-1, -0.7, 0.1)],
});
const mix = (a, b, t) => ({
  hips: a.hips.clone().lerp(b.hips, t), hipsQ: a.hipsQ.clone().slerp(b.hipsQ, t), chestQ: a.chestQ.clone().slerp(b.chestQ, t), headQ: a.headQ.clone().slerp(b.headQ, t),
  ...Object.fromEntries(['foot', 'toe', 'knee', 'hand', 'elbow'].map(k => [k, a[k].map((q, i) => q.clone().lerp(b[k][i], t))])),
});

// A copy of the model fixed in one pose, for people who are not going anywhere
export const freeze = (geo, pose) => {
  const mats = solve(pose, BONES.map(M4)), p = geo.attributes.position, n = geo.attributes.normal, si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight, g = new THREE.BufferGeometry(), P = new Float32Array(p.count * 3), N = new Float32Array(p.count * 3), a = V(), b = V(), t = V();
  for (let i = 0; i < p.count; i++) {
    a.set(0, 0, 0); b.set(0, 0, 0);
    for (let k = 0; k < 4; k++) { const w = sw.getComponent(i, k); if (!w) continue; const m = mats[si.getComponent(i, k)]; a.addScaledVector(t.fromBufferAttribute(p, i).applyMatrix4(m), w); b.addScaledVector(t.fromBufferAttribute(n, i).transformDirection(m), w); }
    a.toArray(P, i * 3); b.normalize().toArray(N, i * 3);
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('kind', geo.attributes.kind); g.setIndex(geo.index); return g;
};
export const loadYeti = async name => {
  const g = await loadMesh(name), { lo, scale } = g.userData, p = g.attributes.position, q = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) for (let k = 0; k < 3; k++) q[i * 3 + k] = lo[k] + p.getComponent(i, k) * scale;
  g.setAttribute('position', new THREE.BufferAttribute(q, 3)); return g;
};
// The furry look: one solid skin and a stack of thinning shells
export const coat = (make, shells = 13, still = false) => {
  const own = { uCover: { value: 0 }, uTint: { value: 0 }, uFrost: { value: 0 }, uBlow: { value: V() }, uSelf: { value: 1 } }, group = new THREE.Group(); let every = 1;
  for (let i = 0; i <= shells; i++) { const m = make(fur(i / shells, own)); m.castShadow = i === 0; m.receiveShadow = true; m.frustumCulled = still; group.add(m); }
  // Fewer layers further from the camera. The skin and the outermost layer go last.
  const thin = (d, least = 1) => { const e = d < 15 ? least : d < 32 ? 2 : d < 75 ? 4 : 0; if (e === every) return; every = e; group.children.forEach((m, i) => { m.visible = i === 0 || (e > 0 && (shells - i) % e === 0); }); };
  return { group, own, thin };
};

export const makeYeti = (geo, land, { shells } = {}) => {
  const bones = BONES.map(() => { const b = new THREE.Bone(); b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false; return b; }), mats = bones.map(b => b.matrixWorld), skeleton = new THREE.Skeleton(bones, BONES.map(M4));
  const { group, own, thin } = coat(mat => { const m = new THREE.SkinnedMesh(geo, mat); m.bindMode = THREE.DetachedBindMode; m.bind(skeleton, M4()); return m; }, shells);
  const y = {
    group, own, thin, pos: V(), vel: V(), yaw: 0, sit: 0, carry: 0, lookYaw: 0, lookPitch: 0, flame: V(), cycle: 0, going: false, slope: 0, drop: 0, bank: 0, ride: null, on: 0, seat: null, tip: new THREE.Quaternion(), hop: null, t: Math.random() * 9,
    feet: [0, 1].map(() => ({ p: V(), from: V(), yaw: 0, yaw0: 0, up: 0, pitch: 0, air: false, since: 0, goal: null })), onStep: null, snap: null, floor: 0,
    put(x, z, yaw = 0) { y.pos.set(x, land.H(x, z), z); y.yaw = yaw; y.floor = y.pos.y; y.vel.set(0, 0, 0); y.going = false; y.drop = 0; y.feet.forEach((f, i) => { y.stand(i, f.p); f.yaw = yaw; f.up = f.pitch = 0; f.air = false; f.goal = null; }); },
    stand(i, out) { const s = i ? -1 : 1, x = y.pos.x + Math.cos(y.yaw) * 0.17 * s, z = y.pos.z - Math.sin(y.yaw) * 0.17 * s; return out.set(x, land.H(x, z), z); },
    // Change place without a jump: he is drawn hopping over from where he was
    leap(change, high = 0.35, secs = 0.55) { const was = group.position.clone(); change(); y.hop = { was, t: 0, high, secs }; },
    // want: speed and direction in the world. sit: hold on to sit with his back to the wind. carry: has a flame in his hands.
    update(dt, { want = V(), sit = false, carry = false, lean = 0, face = null } = {}) {
      y.t += dt; const down = sit || y.ride; y.sit = clamp(y.sit + (down ? dt / 0.75 : -dt / 0.6), 0, 1); y.carry = clamp(y.carry + (carry ? dt / 0.5 : -dt / 0.5), 0, 1);
      if (y.sit > 0.02) want = V(); y.vel.lerp(want, 1 - Math.exp(-dt * (want.lengthSq() > y.vel.lengthSq() ? 5 : 9))); if (y.vel.lengthSq() < 1e-4) y.vel.set(0, 0, 0);
      const speed = Math.hypot(y.vel.x, y.vel.z), dx = speed > 0.05 ? y.vel.x / speed : -Math.sin(y.yaw), dz = speed > 0.05 ? y.vel.z / speed : -Math.cos(y.yaw);
      let aimYaw = y.yaw; if (y.ride) aimYaw = y.ride.yaw; else if (face != null) aimYaw = face; else if (down) aimYaw = 0; else if (speed > 0.15) aimYaw = Math.atan2(-dx, -dz);
      const off = Math.atan2(Math.sin(aimYaw - y.yaw), Math.cos(aimYaw - y.yaw)); y.yaw += off * (1 - Math.exp(-dt * (y.ride ? 14 : down ? 7 : 8)));
      if (y.ride) { y.pos.copy(y.ride.pos); y.floor = y.pos.y; }

      // Each foot lands and stays put while he passes over it, then swings on to its next spot.
      // The faster he goes, the less time it spends on the ground, so his short legs never have to stretch.
      const run = smooth(0.9, 2, speed), stride = lerp(0.42, STRIDE, smooth(0.2, 1.6, speed)), duty = lerp(0.64, 0.42, run), ahead = speed > 0.15 ? duty * stride : 0;
      const phase = i => (y.cycle + i * 0.5) % 1, astray = i => y.stand(i, V()).distanceTo(y.feet[i].p) > 0.16;
      if (down) y.going = false;
      else if (!y.going && (speed > 0.15 || astray(0) || astray(1))) { const lead = i => (y.feet[i].p.x - y.pos.x) * dx + (y.feet[i].p.z - y.pos.z) * dz; y.going = true; y.cycle = (duty + (lead(0) <= lead(1) ? 0 : 0.5)) % 1; } // the foot further back goes first
      if (y.going) {
        let pace = Math.max(speed, 1.1) / (2 * stride); const soon = phase(0) > phase(1) ? 0 : 1, lands = y.feet[soon];
        if (lands.air && lands.goal) { const room = (lands.goal.x - y.pos.x) * dx + (lands.goal.z - y.pos.z) * dz - ahead; pace *= clamp((1 - phase(soon)) * speed / (pace * Math.max(0.05, room)), 0.75, 1.35); } // a little quicker or slower, to land in the footprint
        y.cycle = (y.cycle + pace * dt) % 1;
        y.feet.forEach((f, i) => {
          const a = phase(i), side = i ? -1 : 1; if (!f.air) { if (a < duty || !(speed > 0.15 || astray(i))) return; f.air = true; f.from.copy(f.p); f.since = a; f.yaw0 = f.yaw; f.goal = null; }
          const landed = a < f.since, far = (landed || speed < 0.15 ? 0 : (1 - a) / pace * speed) + ahead, x = y.pos.x + dx * far + Math.cos(y.yaw) * 0.14 * side, z = y.pos.z + dz * far - Math.sin(y.yaw) * 0.14 * side;
          if (f.goal && (f.goal.x - x) ** 2 + (f.goal.z - z) ** 2 > 0.5) f.goal = null; if (!f.goal && !landed && y.snap && speed > 0.5 && a < 0.85) f.goal = y.snap(x, z, dx, dz, side);
          const to = f.goal ?? { x, z }, up = land.H(to.x, to.z);
          if (landed) { f.air = false; f.up = 0; f.p.set(to.x, up, to.z); f.yaw = y.yaw; y.onStep?.({ x: to.x, z: to.z, yaw: y.yaw, side: i, speed, print: f.goal?.print ?? null }); f.goal = null; return; }
          const t = (a - f.since) / (1 - f.since), e = t * t * (3 - 2 * t); f.p.set(lerp(f.from.x, to.x, e), 0, lerp(f.from.z, to.z, e)); f.p.y = Math.max(lerp(f.from.y, up, e), land.H(f.p.x, f.p.z)); f.up = Math.sin(Math.PI * t ** 0.8) * lerp(0.07, 0.17, run); f.yaw = f.yaw0 + Math.atan2(Math.sin(y.yaw - f.yaw0), Math.cos(y.yaw - f.yaw0)) * e;
        });
        if (speed <= 0.15 && !y.feet.some((f, i) => f.air || astray(i))) y.going = false;
      }
      if (!y.ride) { y.pos.x += y.vel.x * dt; y.pos.z += y.vel.z * dt; y.floor = lerp(y.floor, (y.feet[0].p.y + y.feet[1].p.y) / 2, 1 - Math.exp(-dt * 11)); y.pos.y = land.H(y.pos.x, y.pos.z); if (y.sit > 0.6) y.feet.forEach((f, i) => { y.stand(i, f.p); f.up = 0; f.air = false; f.yaw = y.yaw; }); }
      y.slope = lerp(y.slope, land.H(y.pos.x + dx * 0.6, y.pos.z + dz * 0.6) - land.H(y.pos.x - dx * 0.6, y.pos.z - dz * 0.6), 1 - Math.exp(-dt * 5)); y.bank = lerp(y.bank, clamp(off * 0.3 * speed, -0.2, 0.2), 1 - Math.exp(-dt * 6));

      // Standing, walking, and at full speed a jog. bob: up and down. sway: over the foot that is down (right is +). reach: right leg ahead is +.
      const go = clamp(speed / 1.8, 0, 1), base = lerp(y.pos.y, y.floor, 0.9), TURN = Math.PI * 2, mid = y.cycle - duty / 2, bob = Math.cos(2 * TURN * mid) * lerp(0.018, -0.04, run) * go, sway = Math.cos(TURN * mid) * go, reach = Math.cos(TURN * y.cycle) * go, breath = Math.sin(y.t * 1.9), c = Math.cos(y.yaw), s = Math.sin(y.yaw);
      const local = q => { const a = q.x - y.pos.x, b = q.z - y.pos.z; return V(a * c - b * s, q.y - base, a * s + b * c); }, tilt = -(0.05 + go * 0.1 + clamp(y.slope * 0.16, -0.12, 0.2) + lean);
      let hipY = 0.885 - go * 0.05 + bob, over = 0; const foot = [], toe = [];
      y.feet.forEach((f, i) => {
        // The foot rolls: heel first, flat, then up on its toes and away
        const a = phase(i), t = (a - f.since) / (1 - f.since), u = a / duty, roll = !y.going ? 0 : f.air ? 0.95 * (1 - smooth(0.1, 0.65, t)) + 0.3 * Math.sin(Math.PI * Math.min(1, t * 2)) - 0.3 * smooth(0.65, 1, t) : 0.95 * smooth(0.5, 1, u) - 0.3 * (1 - smooth(0, 0.16, u));
        f.pitch = lerp(f.pitch, roll * go, 1 - Math.exp(-dt * 28)); const q = local(f.p), rel = y.yaw - f.yaw, fx = Math.sin(rel), fz = -Math.cos(rel), S = Math.sin(f.pitch), C = Math.cos(f.pitch), d = f.pitch > 0 ? 0.1 - 0.18 * C + 0.1 * S : -0.08, h = f.pitch > 0 ? 0.18 * S + 0.1 * C : 0.1;
        q.x += fx * d; q.z += fz * d; q.y += h + f.up; foot.push(q); toe.push(V(fx * C, -S, fz * C));
        if (!f.air) over = Math.max(over, hipY - 0.06 - q.y - Math.sqrt(Math.max(0.04, (LEG * 0.985) ** 2 - (q.x - (i ? -0.165 : 0.165)) ** 2 - (q.z - 0.02) ** 2))); // too far away for his leg, so his hips come down
      });
      y.drop = lerp(y.drop, clamp(over, 0, 0.3), 1 - Math.exp(-dt * (over > y.drop ? 35 : 9))); hipY -= y.drop; const sag = 0.92 - hipY;
      const p = {
        hips: V(sway * 0.03, hipY, 0.02 + lean * 0.25), hipsQ: turn(tilt * 0.35, reach * 0.14, sway * 0.05), chestQ: turn(tilt + breath * 0.008, -reach * 0.18, -sway * 0.05 + y.bank),
        headQ: turn(clamp(tilt * 0.35 + y.lookPitch, -0.8, 0.7), y.lookYaw - reach * 0.05, sway * 0.02 + y.bank * 0.4), foot, toe, knee: [V(0.12, 0.1, -1), V(-0.12, 0.1, -1)], elbow: [V(0.5, -0.2, 1), V(-0.5, -0.2, 1)],
        hand: [1, -1].map(side => { const arm = -side * reach; return V(side * (0.5 - go * 0.04), 0.9 - sag + Math.abs(arm) * 0.08 + run * 0.07, tilt * 0.5 - arm * 0.32 - 0.03 - run * 0.05); }),
      };
      if (y.carry > 0) { const k = smooth(0, 1, y.carry), w = Math.sin(y.t * 2.1) * 0.012; p.hand[0].lerp(V(0.4, 1.17 - sag + w, -0.4 + tilt * 0.5), k); p.hand[1].lerp(V(0.16, 1.3 - sag + w, -0.5 + tilt * 0.5), k); p.elbow[0].lerp(V(1, -1, 0.3), k); p.elbow[1].lerp(V(-1, -1, 0.1), k); }
      const lit = V(0.37, 1.27 - sag, -0.48 + tilt * 0.5), k = smooth(0, 1, y.sit), low = sitPose(Math.sin(y.t * 1.5)); y.on = clamp(y.on + (y.ride ? dt / 0.4 : -dt / 0.4), 0, 1); if (y.ride) y.seat = ridePose(y.ride.lean, y.ride.jolt, Math.sin(y.t * 1.5), y.ride.up);
      const q = k > 0 ? mix(p, y.on > 0 ? mix(low, y.seat, smooth(0, 1, y.on)) : low, k) : p; if (k > 0 && k < 1) q.foot.forEach(f => { f.y += Math.sin(Math.PI * k) * 0.06; });
      solve(q, mats); lit.lerp(LAP.clone().lerp(ARM, smooth(0, 1, y.on)), k);
      group.position.set(y.pos.x, lerp(base, y.pos.y, k) - 0.03, y.pos.z); group.quaternion.setFromAxisAngle(UPW, y.yaw); if (y.ride?.q) y.tip.copy(y.ride.q); if (y.on > 0) group.quaternion.slerp(y.tip, smooth(0, 1, y.on)); // he tips with the sled
      if (y.hop) { const h = y.hop, t = Math.min(1, (h.t += dt) / h.secs); group.position.lerpVectors(h.was, group.position.clone(), smooth(0, 1, t)).y += h.high * 4 * t * (1 - t); if (t === 1) y.hop = null; }
      group.updateMatrixWorld(true); y.flame.copy(lit).applyMatrix4(group.matrixWorld);
      return y;
    },
  };
  return y;
};
