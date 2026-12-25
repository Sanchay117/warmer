// The valley: what you see and what you stand on
import * as THREE from 'three';
import { ground, tuck, smooth } from './shape.js';
import { snowRock } from './glsl.js';

export const load = async name => {
  const r = await fetch(`/m/${name}.bin`); if (!r.ok) throw new Error(`${name} did not load`);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n)));
  const T = { Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Float32Array };
  head.arrays = Object.fromEntries(Object.entries(head.list).map(([k, v]) => [k, new T[v.type](b, 4 + n + v.at, v.n)])); load.got = (load.got ?? 0) + 1; load.tell?.(load.got); return head;
};
export const loadMesh = async name => {
  const f = await load(name), g = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(f.arrays)) k === 'index' ? g.setIndex(new THREE.BufferAttribute(a, 1)) : g.setAttribute(k, new THREE.BufferAttribute(a, f.list[k].size, f.list[k].norm));
  g.userData = { lo: f.lo, scale: f.scale }; return g;
};
// Put a packed mesh back at its true size and place
export const unpack = m => { const { lo, scale } = m.geometry.userData; m.scale.setScalar(scale); m.position.set(...lo); return m; };

// Cut a big mesh into blocks that share its points, so the ones nobody can see are never drawn
const blocks = (mesh, size) => {
  const g = mesh.geometry, p = g.attributes.position, ix = g.index.array, k = mesh.scale.x, at = mesh.position, cells = new Map(), v = new THREE.Vector3();
  for (let t = 0; t < ix.length; t += 3) { const a = ix[t], key = [p.getX(a) * k + at.x, p.getZ(a) * k + at.z].map(q => Math.floor(q / size)).join(); let c = cells.get(key); if (!c) cells.set(key, c = []); c.push(a, ix[t + 1], ix[t + 2]); }
  const out = [...cells.values()].map(list => {
    const q = new THREE.BufferGeometry(), box = new THREE.Box3(); for (const n in g.attributes) q.setAttribute(n, g.attributes[n]); q.setIndex(new THREE.BufferAttribute(new Uint32Array(list), 1));
    for (const i of list) box.expandByPoint(v.fromBufferAttribute(p, i)); q.boundingBox = box; q.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(q, mesh.material); m.castShadow = mesh.castShadow; m.receiveShadow = true; m.position.copy(at); m.scale.copy(mesh.scale); m.matrixAutoUpdate = false; m.updateMatrix(); mesh.parent.add(m); return m;
  });
  mesh.removeFromParent(); return out;
};

export const makeLand = async scene => {
  const [grid, handGeo, giantGeo] = await Promise.all([load('land'), loadMesh('hand'), loadMesh('giant')]);
  const { x0, z0, s, nx, nz } = grid, h = grid.arrays.h;
  const cell = (i, k) => h[Math.min(nx - 1, Math.max(0, i)) + nx * Math.min(nz - 1, Math.max(0, k))] / 200;
  // Height of the ground, and which way it faces
  const H = (x, z) => { const a = (x - x0) / s, b = (z - z0) / s, i = Math.floor(a), k = Math.floor(b), u = a - i, v = b - k; return (cell(i, k) * (1 - u) + cell(i + 1, k) * u) * (1 - v) + (cell(i, k + 1) * (1 - u) + cell(i + 1, k + 1) * u) * v; };
  const N = (x, z, e = 0.35, out = new THREE.Vector3()) => out.set(H(x - e, z) - H(x + e, z), 2 * e, H(x, z - e) - H(x, z + e)).normalize();

  const mat = snowRock({ detail: 1, level: 0.5, green: 1 }), add = (g, m, cast = true) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.matrixAutoUpdate = false; scene.add(o); return o; };
  const C = 64, drawn = new Float32Array(nx * nz), seen = (i, k) => drawn[Math.min(nx - 1, Math.max(0, i)) + nx * Math.min(nz - 1, Math.max(0, k))];
  for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) { const y = cell(i, k); drawn[i + nx * k] = y - tuck(x0 + i * s, z0 + k * s, y); }
  for (let kz = 0; kz < nz - 1; kz += C) for (let kx = 0; kx < nx - 1; kx += C) {
    const w = Math.min(C, nx - 1 - kx), d = Math.min(C, nz - 1 - kz), pos = new Float32Array((w + 1) * (d + 1) * 3), nor = new Int8Array((w + 1) * (d + 1) * 4), idx = [];
    for (let k = 0, o = 0; k <= d; k++) for (let i = 0; i <= w; i++, o++) {
      const a = kx + i, b = kz + k, x = x0 + a * s, z = z0 + b * s, edge = Math.min(a, nx - 1 - a, b, nz - 1 - b) * s;
      pos[o * 3] = x; pos[o * 3 + 1] = seen(a, b) - 1.5 * (1 - smooth(0, 4, edge)); pos[o * 3 + 2] = z;
      const nx_ = seen(a - 1, b) - seen(a + 1, b), nz_ = seen(a, b - 1) - seen(a, b + 1), l = 127 / Math.hypot(nx_, 2 * s, nz_); nor[o * 4] = nx_ * l; nor[o * 4 + 1] = 2 * s * l; nor[o * 4 + 2] = nz_ * l;
      if (i < w && k < d) idx.push(o, o + w + 1, o + 1, o + 1, o + w + 1, o + w + 2);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(idx); add(g, mat);
  }

  // Everything further off, coarser with distance. Cut out where the finer ground covers it.
  {
    const gx = 200, gz = 220, pos = [], idx = [], X = [], Z = [];
    for (let i = 0; i <= gx; i++) { const u = i / gx * 2 - 1; X.push(-30 + 1100 * Math.sign(u) * Math.abs(u) ** 1.7); }
    for (let k = 0; k <= gz; k++) { const u = k / gz * 2 - 1; Z.push(u < 0 ? -70 - 600 * Math.abs(u) ** 1.5 : -70 + 1500 * u ** 1.7); }
    for (let k = 0; k <= gz; k++) for (let i = 0; i <= gx; i++) {
      pos.push(X[i], ground(X[i], Z[k]) - 0.35, Z[k]); if (i === gx || k === gz) continue;
      const inside = X[i] > -56 && X[i + 1] < 56 && Z[k] > -196 && Z[k + 1] < 54; if (!inside) { const o = i + (gx + 1) * k; idx.push(o, o + gx + 1, o + 1, o + 1, o + gx + 1, o + gx + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); blocks(add(g, snowRock({ detail: 1, level: 0.6, green: 1 }), false), 700);
  }
  const hand = unpack(add(handGeo, snowRock({ detail: 1, level: 0.3 }))), giant = unpack(add(giantGeo, snowRock({ detail: 1, level: 0.06, giant: 1 })));
  return { H, N, hand: blocks(hand, 34), giant: blocks(giant, 90) };
};
