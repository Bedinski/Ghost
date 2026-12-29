// Plants, rocks and trees by the thousand. Each frame only what is in the picture is sent, at a detail that follows its size on screen,
// so a bush seen through a 20x scope is as fine as one at your feet.
import * as THREE from 'three';
import { library, gltf, upright } from './kit.js';
import { texture } from './surfaces.js';
import { leafy, std } from '../render/shared.js';
import { Rng, clamp } from '../core/util.js';

const BASE = import.meta.env.BASE_URL;

/** A plainer copy of a shape for when it is small in the picture: points that share a cell of a grid become one. */
function plainer(g, cells) {
  const P = g.attributes.position, N = g.attributes.normal, T = g.attributes.uv, I = g.index, n = I ? I.count : P.count; g.computeBoundingBox(); const b = g.boundingBox, k = Math.max(b.max.x - b.min.x, b.max.y - b.min.y, b.max.z - b.min.z) / cells || 1, at = new Map(), of = new Int32Array(P.count), sum = [];
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i), key = Math.round((x - b.min.x) / k) + 64 * (Math.round((y - b.min.y) / k) + 64 * Math.round((z - b.min.z) / k)); let o = at.get(key); if (o === undefined) { o = sum.length; at.set(key, o); sum.push([0, 0, 0, 0, 0, 0, T ? T.getX(i) : 0, T ? T.getY(i) : 0, 0]); } const s = sum[o]; s[0] += x; s[1] += y; s[2] += z; if (N) { s[3] += N.getX(i); s[4] += N.getY(i); s[5] += N.getZ(i); } s[8]++; of[i] = o; }
  const p = [], m = [], t = [], idx = [], seen = new Set(); for (const s of sum) { p.push(s[0] / s[8], s[1] / s[8], s[2] / s[8]); const l = Math.hypot(s[3], s[4], s[5]) || 1; m.push(s[3] / l, s[4] / l, s[5] / l); t.push(s[6], s[7]); }
  for (let i = 0; i < n; i += 3) { const q = [0, 1, 2].map((e) => of[I ? I.getX(i + e) : i + e]); if (q[0] === q[1] || q[1] === q[2] || q[0] === q[2]) continue; const key = [...q].sort((x, y) => x - y).join(); if (seen.has(key)) continue; seen.add(key); idx.push(...q); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); out.setAttribute('uv', new THREE.Float32BufferAttribute(t, 2)); out.setIndex(idx); out.computeBoundingSphere(); return out;
}
class Kind { // one shape in up to three details
  constructor(levels, radius, o) { this.levels = levels; this.radius = radius; this.o = o; this.items = []; this.meshes = []; }
}

export class Scatter {
  constructor(world) { this.world = world; this.group = new THREE.Group(); this.kinds = []; this.fr = new THREE.Frustum(); this.pm = new THREE.Matrix4(); this.sp = new THREE.Sphere(); this.last = new THREE.Vector4(1e9, 0, 0, 0); this.lastQ = new THREE.Quaternion(); this.tall = 1080; this.thin = 0.5; this.fine = false; }

  /** o: { min (share of screen height below which it shrinks away; whole: never, until it is smaller than a pixel), solid: 'mesh', matter, cast (shadow) } */
  async kindFrom(id, index, o = {}) {
    const lib = await library(id, o.opt), part = lib.parts[index], info = await (await fetch(`${BASE}models/${id}/info.json`)).json(), files = info.kinds[index].lods || [], levels = [part.geos];
    for (const f of files) { const g = await gltf.loadAsync(`${BASE}models/${id}/${f}`), geos = []; g.scene.updateMatrixWorld(true); g.scene.traverse((m) => { if (!m.isMesh) return; const geometry = upright(m.geometry); geometry.applyMatrix4(m.matrixWorld); const same = part.geos.find((q) => q.src === m.material.name) || part.geos[geos.length] || part.geos[0]; geos.push({ geometry, material: same.material, leaf: same.leaf }); }); if (geos.length) levels.push(geos); }
    if (!files.length && !part.geos.some((q) => q.leaf) && part.geos.reduce((s, q) => s + (q.geometry.index || q.geometry.attributes.position).count / 3, 0) > 300) { for (const c of [10, 5]) levels.push(part.geos.map((q) => ({ geometry: plainer(q.geometry, c), material: q.material }))); o = { near: 0.06, mid: 0.016, ...o }; }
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
      k.levels.forEach((geos, l) => { const attr = new THREE.InstancedBufferAttribute(new Float32Array(n * 16), 16); attr.setUsage(THREE.DynamicDrawUsage); const ms = geos.map((g) => { const m = new THREE.InstancedMesh(g.geometry, g.material, 1); m.instanceMatrix = attr; m.count = 0; m.frustumCulled = false; m.castShadow = k.o.cast !== false; m.receiveShadow = true; if (g.material.userData.depth) m.customDepthMaterial = g.material.userData.depth; m.raycast = () => {}; this.group.add(m); return m; }); k.meshes.push({ attr, ms, n: 0 }); });
      k.items = null;
    }
    this.kinds = this.kinds.filter((k) => k.meshes.length); return this.group;
  }
  update(cam, near, force) {
    const p = cam.position, zoom = cam.projectionMatrix.elements[5], l = this.last, moved = Math.hypot(p.x - l.x, p.y - l.y, p.z - l.z) > 0.7 || Math.abs(zoom / l.w - 1) > 0.02 || Math.abs(this.lastQ.dot(cam.quaternion)) < 1 - 2e-5 / (zoom * zoom); if (!moved && !force) return; l.set(p.x, p.y, p.z, zoom); this.lastQ.copy(cam.quaternion);
    const fr = this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth), pl = fr.planes;
    for (const k of this.kinds) {
      const P = k.pos, n = P.length / 4, D = k.data, M = k.meshes, L = M.length, fine = this.fine, dot = 1.2 / this.tall, min = fine ? 0 : k.o.whole ? dot : Math.max(dot, (k.o.min ?? 0.012) * this.thin * Math.min(1, Math.max(0.6, 1080 / this.tall))), soft = k.o.whole || fine ? 0 : min * 1.7, a = k.o.near ?? 0.42, b = k.o.mid ?? 0.12, keep = k.o.cast === false ? 0 : (k.o.keep ?? 26); for (const m of M) m.n = 0;
      for (let i = 0; i < n; i++) {
        const o = i * 4, x = P[o], y = P[o + 1], z = P[o + 2], r = P[o + 3], dx = x - p.x, dy = y - p.y, dz = z - p.z, d = Math.sqrt(dx * dx + dy * dy + dz * dz), q = r * zoom / Math.max(d, 0.1); if (q < min) continue;
        let seen = true; for (let s = 0; s < 5; s++) { const u = pl[s], n0 = u.normal; if (n0.x * x + n0.y * y + n0.z * z + u.constant < -r * 1.3) { seen = false; break; } }
        if (!seen && !(keep && (x - near.x) ** 2 + (z - near.z) ** 2 < keep * keep)) continue;
        const lv = seen ? (q > a || fine ? 0 : q > b ? Math.min(1, L - 1) : Math.min(2, L - 1)) : Math.min(1, L - 1), m = M[lv]; const A = m.attr.array, to = m.n * 16; A.set(D.subarray(i * 16, i * 16 + 16), to); if (q < soft) { const t = (q - min) / (soft - min), f = t * t * (3 - 2 * t); for (let e = 0; e < 11; e++) A[to + e] *= f; } m.n++;
      }
      for (const m of M) { for (const q of m.ms) { q.count = m.n; q.visible = m.n > 0; } if (m.n) { m.attr.clearUpdateRanges(); m.attr.addUpdateRange(0, m.n * 16); m.attr.needsUpdate = true; } }
    }
  }
}

const vA = new THREE.Vector3(), vB = new THREE.Vector3(), vC = new THREE.Vector3(), QUAD = [[0, 0, 0.5, 0.5], [0.5, 0, 1, 0.5], [0, 0.5, 0.5, 1], [0.5, 0.5, 1, 1]];
// ---- trees grown here from a trunk and painted branches --------------------------------------------------------------------------
class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.o = []; }
  card(o, dir, up, w, l, bend = 0, seg = 3, uv = [0, 0, 1, 1], nUp = 0.6, lit = null) { // a strip that starts at o, runs along dir and hangs by bend; lit(p, n) -> how deep in shade it lies, may turn the normal
    const d = dir.clone().normalize(), s = new THREE.Vector3().crossVectors(d, up).normalize(), b = this.p.length / 3, p = new THREE.Vector3(), nn = new THREE.Vector3().crossVectors(s, d).normalize(); if (nn.y < 0) nn.negate(); nn.lerp(new THREE.Vector3(0, 1, 0), nUp).normalize();
    for (let k = 0; k <= seg; k++) { const t = k / seg; p.copy(o).addScaledVector(d, l * t); p.y -= bend * t * t * l; for (const e of [-0.5, 0.5]) { const v = vA.set(p.x + s.x * w * e, p.y + s.y * w * e, p.z + s.z * w * e), m = vB.copy(nn); this.o.push(lit ? clamp(lit(v, m, t)) : 0); this.p.push(v.x, v.y, v.z); this.n.push(m.x, m.y, m.z); this.u.push(uv[0] + (uv[2] - uv[0]) * (e + 0.5), uv[1] + (uv[3] - uv[1]) * t); } if (k < seg) { const q = b + k * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  }
  half(o, d, out, w, l, bend, seg, e, lit) { // one side of a folded frond, from the rib outwards
    const b = this.p.length / 3; for (let k = 0; k <= seg; k++) { const t = k / seg; for (const q of [0, 1]) { const v = vA.copy(o).addScaledVector(d, l * t).addScaledVector(out, w * q); v.y -= bend * t * t * l; const m = vB.set(0, 1, 0); this.o.push(clamp(lit(v, m, t))); this.p.push(v.x, v.y, v.z); this.n.push(m.x, m.y, m.z); this.u.push(0.5 + 0.5 * e * q, t); } if (k < seg) { const q = b + k * 2; this.i.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); } }
  }
  limb(pts, seg = 7, vs = 0.5, lobe = 0) { // a tapering stem through [x,y,z,r] points; lobe: how far from round it is
    const b = this.p.length / 3; let len = 0; pts.forEach(([x, y, z, r], k) => { if (k) len += Math.hypot(x - pts[k - 1][0], y - pts[k - 1][1], z - pts[k - 1][2]); const a = pts[Math.max(0, k - 1)], c = pts[Math.min(pts.length - 1, k + 1)], d = new THREE.Vector3(c[0] - a[0], c[1] - a[1], c[2] - a[2]).normalize(), s = new THREE.Vector3(1, 0, 0.01).cross(d).normalize(), t = new THREE.Vector3().crossVectors(d, s); for (let i = 0; i <= seg; i++) { const q = i / seg * 6.2832, nx = s.x * Math.cos(q) + t.x * Math.sin(q), ny = s.y * Math.cos(q) + t.y * Math.sin(q), nz = s.z * Math.cos(q) + t.z * Math.sin(q); const w = r * (1 + lobe * (Math.sin(q * 3 + len * 0.25) + 0.7 * Math.sin(q * 5 - len * 0.4))); this.p.push(x + nx * w, y + ny * w, z + nz * w); this.n.push(nx, ny, nz); this.u.push(i / seg * 2, len * vs); this.o.push(lobe ? clamp(0.55 - y * 0.16) : 0); } if (k) for (let i = 0; i < seg; i++) { const q = b + (k - 1) * (seg + 1) + i; this.i.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } });
  }
  /** A root like a board that props the trunk: from h up the trunk (which is R thick there) to `out` metres away. */
  fin(a, R, h, out, bow = 0, n = 6) {
    const b = this.p.length / 3; for (let k = 0; k <= n; k++) { const t = k / n, d = R * 0.55 + out * t, y = h * Math.pow(1 - t, 2.3) - 0.45 * t * t, w = 0.13 * (1 - t) + 0.05, e = a + bow * t * t, c = Math.cos(e), s = Math.sin(e); const f = h * 2.3 * Math.pow(1 - t, 1.3) / out, fl = Math.hypot(f, 1); for (const [q, yy, top] of [[-1, -0.6, 0], [-0.6, y - 0.05, 0.55], [0.6, y - 0.05, 0.55], [1, -0.6, 0]]) { this.p.push(c * d - s * w * q, yy, s * d + c * w * q); vA.set(-s * Math.sign(q) * (1 - top) + c * f / fl * top, top / fl, c * Math.sign(q) * (1 - top) + s * f / fl * top).normalize(); this.n.push(vA.x, vA.y, vA.z); this.u.push(d * 0.45, yy * 0.45); this.o.push(clamp((yy < 0 ? 0.75 : 0.45) - y * 0.12)); } if (k) for (let i = 0; i < 3; i++) { const q = b + (k - 1) * 4 + i; this.i.push(q, q + 1, q + 4, q + 1, q + 5, q + 4); } if (k === n) { const q = this.p.length / 3, o = q - 4; for (let i = 0; i < 4; i++) { this.p.push(this.p[(o + i) * 3], this.p[(o + i) * 3 + 1], this.p[(o + i) * 3 + 2]); this.n.push(c, 0, s); this.u.push(this.u[(o + i) * 2] + i * 0.05, this.u[(o + i) * 2 + 1]); this.o.push(0.6); } this.i.push(q, q + 1, q + 2, q, q + 2, q + 3); } }
  }
  /** One clump of leaves: cards that lie in its skin and cards that stand out of it, lit as the round thing they make up. */
  clump(r, c, R, n, size, uvs, { flat = 0.62, seg = 2, whole = null, low = -0.35, hang = 0.3 } = {}) {
    const mid = new THREE.Vector3(...c), d = new THREE.Vector3(), t = new THREE.Vector3(), o = new THREE.Vector3(), up = new THREE.Vector3(), lit = (p, m) => {
      const x = (p.x - c[0]) / R, y = (p.y - c[1]) / (R * flat), z = (p.z - c[2]) / R, q = Math.hypot(x, y, z); m.set(x, y * 1.15 + 0.22, z).normalize(); let deep = clamp((0.98 - q) * 1.15) + clamp(-y * 0.55 + 0.05) * 0.75; if (whole) { const [wx, wy, wz, wr, wh] = whole, a = (p.x - wx) / wr, b = (p.y - wy) / wh, e = (p.z - wz) / wr, k = Math.hypot(a, b, e); vC.set(a, b + 0.25, e).normalize(); m.lerp(vC, 0.42).normalize(); deep += clamp((0.85 - k) * 0.7) + clamp(-b * 0.5) * 0.5; } return deep; };
    for (let i = 0; i < n; i++) { const a = i * 2.39996 + r.range(-0.4, 0.4), e = low + (1 - low) * ((i + r.next()) / n), q = Math.sqrt(Math.max(0, 1 - e * e)), s = size * r.range(0.8, 1.2), uv = uvs[r.int(0, uvs.length - 1)]; d.set(Math.cos(a) * q, e, Math.sin(a) * q);
      if (i % 3 < 2) { t.set(r.range(-1, 1), r.range(-1.1, 0.35), r.range(-1, 1)).cross(d).cross(d).negate(); if (t.lengthSq() < 0.01) t.set(1, 0, 0); t.normalize().addScaledVector(d, r.range(0.0, 0.4)); o.copy(mid).addScaledVector(d, R * 0.80); o.y = mid.y + (o.y - mid.y) * flat; o.addScaledVector(t, -s * 0.5); up.copy(d); } // lies in the skin
      else { t.copy(d); t.y = t.y * flat + r.range(-0.1, 0.35); o.copy(mid).addScaledVector(d, R * 0.25); o.y = mid.y + (o.y - mid.y) * flat; up.set(r.range(-1, 1), 0.8, r.range(-1, 1)); } // stands out of it
      this.card(o, t, up, s, s, hang * r.range(0.4, 1.2), seg, uv, 0.5, lit); }
  }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('aOcc', new THREE.Float32BufferAttribute(this.o, 1)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); return g; }
}
const card = (name, o, color = '#ffffff') => leafy({ map: texture(`pictures/${name}.webp`, true, false), color }, { round: true, ...o });
const barkMat = (scan, color, sway, high) => leafy({ map: texture(`surfaces/${scan}_c.webp`, true), normalMap: texture(`surfaces/${scan}_n.webp`, false), alphaTest: 0, color, side: THREE.FrontSide }, { sway, high, flutter: 0, through: 0 });

/** Fir or spruce. Returns levels for Scatter.kindOf and its radius. */
export function fir(seed, { h = 15, snow = 0, name = 'card_fir' } = {}) {
  const leaf = card(name, { high: h, sway: 0.5, flutter: 0.4, through: 0.35, snow }), bark = barkMat('japanese_zelkova_bark', '#6b5a4a', 0.5, h), levels = [];
  for (const [dens, segs] of [[1, 3], [0.72, 2], [0.5, 1]]) { const far = 1 - dens, r = new Rng(seed), L = new Mesher(), T = new Mesher(), base = h * r.range(0.05, 0.12), wide = h * r.range(0.17, 0.21); T.limb([[0, -0.4, 0, h * 0.016], [0, h * 0.3, 0, h * 0.012], [0, h * 0.7, 0, h * 0.006], [0, h, 0, 0.01]], segs > 1 ? 7 : 4);
    const rings = Math.round(h * 2.1 * dens); for (let k = 0; k < rings; k++) { const t = k / rings, y = base + (h - base) * Math.pow(t, 0.92), len = wide * Math.pow(1 - t, 0.78) * r.range(0.8, 1.15) + 0.25, m = Math.max(3, Math.round((7 - t * 3) * (1 - far * 0.4))), a0 = r.next() * 6.28; for (let i = 0; i < m; i++) { const a = a0 + i / m * 6.283 + r.range(-0.25, 0.25), d = new THREE.Vector3(Math.cos(a), 0.10 - 0.42 * (1 - t) + r.range(-0.1, 0.1), Math.sin(a)); L.card(new THREE.Vector3(0, y, 0), d, new THREE.Vector3(r.range(-0.25, 0.25) * (1 + far * 5), 1, r.range(-0.25, 0.25) * (1 + far * 5)), len * (0.82 + far * 0.75), len, 0.18 * (1 - t), segs, [0, 0, 1, 1], 0.35, (p, m, u) => { m.x += Math.cos(a) * 0.55; m.z += Math.sin(a) * 0.55; m.normalize(); return 0.85 * (1 - u) * (1 - 0.4 * t) + 0.18 * (1 - t); }); } }
    for (let i = 0; i < 3; i++) L.card(new THREE.Vector3(0, h * 0.93, 0), new THREE.Vector3(0.05, 1, 0.05), new THREE.Vector3(Math.cos(i * 2.1), 0, Math.sin(i * 2.1)), h * 0.035, h * 0.09, 0, 1); levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }]); }
  return [levels, h * 1.02];
}
/** Tall rainforest tree: bare stem, buttresses, a crown of separate rounded clumps, hanging vines. */
export function giant(seed, { h = 24, spread = 8, vines = true, name = 'crown_a', tint = '#ffffff', bare = 0.62, clumps = 7, flat = 0.6, bark: B = ['chinese_hackberry_bark', '#8f8e7a'] } = {}) {
  const leaf = card(name, { high: h, sway: 0.35, flutter: 0.9, through: 0.7, vary: 0.75 }, tint), vine = leafy({ map: texture('pictures/card_vines.webp', true, false), alphaTest: 0.42 }, { high: h, sway: 0.3, flutter: 0.6, through: 0.5, round: true, vary: 0.5 }), bark = barkMat(B[0], B[1], 0.3, h), levels = [];
  for (const [n, big, segs] of [[34, 1, 2], [15, 1.35, 1], [6, 1.9, 1]]) { const r = new Rng(seed), q = new Rng(seed + 50), L = new Mesher(), T = new Mesher(), W = new Mesher(), lean = r.range(-1.2, 1.2), top = h * r.range(bare - 0.03, bare + 0.05), R = h * 0.02; T.limb([[0, -0.5, 0, R * 1.5], [0, h * 0.05, 0, R], [lean * 0.3, h * 0.35, 0.2, R * 0.8], [lean, top, 0, R * 0.6]], segs > 1 ? 14 : 6, 0.3, 0.045);
    { const m = r.int(4, 6); for (let i = 0; i < m; i++) T.fin(i / m * 6.28 + r.range(-0.35, 0.35), R, h * r.range(0.05, 0.12), R * r.range(2.6, 5), r.range(-0.4, 0.4), segs > 1 ? 7 : 3); }
    const tips = [], whole = [lean, h * 0.80, 0, spread * 1.15, h * 0.27]; for (let i = 0; i < clumps; i++) { const a = i / clumps * 6.28 + r.range(-0.35, 0.35), l = spread * r.range(0.58, 0.95), y1 = top + h * r.range(0.07, 0.22), x1 = lean + Math.cos(a) * l, z1 = Math.sin(a) * l; T.limb([[lean, top * r.range(0.9, 1), 0, R * 0.42], [lean + Math.cos(a) * l * 0.5, (top + y1) / 2 + 0.4, Math.sin(a) * l * 0.5, R * 0.25], [x1, y1, z1, 0.05]], 5); tips.push([x1, y1, z1, spread * r.range(0.32, 0.45)]); if (i % 2) tips.push([lean + Math.cos(a + 0.5) * l * 0.5, y1 + h * r.range(0.06, 0.11), Math.sin(a + 0.5) * l * 0.5, spread * r.range(0.34, 0.44)]); } tips.push([lean, h * 0.92, 0, spread * 0.42]);
    for (const [x, y, z, rr] of tips) { L.clump(q, [x, y, z], rr, n, rr * 0.92 * big, QUAD, { seg: segs, whole, flat }); if (r.chance(0.42)) { const l = r.range(3, 7); if (n > 10 && vines) for (let v = 0; v < 5; v++) { const e = v * 2.4 + x, u = (v % 4) * 0.25, o = q.range(0.2, 0.75) * rr; W.card(new THREE.Vector3(x + Math.cos(e) * o, y - rr * 0.15, z + Math.sin(e) * o), new THREE.Vector3(0, -1, 0), new THREE.Vector3(Math.cos(e), 0, Math.sin(e)), 0.42, l * q.range(0.5, 1.1), 0, 1, [u, 1, u + 0.25, 0], 0.3, () => 0.35); } } }
    levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }, ...(n > 10 && vines ? [{ geometry: W.geo(), material: vine, leaf: true }] : [])]); }
  return [levels, h * 1.02];
}
/** The lower storey: a small tree or big shrub with leaves down to the knee. */
export function thicket(seed, { h = 7, spread = 2.6, name = 'crown_a', tint = '#ffffff', clumps = 9, uvs = QUAD, bark: B = ['chinese_hackberry_bark', '#8b8874'] } = {}) {
  const leaf = card(name, { high: h, sway: 0.5, flutter: 1, through: 0.75, vary: 0.8 }, tint), bark = barkMat(B[0], B[1], 0.5, h), levels = [];
  for (const [n, big, segs] of [[20, 1, 2], [9, 1.4, 1], [4, 2, 1]]) { const r = new Rng(seed), q = new Rng(seed + 50), L = new Mesher(), T = new Mesher(), whole = [0, h * 0.5, 0, spread * 1.2, h * 0.55]; for (let i = 0; i < clumps; i++) { const t = (i + 0.5) / clumps, a = i * 2.4 + r.range(-0.4, 0.4), l = spread * Math.sin(Math.min(1, t * 1.15 + 0.22) * 3.1) * r.range(0.5, 0.95), y = h * (0.13 + 0.77 * t), x = Math.cos(a) * l, z = Math.sin(a) * l, rr = spread * r.range(0.42, 0.62); if (n > 5) T.limb([[Math.cos(a) * 0.12, -0.3, Math.sin(a) * 0.12, h * 0.011], [x * 0.35, y * 0.55, z * 0.35, h * 0.007], [x, y, z, 0.02]], n > 10 ? 5 : 3); L.clump(q, [x, y, z], rr, n, rr * 0.98 * big, uvs, { seg: segs, whole, flat: 0.8, low: -0.7 }); }
    levels.push([...(n > 5 ? [{ geometry: T.geo(), material: bark }] : []), { geometry: L.geo(), material: leaf, leaf: true }]); }
  return [levels, h * 1.05];
}
/** What a hill of forest looks like from a kilometre away: treetops only. */
/** A bush of arching branches with big leaves, open enough to see into. */
export function shrub(seed, { h = 1.8, n = 15, spread = 0.75, name = 'card_leaves', tint = '#ffffff' } = {}) {
  const leaf = card(name, { high: h * 1.4, sway: 0.7, flutter: 1, through: 0.8, vary: 0.8 }, tint), levels = []; for (const [k, seg] of [[1, 3], [0.6, 2], [0.34, 1]]) { const r = new Rng(seed), L = new Mesher(), m = Math.max(4, Math.round(n * k)); for (let i = 0; i < m; i++) { const t = (i + 0.5) / m, a = i * 2.39996 + r.range(-0.3, 0.3), out = 0.25 + spread * 1.5 * Math.sqrt(t), l = h * (1.05 - 0.35 * t) * r.range(0.8, 1.15), d = new THREE.Vector3(Math.cos(a) * out, 1, Math.sin(a) * out), o = new THREE.Vector3(Math.cos(a) * 0.06 * h, -0.12 * h * r.range(0.3, 1), Math.sin(a) * 0.06 * h);
    L.card(o, d, new THREE.Vector3(Math.cos(a + r.range(-0.6, 0.6)) * -0.4, 1, Math.sin(a + r.range(-0.6, 0.6)) * -0.4), l * 0.86 / Math.sqrt(Math.max(0.6, k)), l, 0.22 + 0.25 * t, seg, r.chance(0.5) ? [0, 0, 1, 1] : [1, 0, 0, 1], 0.35, (p, q, u) => { vC.set(p.x, p.y - h * 0.25, p.z).normalize(); q.lerp(vC, 0.45).normalize(); return 0.85 * (1 - u) * (1 - u) + clamp(0.55 - p.y / h) * 0.4; }); } levels.push([{ geometry: L.geo(), material: leaf, leaf: true }]); } return [levels, h * 1.15];
}
export function canopy(seed, { r: R = 13, name = 'crown_a', tint = '#ffffff' } = {}) {
  const leaf = card(name, { high: 60, sway: 0, flutter: 0, through: 0.5, vary: 0.9 }, tint), r = new Rng(seed), L = new Mesher(); for (let i = 0; i < 5; i++) { const a = i * 2.4, l = i ? R * 0.6 : 0; L.clump(r, [Math.cos(a) * l, r.range(-1, 3.5) + (i ? 0 : 2), Math.sin(a) * l], R * r.range(0.42, 0.56), 8, R * 0.62, QUAD, { seg: 1, flat: 0.75, low: -0.2, hang: 0.1 }); } return [[[{ geometry: L.geo(), material: leaf, leaf: true }]], R * 1.3];
}
export function palm(seed, { h = 11 } = {}) {
  const leaf = card('card_frond', { high: h, sway: 1, flutter: 1, through: 0.75, vary: 0.5 }, '#d8dcc8'), bark = barkMat('palm_bark', '#9a8f7c', 1, h), levels = [];
  for (const [m, segs] of [[1, 6], [0.8, 3], [0.6, 2]]) { const r = new Rng(seed), L = new Mesher(), T = new Mesher(), lean = r.range(0.5, 2.4), P = []; for (let k = 0; k <= 7; k++) { const t = k / 7; P.push([lean * t * t, h * t - 0.3, 0.3 * Math.sin(t * 3), 0.17 - 0.06 * t + (k ? 0 : 0.1)]); } T.limb(P, segs > 3 ? 9 : 5); const o = new THREE.Vector3(lean, h - 0.35, 0.05), n = Math.round(26 * m); for (let i = 0; i < n; i++) { const a = i * 2.399 + r.range(-0.2, 0.2), t = i / n, d = new THREE.Vector3(Math.cos(a), 1.15 - t * 1.9, Math.sin(a)); const l = r.range(3.4, 4.6), w = 1.7 / Math.sqrt(m), up = new THREE.Vector3(0, 1, 0.02), dn = d.clone().normalize(), side = new THREE.Vector3().crossVectors(dn, up).normalize(), roof = new THREE.Vector3().crossVectors(side, dn).normalize(); for (const e of [-1, 1]) { const out = side.clone().multiplyScalar(e * 0.80).addScaledVector(roof, -0.60).normalize(), nn = new THREE.Vector3().crossVectors(dn, out).multiplyScalar(e).normalize(); if (nn.y < 0) nn.negate(); L.half(o, dn, out, w * 0.56, l, 0.42 + t * 0.2, segs, e, (p, m2, u) => { m2.copy(nn).lerp(vC.set(p.x - lean, p.y - h + 1.6, p.z).normalize(), 0.5).normalize(); return 0.75 * (1 - u) * (1 - u) + t * 0.28; }); } } levels.push([{ geometry: T.geo(), material: bark }, { geometry: L.geo(), material: leaf, leaf: true }]); }
  return [levels, h * 1.15];
}
/** Crossed cards: grass, dry bushes, undergrowth. */
export function tuft(name, w, h, { n = 3, sway = 1.4, tint = '#ffffff', snow = 0 } = {}) {
  const leaf = card(name, { high: h, sway, flutter: 1, through: 0.8, snow, vary: snow ? 0 : 0.6 }, tint), L = new Mesher(); for (let i = 0; i < n; i++) { const a = i / n * 3.1416, s = new THREE.Vector3(Math.cos(a), 0, Math.sin(a)); L.card(new THREE.Vector3(-s.z * 0.04 * w, -0.03, s.x * 0.04 * w), new THREE.Vector3(s.z * 0.12, 1, -s.x * 0.12), new THREE.Vector3(-s.z, 0, s.x), w, h, 0, 1, [0, 0, 1, 1], 0.85, (p, m, t) => 0.55 * (1 - t)); } return [[[{ geometry: L.geo(), material: leaf, leaf: true }]], Math.hypot(w / 2, h)];
}
export { std, clamp };
