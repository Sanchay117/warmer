import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { ground, surface, LEDGE, options } from './shape.js';
import { snowRock, fur, VERT, AIR, MEAN, GRADE, FLAME } from './glsl.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rand = (s => () => ((s = Math.imul(s ^ (s >>> 15), 2246822519) + 0x9e3779b9 | 0) >>> 0) / 4294967296)(7);
const params = new URLSearchParams(location.search);
const shot = params.get('shot') ?? 'wake';
options.outcrop = shot === 'hut' ? 1 : 0;
const W = Number(params.get('w') ?? 1600), H = Number(params.get('h') ?? 900);

const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1); renderer.setSize(W, H, false);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
document.body.append(renderer.domElement);

const scene = new THREE.Scene();
const load = async name => {
  const b = await (await fetch(`/m/${name}.bin`)).arrayBuffer(), [n, m, k] = new Uint32Array(b, 0, 3), g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(b, 12, n * 3), 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(b, 12 + n * 12, n * 3), 3));
  g.setIndex(new THREE.BufferAttribute(new Uint32Array(b, 12 + n * 24, m), 1));
  if (k) g.setAttribute('kind', new THREE.BufferAttribute(new Float32Array(b, 12 + n * 24 + m * 4, n), 1));
  return g;
};
const snow = (detail = 1, level = 0.52, giant = 0) => snowRock(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 }), { uSnow: { value: level }, uDetail: { value: detail }, uGiant: { value: giant } });
const add = (geo, mat, cast = true) => { const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = true; scene.add(m); return m; };

// ---------- settings for each shot ----------
const S = {
  wake: {
    cam: V(4.2, 0, 8.2), up: 1.9, look: V(-0.4, 0, -7), lookUp: 4.3, fov: 54, exposure: 1.25,
    cloud: [15, 12, 0.016, 0.032], haze: [0.0042, 26, 6], clear: 26,
    fire: 10, fireAir: 0.12, fireY: 0.62, moon: 0.62, hemi: 0.2, shadow: 60, stars: 1,
  },
  hut: {
    cam: V(1.2, 0, -159.6), up: 6.0, look: V(-21, 0, 24), lookUp: 63.5, fov: 67, exposure: 1.22,
    cloud: [17, 26, 0.045, 0.017], haze: [0.0016, 150, 0], clear: 58,
    fire: 900, fireAir: 0.9, fireY: 5.5, moon: 1.3, hemi: 0.2, shadow: 330, stars: 0.9,
  },
}[shot];

const moonDir = (shot === 'wake' ? V(-0.8, 0.5, 0.3) : V(-0.74, 0.56, -0.3)).normalize();
const moon = new THREE.DirectionalLight(0x9dbcf2, S.moon); scene.add(moon, moon.target);
moon.castShadow = true; moon.shadow.mapSize.set(4096, 4096); moon.shadow.radius = shot === 'wake' ? 2.5 : 5; moon.shadow.normalBias = shot === 'wake' ? 0.05 : 0.7; moon.shadow.bias = shot === 'wake' ? -0.0006 : -0.002;
const c = moon.shadow.camera, focus = shot === 'wake' ? V(0, 9, -6) : V(-30, 60, 40);
Object.assign(c, { left: -S.shadow, right: S.shadow, top: S.shadow, bottom: -S.shadow, near: 1, far: 1400 });
moon.target.position.copy(focus); moon.position.copy(focus).addScaledVector(moonDir, 700);
scene.add(new THREE.HemisphereLight(0x5a7fc0, 0x0d1626, S.hemi));

const [hand, giant, patch, lofiGeo] = await Promise.all([load('hand'), load('giant'), load(shot === 'wake' ? 'wake' : 'ledge'), load(shot === 'wake' ? 'lofi1' : 'lofi2')]);
add(hand, snow(1, shot === 'wake' ? 0.36 : 0.2)); const giantMat = snow(1, 0.06, 1); add(giant, giantMat); add(patch, snow(shot === 'wake' ? 0.35 : 0.4, 0.1));

// ---------- the land around him ----------
{
  const nx = 220, nz = 260, x0 = -1100, z0 = -640, sx = 2200 / nx, sz = 2100 / nz, pos = [], idx = [];
  const warp = (t, a) => { const u = t * 2 - 1; return Math.sign(u) * Math.pow(Math.abs(u), a) * 0.5 + 0.5; };
  for (let k = 0; k <= nz; k++) for (let i = 0; i <= nx; i++) {
    const x = x0 + 2200 * warp(i / nx, 1.7), z = z0 + 2100 * Math.pow(k / nz, 1.35);
    const near = Math.abs(x) < 64 && z > -72 && z < 58 ? 1.6 : 0.25;
    pos.push(x, ground(x, z) - near, z);
    if (i < nx && k < nz) { const o = i + (nx + 1) * k; idx.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  add(g, snow(1, 0.6));
}

// Others like him, further off, all with their backs to the same wind
const embers = Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 0));
if (shot === 'hut') {
  const far = [[-420, 760, 1.25, 0.1], [330, 860, 1.4, -0.08], [-820, 1050, 1.7, 0.12], [760, 1120, 1.8, -0.1]];
  far.forEach(([x, z, s, r], i) => {
    const m = add(giant, giantMat, false); m.scale.setScalar(s); m.rotation.y = r; m.position.set(x + 46 * s, -14 * s, z - 240 * s);
    embers[i].set(x, 40 * s, z - 240 * s + 60 * s, 110 * s * s);
  });
}

// ---------- fire ----------
const floor = surface(0, 0), fireAt = V(0, floor + 0.1, 0), time = Number(params.get('t') ?? 3.7);
const fireLight = new THREE.PointLight(shot === 'wake' ? 0xff9c52 : 0xff8a3a, S.fire, 0, 2); fireLight.position.copy(fireAt).add(V(0, S.fireY, 0)); scene.add(fireLight);
if (shot === 'wake') { fireLight.castShadow = true; fireLight.shadow.mapSize.set(1024, 1024); fireLight.shadow.bias = -0.004; fireLight.shadow.normalBias = 0.03; fireLight.shadow.camera.near = 0.1; fireLight.shadow.radius = 3; }
if (shot === 'hut') { const up = new THREE.SpotLight(0xff9a50, 30000, 0, 0.6, 1, 2); up.position.set(-6, 24, 40); up.target.position.set(-46, 200, 180); scene.add(up, up.target); }
const wood = new THREE.MeshStandardMaterial({ color: 0x1b120d, roughness: 1, emissive: 0xff3c06, emissiveIntensity: 0.12 });
for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3, m = add(new THREE.CylinderGeometry(0.045, 0.065, 0.8, 7), wood, false); m.position.copy(fireAt).add(V(Math.cos(a) * 0.17, 0.09 + (i % 3) * 0.05, Math.sin(a) * 0.17)); m.rotation.set(1.15, 0, 0); m.rotation.order = 'YXZ'; m.rotation.y = -a + Math.PI / 2; }
const flameMat = new THREE.ShaderMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: FLAME, uniforms: { uTime: { value: time }, uGain: { value: shot === 'wake' ? 4 : 16 } }, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
const flame = new THREE.Mesh(new THREE.PlaneGeometry(1.25, 1.5).translate(0, 0.72, 0), flameMat); flame.position.copy(fireAt).add(V(0, 0.02, 0)); scene.add(flame);
if (shot === 'hut') flame.scale.setScalar(1.5);

const glow = (() => { const k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, '#fff'); r.addColorStop(0.35, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(k); })();
const dots = (pts, color, size, opacity = 1, blend = THREE.AdditiveBlending) => { const g = new THREE.BufferGeometry().setFromPoints(pts), p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: glow, transparent: true, opacity, depthWrite: false, blending: blend })); scene.add(p); return p; };
if (shot === 'wake') dots(Array.from({ length: 46 }, () => { const h = Math.pow(rand(), 1.4) * 3.4; return fireAt.clone().add(V((rand() - 0.5) * (0.3 + h * 0.5), 0.35 + h, (rand() - 0.5) * 0.4 - h * 0.55)); }), new THREE.Color(8, 2.6, 0.5), 0.055);

// ---------- the hut ----------
const HUT_Z = shot === 'hut' ? -164.5 : -152.5; // on the crest when seen from below
{
  const y = ground(8.6, HUT_Z) - 0.1, hut = new THREE.Group(), timber = new THREE.MeshStandardMaterial({ color: 0x2a1d15, roughness: 1 }), stone = new THREE.MeshStandardMaterial({ color: 0x3a3f4a, roughness: 1 });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(7, 3.3, 0.95) });
  const box = (w, h, d, x, yy, z, m, r = 0) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, yy, z); b.rotation.z = r; b.castShadow = b.receiveShadow = true; hut.add(b); return b; };
  box(5, 0.7, 4, 0, 0.35, 0, stone); box(4.6, 2.2, 3.6, 0, 1.7, 0, timber);
  for (let i = 0; i < 6; i++) box(4.72, 0.05, 3.72, 0, 0.8 + i * 0.37, 0, stone);
  const roofSnow = snow(0.4, 0.1); for (const s of [-1, 1]) { const r = box(3.2, 0.16, 4.7, s * 1.33, 3.32, 0, timber, -s * 0.52); r.castShadow = true; const n = new THREE.Mesh(new THREE.BoxGeometry(3.25, 0.34, 4.8, 12, 2, 12), roofSnow); n.position.set(s * 1.36, 3.55, 0); n.rotation.z = -s * 0.52; n.castShadow = true; hut.add(n); }
  box(0.9, 0.85, 0.06, -1.1, 1.95, 1.82, lamp); for (const q of [-0.45, 0, 0.45]) box(0.06, 0.9, 0.08, -1.1 + q, 1.95, 1.84, timber); box(1, 0.06, 0.08, -1.1, 1.95, 1.84, timber);
  box(0.06, 1.7, 1.0, -2.33, 1.5, 0.2, lamp); for (const q of [-0.55, 0.55]) box(0.12, 1.85, 0.12, -2.34, 1.5, 0.2 + q, timber); box(0.12, 0.12, 1.2, -2.34, 2.4, 0.2, timber);
  hut.position.set(8.6, y, HUT_Z); hut.rotation.y = 0.18; scene.add(hut);
  if (shot === 'hut') { const l = new THREE.PointLight(0xffb06a, 70, 40, 2); l.position.set(5.0, y + 2.1, -163.4); l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.normalBias = 0.12; l.shadow.bias = -0.008; scene.add(l); }
}
const windowAt = V(7.3, LEDGE.y + 2.0, HUT_Z + 1.9);
if (shot === 'wake') { const p = dots([windowAt.clone().add(V(0, 0, 0.6))], new THREE.Color(9, 4.2, 1.3), 5); p.material.fog = false; }

// ---------- Lofi ----------
{
  const at = shot === 'wake' ? V(-2.0, 0, -2.5) : V(-4.3, 0, -152.75), y = shot === 'wake' ? surface(at.x, at.z) + 0.1 : ground(at.x, at.z) + 0.1;
  const g = new THREE.Group(); g.position.set(at.x, y, at.z); g.rotation.y = shot === 'wake' ? -0.62 : Math.PI + 0.12; scene.add(g);
  const N = 22; for (let i = 0; i <= N; i++) { const m = new THREE.Mesh(lofiGeo, fur(new THREE.MeshStandardMaterial({ roughness: 0.9 }), i / N)); m.castShadow = i === 0 || i === 10; m.receiveShadow = true; g.add(m); }
}

// ---------- broken ice he came out of ----------
if (shot === 'wake') {
  const ice = new THREE.MeshPhysicalMaterial({ color: 0x8fc4f2, roughness: 0.38, metalness: 0, transparent: true, opacity: 0.6, emissive: 0x1c5a9a, emissiveIntensity: 0.5, flatShading: true, specularIntensity: 0.6 });
  const shard = (x, z, w, h, tilt, yaw) => { const g = new THREE.CylinderGeometry(w * 0.32, w, h, 6, 3); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const n = Math.sin(p.getX(i) * 9.1 + p.getY(i) * 5.3 + p.getZ(i) * 7.7 + x * 3); p.setX(i, p.getX(i) * (1 + n * 0.16)); p.setZ(i, p.getZ(i) * (1 - n * 0.16)); if (p.getY(i) > h * 0.4) p.setY(i, p.getY(i) + n * h * 0.16); } const m = new THREE.Mesh(g.toNonIndexed(), ice); m.geometry.computeVertexNormals(); m.position.set(x, surface(x, z) + h * 0.34, z); m.rotation.set(tilt, yaw, tilt * 0.7); m.castShadow = true; m.receiveShadow = true; scene.add(m); };
  shard(-3.05, -1.0, 0.5, 2.3, -0.13, 0.4); shard(-3.35, -1.95, 0.46, 1.9, 0.1, 1.4); shard(-2.75, -2.6, 0.42, 1.35, 0.2, 2.2); shard(-2.6, -0.35, 0.34, 0.95, -0.35, 0.9);
  shard(-1.75, -3.45, 0.36, 1.1, 0.25, 0.2); shard(-3.5, -2.9, 0.3, 0.8, -0.2, 1.9); shard(-2.2, -0.1, 0.22, 0.55, 0.5, 2.7);
  for (let i = 0; i < 26; i++) { const a = rand() * 6.28, r = 0.7 + rand() * 1.9, w = 0.05 + rand() * 0.13; shard(-2.3 + Math.cos(a) * r, -1.4 + Math.sin(a) * r, w, w * 1.7, rand() * 2 - 1, rand() * 6); }
}

// ---------- their trail, beyond the close-up patch ----------
{
  const k = document.createElement('canvas'); k.width = 64; k.height = 128; const g = k.getContext('2d'); g.filter = 'blur(3px)'; g.fillStyle = '#fff'; g.beginPath(); g.ellipse(32, 72, 17, 34, 0, 0, 7); g.fill(); for (let i = 0; i < 4; i++) { g.beginPath(); g.ellipse(16 + i * 11, 27 + Math.abs(i - 1.2) * 3, 5, 9, 0, 0, 7); g.fill(); }
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(k), color: 0x0a1730, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  const pts = []; const lane = z => 1.0 + 1.6 * Math.sin(z * 0.055 + 0.4) * Math.min(1, Math.abs(z + 17) / 30) * Math.min(1, Math.abs(z + 143) / 30);
  const dir = shot === 'wake' ? [1] : [1, -1]; for (const d of dir) { let s = 1; for (let z = -17; z > -143; z -= 0.8) { pts.push([lane(z) + s * 0.19 + (d < 0 ? -1.5 : 0), z, d]); s = -s; } }
  const m = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.42, 0.72).rotateX(-Math.PI / 2), mat, pts.length), M = new THREE.Matrix4(), n = V(0, 0, 0), f = V(0, 0, 0), r = V(0, 0, 0);
  const at = (x, z) => surface(x, z, z < -64 ? ground(x, z) + 6 : 26);
  if (shot === 'hut') pts.forEach(p => { if (p[1] < -110) p[0] -= 3.4 * Math.min(1, (-110 - p[1]) / 30); });
  pts.forEach(([x, z, d], i) => { const e = 0.35, h = at(x, z); n.set(at(x - e, z) - at(x + e, z), 2 * e, at(x, z - e) - at(x, z + e)).normalize(); f.set(0, 0, -d); r.crossVectors(f, n).normalize(); f.crossVectors(n, r); M.makeBasis(r, n, f.negate()); M.setPosition(x + n.x * 0.05, h + 0.06, z + n.z * 0.05); m.setMatrixAt(i, M); });
  scene.add(m);
}

// ---------- blowing snow ----------
const cam = new THREE.PerspectiveCamera(S.fov, W / H, 0.1, 3000);
cam.position.copy(S.cam); cam.position.y = (shot === 'wake' ? surface(S.cam.x, S.cam.z) : LEDGE.y) + S.up;
cam.lookAt(S.look.x, (shot === 'wake' ? floor : 0) + S.lookUp, S.look.z); cam.updateMatrixWorld();
{
  const near = [], mid = []; const f = V(0, 0, 0); cam.getWorldDirection(f);
  for (let i = 0; i < 900; i++) { const r = 2.5 + rand() * 26; (i < 160 ? near : mid).push(cam.position.clone().addScaledVector(f, i < 160 ? 1.4 + rand() * 4 : r).add(V((rand() - 0.5) * r * 2, (rand() - 0.5) * r * 1.2, (rand() - 0.5) * 6))); }
  dots(near, 0xb9ccec, 0.018, 0.35); dots(mid, 0xa9c0e8, 0.045, 0.5);
}

// ---------- frame ----------
const target = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(W, H, THREE.FloatType) }), rt2 = target();
const air = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: AIR, depthTest: false, uniforms: {
  tCol: { value: rt.texture }, tDepth: { value: rt.depthTexture }, uInv: { value: new THREE.Matrix4() }, uCam: { value: cam.position }, uMoon: { value: moonDir }, uFire: { value: fireAt.clone().add(V(0, S.fireY, 0)) },
  uFireCol: { value: new THREE.Vector3(1, 0.4, 0.11).multiplyScalar(S.fireAir * (shot === 'wake' ? 1 : 12)) }, uTime: { value: time }, uSeed: { value: 0 }, uCloud: { value: new THREE.Vector4(...S.cloud) }, uHaze: { value: new THREE.Vector3(...S.haze) }, uClear: { value: S.clear },
  uLamp: { value: windowAt }, uLampCol: { value: shot === 'wake' ? new THREE.Vector3(150, 66, 20) : new THREE.Vector3(1.2, 0.55, 0.17) }, uStars: { value: S.stars }, uEmber: { value: embers } } });
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.42, 0.75, 0.75);
const grade = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GRADE, depthTest: false, uniforms: { tCol: { value: rt2.texture }, uExp: { value: S.exposure }, uAspect: { value: W / H } } });
const mean = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: MEAN, depthTest: false, uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 1 } } }), one = target(), acc = [target(), target()], meanQ = new FullScreenQuad(mean), PASSES = Number(params.get('n') ?? 12);
const airQ = new FullScreenQuad(air), gradeQ = new FullScreenQuad(grade);
const draw = () => {
  flame.quaternion.copy(cam.quaternion); flame.rotation.x = 0; flame.rotation.z = 0;
  cam.updateMatrixWorld(); air.uniforms.uInv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
  renderer.setRenderTarget(rt); renderer.setClearColor(0, 1); renderer.clear(); renderer.render(scene, cam);
  for (let i = 0; i < PASSES; i++) {
    air.uniforms.uSeed.value = (i * 0.61803398875) % 1; renderer.setRenderTarget(one); airQ.render(renderer);
    mean.uniforms.tA.value = acc[i % 2].texture; mean.uniforms.tB.value = one.texture; mean.uniforms.uK.value = 1 / (i + 1);
    renderer.setRenderTarget(i === PASSES - 1 ? rt2 : acc[(i + 1) % 2]); meanQ.render(renderer);
  }
  bloom.renderToScreen = false; bloom.render(renderer, null, rt2, 0, false);
  renderer.setRenderTarget(null); gradeQ.render(renderer);
};
const t0 = performance.now(); draw();
window.W = { THREE, scene, cam, S, air, grade, moon, fireLight, draw, bloom,
  save: async name => { draw(); const b = await new Promise(r => renderer.domElement.toBlob(r, name.endsWith('png') ? 'image/png' : 'image/jpeg', 0.93)); return (await fetch('/__save?name=' + name, { method: 'POST', body: b })).text(); } };
document.title = `Warmer: ${shot} ready`;
console.log('ready', shot, Math.round(performance.now() - t0) + 'ms');
