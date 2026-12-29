// Finds where a mission begins: out of sight of the camp, and with a proven way on foot from there to the firing position.
import * as THREE from 'three';
const { hypot } = Math;
const p = new THREE.Vector3(), q = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), CELL = 1.25, R = 76, N = Math.ceil(R / CELL), W = 2 * N + 1;
/** Every place a person can walk to from the firing position, with the length of the way and the next step back. */
function flood(world, land, n, bounds) {
  const cost = new Float32Array(W * W).fill(Infinity), len = new Float32Array(W * W), y = new Float32Array(W * W), from = new Int32Array(W * W).fill(-1), done = new Uint8Array(W * W), heap = [];
  const push = (c, i) => { let k = heap.length; heap.push([c, i]); while (k) { const u = (k - 1) >> 1; if (heap[u][0] <= c) break; heap[k] = heap[u]; k = u; } heap[k] = [c, i]; };
  const pop = () => { const top = heap[0], e = heap.pop(); if (heap.length) { let k = 0; for (;;) { let c = 2 * k + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= e[0]) break; heap[k] = heap[c]; k = c; } heap[k] = e; } return top; };
  const s = N * W + N; cost[s] = 0; y[s] = n.y ?? world.floor(n.x, n.z, land.height(n.x, n.z) + 1); push(0, s);
  while (heap.length) {
    const [, i] = pop(); if (done[i]) continue; done[i] = 1; const cx = i % W, cz = (i / W) | 0;
    for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
      const X = cx + dx, Z = cz + dz; if ((!dx && !dz) || X < 0 || Z < 0 || X >= W || Z >= W) continue; const j = Z * W + X; if (done[j]) continue;
      const x = n.x + (X - N) * CELL, z = n.z + (Z - N) * CELL, far = hypot(X - N, Z - N) * CELL; if (far > R || hypot(x, z) > bounds - 6 || world.inWater(x, z)) continue;
      const step = CELL * hypot(dx, dz), l = land.height(x, z), f = world.floor(x, z, y[i] + 0.1, 0.5), soil = f - l < 0.25, up = land.normal(x, z, q).y; if (Math.abs(f - y[i]) > (soil ? step * 0.95 : 0.55) || (soil && up < 0.72)) continue;
      p.set(x, f, z); world.push(p, 0.4, 1.8, 0.45); const off = hypot(p.x - x, p.z - z); if (off > (far < 4 ? 0.5 : 0.2)) continue;
      const c = cost[i] + step * (1 + (soil ? 2.5 * (1 - up) : 0) + off * 3); if (c < cost[j]) { cost[j] = c; len[j] = len[i] + step; y[j] = f; from[j] = i; push(c, j); }
    }
  }
  return { done, len, y, from };
}
export function approach(world, land, m, n) {
  const F = flood(world, land, n, m.bounds || 560), c = m.center || [0, 0], home = F.y[N * W + N], list = [], at = (i) => [n.x + (i % W - N) * CELL, n.z + (((i / W) | 0) - N) * CELL];
  // can he simply walk towards the marker?
  const direct = (i) => { const X = i % W - N, Z = ((i / W) | 0) - N, k = Math.ceil(hypot(X, Z) * 1.5); let last = F.y[i]; for (let t = 1; t < k; t++) { const j = (Math.round(Z * (1 - t / k)) + N) * W + Math.round(X * (1 - t / k)) + N; if (!F.done[j] || Math.abs(F.y[j] - last) > 1.7) return false; last = F.y[j]; } return true; };
  for (let i = 0; i < W * W; i++) { if (!F.done[i]) continue; const [x, z] = at(i), r = hypot(x - n.x, z - n.z); if (r < 36 || r > 72 || F.len[i] > 105) continue; const way = F.len[i] / r - 1, away = hypot(x - c[0], z - c[1]) - hypot(n.x - c[0], n.z - c[1]); list.push({ i, x, z, r, y: F.y[i], q: Math.max(0, way - 0.08) * 6 + Math.abs(r - 56) * 0.03 + Math.max(0, 20 - away) * 0.04 + Math.max(0, home - F.y[i]) * 0.02 }); }
  list.sort((s, t) => s.q - t.q); let best = null;
  const eye = [[0, 0], [60, 0], [-60, 0], [0, 45], [0, -45]].map(([dx, dz]) => [c[0] + dx, land.height(c[0] + dx, c[1] + dz) + 7, c[1] + dz]);
  for (let k = 0, tried = 0; k < list.length && tried < 160; k += Math.max(1, Math.floor(list.length / 900))) { const s = list[k]; if (best && s.q >= best.q) break; tried++; s.direct = direct(s.i); s.seen = 0; s.tight = 0; for (let t = 0; t < 12; t++) { const u = t * Math.PI / 6; for (const [far, free] of [[3, 0.9], [6, 2.2]]) s.tight += Math.max(0, land.height(s.x + Math.sin(u) * far, s.z + Math.cos(u) * far) - s.y - free); } s.q += Math.min(8, s.tight * 0.35); b.set(s.x, s.y + 1.6, s.z); for (const e of eye) if (world.sees(a.set(...e), b)) s.seen++; s.q += s.seen * 0.8 + (s.direct ? 0 : 3); if (!best || s.q < best.q) best = s; }
  if (!best) return null; const way = []; for (let i = best.i; i >= 0; i = F.from[i]) way.push(at(i)); const t = way[Math.min(way.length - 1, 7)]; return { x: best.x, y: best.y, z: best.z, yaw: Math.atan2(t[0] - best.x, t[1] - best.z), way, direct: best.direct, seen: best.seen, tight: best.tight, walk: F.len[best.i] };
}
/** For the map in tools/around.js: can this point be reached from the firing position? */
export function approachMap(world, land, m, n) { const F = flood(world, land, n, m.bounds || 560); return (x, z) => { const X = Math.round((x - n.x) / CELL) + N, Z = Math.round((z - n.z) / CELL) + N; return X >= 0 && Z >= 0 && X < W && Z < W && !!F.done[Z * W + X]; }; }
