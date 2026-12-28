// Rain on a height field: thousands of drops run downhill, carry rock from the steep parts and drop it where the ground levels out.
// What is left has gullies, spurs and fans, as real hills do.
import { Rng, clamp } from '../core/util.js';

/** Wears down H (n x n, metres, cells of `cell` metres). drops: how many per cell. Works in slices so that the page stays alive. */
export async function wear(H, n, cell, { drops = 1, life = 56, rate = 0.3, seed = 5, rest = null } = {}) {
  const k = 0.03 / cell, h = new Float32Array(n * n); for (let i = 0; i < h.length; i++) h[i] = H[i] * k;
  const R = 2, B = [], W = []; { let s = 0; for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const w = Math.max(0, R + 0.4 - Math.hypot(x, y)); if (w > 0) { B.push(y * n + x); W.push(w); s += w; } } for (let i = 0; i < W.length; i++) W[i] /= s; }
  const r = new Rng(seed), N = Math.round(n * n * drops), nb = B.length, lim = n - R - 2, INERT = 0.06, CAP = 4, MIN = 0.002, DROP = 0.3, DRY = 0.985, G = 4;
  for (let q = 0; q < N; q++) {
    let x = R + 1 + r.next() * (n - 2 * R - 4), y = R + 1 + r.next() * (n - 2 * R - 4), dx = 0, dy = 0, v = 1, w = 1, s = 0;
    for (let l = 0; l < life; l++) {
      const i = x | 0, j = y | 0, u = x - i, t = y - j, o = j * n + i, a = h[o], b = h[o + 1], c = h[o + n], d = h[o + n + 1], gx = (b - a) * (1 - t) + (d - c) * t, gy = (c - a) * (1 - u) + (d - b) * u, h0 = a * (1 - u) * (1 - t) + b * u * (1 - t) + c * (1 - u) * t + d * u * t;
      dx = dx * INERT - gx * (1 - INERT); dy = dy * INERT - gy * (1 - INERT); const m = Math.sqrt(dx * dx + dy * dy); if (m < 1e-9) break; dx /= m; dy /= m; x += dx; y += dy; if (x < R + 1 || y < R + 1 || x >= lim || y >= lim) break;
      const i1 = x | 0, j1 = y | 0, u1 = x - i1, t1 = y - j1, o1 = j1 * n + i1, h1 = h[o1] * (1 - u1) * (1 - t1) + h[o1 + 1] * u1 * (1 - t1) + h[o1 + n] * (1 - u1) * t1 + h[o1 + n + 1] * u1 * t1, dh = h1 - h0, cap = Math.max(-dh * v * w * CAP, MIN);
      if (s > cap || dh > 0) { const p = dh > 0 ? Math.min(dh, s) : (s - cap) * DROP; s -= p; h[o] += p * (1 - u) * (1 - t); h[o + 1] += p * u * (1 - t); h[o + n] += p * (1 - u) * t; h[o + n + 1] += p * u * t; }
      else { const e = Math.min((cap - s) * rate, -dh * 0.7) * clamp((Math.min(i, j, n - i, n - j) - 4) / 14); for (let z = 0; z < nb; z++) h[o + B[z]] -= e * W[z]; s += e; }
      v = Math.min(3, Math.sqrt(Math.max(0, v * v - dh * G))); w *= DRY;
    }
    if (rest && q % 24000 === 0) await rest(q / N);
  }
  const D = new Float32Array(n * n); for (let i = 0; i < D.length; i++) D[i] = h[i] / k - H[i]; return D; // the change in metres
}
/** Breaks off what stands up like a needle: nothing may rise more than `lim` metres above the mean of its surroundings r cells away. */
export function blunt(H, n, r, lim, times = 2) { for (let q = 0; q < times; q++) for (let j = r; j < n - r; j++) for (let i = r; i < n - r; i++) { const o = j * n + i, a = (H[o - r] + H[o + r] + H[o - r * n] + H[o + r * n]) / 4 + lim; if (H[o] > a) H[o] = a + (H[o] - a) * 0.25; } }
/** Reads a field of m x m at the place (u, v) of 0..1, smoothly (Catmull-Rom). */
export function read(F, m, u, v) {
  const x = clamp(u * (m - 1), 0, m - 1.001), y = clamp(v * (m - 1), 0, m - 1.001), i = x | 0, j = y | 0, a = x - i, b = y - j, c = (p, q, r, s, t) => q + 0.5 * t * (r - p + t * (2 * p - 5 * q + 4 * r - s + t * (3 * (q - r) + s - p))), at = (g, e) => F[clamp(e, 0, m - 1) * m + clamp(g, 0, m - 1)], row = (e) => c(at(i - 1, e), at(i, e), at(i + 1, e), at(i + 2, e), a);
  return c(row(j - 1), row(j), row(j + 1), row(j + 2), b);
}
