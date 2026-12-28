// Finished models (guns, vehicles, props, organs): loaded once, drawn at three levels of detail, with the places marked on them.
import * as THREE from 'three';
import { std } from '../render/shared.js';
const BASE = import.meta.env.BASE_URL, cache = new Map();
export async function loadThing(id, opt = {}) {
  const key = id; if (cache.has(key)) return cache.get(key); const p = (async () => {
    const [m, b] = await Promise.all([fetch(`${BASE}things/${id}.json`).then((r) => { if (!r.ok) throw new Error('no ' + id); return r.json(); }), fetch(`${BASE}things/${id}.bin`).then((r) => r.arrayBuffer())]); const L = new THREE.TextureLoader(), tex = async (s, c) => { const t = await L.loadAsync(`${BASE}things/${id}_${s}.webp`); t.flipY = false; t.anisotropy = 8; t.colorSpace = c ? THREE.SRGBColorSpace : THREE.NoColorSpace; return t; }; const [map, normalMap, roughnessMap] = await Promise.all([tex('c', 1), tex('n'), tex('r')]);
    const lo = m.lo, hi = m.hi, lods = m.lods.map((l) => { const n = l.n, P = new Uint16Array(b, l.at, n * 3), o1 = l.at + n * 6 + (n % 2) * 2, N = new Int8Array(b, o1, n * 4), o2 = o1 + n * 4, V = new Uint16Array(b, o2, n * 2), o3 = o2 + n * 4, I = new Uint16Array(b, o3, l.i), g = new THREE.BufferGeometry(), F = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) F[i] = lo[i % 3] + (hi[i % 3] - lo[i % 3]) * P[i] / 65535; g.setAttribute('position', new THREE.BufferAttribute(F, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(V, 2, true)); g.setIndex(new THREE.BufferAttribute(I, 1)); let at = 0; if (l.g.length > 1) l.g.forEach((c, k) => { if (c) g.addGroup(at, c, k); at += c; }); g.computeBoundingSphere(); g.computeBoundingBox(); return g; });
    return { id, lods, marks: m.marks, parts: m.parts, wheels: m.wheels || [], boxes: m.boxes || {}, lo, hi, maps: { map, normalMap, roughnessMap, metalnessMap: roughnessMap }, make(o = {}) { return std({ ...this.maps, metalness: 0.75, roughness: 1, envMapIntensity: 1.1, ...opt, ...o }); } };
  })(); cache.set(key, p); p.catch(() => cache.delete(key)); return p;
}
/** One movable object that picks its level by how big it looks. */
export class Thing extends THREE.Mesh {
  constructor(T, material) { super(T.lods[0], material || (T.mat ||= T.make())); this.T = T; this.lod = 0; this.castShadow = this.receiveShadow = true; this.raycast = () => {}; }
  detail(l) { l = Math.min(l, this.T.lods.length - 1); if (l !== this.lod) { this.lod = l; this.geometry = this.T.lods[l]; } }
  mark(k, out) { const m = this.T.marks[k] || [0, 0, 0]; return out.set(m[0], m[1], m[2]).applyMatrix4(this.matrixWorld); }
}
