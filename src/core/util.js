// Small maths used everywhere: seeded randomness, noise, easing, springs, flat quaternion helpers.
import * as THREE from 'three';

export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (a, b, rate, dt) => a + (b - a) * (1 - Math.exp(-rate * dt));
export const wrapPi = (a) => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const dampAngle = (a, b, rate, dt) => a + wrapPi(b - a) * (1 - Math.exp(-rate * dt));
export const turnToward = (a, b, maxStep) => a + clamp(wrapPi(b - a), -maxStep, maxStep);
export const DEG = Math.PI / 180;
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class Rng {
  constructor(seed = 1) { this.s = (seed >>> 0) || 1; }
  next() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  pick(l) { return l[Math.floor(this.next() * l.length) % l.length]; }
  chance(p) { return this.next() < p; }
  gauss() { return Math.sqrt(-2 * Math.log(1 - this.next())) * Math.cos(6.283185 * this.next()); }
}
export const rnd = new Rng(Date.now() & 0xffffff);

// Value-gradient noise on a fixed lattice; same answer for the same place every time.
const P = new Uint8Array(512);
{ const r = new Rng(1337), a = Array.from({ length: 256 }, (_, i) => i); for (let i = 255; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } for (let i = 0; i < 512; i++) P[i] = a[i & 255]; }
const G = []; for (let i = 0; i < 16; i++) G.push([Math.cos(i * Math.PI / 8), Math.sin(i * Math.PI / 8)]);
export function noise2(x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, X = xi & 255, Y = yi & 255;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const g = (ix, iy, dx, dy) => { const q = G[P[P[(X + ix) & 255] + ((Y + iy) & 255)] & 15]; return q[0] * dx + q[1] * dy; };
  const a = g(0, 0, fx, fy), b = g(1, 0, fx - 1, fy), c = g(0, 1, fx, fy - 1), d = g(1, 1, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export function fbm(x, y, oct = 5, gain = 0.5, lac = 2.03) { let s = 0, a = 1, n = 0; for (let i = 0; i < oct; i++) { s += a * noise2(x + i * 17.3, y - i * 9.1); n += a; a *= gain; x *= lac; y *= lac; } return s / n; }
export function ridged(x, y, oct = 5, gain = 0.5, lac = 2.07) { let s = 0, a = 1, n = 0, w = 1; for (let i = 0; i < oct; i++) { let v = 1 - Math.abs(noise2(x + i * 31.7, y + i * 11.9)); v *= v * w; w = clamp(v * 1.8); s += v * a; n += a; a *= gain; x *= lac; y *= lac; } return s / n; }

// Critically damped or springy scalar, for camera, recoil and UI.
export class Spring {
  constructor(k = 120, d = 18, x = 0) { this.k = k; this.d = d; this.x = x; this.v = 0; this.to = x; }
  step(dt) { const n = Math.max(1, Math.ceil(dt / 0.008)); const h = dt / n; for (let i = 0; i < n; i++) { this.v += (this.k * (this.to - this.x) - this.d * this.v) * h; this.x += this.v * h; } return this.x; }
  kick(v) { this.v += v; }
}

// Quaternions in flat arrays [x,y,z,w] at offset; used by the rig where objects would be wasteful.
export const Q = {
  mul(o, oi, a, ai, b, bi) {
    const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
    o[oi] = ax * bw + aw * bx + ay * bz - az * by; o[oi + 1] = ay * bw + aw * by + az * bx - ax * bz; o[oi + 2] = az * bw + aw * bz + ax * by - ay * bx; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
  },
  nlerp(o, oi, a, ai, b, bi, t) {
    const s = a[ai] * b[bi] + a[ai + 1] * b[bi + 1] + a[ai + 2] * b[bi + 2] + a[ai + 3] * b[bi + 3] < 0 ? -t : t, k = 1 - t;
    let x = a[ai] * k + b[bi] * s, y = a[ai + 1] * k + b[bi + 1] * s, z = a[ai + 2] * k + b[bi + 2] * s, w = a[ai + 3] * k + b[bi + 3] * s; const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w || 1);
    o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l;
  },
  rot(o, oi, q, qi, x, y, z) {
    const qx = q[qi], qy = q[qi + 1], qz = q[qi + 2], qw = q[qi + 3], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
    o[oi] = x + qw * tx + qy * tz - qz * ty; o[oi + 1] = y + qw * ty + qz * tx - qx * tz; o[oi + 2] = z + qw * tz + qx * ty - qy * tx;
  },
  arc(o, oi, ax, ay, az, bx, by, bz) { // smallest turn from a to b
    const la = 1 / (Math.hypot(ax, ay, az) || 1), lb = 1 / (Math.hypot(bx, by, bz) || 1); ax *= la; ay *= la; az *= la; bx *= lb; by *= lb; bz *= lb;
    let w = 1 + ax * bx + ay * by + az * bz, x, y, z;
    if (w < 1e-5) { if (Math.abs(ax) > Math.abs(az)) { x = -ay; y = ax; z = 0; } else { x = 0; y = -az; z = ay; } w = 0; } else { x = ay * bz - az * by; y = az * bx - ax * bz; z = ax * by - ay * bx; }
    const l = 1 / Math.sqrt(x * x + y * y + z * z + w * w); o[oi] = x * l; o[oi + 1] = y * l; o[oi + 2] = z * l; o[oi + 3] = w * l;
  },
};

// Closest approach of a ray to a segment (capsule tests). Returns {t, d2} with t along the ray.
export function raySegment(ox, oy, oz, dx, dy, dz, ax, ay, az, bx, by, bz, out) {
  const ux = bx - ax, uy = by - ay, uz = bz - az, wx = ox - ax, wy = oy - ay, wz = oz - az;
  const b = dx * ux + dy * uy + dz * uz, c = ux * ux + uy * uy + uz * uz, d = dx * wx + dy * wy + dz * wz, e = ux * wx + uy * wy + uz * wz, D = c - b * b;
  let s = D > 1e-9 ? (e - b * d) / D : 0; s = clamp(s); let t = b * s - d; if (t < 0) { t = 0; s = clamp(e / (c || 1)); }
  const px = wx + dx * t - ux * s, py = wy + dy * t - uy * s, pz = wz + dz * t - uz * s; out.t = t; out.s = s; out.d2 = px * px + py * py + pz * pz; return out;
}

export const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
