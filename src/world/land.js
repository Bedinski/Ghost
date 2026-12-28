// Shaping ground for a mission: ways, and a clear view from every firing position.
import { fbm, ridged, smooth, lerp, clamp } from '../core/util.js';

/** Distance from x, z to a line of points. */
export const along = (P) => (x, z) => { let m = 1e9; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < m) m = d; } return m; };
/** A driven track: the ground h(x, z) evened out along a line of points, eased into the land on both sides. */
export function track(h, P, { wide = 3.6, ease = 14, soft = 9 } = {}) {
  let S = null; const plan = () => { S = []; let o = 0; for (let i = 1; i < P.length; i++) { const [ax, az] = P[i - 1], [bx, bz] = P[i], L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 3)), q = { ax, az, dx: bx - ax, dz: bz - az, L, n, o }; for (let k = 0; k < n; k++) (S.h ||= []).push(h(ax + q.dx * k / n, az + q.dz * k / n)); o += n; S.push(q); } S.h.push(h(...P[P.length - 1])); const N = S.h.length, ring = Math.hypot(P[0][0] - P[P.length - 1][0], P[0][1] - P[P.length - 1][1]) < 1; for (let pass = 0; pass < 2; pass++) { const a = S.h; S.h = a.map((_, i) => { let s = 0, w = 0; for (let k = -soft; k <= soft; k++) { let j = i + k; if (ring) j = (j + (N - 1) * 2) % (N - 1); else if (j < 0 || j >= N) continue; const g = 1 - Math.abs(k) / (soft + 1); s += a[j] * g; w += g; } return s / w; }); } };
  return (x, z, y) => { if (!S) plan(); let m = ease, at = 0; for (const q of S) { const t = clamp(((x - q.ax) * q.dx + (z - q.az) * q.dz) / (q.L * q.L)), d = Math.hypot(x - q.ax - q.dx * t, z - q.az - q.dz * t); if (d < m) { m = d; at = q.o + t * q.n; } } if (m >= ease) return y; const i = Math.floor(at), f = at - i, b = S.h[Math.min(i + 1, S.h.length - 1)]; return lerp(y, S.h[i] + (b - S.h[i]) * f, smooth(ease, wide, m)); };
}
/** Lowers what stands between each nest and the centre, and gives the nest a level place to lie with a slope in front for the bipod. */
export function views(h, x, z, nests, [cx, cz], base, { from = 60, wide = 60, rough = 1 } = {}) {
  for (const n of nests) {
    const L = Math.hypot(n.x - cx, n.z - cz), ux = (n.x - cx) / L, uz = (n.z - cz) / L, px = x - cx, pz = z - cz, a = px * ux + pz * uz, b = Math.abs(-px * uz + pz * ux), front = L - a, ease = smooth(from, from + 85, a), line = lerp(base, n.h, clamp(a / L)) - 1 + ease * (-6 - 12 * Math.sin(clamp(a / L) * Math.PI)) + ease * (fbm(x * 0.03, z * 0.03, 3) * 4 + (ridged(x * 0.05, z * 0.05, 3) - 0.5) * 5) * rough, d = Math.hypot(x - n.x, z - n.z);
    const shelf = n.h + fbm(x * 0.12, z * 0.12, 2) * 0.4 * smooth(4.5, 9, d) + Math.max(0, -front - 3.4) * 0.4 - clamp(front - 0.35, 0, 2.2) * 0.17 - Math.max(0, front - 2.55) * 0.95;
    if (a > from && front > 0) { const cap = Math.max(line, shelf); if (h > cap) h = lerp(h, cap, smooth(wide + 90, wide, b - 40) * smooth(from, from + 30, a)); } if (d < 34) h = lerp(h, Math.max(shelf, line), smooth(34, 12, d));
  } return h;
}
/** Would something tall at x, z stand in the view of a nest? half: metres to either side that matter at the centre; near: how far before the centre the ground must still be seen */
export function inView(nests, [cx, cz], base, half, near = 0) { return (x, z, y, tall) => nests.some((n) => { const L = Math.hypot(n.x - cx, n.z - cz), ux = (n.x - cx) / L, uz = (n.z - cz) / L, px = x - cx, pz = z - cz, a = px * ux + pz * uz, b = Math.abs(-px * uz + pz * ux), t = clamp(a / L); if (a > L + 4 || a < -half) return false; const w = lerp(half, 3.5, t) + 2, k = clamp((a - near) / (L - near)); return b < w + tall * 0.22 && y + tall > lerp(base + 0.8, n.h, k) - 1.5 * t; }); }
/** How high something at x, z may be before it stands in the view of a nest (1e9: as high as it likes). */
export function limit(nests, [cx, cz], base, half, near) { return (x, z, r = 0) => { let m = 1e9; for (const n of nests) { const L = Math.hypot(n.x - cx, n.z - cz), ux = (n.x - cx) / L, uz = (n.z - cz) / L, px = x - cx, pz = z - cz, a = px * ux + pz * uz, b = Math.abs(-px * uz + pz * ux), t = clamp(a / L); if (a > L + r || a < near * 0.4 || b > lerp(half, 5, t) + r) continue; m = Math.min(m, lerp(base, n.y, clamp((a - r - near) / (L - near))) - 2.2); } return m; }; }
/** The same dressing for every nest: things a little in front and to the sides, never in the line of fire. put(x, z, i) */
export function around(n, [cx, cz], spots, put) { const L = Math.hypot(n.x - cx, n.z - cz), ux = (cx - n.x) / L, uz = (cz - n.z) / L; spots.forEach(([f, s, ...q], i) => put(n.x + ux * f - uz * s, n.z + uz * f + ux * s, i, q)); }
/** Raises the land towards each nest so that it lies on a hill and not on a post. slope: metres down per metre out */
export function mounds(h, x, z, nests, slope = 0.42, rough = 8) { for (const n of nests) { const d = Math.hypot(x - n.x, z - n.z), q = n.h - Math.max(0, d - 10) * (n.slope || slope) + (d > 24 ? (ridged(x * 0.02 + n.x, z * 0.02, 4) - 0.5) * rough * 2 * smooth(24, 70, d) : 0); if (q > h) h = lerp(h, q, smooth(0, 9, q - h)); } return h; }
