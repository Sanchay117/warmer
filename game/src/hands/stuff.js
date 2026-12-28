// What the wonders are made of
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { U, NOISE } from '../glsl.js';
import { makeFlame, makeHalo } from '../props.js';
import { clamp, lerp, smooth, noise } from './shape.js';
import { SUM, GATE, only, cut } from './summer.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), TAU = Math.PI * 2;
// Move a shape into place, then join many into one
export const put = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => g.applyMatrix4(new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(1, 1, 1)));
export const lump = list => mergeGeometries(list.map(q => { const o = q.index ? q.toNonIndexed() : q; for (const n of Object.keys(o.attributes)) if (n !== 'position' && n !== 'normal') o.deleteAttribute(n); return o; }));
export const box = (w, h, d, ...p) => put(new THREE.BoxGeometry(w, h, d), ...p);
export const rod = (a, b, r0, r1 = r0, seg = 6) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize())); return g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2); };
// A rock: a ball with a dozen flat cuts taken off it, then worn a little
export const boulder = (r, seed) => {
  const cuts = Array.from({ length: 12 }, (_, i) => { const y = 1 - 2 * (i + 0.5) / 12, q = Math.sqrt(1 - y * y), a = i * 2.4 + seed * 5 + 0.5 * noise(i, seed, 3), f = Math.sin(i * 12.9 + seed * 78.2) * 43758.5; return [Math.cos(a) * q, y, Math.sin(a) * q, 0.68 + 0.3 * (f - Math.floor(f))]; });
  const ball = new THREE.IcosahedronGeometry(1, 7); ball.deleteAttribute('normal'); ball.deleteAttribute('uv'); const g = mergeVertices(ball, 1e-3), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let t = 1.12; for (const [a, b, c, h] of cuts) { const d = x * a + y * b + z * c; if (d > 0.1) t = Math.min(t, h / d); } const k = r * (t + 0.09 * noise(x * 2.2 + seed, y * 2.2, z * 2.2) + 0.03 * noise(x * 7 + seed, y * 7, z * 7)); p.setXYZ(i, x * k * 1.2, y * k * 0.85, z * k); }
  g.computeVertexNormals(); return g;
};

// Wood, plaster and iron that have stood in the snow for a long time. glow: lights close to it, x y z in its own space and how bright.
export const worn = (color, { rough = 0.9, snow = 0.8, grain = [1.2, 0.35, 1.2], drift = 0.45, glow = null, metal = 0, side = THREE.FrontSide, more = null } = {}) => {
  const mat = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, side }), n = glow ? glow.value.length : 0, own = { uSnowK: { value: snow }, uDrift: { value: drift }, uGrain: { value: V(...grain) } }; if (glow) own.uGl = glow;
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, { tN: U.tN, uTime: U.uTime }, more?.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vWN; ${more?.vary ?? ''}`).replace('#include <fog_vertex>', `#include <fog_vertex>\nvP = position; vWN = normalize(mat3(modelMatrix) * objectNormal); ${more?.vertex ?? ''}`);
    if (more?.normal) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${more.normal}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vP, vWN; uniform float uSnowK, uDrift, uTime; uniform vec3 uGrain; ${n ? `uniform vec4 uGl[${n}];` : ''} ${more?.head ?? ''} float gSnow;\n${NOISE}`)
      .replace('#include <color_fragment>', `float n1 = N1(vP * uGrain), n2 = N1(vP * 1.3 + 5.), n3 = vn(vP * uGrain * 11.); diffuseColor.rgb *= (.50 + .85 * n1) * (.80 + .40 * n3); vec3 wn = normalize(vWN)${side === THREE.DoubleSide ? ' * (gl_FrontFacing ? 1. : -1.)' : ''}; ${more?.color ?? ''}
        gSnow = max(smoothstep(.40, .68, wn.y + (n2 - .47) * .7) * uSnowK, uDrift * smoothstep(-.30, .02, wn.y) * smoothstep(.42, .78, dot(wn, normalize(vec3(.35, .30, .9))) * .55 + (n2 - .47) * 1.3 + (n1 - .47) * .5)); gSnow *= 1. - gW; ${more?.melt ?? ''} diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80,.86,.95), gSnow);`) // gW: 1 where it is summer (sky.js)
      .replace('#include <opaque_fragment>', `${n ? `vec3 near = vec3(0.); for (int i = 0; i < ${n}; i++) if (uGl[i].w > .001) { vec3 q = uGl[i].xyz - vP; near += vec3(1., .50, .19) * uGl[i].w / (.35 + dot(q, q) * .9); } outgoingLight += diffuseColor.rgb * near;` : ''} ${more?.light ?? ''}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => `worn${n}${side}${more?.key ?? ''}`; return mat;
};
export const solid = (parent, geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };

// ---------- the lanterns ----------
// A bent iron post with a lamp hanging from it. at: the lamp. turn: which side the post stands on. In summer nobody needs one, so beyond the door there are none.
export const ironwork = when => only(new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.6, metalness: 0.5 }), when);
const iron = ironwork('here'), WHITE = only(new THREE.MeshStandardMaterial({ color: 0xdde6f5, roughness: 1 }), 'snow'); export { WHITE as white };
export const HANG = 1.62; // how high the lamp hangs, at size 1
export const makeLantern = (scene, at, { size = 1, turn = 0 } = {}) => {
  const color = new THREE.Color(0), glass = new THREE.ShaderMaterial({ uniforms: { uColor: { value: color }, ...SUM }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, vertexShader: 'varying vec3 vWorld; void main(){ vWorld = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(vWorld, 1.); }', fragmentShader: `varying vec3 vWorld; uniform vec3 uColor; ${GATE} void main(){ ${cut('here')} gl_FragColor = vec4(uColor, .5); }` }), g = new THREE.Group(); g.position.copy(at); g.rotation.y = turn; g.scale.setScalar(size); scene.add(g);
  solid(g, lump([new THREE.TubeGeometry(new THREE.CatmullRomCurve3([V(-0.42, -1.75, 0), V(-0.42, -0.4, 0), V(-0.4, 0.45, 0), V(-0.24, 0.72, 0), V(-0.04, 0.66, 0), V(0, 0.44, 0)]), 40, 0.034, 8), put(new THREE.ConeGeometry(0.24, 0.17, 6), 0, 0.29, 0), put(new THREE.CylinderGeometry(0.17, 0.19, 0.05, 6), 0, -0.22, 0), ...Array.from({ length: 6 }, (_, i) => { const a = i / 6 * TAU + 0.52; return put(new THREE.CylinderGeometry(0.011, 0.011, 0.42, 5), Math.cos(a) * 0.165, 0, Math.sin(a) * 0.165); })]), iron);
  const cap = new THREE.SphereGeometry(0.2, 14, 8, 0, TAU, 0, Math.PI / 2); solid(g, lump([put(cap.clone().scale(1.05, 0.55, 1.05), 0, 0.31, 0), put(cap.clone().scale(0.42, 0.4, 0.42), -0.24, 0.735, 0), put(cap.clone().scale(1.7, 0.9, 1.7), -0.42, -1.72, 0)]), WHITE);
  const pane = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.4, 6, 1, true), glass); g.add(pane);
  const flame = makeFlame(scene, 0.3 * size), halo = makeHalo(scene), low = V(at.x, at.y - 0.2 * size, at.z);
  return { at, group: g, heat: 0, power: 0, seed: at.x * 1.7,
    // k: how bright. Far off, the glow round it grows, so it can be found from the other end of the valley. ember: what is left in one that has gone out. coal: how red that is, and how large, so that nobody takes it for one that burns
    set(k, cam, lean = 0, ember = 0, coal = 0) { const T = U.uTime.value + this.seed, f = k * (1 + 0.08 * Math.sin(T * 11) * Math.sin(T * 6.3)), d = at.distanceTo(cam.position); this.heat = k; this.power = f; flame.set(low, f, cam, lean * 0.2); color.setRGB(1.2 * f, 0.5 * f, 0.13 * f); halo.set(at, Math.max(f * (0.35 + 0.65 * smooth(12, 60, d)), ember * (1 - k) * (0.30 + 0.22 * Math.sin(T * 1.9))), lerp((0.5 + d * 0.026) * (1 + 0.7 * coal), 0.7 + d * 0.035, k), coal * (1 - k)); } };
};
export { clamp, lerp, smooth, noise, makeHalo };
