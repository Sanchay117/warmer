// Draws a frame: the scene, then air much coarser, then glow and colour, and at last all of it as large as the screen. Picks a resolution the machine can hold.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { U, VERT, AIR, JOIN, DOWN, UP, GRADE } from './glsl.js';
import { FINE } from './fine.js';

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const LEVELS = [ // pixels in millions, samples, steps through the air and its pixels in millions, shadow size, draw every nth layer of fur, how many times as many pixels the last step makes of it at most, how much work all that is next to level 3
  { mp: 0.35, msaa: 0, steps: 14, air: 0.09, shadow: 1024, fur: 2, more: 2, work: 0.5 },
  { mp: 0.6, msaa: 0, steps: 18, air: 0.15, shadow: 1024, fur: 2, more: 2.6, work: 0.6 },
  { mp: 1.0, msaa: 2, steps: 22, air: 0.25, shadow: 2048, fur: 1, more: 3.4, work: 0.76 },
  { mp: 1.6, msaa: 4, steps: 28, air: 0.3, shadow: 2048, fur: 1, more: 5, work: 1 },
  { mp: 2.4, msaa: 4, steps: 28, air: 0.3, shadow: 2048, fur: 1, more: 6.2, work: 1.2 },
  { mp: 3.6, msaa: 4, steps: 28, air: 0.3, shadow: 2048, fur: 1, more: 4.2, work: 1.5 },
];

const GRAIN = 0.014;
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
  const grade = mat(GRADE, { tN: U.tN, tCol: { value: null }, uPx: { value: new THREE.Vector2() }, tGlow: { value: null }, uExp: { value: 1.25 }, uAspect: { value: 1 }, uTime: U.uTime, uFade: { value: 1 }, uFrost: { value: 0 }, uIce: { value: 0 }, uIceGlow: { value: 0 }, uCrack: { value: Array.from({ length: 4 }, () => v3(0, 0, 0)) }, uBreak: { value: 0 }, uGrain: { value: GRAIN } });
  const fine = mat(FINE, { tCol: { value: null }, uIn: { value: new THREE.Vector2() }, uSharp: { value: 0.5 }, uGrain: { value: GRAIN }, uTime: U.uTime });
  const quad = new FullScreenQuad(), pass = (m, to) => { quad.material = m; renderer.setRenderTarget(to); quad.render(renderer); };

  let main, hdr, low, done, chain = [], level = 3, W = 0, H = 0, wide = 0, tall = 0, held = null, kept = 0; // done: the finished picture, if there is still a step to come that makes it larger. held, kept: the samples and the level it settled on
  const samples = () => held ? Math.max(2, Math.min(held, LEVELS[level].msaa)) : held ?? LEVELS[level].msaa;
  const half = { type: THREE.HalfFloatType, depthBuffer: false }, thin = (w, h, mp) => { const k = Math.min(0.5, Math.sqrt(mp * 1e6 / (w * h))); return new THREE.WebGLRenderTarget(Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k)), half); }; // for the air: at most half as wide
  const build = () => {
    const q = LEVELS[level], box = canvas.getBoundingClientRect(), cw = Math.max(2, box.width || innerWidth), ch = Math.max(2, box.height || innerHeight);
    const most = devicePixelRatio || 1, per = mp => Math.min(most, Math.sqrt(mp * 1e6 / (cw * ch))), k = per(q.mp), as = LEVELS[Math.max(level, kept)], all = per(as.mp * as.more), large = all > most * 0.9 ? most : all, enlarge = large > k * 1.04; // the canvas stays as large as on the level it settled on, however plain the picture gets. If it is nearly as large as the screen it is exactly that, or the browser would blur it by stretching the last bit
    W = Math.max(2, Math.round(cw * k)); H = Math.max(2, Math.round(ch * k)); wide = enlarge ? Math.round(cw * large) : W; tall = enlarge ? Math.round(ch * large) : H;
    if (canvas.width !== wide || canvas.height !== tall) renderer.setSize(wide, tall, false); for (const t of [main, hdr, low, done, ...chain]) { t?.depthTexture?.dispose(); t?.dispose(); }
    U.uSoft.value = samples() ? 1 : 0; main = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: samples(), depthTexture: new THREE.DepthTexture(W, H, THREE.UnsignedIntType) });
    hdr = new THREE.WebGLRenderTarget(W, H, half); low = thin(W, H, q.air); chain = []; done = enlarge ? new THREE.WebGLRenderTarget(W, H, half) : null; fine.uniforms.tCol.value = done?.texture; fine.uniforms.uIn.value.set(W, H); grade.uniforms.uGrain.value = enlarge ? 0 : GRAIN;
    for (let i = 1; i < 6; i++) chain.push(new THREE.WebGLRenderTarget(Math.max(1, W >> i), Math.max(1, H >> i), half));
    depth.value = main.depthTexture; col.value = main.texture; join.uniforms.tAir.value = low.texture; join.uniforms.uLow.value.set(low.width, low.height);
    grade.uniforms.tCol.value = hdr.texture; grade.uniforms.tGlow.value = chain[0].texture; grade.uniforms.uAspect.value = W / H; grade.uniforms.uPx.value.set(1 / W, 1 / H);
    air.uniforms.uSteps.value = q.steps;
    if (moon.shadow.mapSize.x !== q.shadow) { moon.shadow.mapSize.set(q.shadow, q.shadow); moon.shadow.map?.dispose(); moon.shadow.map = null; }
    cam.aspect = W / H;
  };
  let two = null; const second = k => { const w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k)); if (two?.hdr.width === w && two.hdr.height === h) return two; if (two) { two.main.depthTexture.dispose(); two.main.dispose(); two.low.dispose(); two.hdr.dispose(); } return two = { main: new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: Math.min(2, samples()), depthTexture: new THREE.DepthTexture(w, h, THREE.UnsignedIntType) }), low: thin(w, h, LEVELS[level].air * 0.5), hdr: new THREE.WebGLRenderTarget(w, h, half) }; };
  const steps = () => [[air, low], [join, hdr], [down, hdr], [up, hdr], [grade, hdr], [grade, null], [fine, null]]; // of the picture after the scene, and what they draw into
  const view = {
    // The same scene through another camera, as a texture: the valley as it looks from far above. k: how sharp. same: with the shadows of the last picture. hole: only this part of it will be seen, so nothing else is drawn: left, bottom, width, height, 0 to 1
    peep(other, k = 0.6, same = false, hole = null) {
      const only = (t, on) => { t.scissorTest = on; if (on) t.scissor.set(Math.floor(hole[0] * t.width), Math.floor(hole[1] * t.height), Math.ceil(hole[2] * t.width), Math.ceil(hole[3] * t.height)); return t; };
      const t = second(k), j = join.uniforms, was = [j.tAir.value, j.uLow.value.clone(), j.uNear.value, j.uFar.value]; other.updateProjectionMatrix(); other.updateMatrixWorld(); inv.value.copy(other.projectionMatrix).multiply(other.matrixWorldInverse).invert(); eye.value = other.position; depth.value = t.main.depthTexture; col.value = t.main.texture; j.tAir.value = t.low.texture; j.uLow.value.set(t.low.width, t.low.height); j.uNear.value = other.near; j.uFar.value = other.far;
      renderer.setRenderTarget(only(t.main, false)); renderer.setClearColor(view.back, 1); renderer.clear(); renderer.setRenderTarget(only(t.main, !!hole)); if (same && moon.shadow.map) renderer.shadowMap.autoUpdate = false; renderer.render(scene, other); renderer.shadowMap.autoUpdate = true; pass(air, only(t.low, !!hole)); pass(join, only(t.hdr, !!hole));
      eye.value = cam.position; depth.value = main.depthTexture; col.value = main.texture; [j.tAir.value, , j.uNear.value, j.uFar.value] = was; j.uLow.value.copy(was[1]); return t.hdr.texture;
    },
    renderer, scene, cam, moon, hemi, cut: 0.8, back: new THREE.Color(0), air: air.uniforms, sky: join.uniforms, grade: grade.uniforms, fine: fine.uniforms,
    get level() { return level; }, set level(n) { level = Math.max(0, Math.min(LEVELS.length - 1, n)); build(); }, get size() { return [W, H]; }, get full() { return [wide, tall]; }, get fur() { return LEVELS[level].fur; },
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
      pass(grade, done); if (done) pass(fine, null);
    },
    // Prepare the shaders of the picture itself. linked: whether they are ready
    link() { for (const [m, to] of steps()) { quad.material = m; renderer.setRenderTarget(to); renderer.compile(quad._mesh, cam); } },
    linked: () => steps().every(([m]) => [...renderer.properties.get(m).programs.values()].every(p => p.isReady())),
    // Both ways of the last step once, with and without making it larger, so that no change of level has to wait for a shader
    both() { const g = grade.uniforms, was = fine.uniforms.tCol.value; g.tCol.value = main.texture; pass(grade, low); g.tCol.value = hdr.texture; pass(grade, null); fine.uniforms.tCol.value = hdr.texture; pass(fine, null); fine.uniforms.tCol.value = was; },
    get samples() { return [samples(), Math.min(2, samples())]; }, // of the picture, and of peep()
    // From here on a plainer picture has fewer pixels, and never fewer than two samples if it had any. For a number of samples it hasn't seen yet, the graphics driver of a Mac or an iPhone builds every shader again, and the picture stands still for a second or more. Two it has seen: peep() uses them.
    settle() { held = LEVELS[level].msaa; kept = level; },
    // How many ms one picture takes, and the graphics card is waited for. A card that had little to do runs slowly, and speeds up only after a dozen pictures. So this goes on until n in a row were no faster than the best one, or until one took no more than `most`, or none can any more. first: what has to be drawn before it, every time
    cost(n = 6, first, most = 0) {
      const gl = renderer.getContext(), px = new Uint8Array(4), wait = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px), began = performance.now(); let best = 1e9; renderer.setRenderTarget(null); wait();
      for (let dry = 0, i = 0; dry < n && best > most && performance.now() - began < 450 && !(most && i > 5 && best > most * 1.2); dry++, i++) { const t = performance.now(); first?.(); this.draw(); wait(); const ms = performance.now() - t; if (ms < best * 0.97) dry = 0; best = Math.min(best, ms); } return best;
    },
  };
  build(); addEventListener('resize', build);
  return view;
};
