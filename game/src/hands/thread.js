// A thin line of light. Close by it has a width of its own, and from far off it stays as thin as the screen can still show.
import * as THREE from 'three';
import { V } from './stuff.js';
import { SUM, GATE } from './summer.js';

// wide: half its width in metres. thin: the same as a part of the distance, for far away. lift: how far it is pulled towards the camera, so that the ground it lies on doesn't swallow it.
export const makeThread = (scene, { wide = 0.02, thin = 0.0011, lift = 0, order = 4 } = {}) => {
  const g = new THREE.BufferGeometry(), own = {
    uWide: { value: wide }, uThin: { value: thin }, uLift: { value: lift }, uK: { value: 0 }, // how bright
    uFrom: { value: 0 }, uTo: { value: 0 }, uSoft: { value: 4 },                                // the part of it that shows, in metres from its start, and how softly that ends
    uBead: { value: 0 }, uLong: { value: 3 },                                                 // the bright place at its far end: how bright, how long
    uBase: { value: 0 }, uWarm: { value: V(1, 0.52, 0.2) }, uMeadow: { value: 0 }, ...SUM };  // uBase: the thread itself in the moonlight, near its start. uMeadow: 1 when it lies where it is summer
  const mat = new THREE.ShaderMaterial({ uniforms: own, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: `attribute vec3 aDir; attribute vec2 aE; varying vec2 vE; varying float vHere; uniform float uWide, uThin, uLift, uTo, uBead, uLong, uMeadow; ${GATE}
      void main(){ vec3 w = (modelMatrix * vec4(position, 1.)).xyz; vHere = abs(thawed(w, beyond(w)) - 1. + uMeadow); vec4 v = viewMatrix * vec4(w, 1.); vec3 s = cross(mat3(viewMatrix) * aDir, v.xyz); float l = length(s), far = length(v.xyz); s = l > 1e-4 ? s / l : vec3(1., 0., 0.);
        v.xyz += s * aE.x * max(uWide, far * uThin) * (4. + 3. * min(uBead, 1.) * exp(-abs(aE.y - uTo) / uLong) * step(.01, uTo)); v.xyz *= 1. - min(uLift / max(far, .01), .4); vE = aE; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying vec2 vE; varying float vHere; uniform float uK, uFrom, uTo, uSoft, uBead, uLong, uBase; uniform vec3 uWarm;
      void main(){ float q = abs(vE.x), core = exp(-q * q * 26.), glow = exp(-q * 4.5) * (1. - q), on = smoothstep(uFrom, uFrom + uSoft, vE.y) * smoothstep(uTo, uTo - uSoft, vE.y), bead = exp(-abs(vE.y - uTo) / uLong) * step(.01, uTo);
        vec3 c = uWarm * (core + .24 * glow) * on * uK + (vec3(1.,.80,.52) * core * 2.4 + uWarm * glow * 1.3) * bead * uBead + vec3(.13,.18,.28) * core * uBase * exp(-vE.y * .03); gl_FragColor = vec4(c * vHere, 1.); }` });
  const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = order; m.visible = false; scene.add(m);
  const T = { m, own, long: 0,
    // Along these points. Gives back how long it is
    lay(pts) {
      const n = pts.length, pos = new Float32Array(n * 6), dir = new Float32Array(n * 6), e = new Float32Array(n * 4), idx = []; let s = 0;
      for (let i = 0; i < n; i++) { if (i) s += pts[i].distanceTo(pts[i - 1]); const d = pts[Math.min(n - 1, i + 1)].clone().sub(pts[Math.max(0, i - 1)]).normalize(); for (const k of [0, 1]) { pts[i].toArray(pos, i * 6 + k * 3); d.toArray(dir, i * 6 + k * 3); e[i * 4 + k * 2] = k ? 1 : -1; e[i * 4 + k * 2 + 1] = s; } if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aDir', new THREE.BufferAttribute(dir, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 2)); g.setIndex(idx); return T.long = s;
    } };
  return T;
};
