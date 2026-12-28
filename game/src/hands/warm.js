// The first time a thing is drawn, the graphics driver stops for about a twentieth of a second to finish its shader, and there are a hundred of them. A computer that has seen the game has kept them all. A new visitor's has none, and would wait ten seconds for the title.
// So the title gets its own few first. Everything else stays out of the picture until it has been drawn once where nobody sees it, one thing at a time, behind the title and whenever he stands still.
import * as THREE from 'three';
import { LATE } from './summer.js';

const SEEN = 0, WAITS = 29, NOW = 30; // layers: in the picture, not ready for it yet, being drawn aside
const things = root => { const l = []; root.traverse(o => { if (o.material) l.push(o); }); return l; }, all = o => [o.material].flat(), pause = ms => new Promise(r => setTimeout(r, ms));
const shown = o => { for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
// How large it looks from there, roughly, from a few of its corners, and of its copies if it has any
const size = (o, from) => {
  const p = o.geometry.attributes.position, n = Math.min(24, p?.count ?? 0), v = new THREE.Vector3(), c = new THREE.Vector3(), M = new THREE.Matrix4(), I = new THREE.Matrix4(), corner = i => v.fromBufferAttribute(p, Math.floor(i * p.count / n)); let r = 0, d = 1e9; if (!n) return 0;
  for (let i = 0; i < n; i++) c.add(corner(i)); c.divideScalar(n); for (let i = 0; i < n; i++) r = Math.max(r, corner(i).distanceTo(c));
  const k = o.isInstancedMesh ? Math.min(24, o.count) : 1; for (let j = 0; j < k; j++) { M.copy(o.matrixWorld); if (o.isInstancedMesh) { o.getMatrixAt(Math.floor(j * o.count / k), I); M.multiply(I); } d = Math.min(d, v.copy(c).applyMatrix4(M).distanceTo(from)); }
  return r * M.getMaxScaleOnAxis() / Math.max(2, d);
};

export const makeWarm = (view, scene) => {
  const R = view.renderer, eye = new THREE.PerspectiveCamera(), done = new Set(), models = []; let queue = [], second = null; eye.layers.set(NOW);
  const shader = m => R.properties.get(m).currentProgram, ready = o => all(o).every(m => shader(m)?.isReady() ?? true);
  const tiny = samples => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, samples, depthTexture: new THREE.DepthTexture(8, 8, THREE.UnsignedIntType) }); let to = tiny(0);
  // What the driver finishes a shader for: the shader, the shape of its data, how it blends, and its shadow. Two things of one kind need it only once.
  const kind = o => { const g = o.geometry; return [o.type, !!o.instanceColor, ...all(o).map(m => [shader(m)?.id, m.blending, m.blendSrc, m.blendDst, m.transparent, m.colorWrite, m.side]), ...Object.entries(g.attributes).map(([k, a]) => k + a.itemSize + (a.array ?? a.data.array).constructor.name + a.normalized + !!a.isInstancedBufferAttribute).sort(), (o.castShadow || o.userData.casts) && (o.customDepthMaterial?.id ?? 'shadow')].join(); }; // casts: it has a shadow only later
  const link = q => { R.setRenderTarget(to); R.compile(q.o, eye, scene); q.kind = kind(q.o); };
  const aside = (o, where) => {
    const up = [], range = o.geometry.drawRange, { frustumCulled, count, castShadow } = o, was = range.count, layer = o.layers.mask; for (let p = o; p; p = p.parent) if (!p.visible) { up.push(p); p.visible = true; }
    o.frustumCulled = false; o.castShadow ||= !!o.userData.casts; if (count === 0) o.count = 1; if (was === 0) range.count = 3; o.layers.set(NOW); R.setRenderTarget(where); R.render(scene, eye);
    o.layers.mask = layer; o.frustumCulled = frustumCulled; o.castShadow = castShadow; if (count === 0) o.count = 0; range.count = was; for (const p of up) p.visible = false;
  };
  const known = q => { if (!done.has(q.kind)) { done.add(q.kind); models.push(q); } q.o.layers.set(SEEN); };
  const warm = {
    get left() { return queue.length; }, get need() { return warm.second ? 0 : queue.reduce((n, q) => n + (q.soon !== false), 0); }, most: 0, get share() { return 1 - warm.need / Math.max(1, warm.most); }, // need: how many of those are missing that the first look over the valley shows. share: how far it has come with them, up to 1
    kinds: models, kindOf: kind, jobs: [], second: false, // kinds: one thing of each, in the order they were drawn. jobs: what else has to happen once. second: it has come to the part that only the scenes with two valleys need
    // first: what the title shows. Resolves when it can be drawn. tell: is told how far it is, 0 to 1
    async begin(first, tell = () => {}) {
      scene.traverse(o => { if (o.isLight) o.layers.enable(NOW); }); const mine = new Set(first.flatMap(things)); for (const o of things(scene)) if (!mine.has(o)) o.layers.set(WAITS);
      const list = [...mine].map(o => ({ o })); view.link(); list.forEach(link); for (let n = 0; !view.linked() || n < list.length;) { await pause(4); n = list.filter(q => ready(q.o)).length; tell(n / list.length); }
      // Whatever the title draws is done with that. The rest of him, his face for one, goes to the front of the queue.
      const drawn = new Set(); for (const o of mine) { const was = o.onBeforeRender; o.onBeforeRender = () => drawn.add(o); o.userData.was = was; } view.draw(); for (const o of mine) { o.onBeforeRender = o.userData.was; delete o.userData.was; }
      for (const q of list) if (drawn.has(q.o)) known(q); for (const q of list) if (!drawn.has(q.o)) { if (done.has(q.kind)) known(q); else { q.o.layers.set(WAITS); queue.push(q); } }
    },
    // from: where he stands. samples: of the picture, and of the one with two valleys in it
    rest(from, samples, small) {
      to = tiny(samples); if (small !== samples) second = tiny(small); const seen = new Set(queue.map(q => q.o)), late = o => o.userData.late || all(o).some(m => LATE.includes(m.userData.only));
      queue.push(...things(scene).filter(o => o.layers.mask === 1 << WAITS && !seen.has(o)).map(o => ({ o, soon: shown(o) && !late(o), at: (shown(o) ? 0 : 10) + (late(o) ? 20 : 0) - Math.min(9, size(o, from)) })).sort((a, b) => a.at - b.at)); warm.unlinked = queue.filter(q => !q.kind); warm.most = warm.need;
    },
    // One thing. True if it has drawn something. ms: how long it may prepare others, and never more than two of them in one picture: handed all of them at once, the browser's graphics process stops for half a second.
    next(ms = 4) {
      const t = performance.now(), most = ms > 4 ? 1e9 : 2; for (let n = 0; n < most && warm.unlinked.length && performance.now() - t < ms; n++) link(warm.unlinked.shift());
      for (let k = 0, asked = 0; k < queue.length && asked < 4; k++) {
        const q = queue[k]; if (!q.kind) break; if (q.job) { q.job(); queue.splice(k, 1); return true; }
        if (!q.again && done.has(q.kind)) { known(q); queue.splice(k--, 1); continue; } if (!ready(q.o)) { asked++; continue; }
        aside(q.o, q.again ? second : to); if (!q.again) known(q); queue.splice(k, 1); if (!q.again) { const same = queue.filter(p => p.kind === q.kind); same.forEach(known); if (same.length) queue = queue.filter(p => p.kind !== q.kind); } return true;
      }
      if (!queue.length && !warm.second) { warm.second = true; queue = [...warm.jobs.map(job => ({ job, kind: 'job' })), ...(second ? models.map(q => ({ ...q, again: true })) : [])]; }
      return false;
    },
    async all() { while (queue.length || !warm.second) if (!warm.next(1000)) await pause(4); },
  };
  return warm;
};
