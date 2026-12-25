// Draws a frame: the scene, then air at half size, then glow and colour. Picks a resolution the machine can hold.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, VERT, AIR, JOIN, DOWN, UP, GRADE } from './glsl.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const LEVELS = [ // pixels in millions, samples, steps through the air, shadow size, draw every nth layer of fur
  { mp: 0.35, msaa: 0, steps: 14, shadow: 1024, fur: 2 },
  { mp: 0.6, msaa: 0, steps: 18, shadow: 1024, fur: 2 },
  { mp: 1.0, msaa: 2, steps: 22, shadow: 2048, fur: 1 },
  { mp: 1.6, msaa: 4, steps: 28, shadow: 2048, fur: 1 },
  { mp: 2.3, msaa: 4, steps: 34, shadow: 2048, fur: 1 },
];

export const makeView = (canvas, { air: airCode = AIR, join: joinCode = JOIN, uniforms: extra = {}, far = 3000 } = {}) => {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: import.meta.env.DEV });
  renderer.setPixelRatio(1); renderer.toneMapping = THREE.NoToneMapping; renderer.autoClear = false; renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(54, 16 / 9, 0.12, far);

  const moon = new THREE.DirectionalLight(0x9dbcf2, 0.8), hemi = new THREE.HemisphereLight(0x5a7fc0, 0x0d1626, 0.2);
  scene.add(moon, moon.target, hemi); moon.castShadow = true; moon.shadow.radius = 2.5;

  const mat = (fragmentShader, uniforms, more = {}) => new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...more });
  const inv = { value: new THREE.Matrix4() }, eye = { value: cam.position }, depth = { value: null }, col = { value: null };
  const air = mat(airCode, { ...U, ...extra, tDepth: depth, uInv: inv, uCam: eye, uSeed: { value: 0 }, uCloud: { value: new THREE.Vector4(15, 12, 0.016, 0.032) }, uHaze: { value: v3(0.0042, 26, 6) }, uClear: { value: new THREE.Vector4(0, 10, 0, 26) }, uVeil: { value: 1 }, uVeilZ: { value: 26 }, uGlowCol: { value: Array.from({ length: 4 }, () => v3(1, 0.4, 0.11)) }, uSteps: { value: 28 } });
  const join = mat(joinCode, { ...extra, tN: U.tN, uTime: U.uTime, tCol: col, tDepth: depth, tAir: { value: null }, uLow: { value: new THREE.Vector2() }, uInv: inv, uCam: eye, uMoon: U.uMoon, uStars: { value: 1 }, uDawn: U.uDawn, uFirst: U.uFirst, uNear: { value: cam.near }, uFar: { value: cam.far } });
  const down = mat(DOWN, { tCol: { value: null }, uPx: { value: new THREE.Vector2() }, uCut: { value: 0 } });
  const up = mat(UP, { tCol: { value: null }, uPx: { value: new THREE.Vector2() }, uGain: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
  const grade = mat(GRADE, { tN: U.tN, tCol: { value: null }, uPx: { value: new THREE.Vector2() }, tGlow: { value: null }, uExp: { value: 1.25 }, uAspect: { value: 1 }, uTime: U.uTime, uFade: { value: 1 }, uFrost: { value: 0 }, uIce: { value: 0 }, uIceGlow: { value: 0 }, uCrack: { value: Array.from({ length: 4 }, () => v3(0, 0, 0)) }, uBreak: { value: 0 } });
  const quad = new FullScreenQuad(), pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };

  let main, hdr, low, chain = [], level = 3, W = 0, H = 0, held = null;
  const samples = () => held ? Math.max(2, Math.min(held, LEVELS[level].msaa)) : held ?? LEVELS[level].msaa;
  const half = { type: THREE.HalfFloatType, depthBuffer: false };
  const build = () => {
    const q = LEVELS[level], box = canvas.getBoundingClientRect(), cw = Math.max(2, box.width || innerWidth), ch = Math.max(2, box.height || innerHeight);
    const k = Math.min(devicePixelRatio || 1, Math.sqrt(q.mp * 1e6 / (cw * ch)));
    W = Math.max(2, Math.round(cw * k)); H = Math.max(2, Math.round(ch * k));
    renderer.setSize(W, H, false); for (const t of [main, hdr, low, ...chain]) { t?.depthTexture?.dispose(); t?.dispose(); }
    main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: samples(), depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    hdr = new THREE.WebGLRenderTarget(W, H, half); low = new THREE.WebGLRenderTarget(W >> 1, H >> 1, half); chain = [];
    for (let i = 1; i < 6; i++) chain.push(new THREE.WebGLRenderTarget(Math.max(1, W >> i), Math.max(1, H >> i), half));
    depth.value = main.depthTexture; col.value = main.texture; join.uniforms.tAir.value = low.texture; join.uniforms.uLow.value.set(low.width, low.height);
    grade.uniforms.tCol.value = hdr.texture; grade.uniforms.tGlow.value = chain[0].texture; grade.uniforms.uAspect.value = W / H; grade.uniforms.uPx.value.set(1 / W, 1 / H);
    air.uniforms.uSteps.value = q.steps;
    if (moon.shadow.mapSize.x !== q.shadow) { moon.shadow.mapSize.set(q.shadow, q.shadow); moon.shadow.map?.dispose(); moon.shadow.map = null; }
    cam.aspect = W / H;
  };
  let two = null; const second = k => { const w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k)); if (two?.hdr.width === w && two.hdr.height === h) return two; if (two) { two.main.depthTexture.dispose(); two.main.dispose(); two.low.dispose(); two.hdr.dispose(); } return two = { main: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Math.min(2, samples()), depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }), low: new THREE.WebGLRenderTarget(w >> 1, h >> 1, half), hdr: new THREE.WebGLRenderTarget(w, h, half) }; };
  const view = {
    // The same scene through another camera, as a texture: the valley as it looks from far above. k: how sharp.
    peep(other, k = 0.6) {
      const t = second(k), j = join.uniforms, was = [j.tAir.value, j.uLow.value.clone(), j.uNear.value, j.uFar.value]; other.updateProjectionMatrix(); other.updateMatrixWorld(); inv.value.copy(other.projectionMatrix).multiply(other.matrixWorldInverse).invert(); eye.value = other.position; depth.value = t.main.depthTexture; col.value = t.main.texture; j.tAir.value = t.low.texture; j.uLow.value.set(t.low.width, t.low.height); j.uNear.value = other.near; j.uFar.value = other.far;
      renderer.setRenderTarget(t.main); renderer.setClearColor(view.back, 1); renderer.clear(); renderer.render(scene, other); pass(air, t.low); pass(join, t.hdr);
      eye.value = cam.position; depth.value = main.depthTexture; col.value = main.texture; [j.tAir.value, , j.uNear.value, j.uFar.value] = was; j.uLow.value.copy(was[1]); return t.hdr.texture;
    },
    renderer, scene, cam, moon, hemi, cut: 0.8, back: new THREE.Color(0), air: air.uniforms, sky: join.uniforms, grade: grade.uniforms,
    get level() { return level; }, set level(n) { level = Math.max(0, Math.min(LEVELS.length - 1, n)); build(); }, get size() { return [W, H]; }, get fur() { return LEVELS[level].fur; },
    // Shadows cover a square around a point; it moves in whole texels so edges don't crawl
    shade(at, r, high = 500, slack = 0) { // slack: how far behind a surface, in metres, before it counts as shaded
      const s = moon.shadow, c = s.camera; if (c.right !== r || c.far !== high * 2.4) { Object.assign(c, { left: -r, right: r, top: r, bottom: -r, near: 1, far: high * 2.4 }); c.updateProjectionMatrix(); }
      const px = 2 * r / s.mapSize.x, d = U.uMoon.value, side = v3(d.z, 0, -d.x).normalize(), top = v3().crossVectors(d, side), a = Math.round(at.dot(side) / px) * px, b = Math.round(at.dot(top) / px) * px, e = at.dot(d);
      moon.target.position.set(0, 0, 0).addScaledVector(side, a).addScaledVector(top, b).addScaledVector(d, e); moon.position.copy(moon.target.position).addScaledVector(d, high);
      s.normalBias = r * 0.0016 + 0.01; s.bias = slack ? -slack / (high * 2.4) : -0.0004 - r * 4e-6;
    },
    draw() {
      renderer.info.reset(); cam.updateProjectionMatrix(); cam.updateMatrixWorld(); inv.value.copy(cam.projectionMatrix).multiply(cam.matrixWorldInverse).invert();
      renderer.setRenderTarget(main); renderer.setClearColor(view.back, 1); renderer.clear(); renderer.render(scene, cam);
      air.uniforms.uSeed.value = (air.uniforms.uSeed.value + 1) % 64; pass(air, low); pass(join, hdr);
      let from = hdr;
      chain.forEach((t, i) => { down.uniforms.tCol.value = from.texture; down.uniforms.uPx.value.set(1 / from.width, 1 / from.height); down.uniforms.uCut.value = i ? 0 : view.cut; pass(down, t); from = t; });
      for (let i = chain.length - 1; i > 0; i--) { up.uniforms.tCol.value = chain[i].texture; up.uniforms.uPx.value.set(1 / chain[i].width, 1 / chain[i].height); up.uniforms.uGain.value = 0.85; pass(up, chain[i - 1]); }
      pass(grade, null);
    },
    // Prepare the shaders of the picture itself. linked: whether they are ready
    link() { for (const [m, to] of [[air, low], [join, hdr], [down, hdr], [up, hdr], [grade, null]]) { quad.material = m; renderer.setRenderTarget(to); renderer.compile(quad._mesh, cam); } },
    linked: () => [air, join, down, up, grade].every(m => renderer.properties.get(m).currentProgram.isReady()),
    get samples() { return [samples(), Math.min(2, samples())]; }, // of the picture, and of peep()
    // From here on a plainer picture has fewer pixels, and never fewer than two samples if it had any. For a number of samples it hasn't seen yet, the graphics driver of a Mac or an iPhone builds every shader again, and the picture stands still for a second or more. Two it has seen: peep() uses them.
    settle() { held = LEVELS[level].msaa; },
    // Wait for the graphics card and say how long a frame really takes
    // How many ms one picture takes, the best of n. first: what has to be drawn before it, every time
    cost(n = 6, first) { const gl = renderer.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); let best = 1e9; for (let i = 0; i <= n; i++) { const t = performance.now(); first?.(); this.draw(); wait(); if (i) best = Math.min(best, performance.now() - t); } return best; },
  };
  build(); addEventListener('resize', build);
  return view;
};
