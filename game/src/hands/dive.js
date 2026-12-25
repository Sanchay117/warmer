// What he is holding, and the way down into it. The light in his hands is this same valley, four thousand times smaller,
// with every lantern where it really is. So a camera that goes in between his fingers comes out in the sky above him.
import * as THREE from 'three';
import { V, clamp, lerp, smooth, makeHalo } from './stuff.js';
import { K } from './lofi.js';
import { angle, lookAt, track } from './rig.js';

const UP = V(0, 1, 0), Q = () => new THREE.Quaternion(), HIGH = 2500, SEEN = 262; // SEEN: from here down the small valley fills the picture, so the real one can take its place
export const makeDive = (view, scene, lofi, land, hide, wonders) => {
  const { cam } = view, far = new THREE.PerspectiveCamera(60, 1, 5, 9000), turn = () => D.same ? 0 : Math.PI - lofi.yaw; // the way it lies in his hands: right for whoever looks at him from in front, or the same way as the valley he stands in
  const grow = (p, to = V()) => to.copy(p).sub(lofi.cup).applyAxisAngle(UP, turn()).multiplyScalar(K); // from here to the same place in the valley he is holding
  const shrink = (p, to = V()) => to.copy(p).multiplyScalar(1 / K).applyAxisAngle(UP, -turn()).add(lofi.cup);

  // The valley, seen through a hole the size of his palms
  const own = { tFar: { value: null }, uPx: { value: new THREE.Vector2() }, uK: { value: 0 }, uGain: { value: 1.5 } }, disc = new THREE.Mesh(new THREE.CircleGeometry(1, 72).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'varying vec2 vQ; uniform sampler2D tFar; uniform vec2 uPx; uniform float uK, uGain; void main(){ gl_FragColor = vec4(texture2D(tFar, gl_FragCoord.xy / uPx).rgb * uGain, uK * smoothstep(1., .70, length(vQ))); }' })); disc.visible = false; disc.frustumCulled = false; disc.renderOrder = 8; scene.add(disc);

  // The same picture once more, over everything, for the moment his fingers stop being in the way
  const veil = { tFar: own.tFar, uPx: own.uPx, uGain: own.uGain, uK: { value: 0 } }, over = new THREE.Mesh(disc.geometry, disc.material.clone()); over.material.uniforms = veil; over.material.depthTest = false; over.visible = false; over.frustumCulled = false; over.renderOrder = 10; scene.add(over);

  // From further off it is only a glow, with a few sparks in it: one for whoever stands in there, and one for every lantern that burns
  const halo = makeHalo(scene), n = wonders.length + 1, pos = new Float32Array(n * 3), on = new Float32Array(n), g = new THREE.BufferGeometry(), dots = { uH: { value: 720 }, uK: { value: 1 } }; g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aOn', new THREE.BufferAttribute(on, 1));
  const sparks = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: dots, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: 'attribute float aOn; uniform float uH; varying float vK; void main(){ vec4 v = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * v; vK = aOn; gl_PointSize = max(.011 * uH / max(-v.z, .05), 2.) * step(.001, aOn); }', fragmentShader: 'varying float vK; uniform float uK; void main(){ float r = length(gl_PointCoord * 2. - 1.); gl_FragColor = vec4((vec3(1., .85, .6) * exp(-r * r * 26.) * 5. + vec3(1., .5, .18) * exp(-r * 4.5) * .6) * vK * uK * smoothstep(1., .7, r), 1.); }' })); sparks.frustumCulled = false; sparks.renderOrder = 9; scene.add(sparks);
  const t0 = V(), t1 = V();

  // Where he is, when the valley he looks into is his own: rings of light that go out from him over the snow, one after the other
  const here = { uT: { value: 0 }, uK: { value: 0 } }, rings = new THREE.Mesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ uniforms: here, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vQ; void main(){ vQ = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: `varying vec2 vQ; uniform float uT, uK;
    float ring(float r, float a){ float d = (r - a * .94) / (.03 + .04 * a); return exp(-d * d) * (1. - a) * smoothstep(0., .12, a); }
    void main(){ float r = length(vQ), k = ring(r, fract(uT)) + ring(r, fract(uT + .5)) + exp(-r * r * 220.) * 2.4 + exp(-r * 9.) * .5; gl_FragColor = vec4(mix(vec3(1., .62, .26), vec3(1., .86, .62), exp(-r * r * 200.)) * k * uK * smoothstep(1., .9, r), 1.); }` })); rings.visible = false; rings.frustumCulled = false; rings.renderOrder = 7; scene.add(rings);

  // Where on the screen the hole is, with a little room around it: left, bottom, width, height, 0 to 1. null: everywhere, or behind the camera
  const hole = () => { let x0 = 1, x1 = 0, y0 = 1, y1 = 0; for (let i = 0; i < 16; i++) { t0.set(Math.cos(i / 8 * Math.PI) * 0.112, 0, Math.sin(i / 8 * Math.PI) * 0.112).add(disc.position).applyMatrix4(cam.matrixWorldInverse); if (t0.z > -0.01) return null; t0.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, t0.x / 2 + 0.5); x1 = Math.max(x1, t0.x / 2 + 0.5); y0 = Math.min(y0, t0.y / 2 + 0.5); y1 = Math.max(y1, t0.y / 2 + 0.5); } x0 = Math.max(0, x0 - 0.012); y0 = Math.max(0, y0 - 0.02); return [x0, y0, Math.max(0.01, Math.min(1, x1 + 0.012) - x0), Math.max(0.01, Math.min(1, y1 + 0.02) - y0)]; };
  const D = {
    disc, halo, sparks, deep: false, same: false, // same: he looks into his own valley (main.js). deep: past the point where the small valley has become the real one
    // small: the valley in his hands. at: where somebody stands in it, lit: which lanterns burn. null: nobody was here before, there is only the light.
    held(k, dt, small) { // k: how bright
      const e = clamp(1 - own.uK.value, 0, 1); halo.set(lofi.cup, k * lerp(0.25, 1, e), 0.42, 0, 0.2 * smooth(0.2, 0.9, lofi.shut)); // around closed hands, not across half of the fingers
      dots.uK.value = k * e; dots.uH.value = view.size[1];
      for (let i = 0; i < n; i++) { if (small) { shrink(t0.copy(i ? wonders[i - 1].at : small.at), t1); t1.y = lofi.cup.y + 0.004; t1.toArray(pos, i * 3); } on[i] += ((!small ? 0 : i ? (small.lit[i - 1] ? 1 : 0) : 0.7) - on[i]) * (1 - Math.exp(-dt * 3)); }
      g.attributes.position.needsUpdate = g.attributes.aOn.needsUpdate = true; sparks.visible = halo.m.visible = k > 0.003 && !D.deep;
    },
    // Seconds since the camera came round in front of him. How far off it is, how steeply it looks down, and how far it has turned to where it will land.
    dist: track([[0, Math.log(HIGH)], [2.4, Math.log(1050)], [5.2, Math.log(620)], [7.2, Math.log(250)], [10.6, Math.log(5.6)]]), steep: track([[0, 0.72], [2.6, 0.98], [5.6, 1.0], [7.4, 0.92], [10.6, 0.06]]), over: track([[4.6, 0], [7.6, 1]]), swing: track([[6.4, 0], [10, 1]]), long: 10.6, seen: SEEN,
    // Where the camera is in the large world at time t. az: which way he faces when it arrives. to: where he stands then.
    pose(t, az, to = lofi.pos) {
      const d = Math.exp(D.dist(t)), e = D.steep(t), y = az * D.swing(t), at = V(0, 0, 0).lerp(V(to.x, to.y + 1.7, to.z), D.over(t)), low = smooth(60, 6, d), side = 0.8 * low; at.x += Math.cos(y) * side; at.z -= Math.sin(y) * side;
      const p = V(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)).multiplyScalar(d).add(at); p.y = Math.max(p.y, land.H(p.x, p.z) + 0.6); return { p, q: lookAt(p, at), fov: lerp(52, 62, smooth(5, 9, t)), d };
    },
    // The way down through everybody's valley, one inside the other. s: 0 high above one of them, 1 right in front of the hands of whoever stands in it. That is 0 again for the one he is holding.
    deepAt: s => HIGH * K ** -s, sAt: d => Math.log(HIGH / d) / Math.log(K), tip: track([[0, 0.72], [0.28, 1.02], [0.78, 0.20], [1, 0.72]]), near: track([[0.06, 0], [0.52, 1]]), round: track([[0.10, 0], [0.74, 1]]),
    // from: it doesn't start high above, but from where he looks at it himself. Then it goes half round him on the way down, to come at him from in front.
    fall(s, cup, yaw, from) { const d = D.deepAt(s), e = from ? lerp(from.tip, D.tip(s), smooth(from.s, from.s + 0.16, s)) : D.tip(s), y = from ? from.yaw + (Math.PI + angle(yaw - from.yaw)) * smooth(from.s, 0.76, s) : angle(yaw + Math.PI) * D.round(s), at = V().lerp(cup, D.near(s)), p = V(Math.sin(y) * Math.cos(e), Math.sin(e), Math.cos(y) * Math.cos(e)).multiplyScalar(d).add(at); if (d < 200) p.y = Math.max(p.y, land.H(p.x, p.z) + 0.5); return { p, q: lookAt(p, at), fov: 52, d }; },
    // What he sees himself when he looks into his hands. Up is the way he faces. d: from how high
    above(d, yaw, tip) { return { p: V(Math.sin(yaw) * Math.cos(tip), Math.sin(tip), Math.cos(yaw) * Math.cos(tip)).multiplyScalar(d), q: lookAt(V(Math.sin(yaw) * Math.cos(tip), Math.sin(tip), Math.cos(yaw) * Math.cos(tip)), V()), fov: 52, d }; },
    // The same view from the small side
    small(s) { return { p: shrink(s.p), q: Q().setFromAxisAngle(UP, -turn()).multiply(s.q), fov: s.fov }; },
    // Draw the valley as it looks from the hole in his hands. k: how much of it shows, d: how far down. dress: makes the valley out here look like that one, and gives back a way to undo it. cover: how much of it lies over his fingers, too. He himself is a few pixels tall in there, so a few layers of fur will do, and from high up so will the shadows of the picture before.
    draw(k, d, gain, dress, cover = smooth(640, 400, d)) {
      own.uK.value = k; own.uGain.value = gain; veil.uK.value = cover; over.visible = veil.uK.value > 0.002; disc.visible = k > 0.002; if (!disc.visible) return; far.position.copy(grow(cam.position)); far.quaternion.setFromAxisAngle(UP, turn()).multiply(cam.quaternion); far.fov = cam.fov; far.aspect = cam.aspect; far.filmOffset = cam.filmOffset; far.view = cam.view; far.near = Math.max(4, d * 0.03); disc.position.copy(lofi.cup).y -= 0.002; disc.scale.setScalar(0.108); over.position.copy(disc.position); over.scale.setScalar(0.5);
      const was = hide.map(m => m.visible), off = [disc, over, halo.m, sparks], seen = off.map(m => m.visible), undo = dress?.(far), fur = lofi.layers, whole = over.visible; hide.forEach(m => { m.visible = false; }); off.forEach(m => { m.visible = false; }); lofi.thin(d > 600 ? 0 : 12); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); own.tFar.value = view.peep(far, whole ? 0.8 : 1, d > 600 && !undo?.shadows, whole ? null : hole()); lofi.thin(...fur); undo?.(); hide.forEach((m, i) => { m.visible = was[i]; }); off.forEach((m, i) => { m.visible = seen[i]; }); own.uPx.value.set(...view.size);
    },
    you(at, k, size, t) { rings.visible = k > 0.002; rings.position.copy(at); rings.scale.setScalar(size); here.uK.value = k; here.uT.value = t; },
    stop() { own.uK.value = 0; disc.visible = over.visible = false; },
  };
  return D;
};
