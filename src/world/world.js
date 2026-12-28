// What is solid: boxes, scanned rocks and tree trunks in a grid. Answers rays with the way in and the way out, so that bullets know
// how much of what they have to get through; also footing, elbow room, sight and paths.
import * as THREE from 'three';
import { MeshBVH } from 'three-mesh-bvh';
import { clamp } from '../core/util.js';

const C = 12, KEY = (i, j) => (i + 2048) * 4096 + (j + 2048);
const a0 = new THREE.Vector3(), b0 = new THREE.Vector3(), ray = new THREE.Ray();

export class World {
  constructor(terrain) { this.land = terrain; this.cols = []; this.grid = new Map(); this.stamp = 0; this.movers = []; this.water = null; }
  add(c) {
    this.cols.push(c); c.seen = 0; const x0 = Math.floor((c.x - c.r) / C), x1 = Math.floor((c.x + c.r) / C), z0 = Math.floor((c.z - c.r) / C), z1 = Math.floor((c.z + c.r) / C);
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const k = KEY(i, j); if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c); } return c;
  }
  addBox(M, hx, hy, hz, matter, o = {}) {
    const e = M.elements, c = { kind: 'box', M: M.clone(), inv: M.clone().invert(), hx, hy, hz, matter, thick: o.thick, ref: o.ref, name: o.name, nav: o.nav !== false, clear: !!o.see, pane: !!o.pane, x: e[12], y: e[13], z: e[14] };
    c.ex = Math.abs(e[0]) * hx + Math.abs(e[4]) * hy + Math.abs(e[8]) * hz; c.ey = Math.abs(e[1]) * hx + Math.abs(e[5]) * hy + Math.abs(e[9]) * hz; c.ez = Math.abs(e[2]) * hx + Math.abs(e[6]) * hy + Math.abs(e[10]) * hz; c.r = Math.max(c.ex, c.ez); return this.add(c);
  }
  addMesh(geometry, M, matter, o = {}) {
    if (!geometry.boundsTree) geometry.boundsTree = new MeshBVH(geometry, { maxLeafSize: 8 }); const s = geometry.boundingSphere.clone().applyMatrix4(M), e = M.elements, k = Math.hypot(e[0], e[1], e[2]);
    return this.add({ kind: 'mesh', M: M.clone(), inv: M.clone().invert(), k, geometry, matter, ref: o.ref, nav: o.nav !== false, x: s.center.x, y: s.center.y, z: s.center.z, r: s.radius, ex: s.radius, ey: s.radius, ez: s.radius });
  }
  addTrunk(x, y, z, r, h, matter = 'bark') { return this.add({ kind: 'trunk', x, y: y + h / 2, z, r: Math.max(r, 0.05), ex: r, ey: h / 2, ez: r, h, matter, nav: true }); }
  near(x, z, r, f) { const s = ++this.stamp, x0 = Math.floor((x - r) / C), x1 = Math.floor((x + r) / C), z0 = Math.floor((z - r) / C), z1 = Math.floor((z + r) / C); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const l = this.grid.get(KEY(i, j)); if (l) for (const c of l) if (c.seen !== s) { c.seen = s; if (!c.off) f(c); } } }

  /** Every solid along a ray as { t0, t1, n0, n1, col }, nearest first. sight: skip what can be seen through. */
  cast(o, d, max, out = [], sight = false) {
    const s = ++this.stamp; let i = Math.floor(o.x / C), j = Math.floor(o.z / C); const si = d.x > 0 ? 1 : -1, sj = d.z > 0 ? 1 : -1, tx = Math.abs(d.x) > 1e-9 ? C / Math.abs(d.x) : 1e12, tz = Math.abs(d.z) > 1e-9 ? C / Math.abs(d.z) : 1e12;
    let nx = Math.abs(d.x) > 1e-9 ? ((d.x > 0 ? i + 1 : i) * C - o.x) / d.x : 1e12, nz = Math.abs(d.z) > 1e-9 ? ((d.z > 0 ? j + 1 : j) * C - o.z) / d.z : 1e12, t = 0; out.length = 0;
    for (let n = 0; n < 400; n++) {
      const l = this.grid.get(KEY(i, j)); if (l) for (const c of l) { if (c.seen === s) continue; c.seen = s; if (c.off || c.ghost || (sight && c.clear)) continue; this.hit(c, o, d, max, out); }
      t = Math.min(nx, nz); if (t > max) break; if (nx < nz) { i += si; nx += tx; } else { j += sj; nz += tz; }
    }
    for (const m of this.movers) if (!m.off) m.cast(o, d, max, out, sight); if (out.length > 1) out.sort((p, q) => p.t0 - q.t0); return out;
  }
  hit(c, o, d, max, out) {
    if (c.kind === 'box') { // slabs in the box's own frame
      const L = a0.copy(o).applyMatrix4(c.inv), D = b0.copy(d).transformDirection(c.inv); let t0 = -1e9, t1 = 1e9, ax = 0, sg = 1, ax1 = 0, sg1 = 1; const h = [c.hx, c.hy, c.hz], p = [L.x, L.y, L.z], q = [D.x, D.y, D.z];
      for (let k = 0; k < 3; k++) { if (Math.abs(q[k]) < 1e-9) { if (Math.abs(p[k]) > h[k]) return; continue; } let u = (-h[k] - p[k]) / q[k], v = (h[k] - p[k]) / q[k], g = -1; if (u > v) { const w = u; u = v; v = w; g = 1; } if (u > t0) { t0 = u; ax = k; sg = g; } if (v < t1) { t1 = v; ax1 = k; sg1 = -g; } }
      if (t0 > t1 || t1 < 0 || t0 > max) return; const n0 = new THREE.Vector3(ax === 0 ? sg : 0, ax === 1 ? sg : 0, ax === 2 ? sg : 0).transformDirection(c.M), n1 = new THREE.Vector3(ax1 === 0 ? sg1 : 0, ax1 === 1 ? sg1 : 0, ax1 === 2 ? sg1 : 0).transformDirection(c.M); out.push({ t0, t1, n0, n1, col: c });
    } else if (c.kind === 'mesh') {
      const w = (c.x - o.x) * d.x + (c.y - o.y) * d.y + (c.z - o.z) * d.z, dx = c.x - o.x - d.x * w, dy = c.y - o.y - d.y * w, dz = c.z - o.z - d.z * w; if (dx * dx + dy * dy + dz * dz > c.r * c.r) return; ray.origin.copy(o).applyMatrix4(c.inv); ray.direction.copy(d).transformDirection(c.inv);
      const hs = c.geometry.boundsTree.raycast(ray, THREE.DoubleSide); if (!hs.length) return; hs.sort((p, q) => p.distance - q.distance); let i = 0;
      while (i < hs.length) { const e = hs[i], n0 = e.face.normal.clone().transformDirection(c.M); let k = i + 1; if (n0.dot(d) > 0 && i === 0) { out.push({ t0: -1, t1: e.distance * c.k, n0: n0.clone().negate(), n1: n0, col: c }); i++; continue; } while (k < hs.length && hs[k].face.normal.dot(ray.direction) < 0) k++; const x = hs[k], t0 = e.distance * c.k; if (t0 > max) break; const n1 = x ? x.face.normal.clone().transformDirection(c.M) : d.clone(); out.push({ t0, t1: x ? x.distance * c.k : t0 + 0.4, n0, n1, col: c }); i = k + 1; }
    } else { // trunk
      const ox = o.x - c.x, oz = o.z - c.z, A = d.x * d.x + d.z * d.z, B = ox * d.x + oz * d.z, Q = B * B - A * (ox * ox + oz * oz - c.r * c.r); if (Q < 0 || A < 1e-9) return; const s = Math.sqrt(Q), t0 = (-B - s) / A, t1 = (-B + s) / A; if (t1 < 0 || t0 > max) return; const y = o.y + d.y * t0; if (y < c.y - c.h / 2 || y > c.y + c.h / 2) return;
      out.push({ t0, t1, n0: new THREE.Vector3((ox + d.x * t0) / c.r, 0, (oz + d.z * t0) / c.r), n1: new THREE.Vector3((ox + d.x * t1) / c.r, 0, (oz + d.z * t1) / c.r), col: c });
    }
  }
  /** Nearest solid or ground, for cameras, dropped things and blood: { t, n, matter, col } or null */
  first(o, d, max, sight = false) {
    const l = this.cast(o, d, max, this._l || (this._l = []), sight); let r = null; for (const h of l) if (h.t0 >= 0) { r = { t: h.t0, n: h.n0, matter: h.col.matter, col: h.col }; break; }
    const g = this.land.ray(o.x, o.y, o.z, d.x, d.y, d.z, r ? r.t : max); if (g >= 0) { const x = o.x + d.x * g, z = o.z + d.z * g; r = { t: g, n: this.land.normal(x, z, new THREE.Vector3()), matter: this.land.matterAt(x, z), col: null }; }
    if (this.water !== null && d.y < 0) { const w = (this.water - o.y) / d.y; if (w > 0 && w < (r ? r.t : max) && this.inWater(o.x + d.x * w, o.z + d.z * w)) r = { t: w, n: new THREE.Vector3(0, 1, 0), matter: 'water', col: null }; } return r;
  }
  inWater(x, z) { return this.water !== null && this.land.height(x, z) < this.water; }
  /** Can b be seen from a? */
  sees(a, b) { const d = this._d || (this._d = new THREE.Vector3()); d.copy(b).sub(a); const l = d.length(); if (l < 0.01) return true; d.multiplyScalar(1 / l); const h = this.cast(a, d, l - 0.15, this._s || (this._s = []), true); if (h.length && h.some((q) => q.t1 > 0.05 && q.t0 < l - 0.15)) return false; const g = this.land.ray(a.x, a.y, a.z, d.x, d.y, d.z, l - 0.3); return g < 0; }

  /** Highest footing at x, z not above y + step. */
  floor(x, z, y, step = 0.5) {
    let g = this.land.height(x, z); const top = y + step; this.near(x, z, 0.1, (c) => {
      if (c.kind === 'box') { if (c.y - c.ey > top || c.y + c.ey < g || c.pane) return; if (Math.abs(x - c.x) > c.ex || Math.abs(z - c.z) > c.ez) return; const L = a0.set(x, top, z).applyMatrix4(c.inv), D = b0.set(0, -1, 0).transformDirection(c.inv); let t0 = -1e9, t1 = 1e9; for (const [p, q, h] of [[L.x, D.x, c.hx], [L.y, D.y, c.hy], [L.z, D.z, c.hz]]) { if (Math.abs(q) < 1e-9) { if (Math.abs(p) > h) return; continue; } const u = (-h - p) / q, v = (h - p) / q; t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v)); } if (t0 > t1 || t0 < 0) return; const f = top - t0; if (f > g) g = f; }
      else if (c.kind === 'mesh') { if ((x - c.x) ** 2 + (z - c.z) ** 2 > c.r * c.r || c.y - c.r > top) return; ray.origin.set(x, top + 0.01, z).applyMatrix4(c.inv); ray.direction.set(0, -1, 0).transformDirection(c.inv); const h = c.geometry.boundsTree.raycastFirst(ray, THREE.DoubleSide); if (h && h.face) { const f = top - h.distance * c.k; if (f > g && Math.abs(h.face.normal.dot(ray.direction)) > 0.45) g = f; } }
    }); return g;
  }
  /** Pushes a standing body out of walls. Changes p, returns true if it touched something. */
  push(p, r, h, step = 0.5) {
    let hit = false; this.near(p.x, p.z, r + 0.2, (c) => {
      const lo = p.y + step, hi = p.y + h; if (c.y + c.ey < lo || c.y - c.ey > hi) return;
      if (c.kind === 'box') { const L = a0.set(p.x, clamp(c.y, lo, hi), p.z).applyMatrix4(c.inv), qx = clamp(L.x, -c.hx, c.hx), qy = clamp(L.y, -c.hy, c.hy), qz = clamp(L.z, -c.hz, c.hz); let dx = L.x - qx, dy = L.y - qy, dz = L.z - qz; const d = Math.hypot(dx, dy, dz); if (d >= r) return; if (d < 1e-5) { const ax = c.hx - Math.abs(L.x), az = c.hz - Math.abs(L.z); if (ax < az) dx = Math.sign(L.x || 1) * (ax + r); else dz = Math.sign(L.z || 1) * (az + r); b0.set(dx, 0, dz); } else b0.set(dx, dy, dz).multiplyScalar((r - d) / d); const k = b0.length(); b0.transformDirection(c.M); p.x += b0.x * k; p.z += b0.z * k; hit = true; }
      else if (c.kind === 'trunk') { const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz) || 1e-4, q = r + c.r; if (d < q) { p.x += dx / d * (q - d); p.z += dz / d * (q - d); hit = true; } }
      else { const dirs = 8; for (let i = 0; i < dirs; i++) { const a = i / dirs * 6.2832; b0.set(Math.cos(a), 0, Math.sin(a)); ray.origin.set(p.x, p.y + Math.min(h * 0.6, 0.9), p.z).applyMatrix4(c.inv); ray.direction.copy(b0).transformDirection(c.inv); const q = c.geometry.boundsTree.raycastFirst(ray, THREE.DoubleSide); if (q && q.distance * c.k < r) { const k = r - q.distance * c.k; p.x -= Math.cos(a) * k; p.z -= Math.sin(a) * k; hit = true; } } }
    }); return hit;
  }
}

/** Where people can walk inside a rectangle, and the way from one place to another. */
export class Nav {
  constructor(world, x0, z0, x1, z1, cell = 0.8) {
    this.w = world; this.x0 = x0; this.z0 = z0; this.c = cell; this.nx = Math.ceil((x1 - x0) / cell); this.nz = Math.ceil((z1 - z0) / cell); const n = this.nx * this.nz, B = this.blocked = new Uint8Array(n), land = world.land, R = 0.34;
    for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, e = 0.7, s = Math.hypot(land.height(x + e, z) - land.height(x - e, z), land.height(x, z + e) - land.height(x, z - e)) / (2 * e); if (s > 0.95 || world.inWater(x, z)) B[j * this.nx + i] = 1; }
    for (const c of world.cols) { if (!c.nav || c.x + c.ex < x0 || c.x - c.ex > x1 || c.z + c.ez < z0 || c.z - c.ez > z1) continue; const i0 = Math.max(0, Math.floor((c.x - c.ex - R - x0) / cell)), i1 = Math.min(this.nx - 1, Math.floor((c.x + c.ex + R - x0) / cell)), j0 = Math.max(0, Math.floor((c.z - c.ez - R - z0) / cell)), j1 = Math.min(this.nz - 1, Math.floor((c.z + c.ez + R - z0) / cell));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell, g = land.height(x, z); if (c.y - c.ey > g + 1.75 || c.y + c.ey < g + 0.3) continue; if (c.kind === 'box') { const L = a0.set(x, clamp(g + 1, c.y - c.ey, c.y + c.ey), z).applyMatrix4(c.inv); if (Math.abs(L.x) > c.hx + R || Math.abs(L.z) > c.hz + R) continue; } else if (Math.hypot(x - c.x, z - c.z) > c.r * (c.kind === 'mesh' ? 0.8 : 1) + R) continue; B[j * this.nx + i] = 1; } }
    for (const inside of [false, true]) for (const [ax, az, bx, bz, y] of world.decks || []) for (let j = 0; j < this.nz; j++) for (let i = 0; i < this.nx; i++) { const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell; if (inside) { if (x > ax && x < bx && z > az && z < bz) B[j * this.nx + i] = 0; } else if (x > ax - 1.3 && x < bx + 1.3 && z > az - 1.3 && z < bz + 0.2 && land.height(x, z) < y - 0.35) B[j * this.nx + i] = 1; } // jetties: walked on, and only from their landward end
    // doors are narrower than the grid is coarse: each is cut through at its exact middle, and people walk through that point
    this.gate = new Map(); for (const d of world.doors || []) { if (d.x < x0 || d.x > x1 || d.z < z0 || d.z > z1 || Math.abs(d.y - land.height(d.x, d.z)) > 0.9) continue; for (let t = -1.1; t <= 1.1; t += 0.1) { const k = this.idx(d.x + d.nx * t, d.z + d.nz * t); if (Math.abs(t) > 0.85) continue; B[k] = 0; this.gate.set(k, [d.x + d.nx * Math.round(t / 0.7) * 0.7, d.z + d.nz * Math.round(t / 0.7) * 0.7]); } }
    this.g = new Float32Array(n); this.from = new Int32Array(n); this.mark = new Uint32Array(n); this.run = 0;
  }
  idx(x, z) { const i = clamp(Math.floor((x - this.x0) / this.c), 0, this.nx - 1), j = clamp(Math.floor((z - this.z0) / this.c), 0, this.nz - 1); return j * this.nx + i; }
  free(k) { if (!this.blocked[k]) return k; const i = k % this.nx, j = (k / this.nx) | 0; for (let r = 1; r < 14; r++) for (let a = -r; a <= r; a++) for (const [p, q] of [[a, -r], [a, r], [-r, a], [r, a]]) { const x = i + p, z = j + q; if (x >= 0 && z >= 0 && x < this.nx && z < this.nz && !this.blocked[z * this.nx + x]) return z * this.nx + x; } return k; }
  line(ax, az, bx, bz) { const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / (this.c * 0.5)); for (let i = 1; i < n; i++) { const t = i / n; if (this.blocked[this.idx(ax + (bx - ax) * t, az + (bz - az) * t)]) return false; } return true; }
  path(ax, az, bx, bz) {
    this.lost = false; if (this.line(ax, az, bx, bz)) return [[bx, bz]]; const s = this.free(this.idx(ax, az)), e = this.free(this.idx(bx, bz)), nx = this.nx, run = ++this.run, heap = [], F = [], ex = e % nx, ez = (e / nx) | 0; const H = (k) => { const a = Math.abs(k % nx - ex), b = Math.abs(((k / nx) | 0) - ez); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    const push = (k, f) => { let i = heap.length; heap.push(k); F.push(f); while (i) { const p = (i - 1) >> 1; if (F[p] <= f) break; heap[i] = heap[p]; F[i] = F[p]; i = p; } heap[i] = k; F[i] = f; }, pop = () => { const r = heap[0], k = heap.pop(), f = F.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && F[c + 1] < F[c]) c++; if (F[c] >= f) break; heap[i] = heap[c]; F[i] = F[c]; i = c; } heap[i] = k; F[i] = f; } return r; };
    this.mark[s] = run; this.g[s] = 0; this.from[s] = -1; push(s, H(s)); let found = false, n = 0;
    while (heap.length && n++ < 30000) { const k = pop(); if (k === e) { found = true; break; } const i = k % nx, j = (k / nx) | 0; for (let q = 0; q < 8; q++) { const a = i + [1, -1, 0, 0, 1, 1, -1, -1][q], b = j + [0, 0, 1, -1, 1, -1, 1, -1][q]; if (a < 0 || b < 0 || a >= nx || b >= this.nz) continue; const m = b * nx + a; if (this.blocked[m]) continue; if (q > 3 && (this.blocked[j * nx + a] || this.blocked[b * nx + i])) continue; const g = this.g[k] + (q > 3 ? 1.414 : 1); if (this.mark[m] !== run || g < this.g[m]) { this.mark[m] = run; this.g[m] = g; this.from[m] = k; push(m, g + H(m)); } } }
    if (!found) { this.lost = true; return [[bx, bz]]; } const pts = [[bx, bz]], hold = [false]; for (let k = this.from[e]; k >= 0; k = this.from[k]) { const q = this.gate.get(k); pts.push(q || [this.x0 + (k % nx + 0.5) * this.c, this.z0 + (((k / nx) | 0) + 0.5) * this.c]); hold.push(!!q); } pts.reverse(); hold.reverse();
    const out = []; let i = 0, x = ax, z = az; while (i < pts.length) { let m = i; while (m < pts.length - 1 && !hold[m]) m++; let k = m; while (k > i && !this.line(x, z, pts[k][0], pts[k][1])) k--; out.push(pts[k]); [x, z] = pts[k]; i = k + 1; } return out;
  }
}
