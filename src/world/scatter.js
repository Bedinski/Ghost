// Plants, rocks and trees by the thousand. Each frame only what is in the picture is sent, at a detail that follows its size on screen,
// so a bush seen through a 20x scope is as fine as one at your feet.
import * as THREE from 'three';
import { library, gltf, upright } from './kit.js';
import { texture } from './surfaces.js';
import { leafy, std } from '../render/shared.js';
import { Rng, clamp } from '../core/util.js';

const BASE = import.meta.env.BASE_URL;

class Kind { // one shape in up to three details
  constructor(levels, radius, o) { this.levels = levels; this.radius = radius; this.o = o; this.items = []; this.meshes = []; }
}

export class Scatter {
  constructor(world) { this.world = world; this.group = new THREE.Group(); this.kinds = []; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.last = new THREE.Vector4(1e9, 0, 0, 0); this.lastQ = new THREE.Quaternion(); }

  /** o: { min (smallest share of screen height still drawn), solid: 'mesh', matter, cast (shadow) } */
  async kindFrom(id, index, o = {}) {
    const lib = await library(id, o.opt), part = lib.parts[index], info = await (await fetch(`${BASE}models/${id}/info.json`)).json(), files = info.kinds[index].lods || [], levels = [part.geos];
    for (const f of files) { const g = await gltf.loadAsync(`${BASE}models/${id}/${f}`), geos = []; g.scene.updateMatrixWorld(true); g.scene.traverse((m) => { if (!m.isMesh) return; const geometry = upright(m.geometry); geometry.applyMatrix4(m.matrixWorld); const same = part.geos.find((q) => q.src === m.material.name) || part.geos[geos.length] || part.geos[0]; geos.push({ geometry, material: same.material, leaf: same.leaf }); }); if (geos.length) levels.push(geos); }
    let r = 0; for (const q of part.geos) r = Math.max(r, q.geometry.boundingSphere.center.length() + q.geometry.boundingSphere.radius); const k = new Kind(levels, r, o); k.part = part; this.kinds.push(k); return k;
  }
  kindOf(levels, radius, o = {}) { const k = new Kind(levels, radius, o); this.kinds.push(k); return k; }

  add(k, x, y, z, yaw = 0, s = 1, tilt = 0, dir = 0) {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.sin(dir) * tilt, yaw, Math.cos(dir) * tilt, 'YXZ')), new THREE.Vector3(s, s, s)); k.items.push({ m, x, y: y + k.radius * s * 0.35, z, r: k.radius * s });
    if (k.o.solid === 'mesh') this.world.addMesh(k.part.geos[0].geometry, m, k.o.matter || 'rock'); if (k.o.trunk) this.world.addTrunk(x, y, z, k.o.trunk * s, (k.o.trunkH || 6) * s, 'bark');
  }
  /** Fills an area. f(x, z, rng) -> null or { s, tilt, sink, yaw } */
  fill(list, n, area, f, seed = 1) {
    const r = new Rng(seed), kinds = [].concat(list); let put = 0; for (let i = 0; i < n; i++) { const x = r.range(area[0], area[2]), z = r.range(area[1], area[3]), q = f(x, z, r); if (!q) continue; const k = q.k !== undefined ? kinds[q.k] : r.pick(kinds); this.add(k, x, (q.y ?? this.world.land.height(x, z)) - (q.sink || 0), z, q.yaw ?? r.next() * 6.283, q.s ?? 1, q.tilt || 0, r.next() * 6.28); put++; } return put;
  }

  finish() {
    for (const k of this.kinds) {
      const n = k.items.length; if (!n) continue;
      k.data = new Float32Array(n * 16); k.items.forEach((it, i) => it.m.toArray(k.data, i * 16)); k.pos = new Float32Array(n * 4); k.items.forEach((it, i) => { k.pos[i * 4] = it.x; k.pos[i * 4 + 1] = it.y; k.pos[i * 4 + 2] = it.z; k.pos[i * 4 + 3] = it.r; });
      k.levels.forEach((geos, l) => { const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); attr.setUsage(THREE.DynamicDrawUsage); const ms = geos.map((g) => { const m = new THREE.InstancedMesh(g.geometry, g.material, 1); m.instanceMatrix = attr; m.count = 0; m.frustumCulled = false; m.castShadow = k.o.cast !== false && l < 2 || k.o.cast === 'all'; m.receiveShadow = true; if (g.material.userData.depth) m.customDepthMaterial = g.material.userData.depth; m.raycast = () => {}; this.group.add(m); return m; }); k.meshes.push({ attr, ms, n: 0 }); });
      k.items = null;
    }
    this.kinds = this.kinds.filter((k) => k.meshes.length); return this.group;
  }
  update(cam, near, force) {
    const p = cam.position, zoom = cam.projectionMatrix.elements[5], l = this.last, moved = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) > 0.7 || Math.abs(zoom / l.w - 1) > 0.02 || Math.abs(this.lastQ.dot(cam.quaternion)) < 1 - 2e-5 / (zoom * zoom); if (!moved && !force) return; l.set(p.x, p.y, p.z, zoom); this.lastQ.copy(cam.quaternion);
    const fr = this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth), pl = fr.planes;
    for (const k of this.kinds) {
      const P = k.pos, n = P.length / 4, D = k.data, M = k.meshes, L = M.length, min = k.o.min ?? 0.012, a = k.o.near ?? 0.42, b = k.o.mid ?? 0.12, keep = k.o.cast === false ? 0 : (k.o.keep ?? 26); for (const m of M) m.n = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 4, x = P[o], y = P[o + 1], z = P[o + 2], r = P[o + 3], dx = x - p.x, dy = y - p.y, dz = z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), q = r * zoom / Math.max(d, 0.1); if (q < min) continue;
        let seen = true; for (let s = 0; s < 5; s++) { const u = pl[s], n0 = u.normal; if (n0.x * x + n0.y * y + n0.z * z + u.constant < -r * 1.3) { seen = false; break; } }
        if (!seen && !(keep && (x - near.x) ** 2 + (z - near.z) ** 2 < keep * keep)) continue;
        const lv = seen ? (q > a ? 0 : q > b ? Math.min(1, L - 1) : Math.min(2, L - 1)) : Math.min(1, L - 1), m = M[lv]; m.attr.array.set(D.subarray(i * 16, i * 16 + 16), m.n * 16); m.n++;
      }
      for (const m of M) { for (const q of m.ms) { q.count = m.n; q.visible = m.n > 0; } if (m.n) { m.attr.clearUpdateRanges(); m.attr.addUpdateRange(0, m.n * 16); m.attr.needsUpdate = true; } }
    }
  }
}

// ---- trees grown here from a trunk and painted branches --------------------------------------------------------------------------
class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; }
  card(o, dir, up, w, l, bend = 0, seg = 3, uv = [0, 0, 1, 1], nUp = 0.6) { // a strip that starts at o, runs along dir and hangs by bend
    const d = dir.clone().normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), b = this.p.length / 3, p = new THREE.Vector3(), nn = new THREE.Vector3().crossVectors(s, d).normalize(); if (nn.y < 0) nn.negate(); nn.lerp(new THREE.Vector3(0, 1, 0), nUp).normalize();
    for (let k = 0; k <= seg; k++) { const t = k / seg; p.copy(o).addScaledVector(d, l * t); p.y -= bend * t * t * l; for (const e of [-0.5, 0.5]) { this.p.push(p.x + s.x * w * e, p.y + s.y * w * e, p.z + s.z * w * e); this.n.push(nn.x, nn.y, nn.z); this.u.push(uv[0] + (uv[2] - uv[0]) * (e + 0.5), uv[1] + (uv[3] - uv[1]) * t); } if (k < seg) { const q = b + k * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  }
  limb(pts, seg = 7, vs = 0.5) { // a tapering stem through [x,y,z,r] points
    const b = this.p.length / 3; let len = 0; pts.forEach(([x, y, z, r], k) => { if (k) len += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1], z - pts[k - 1][2]); const a = pts[Math.max(0, k - 1)], c = pts[Math.min(pts.length - 1, k + 1)], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize(), s = new THREE.Vector3(1, 0, 0.01).cross(d).normalize(), t = new THREE.Vector3().crossVectors(d, s); for (let i = 0; i <= seg; i++) { const q = i / seg * 6.2832, nx = s.x * Math.cos(q) + t.x * Math.sin(q), ny = s.y * Math.cos(q) + t.y * Math.sin(q), nz = s.z * Math.cos(q) + t.z * Math.sin(q); this.p.push(x + nx * r, y + ny * r, z + nz * r); this.n.push(nx, ny, nz); this.u.push(i / seg * 2, len * vs); } if (k) for (let i = 0; i < seg; i++) { const q = b + (k - 1) * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } });
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const card = (name, o) => leafy({ map: texture(`pictures/${name}.webp`, true, false) }, o);
const barkMat = (scan, color, sway, high) => leafy({ map: texture(`surfaces/${scan}_c.webp`, true), normalMap: texture(`surfaces/${scan}_n.webp`, false), alphaTest: 0, color, side: THREE.FrontSide }, { sway, high, flutter: 0, through: 0 });

/** Fir or spruce. Returns levels for Scatter.kindOf and its radius. */
export function fir(seed, { h = 15, snow = 0, name = 'card_fir' } = {}) {
  const leaf = card(name, { high: h, sway: 0.5, flutter: 0.4, through: 0.35, snow }), bark = barkMat('japanese_zelkova_bark', '#6b5a4a', 0.5, h), levels = [];
  for (const [dens, segs] of [[1, 3], [0.5, 2], [0.22, 1]]) { const r = new Rng(seed), L = new Mesher(), T = new Mesher(), base = h * r.range(0.05, 0.12), wide = h * r.range(0.17, 0.21); T.limb([[0, -0.4, 0, h * 0.016], [0, h * 0.3, 0, h * 0.012], [0, h * 0.7, 0, h * 0.006], [0, h, 0, 0.01]], segs > 1 ? 7 : 4);
    const rings = Math.round(h * 2.1 * Math.max(dens, 0.42)); for (let k = 0; k < rings; k++) { const t = k / rings, y = base + (h - base) * Math.pow(t, 0.92), len = wide * Math.pow(1 - t, 0.78) * r.range(0.8, 1.15) + 0.25, m = Math.max(3, Math.round((7 - t * 3) * (dens < 0.3 ? 0.7 : 1))), a0 = r.next() * 6.28; for (let i = 0; i < m; i++) { const a = a0 + i / m * 6.283 + r.range(-0.25, 0.25), d = new THREE.Vector3(Math.cos(a), 0.10 - 0.42 * (1 - t) + r.range(-0.1, 0.1), Math.sin(a)); L.card(new THREE.Vector3(0, y, 0), d, new THREE.Vector3(r.range(-0.25, 0.25), 1, r.range(-0.25, 0.25)), len * (dens < 0.3 ? 1.05 : 0.82), len, 0.18 * (1 - t), segs); } }
    for (let i = 0; i < 3; i++) L.card(new THREE.Vector3(0, h * 0.93, 0), new THREE.Vector3(0.05, 1, 0.05), new THREE.Vector3(Math.cos(i * 2.1), 0, Math.sin(i * 2.1)), h * 0.035, h * 0.09, 0, 1); levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }]); }
  return [levels, h * 1.02];
}
/** Tall rainforest tree: bare stem, buttresses, a layered crown, hanging vines. */
export function giant(seed, { h = 24, spread = 8, vines = true } = {}) {
  const leaf = card('card_leaves', { high: h, sway: 0.35, flutter: 0.9, through: 0.7 }), vine = leafy({ map: texture('pictures/card_vines.webp', true, false), alphaTest: 0.3 }, { high: h, sway: 0.3, flutter: 0.6, through: 0.5 }), bark = barkMat('japanese_zelkova_bark', '#8a8270', 0.3, h), levels = [];
  for (const [dens, big, segs] of [[1, 1, 2], [0.45, 1.45, 1], [0.16, 2.3, 1]]) { const r = new Rng(seed), L = new Mesher(), T = new Mesher(), W = new Mesher(), lean = r.range(-1.2, 1.2), top = h * r.range(0.6, 0.68), R = h * 0.02; T.limb([[0, -0.5, 0, R * 1.5], [0, h * 0.05, 0, R], [lean * 0.3, h * 0.35, 0.2, R * 0.8], [lean, top, 0, R * 0.6]], segs > 1 ? 10 : 6);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 6.28 + r.next(); T.limb([[Math.cos(a) * R * 4.6, -0.3, Math.sin(a) * R * 4.6, 0.05], [Math.cos(a) * R * 2.0, h * 0.02, Math.sin(a) * R * 2.0, 0.12], [Math.cos(a) * R * 0.5, h * 0.085, Math.sin(a) * R * 0.5, 0.12]], 5); }
    const tips = []; const nb = 7; for (let i = 0; i < nb; i++) { const a = i / nb * 6.28 + r.range(-0.3, 0.3), l = spread * r.range(0.65, 1.05), y1 = top + h * r.range(0.10, 0.28), x1 = lean + Math.cos(a) * l, z1 = Math.sin(a) * l; T.limb([[lean, top * r.range(0.9, 1), 0, R * 0.42], [lean + Math.cos(a) * l * 0.5, (top + y1) / 2 + 0.6, Math.sin(a) * l * 0.5, R * 0.25], [x1, y1, z1, 0.05]], 5); tips.push([x1, y1, z1], [lean + Math.cos(a) * l * 0.55, y1 + h * 0.03, Math.sin(a) * l * 0.55]); } tips.push([lean, h * 0.93, 0]);
    for (const [x, y, z] of tips) { const m = Math.max(5, Math.round(34 * dens)); for (let i = 0; i < m; i++) { const a = r.next() * 6.283, e = r.range(-0.35, 1), q = Math.sqrt(1 - Math.min(1, e * e)), rr = spread * 0.34 * r.range(0.45, 1), d = new THREE.Vector3(Math.cos(a) * q, e * 0.7, Math.sin(a) * q), s = r.range(1.5, 2.3) * big; L.card(new THREE.Vector3(x + d.x * rr * 0.55, y + d.y * rr * 0.6, z + d.z * rr * 0.55), new THREE.Vector3(d.x + r.range(-0.4, 0.4), d.y + r.range(-0.3, 0.5), d.z + r.range(-0.4, 0.4)), new THREE.Vector3(r.range(-1, 1), 1, r.range(-1, 1)), s, s * 1.1, 0.25, segs, [0, 0, 1, 1], 0.75); } if (r.chance(0.42)) { const l = r.range(3, 7); if (dens > 0.3 && vines) W.card(new THREE.Vector3(x, y, z), new THREE.Vector3(0, -1, 0), new THREE.Vector3(Math.cos(x), 0, Math.sin(x)), 2, l, 0, 1, [0, 1, 1, 0], 0.3); } }
    levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }, ...(dens > 0.3 && vines ? [{ geometry: W.geo(), material: vine, leaf: true }] : [])]); }
  return [levels, h * 1.02];
}
export function palm(seed, { h = 11 } = {}) {
  const leaf = card('card_frond', { high: h, sway: 1, flutter: 1, through: 0.75 }), bark = barkMat('palm_bark', '#9a8f7c', 1, h), levels = [];
  for (const [m, segs] of [[1, 6], [0.8, 3], [0.6, 2]]) { const r = new Rng(seed), L = new Mesher(), T = new Mesher(), lean = r.range(0.5, 2.4), P = []; for (let k = 0; k <= 7; k++) { const t = k / 7; P.push([lean * t * t, h * t - 0.3, 0.3 * Math.sin(t * 3), 0.17 - 0.06 * t + (k ? 0 : 0.1)]); } T.limb(P, segs > 3 ? 9 : 5); const o = new THREE.Vector3(lean, h - 0.35, 0.05), n = Math.round(26 * m); for (let i = 0; i < n; i++) { const a = i * 2.399 + r.range(-0.2, 0.2), t = i / n, d = new THREE.Vector3(Math.cos(a), 1.15 - t * 1.9, Math.sin(a)); L.card(o, d, new THREE.Vector3(0, 1, 0.02), 1.5 / Math.sqrt(m), r.range(3.4, 4.6), 0.42 + t * 0.2, segs, [0, 0, 1, 1], 0.7); } levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }]); }
  return [levels, h * 1.15];
}
/** Crossed cards: grass, dry bushes, undergrowth. */
export function tuft(name, w, h, { n = 3, sway = 1.4, tint = '#ffffff', snow = 0 } = {}) {
  const leaf = leafy({ map: texture(`pictures/${name}.webp`, true, false), color: tint }, { high: h, sway, flutter: 1, through: 0.8, snow }), L = new Mesher(); for (let i = 0; i < n; i++) { const a = i / n * 3.1416, s = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); L.card(new THREE.Vector3(-s.z * 0.04 * w, -0.03, s.x * 0.04 * w), new THREE.Vector3(s.z * 0.12, 1, -s.x * 0.12), new THREE.Vector3(-s.z, 0, s.x), w, h, 0, 1, [0, 0, 1, 1], 0.85); } return [[[{ geometry: L.geo(), material: leaf, leaf: true }]], Math.hypot(w / 2, h)];
}
export { std, clamp };
