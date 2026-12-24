// What he is holding, and the way down into it. The light in his hands is this same valley, four thousand times smaller,
// with every lantern where it really is. So a camera that goes in between his fingers comes out in the sky above him.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, makeHalo } from './stuff.js';
import { K } from './lofi.js';
import { lookAt, track } from './rig.js';

const UP = V(0, 1, 0), Q = () => new THREE.Quaternion();
export const makeDive = (view, scene, lofi, land, hide) => {
  const { cam } = view, far = new THREE.PerspectiveCamera(60, 1, 5, 9000), turn = () => Math.PI - lofi.yaw;
  const grow = (p, to = V()) => to.copy(p).sub(lofi.cup).applyAxisAngle(UP, turn()).multiplyScalar(K); // from here to the same place in the valley he is holding
  const shrink = (p, to = V()) => to.copy(p).multiplyScalar(1 / K).applyAxisAngle(UP, -turn()).add(lofi.cup);

  // The valley, seen through a hole the size of his palms
  const own = { tFar: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 0 }, uGain: { value: 1.5 } }, disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vQ; uniform sampler2D tFar; uniform vec2 uPx; uniform float uK, uGain; void main(){ gl_FragColor = vec4(texture2D(tFar, gl_FragCoord.xy / uPx).rgb * uGain, uK * smoothstep(1., .70, length(vQ))); }' })); disc.visible = false; disc.frustumCulled = false; disc.renderOrder = 8; scene.add(disc);

  // The same picture once more, over everything, for the moment his fingers stop being in the way
  const veil = { tFar: own.tFar, uPx: own.uPx, uGain: own.uGain, uK: { value: 0 } }, over = new THREE.Mesh(disc.geometry, disc.material.clone()); over.material.uniforms = veil; over.material.depthTest = false; over.visible = false; over.frustumCulled = false; over.renderOrder = 10; scene.add(over);

  // From further off it is only a glow, with a few sparks in it. There is one for him and one for every lantern he has lit.
  const halo = makeHalo(scene), n = 6, pos = new Float32Array(n * 3), on = new Float32Array(n), g = new THREE.BufferGeometry(), dots = { uH: { value: 720 }, uK: { value: 1 } }; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOn', new THREE.BufferAttribute(on, 1));
  const sparks = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: dots, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aOn; uniform float uH; varying float vK; void main(){ vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vK = aOn; gl_PointSize = max(.011 * uH / max(-v.z, .05), 2.) * step(.001, aOn); }', fragmentShader: 'varying float vK; uniform float uK; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4((vec3(1., .85, .6) * exp(-r * r * 26.) * 5. + vec3(1., .5, .18) * exp(-r * 4.5) * .6) * vK * uK * smoothstep(1., .7, r), 1.); }' })); sparks.frustumCulled = false; sparks.renderOrder = 9; scene.add(sparks);
  const t0 = V(), t1 = V();

  const D = {
    disc, halo, sparks, deep: false, // deep: past the point where the small valley has become the real one
    held(k, wonders) { // k: how bright
      const e = clamp(1 - own.uK.value, 0, 1); halo.set(lofi.cup, k * lerp(0.25, 1, e), 0.42); dots.uK.value = k * e; dots.uH.value = view.size[1];
      [lofi.pos, ...wonders.map(w => w.at)].forEach((p, i) => { shrink(t0.copy(p), t1); t1.y = lofi.cup.y + 0.004; t1.toArray(pos, i * 3); on[i] = i ? wonders[i - 1].lantern.heat : 0.7; }); g.attributes.position.needsUpdate = g.attributes.aOn.needsUpdate = true; sparks.visible = halo.m.visible = k > 0.003 && !D.deep;
    },
    // Seconds since the camera came round in front of him. How far off it is, how steeply it looks down, and how far it has turned to where it will land.
    dist: track([[0, Math.log(2500)], [2.4, Math.log(1050)], [5.2, Math.log(620)], [7.2, Math.log(250)], [10.6, Math.log(5.6)]]), steep: track([[0, 0.72], [2.6, 0.98], [5.6, 1.0], [7.4, 0.92], [10.6, 0.06]]), over: track([[4.6, 0], [7.6, 1]]), swing: track([[6.4, 0], [10, 1]]), long: 10.6,
    // Where the camera is in the large world at time t. az: which way he faces when it arrives. to: where he stands then.
    pose(t, az, to = lofi.pos) {
      const d = Math.exp(D.dist(t)), e = D.steep(t), y = az * D.swing(t), at = V(0, 0, 0).lerp(V(to.x, to.y + 1.7, to.z), D.over(t)), low = smooth(60, 6, d), side = 0.8 * low; at.x += Math.cos(y) * side; at.z -= Math.sin(y) * side;
      const p = V(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)).multiplyScalar(d).add(at); p.y = Math.max(p.y, land.H(p.x, p.z) + 0.6); return { p, q: lookAt(p, at), fov: lerp(52, 62, smooth(5, 9, t)), d };
    },
    // The same view from the small side
    small(s) { return { p: shrink(s.p), q: Q().setFromAxisAngle(UP, -turn()).multiply(s.q), fov: s.fov }; },
    draw(k, d, gain) { // draw the valley as it looks from the hole in his hands. k: how much of it shows, d: how far down
      own.uK.value = k; own.uGain.value = gain; veil.uK.value = smooth(640, 400, d); over.visible = veil.uK.value > 0.002; disc.visible = k > 0.002; if (!disc.visible) return; far.position.copy(grow(cam.position)); far.quaternion.setFromAxisAngle(UP, turn()).multiply(cam.quaternion); far.fov = cam.fov; far.aspect = cam.aspect; far.near = Math.max(4, d * 0.03); disc.position.copy(lofi.cup).y -= 0.002; disc.scale.setScalar(0.108); over.position.copy(disc.position); over.scale.setScalar(0.5);
      const was = hide.map(m => m.visible), off = [disc, over, halo.m, sparks], seen = off.map(m => m.visible); hide.forEach(m => { m.visible = false; }); off.forEach(m => { m.visible = false; }); own.tFar.value = view.peep(far, d < 700 ? 0.8 : 0.6); hide.forEach((m, i) => { m.visible = was[i]; }); off.forEach((m, i) => { m.visible = seen[i]; }); own.uPx.value.set(...view.size);
    },
    stop() { own.uK.value = 0; disc.visible = over.visible = false; },
  };
  return D;
};
