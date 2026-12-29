// Bodies that move: clips, blending, limbs that reach, and a body that goes limp and still tries.
// Every bone keeps its turn relative to a T-pose in the body's own frame (facing +z), so one set of clips fits every figure.
import * as THREE from 'three';
import { Q, clamp } from '../core/util.js';

const BASE = import.meta.env.BASE_URL;
export const B = { hips: 0, spine1: 1, spine2: 2, chest: 3, neck: 4, head: 5, lSho: 6, lArm: 7, lFore: 8, lHand: 9, lFing: 10, rSho: 11, rArm: 12, rFore: 13, rHand: 14, rFing: 15, lLeg: 16, lShin: 17, lFoot: 18, lToe: 19, rLeg: 20, rShin: 21, rFoot: 22, rToe: 23 };
/** Helper bones for the skin alone (made in pack.py): half a shoulder, elbow, hip, knee; the turn of a forearm; an upper arm without its turn; the outer half of the fingers. HAND_TO: the real bone each stands for. */
export const NS = 38, HAND_TO = [7, 12, 8, 13, 16, 20, 17, 21, 8, 13, 7, 12, 10, 15], real = (b) => (b < 24 ? b : HAND_TO[b - 24]);
export const NB = 24, PARENT = [-1, 0, 1, 2, 3, 4, 3, 6, 7, 8, 9, 3, 11, 12, 13, 14, 0, 16, 17, 18, 0, 20, 21, 22];
const SWAP = [[6, 11], [7, 12], [8, 13], [9, 14], [10, 15], [16, 20], [17, 21], [18, 22], [19, 23]];
const UPPER = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], ARMS = [6, 7, 8, 9, 10, 11, 12, 13, 14, 15];

export const Moves = {
  clips: null, data: null,
  async load() { if (this.clips) return this; const [m, b] = await Promise.all([fetch(`${BASE}art/moves.json`).then((r) => r.json()), fetch(`${BASE}art/moves.bin`).then((r) => r.arrayBuffer())]); this.meta = m; this.clips = m.clips; this.data = new Int16Array(b); this.fps = m.fps; return this; },
  has(n) { return !!this.clips[n]; },
  length(n) { return this.clips[n].frames / this.fps; },
  /** Writes the pose at time t into { root (3), q (24 x 4) } */
  sample(n, t, out, flip) {
    const c = this.clips[n], D = this.data, W = 3 + NB * 4; let f = t * this.fps, i, j; if (c.kind === 'once') { f = clamp(f, 0, c.frames - 1); i = Math.floor(f); j = Math.min(i + 1, c.frames - 1); } else { f = ((f % c.frames) + c.frames) % c.frames; i = Math.floor(f) % c.frames; j = (i + 1) % c.frames; }
    const w = f - Math.floor(f), a = c.at + i * W, b = c.at + j * W, r = out.root, q = out.q; for (let k = 0; k < 3; k++) r[k] = (D[a + k] * (1 - w) + D[b + k] * w) / 4000;
    for (let k = 0; k < NB; k++) { const o = k * 4, p = a + 3 + o, s = b + 3 + o; const dt = D[p] * D[s] + D[p + 1] * D[s + 1] + D[p + 2] * D[s + 2] + D[p + 3] * D[s + 3], u = dt < 0 ? -w : w, v = 1 - w; let x = D[p] * v + D[s] * u, y = D[p + 1] * v + D[s + 1] * u, z = D[p + 2] * v + D[s + 2] * u, e = D[p + 3] * v + D[s + 3] * u; const l = 1 / Math.sqrt(x * x + y * y + z * z + e * e); q[o] = x * l; q[o + 1] = y * l; q[o + 2] = z * l; q[o + 3] = e * l; }
    if (flip) { r[0] = -r[0]; for (const [a, b] of SWAP) for (let k = 0; k < 4; k++) { const s = q[a * 4 + k]; q[a * 4 + k] = q[b * 4 + k]; q[b * 4 + k] = s; } for (let k = 0; k < NB; k++) { q[k * 4 + 1] = -q[k * 4 + 1]; q[k * 4 + 2] = -q[k * 4 + 2]; } } // left becomes right
    return out;
  },
};
export const makePose = () => ({ root: new Float32Array(3), q: new Float32Array(NB * 4) });
const blend = (o, a, b, t, list) => { if (!list) { for (let k = 0; k < 3; k++) o.root[k] = a.root[k] + (b.root[k] - a.root[k]) * t; for (let k = 0; k < NB; k++) Q.nlerp(o.q, k * 4, a.q, k * 4, b.q, k * 4, t); } else for (const k of list) Q.nlerp(o.q, k * 4, a.q, k * 4, b.q, k * 4, t); return o; };
const tq = new Float32Array(8), tv = new Float32Array(6), pa = makePose(), pb = makePose();

// particles of the loose body: [bone whose joint it is]
const PT = [B.lLeg, B.rLeg, B.lShin, B.rShin, B.lFoot, B.rFoot, B.lToe, B.rToe, B.lArm, B.rArm, B.lFore, B.rFore, B.lHand, B.rHand, B.neck, B.head], NP = 17; // 16: top of the head
const PR = [0.11, 0.11, 0.065, 0.065, 0.05, 0.05, 0.035, 0.035, 0.09, 0.09, 0.05, 0.05, 0.045, 0.045, 0.08, 0.1, 0.09], PM = [3, 3, 1.4, 1.4, 1, 1, 0.8, 0.8, 3, 3, 1, 1, 0.7, 0.7, 2.4, 1.6, 1.4];
const STICK = [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [5, 7], [8, 9], [8, 10], [9, 11], [10, 12], [11, 13], [0, 8], [1, 9], [0, 9], [1, 8], [14, 8], [14, 9], [14, 15], [15, 16], [14, 0], [14, 1]];
const KEEP = [[0, 4, 0.62], [1, 5, 0.62], [8, 12, 0.42], [9, 13, 0.42], [2, 3, 0.2], [15, 0, 0.82], [15, 1, 0.82], [16, 8, 0.75], [16, 9, 0.75], [2, 8, 0.72], [3, 9, 0.72], [2, 9, 0.66], [3, 8, 0.66], [2, 6, 0.8], [3, 7, 0.8], [12, 0, 0.18], [13, 1, 0.18]]; // may not fold closer than this share of their T-pose reach

export class Body {
  /** fig: { bind: joints as modelled, align: [quat], off: offsets in T-pose, tall, scale (leg length against the clips) , top: head height above head joint } */
  constructor(fig) {
    this.fig = fig; this.pos = new THREE.Vector3(); this.yaw = 0; this.lean = [0, 0]; this.pose = makePose(); this.from = makePose(); this.fromW = 0; this.fromRate = 0;
    this.base = { name: 'idle', t: 0, rate: 1 }; this.old = null; this.fade = 1; this.fadeRate = 4; this.up = null; this.upW = 0; this.upTo = 0; this.upRate = 5;
    this.jp = new Float32Array(NB * 3); this.jq = new Float32Array(NB * 4); this.top = new Float32Array(3); this.bones = new Float32Array(16 * 10 * 4); this.tex = new THREE.DataTexture(this.bones, 16, 10, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true;
    const self = this; this.skeleton = { boneTexture: this.tex, bones: [], boneInverses: [], boneMatrices: this.bones, frame: -1, update() { self.tex.needsUpdate = true; }, computeBoneTexture() { return this; }, dispose() { self.tex.dispose(); } };
    this.twist = new Float32Array(NB * 3); this.twistV = new Float32Array(NB * 3); this.flinchy = false; this.aim = { yaw: 0, pitch: 0, w: 0 }; this.look = { yaw: 0, pitch: 0 }; this.reach = [null, null]; this.curl = [0.35, 0.35]; this.loose = null; this.gone = new Uint8Array(NB); this.mute = {}; this.speedNow = 0;
  }
  dispose() { this.tex.dispose(); }

  play(name, { fade = 0.25, rate = 1, at = 0, sync = false, flip = false, again = false } = {}) {
    if (!Moves.has(name)) name = 'idle'; if (this.base.name === name && !!this.base.flip === flip && !again) { this.base.rate = rate; return; } const c = Moves.clips[name], o = this.base, oc = Moves.clips[o.name]; let t = at; if (sync && c.kind === 'gait' && oc.kind === 'gait') t = ((o.t * Moves.fps / oc.frames) % 1) * c.frames / Moves.fps;
    void o; this.old = null; this.fade = 1; this.ease(fade); this.base = { name, t, rate, flip };
  }
  /** Something else for spine and arms (or arms alone) while the legs carry on. */
  over(name, { fade = 0.25, rate = 1, arms = false, at = 0, flip = false } = {}) { this.upRate = 1 / Math.max(0.01, fade); if (!name) { this.upTo = 0; return; } if (!Moves.has(name)) return; if (!this.up || this.up.name !== name) { if (this.up && this.upW > 0.05) this.ease(fade); this.up = { name, t: at, rate, arms, flip }; } this.up.arms = arms; this.up.rate = rate; this.upTo = 1; }
  /** The next movement takes over at once, and what is left of the last one (how far off each bone is, and how fast it was turning) dies away smoothly on top of it. So nothing stops dead, and nobody floats between two poses. */
  ease(time) { const H = this.hist; if (time <= 0) { this.pend = 0; if (H) { H.t = H.T = 0; H.n = 0; } } else this.pend = Math.max(this.pend || 0, time * 1.35); }
  settle(dt) {
    const P = this.pose, H = this.hist || (this.hist = { a: makePose(), b: makePose(), dt: 0, n: 0, ax: new Float32Array((NB + 1) * 3), x: new Float32Array(NB + 1), v: new Float32Array(NB + 1), t: 0, T: 0 });
    if (this.pend) {
      if (H.n > 0) { // a: a moment ago, b: before that
        H.t = 0; H.T = this.pend; const off = (o, k) => { const q = o.q, n = P.q, i = k * 4, x = -n[i], y = -n[i + 1], z = -n[i + 2], w = n[i + 3], a = q[i], b = q[i + 1], c = q[i + 2], d = q[i + 3]; let X = d * x + a * w + b * z - c * y, Y = d * y - a * z + b * w + c * x, Z = d * z + a * y - b * x + c * w, W = d * w - a * x - b * y - c * z; if (W < 0) { X = -X; Y = -Y; Z = -Z; W = -W; } tv[0] = X; tv[1] = Y; tv[2] = Z; return 2 * Math.atan2(Math.hypot(X, Y, Z), W); };
        for (let k = 0; k < NB; k++) { const x0 = off(H.a, k), l = Math.hypot(tv[0], tv[1], tv[2]), o = k * 3; if (l < 1e-5) { H.x[k] = H.v[k] = 0; continue; } const ax = tv[0] / l, ay = tv[1] / l, az = tv[2] / l; H.ax[o] = ax; H.ax[o + 1] = ay; H.ax[o + 2] = az; H.x[k] = x0; let v = 0; if (H.n > 1 && H.dt > 1e-4) { const x1 = off(H.b, k), m = Math.hypot(tv[0], tv[1], tv[2]) || 1; v = (x0 - x1 * (tv[0] * ax + tv[1] * ay + tv[2] * az) / m) / H.dt; } H.v[k] = clamp(v, -12, 0); }
        const a = H.a.root, b = H.b.root, r = P.root, dx = a[0] - r[0], dy = a[1] - r[1], dz = a[2] - r[2], l = Math.hypot(dx, dy, dz), o = NB * 3; H.x[NB] = l; if (l > 1e-5) { H.ax[o] = dx / l; H.ax[o + 1] = dy / l; H.ax[o + 2] = dz / l; H.v[NB] = H.n > 1 && H.dt > 1e-4 ? clamp(((a[0] - b[0]) * dx + (a[1] - b[1]) * dy + (a[2] - b[2]) * dz) / l / H.dt, -4, 0) : 0; }
      } this.pend = 0;
    }
    if (H.t < H.T) {
      H.t += dt; for (let k = 0; k <= NB; k++) {
        const x0 = H.x[k], v0 = H.v[k]; if (x0 < 1e-5) continue; let T = H.T; if (v0 < 0) T = Math.min(T, -5 * x0 / v0); const t = H.t; if (t >= T) continue; const a0 = Math.max(0, (-8 * v0 * T - 20 * x0) / (T * T)), A = -(a0 * T * T + 6 * v0 * T + 12 * x0) / (2 * T ** 5), B_ = (3 * a0 * T * T + 16 * v0 * T + 30 * x0) / (2 * T ** 4), C = -(3 * a0 * T * T + 12 * v0 * T + 20 * x0) / (2 * T ** 3), x = ((((A * t + B_) * t + C) * t + a0 / 2) * t + v0) * t + x0, o = k * 3;
        if (k === NB) { P.root[0] += H.ax[o] * x; P.root[1] += H.ax[o + 1] * x; P.root[2] += H.ax[o + 2] * x; } else { const n = Math.sin(x / 2), d = Body.t4; tq[0] = H.ax[o] * n; tq[1] = H.ax[o + 1] * n; tq[2] = H.ax[o + 2] * n; tq[3] = Math.cos(x / 2); Q.mul(d, 0, tq, 0, P.q, k * 4); P.q[k * 4] = d[0]; P.q[k * 4 + 1] = d[1]; P.q[k * 4 + 2] = d[2]; P.q[k * 4 + 3] = d[3]; }
      }
    }
    if (dt > 0) { const n = H.b; H.b = H.a; H.a = n; n.root.set(P.root); n.q.set(P.q); H.dt = dt; H.n = Math.min(2, H.n + 1); }
  }
  /** Ease out of whatever the body looks like this instant. */
  freeze(time = 0.3) { // the snapshot is kept in the body's own frame
    const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), x = this.jp[0] - this.pos.x, y = this.jp[1] - this.pos.y, z = this.jp[2] - this.pos.z, k = this.fig.scale; this.from.root[0] = (x * c + z * s) / k; this.from.root[1] = (y - (this.fig.lift || 0)) / k; this.from.root[2] = (-x * s + z * c) / k; tq[0] = 0; tq[1] = Math.sin(-this.yaw / 2); tq[2] = 0; tq[3] = Math.cos(-this.yaw / 2); for (let i = 0; i < NB; i++) Q.mul(this.from.q, i * 4, tq, 0, this.jq, i * 4); this.fromW = 1; this.fromRate = 1 / Math.max(0.01, time); this.old = null; this.fade = 1; this.ease(0); this.soles = null;
  }
  done() { const c = Moves.clips[this.base.name]; return c.kind === 'once' && this.base.t * Moves.fps >= c.frames - 1; }
  progress() { return this.base.t * Moves.fps / Moves.clips[this.base.name].frames; }
  /** A jolt: turns bones about an axis (world) and lets them spring back. */
  jolt(bone, ax, ay, az, amount) { const c = Math.cos(-this.yaw), s = Math.sin(-this.yaw), x = ax * c + az * s, z = -ax * s + az * c; let b = bone, k = amount; for (let n = 0; n < 4 && b >= 0; n++) { const o = b * 3; this.twistV[o] += x * k; this.twistV[o + 1] += ay * k; this.twistV[o + 2] += z * k; k *= 0.55; b = PARENT[b]; } this.flinchy = true; }

  update(dt) {
    if (this.loose) { this.stepLoose(dt); return; }
    const b = this.base, P = this.pose; b.t += dt * b.rate; Moves.sample(b.name, b.t, P, b.flip); P.root[1] += this.rests(b);
    if (this.old) { this.fade += dt * this.fadeRate; if (this.fade >= 1) this.old = null; else { this.old.t += dt * this.old.rate; Moves.sample(this.old.name, this.old.t, pa, this.old.flip); pa.root[1] += this.rests(this.old); const t = this.fade * this.fade * (3 - 2 * this.fade); blend(P, pa, P, t); } }
    if (this.up) { this.upW = clamp(this.upW + Math.sign(this.upTo - this.upW) * dt * this.upRate); if (this.upW <= 0 && !this.upTo) this.up = null; else { this.up.t += dt * this.up.rate; Moves.sample(this.up.name, this.up.t, pb, this.up.flip); const t = this.upW * this.upW * (3 - 2 * this.upW); this.levelled(P, pb, this.up.arms); blend(P, P, pb, t, this.up.arms ? ARMS : UPPER); } }
    if (this.fromW > 0) { this.fromW -= dt * this.fromRate; if (this.fromW > 0) { const t = this.fromW * this.fromW * (3 - 2 * this.fromW); blend(P, P, this.from, t); } }
    this.settle(dt); this.solve(dt);
  }
  /** The clips were made for one body, and these wear boots, pouches and packs: how much higher the hips must be so that this figure's own skin rests on the ground. One value for a loop, a row of them for a movement that happens once. */
  rests(b) {
    const F = this.fig, G = F.rest; if (!G) return 0; let r = G.get(b.name);
    if (!r) {
      const c = Moves.clips[b.name], once = c.kind === 'once', n = once ? 10 : 6, g = F.lods[2] || F.lods[0], X = g.attributes.position.array, I = g.attributes.skinIndex.array, W = g.attributes.skinWeight.array, C = g.attributes.aCut.array, t = Body.probe?.fig === F ? Body.probe : (Body.probe = new Body({ ...F, rest: null })), M = t.bones, ys = []; r = new Float32Array(once ? n : 1); let low = 9; t.fig.rest = null; t.old = null; t.pos.set(0, 0, 0); t.yaw = 0; t.base = { name: b.name, t: 0, rate: 0 };
      for (let i = 0; i < n; i++) {
        t.base.t = once ? i / (n - 1) * (c.frames - 1) / Moves.fps : i / n * c.frames / Moves.fps; t.update(0); ys.length = 0;
        for (let v = 0; v < X.length / 3; v++) { const l = Math.round(C[v * 2] / 40); if (l === 2 || l === 3) continue; let y = 0; for (let k = v * 4; k < v * 4 + 4; k++) { if (!W[k]) break; const m = I[k] * 16; y += (M[m + 1] * X[v * 3] + M[m + 5] * X[v * 3 + 1] + M[m + 9] * X[v * 3 + 2] + M[m + 13]) * W[k] / 255; } if (y < 0.25) ys.push(y); }
        ys.sort((p, q) => p - q); const y = ys.length ? ys[Math.floor(Math.min(ys.length - 1, X.length / 3 * (t.jp[1] < 0.35 ? 0.034 : 0.006)))] : 0; if (once) r[i] = -y / F.scale; else low = Math.min(low, y); } if (!once) r[0] = -(low === 9 ? 0 : low) / F.scale; G.set(b.name, r); // the odd loose rag may sink in, and pouches do under a man who lies on them
    }
    if (r.length === 1) return r[0]; const x = clamp(b.t * Moves.fps / (Moves.clips[b.name].frames - 1)) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x)); return r[i] + (r[i + 1] - r[i]) * (x - i);
  }
  /** Turns an upper-body pose so that it sits on the hips (or the chest) of the pose below. */
  levelled(P, U, arms) { const r = arms ? 3 : 0, q = tq; q[0] = -U.q[r * 4]; q[1] = -U.q[r * 4 + 1]; q[2] = -U.q[r * 4 + 2]; q[3] = U.q[r * 4 + 3]; Q.mul(q, 4, P.q, r * 4, q, 0); if (!arms) { const y = q[5], w = q[7], l = 1 / (Math.hypot(y, w) || 1); q[4] = 0; q[5] = y * l; q[6] = 0; q[7] = w * l; } const list = arms ? ARMS : UPPER, d = Body.t4; for (const k of list) { Q.mul(d, 0, q, 4, U.q, k * 4); U.q[k * 4] = d[0]; U.q[k * 4 + 1] = d[1]; U.q[k * 4 + 2] = d[2]; U.q[k * 4 + 3] = d[3]; } }

  /** Pose -> joints in the world. */
  solve(dt) {
    const P = this.pose, q = P.q, L = this.look, A = this.aim, d = Body.t4;
    const bend = (k, yaw, pitch) => { const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pitch / 2), sp = Math.sin(pitch / 2); tq[0] = cy * sp; tq[1] = sy * cp; tq[2] = -sy * sp; tq[3] = cy * cp; Q.mul(d, 0, tq, 0, q, k * 4); q[k * 4] = d[0]; q[k * 4 + 1] = d[1]; q[k * 4 + 2] = d[2]; q[k * 4 + 3] = d[3]; };
    if (A.w > 0 && (A.yaw || A.pitch)) { bend(1, A.yaw * 0.33 * A.w, A.pitch * 0.33 * A.w); bend(2, A.yaw * 0.66 * A.w, A.pitch * 0.66 * A.w); for (let k = 3; k < 16; k++) bend(k, A.yaw * A.w, A.pitch * A.w); }
    if (L.yaw || L.pitch) { bend(4, L.yaw * 0.4, L.pitch * 0.4); bend(5, L.yaw, L.pitch); }
    if (this.flinchy) { let any = 0; const T = this.twist, V = this.twistV; for (let i = 0; i < T.length; i++) { V[i] += (-150 * T[i] - 15 * V[i]) * dt; T[i] = clamp(T[i] + V[i] * dt, -0.9, 0.9); any += Math.abs(T[i]) + Math.abs(V[i]) * 0.05; } if (any < 0.01) { this.flinchy = false; T.fill(0); V.fill(0); } for (let k = 0; k < NB; k++) { let x = 0, y = 0, z = 0; for (let p = k; p >= 0; p = PARENT[p]) { x += T[p * 3]; y += T[p * 3 + 1]; z += T[p * 3 + 2]; } const a = Math.hypot(x, y, z); if (a < 1e-4) continue; const s = Math.sin(a / 2) / a; tq[0] = x * s; tq[1] = y * s; tq[2] = z * s; tq[3] = Math.cos(a / 2); Q.mul(d, 0, tq, 0, q, k * 4); q[k * 4] = d[0]; q[k * 4 + 1] = d[1]; q[k * 4 + 2] = d[2]; q[k * 4 + 3] = d[3]; } }
    // into the world
    const y0 = Math.sin(this.yaw / 2), w0 = Math.cos(this.yaw / 2), R = this.jq, S = this.fig.scale; tq[0] = this.lean[0]; tq[1] = 0; tq[2] = this.lean[1]; tq[3] = Math.sqrt(Math.max(0, 1 - tq[0] * tq[0] - tq[2] * tq[2])); tq[4] = 0; tq[5] = y0; tq[6] = 0; tq[7] = w0; Q.mul(d, 0, tq, 0, tq, 4); const f = Body.t5; f.set(d); for (let k = 0; k < NB; k++) Q.mul(R, k * 4, f, 0, q, k * 4);
    Q.rot(tv, 0, f, 0, P.root[0] * S, P.root[1] * S, P.root[2] * S); const p = this.jp; p[0] = this.pos.x + tv[0]; p[1] = this.pos.y + tv[1] + (this.fig.lift || 0); p[2] = this.pos.z + tv[2]; this.chain();
    if (this.feet) { if (this.lying) { this.drape(); this.soles = null; } else this.plant(dt); } if (this.hook) this.hook(this); if (this.busy) this.busy.lead(this, dt); if (this.reach[0]) this.grab(0, this.reach[0]); if (this.reach[1]) this.grab(1, this.reach[1]); this.skin();
  }
  chain(from = 1) { const p = this.jp, R = this.jq, O = this.fig.off; for (let k = from; k < NB; k++) { const a = PARENT[k]; Q.rot(tv, 0, R, a * 4, O[k * 3], O[k * 3 + 1], O[k * 3 + 2]); p[k * 3] = p[a * 3] + tv[0]; p[k * 3 + 1] = p[a * 3 + 1] + tv[1]; p[k * 3 + 2] = p[a * 3 + 2] + tv[2]; } }
  /** Bends a two-bone limb so that its end gets to a place. */
  bendTo(a, b, c, tx, ty, tz, w = 1, pole = null) {
    const p = this.jp, A = a * 3, Bk = b * 3, Ck = c * 3; if (w < 1) { tx = p[Ck] + (tx - p[Ck]) * w; ty = p[Ck + 1] + (ty - p[Ck + 1]) * w; tz = p[Ck + 2] + (tz - p[Ck + 2]) * w; } const ax = p[A], ay = p[A + 1], az = p[A + 2]; let bx = p[Bk] - ax, by = p[Bk + 1] - ay, bz = p[Bk + 2] - az; const cx = p[Ck] - p[Bk], cy = p[Ck + 1] - p[Bk + 1], cz = p[Ck + 2] - p[Bk + 2], l1 = Math.hypot(bx, by, bz), l2 = Math.hypot(cx, cy, cz);
    let dx = tx - ax, dy = ty - ay, dz = tz - az, D = Math.hypot(dx, dy, dz) || 1e-4; const m = clamp(D, Math.abs(l1 - l2) + 0.01, l1 + l2 - 0.002); dx /= D; dy /= D; dz /= D; const u = (l1 * l1 + m * m - l2 * l2) / (2 * m), h = Math.sqrt(Math.max(0, l1 * l1 - u * u)); const k = bx * dx + by * dy + bz * dz; let ex = bx - dx * k, ey = by - dy * k, ez = bz - dz * k, el = Math.hypot(ex, ey, ez); if (pole && el > 1e-3) { const j = pole.x * dx + pole.y * dy + pole.z * dz; let qx = pole.x - dx * j, qy = pole.y - dy * j, qz = pole.z - dz * j; const ql = Math.hypot(qx, qy, qz) || 1; ex = ex / el * (1 - w) + qx / ql * w; ey = ey / el * (1 - w) + qy / ql * w; ez = ez / el * (1 - w) + qz / ql * w; el = Math.hypot(ex, ey, ez); } if (el < 1e-3) { ex = -dz; ey = -1; ez = dx; const kk = ex * dx + ey * dy + ez * dz; ex -= dx * kk; ey -= dy * kk; ez -= dz * kk; el = Math.hypot(ex, ey, ez) || 1; } ex /= el; ey /= el; ez /= el;
    const nx = dx * u + ex * h, ny = dy * u + ey * h, nz = dz * u + ez * h, d = Body.t4; Q.arc(d, 0, bx, by, bz, nx, ny, nz); this.turnBone(a, d); const ex2 = dx * m - nx, ey2 = dy * m - ny, ez2 = dz * m - nz; Q.arc(d, 0, cx, cy, cz, ex2, ey2, ez2); this.turnBone(b, d); p[Bk] = ax + nx; p[Bk + 1] = ay + ny; p[Bk + 2] = az + nz; p[Ck] = ax + dx * m; p[Ck + 1] = ay + dy * m; p[Ck + 2] = az + dz * m;
  }
  turnBone(k, d) { const t = Body.t5; Q.mul(t, 0, d, 0, this.jq, k * 4); const o = k * 4; this.jq[o] = t[0]; this.jq[o + 1] = t[1]; this.jq[o + 2] = t[2]; this.jq[o + 3] = t[3]; }
  after(k) { const p = this.jp, a = PARENT[k], O = this.fig.off; Q.rot(tv, 0, this.jq, a * 4, O[k * 3], O[k * 3 + 1], O[k * 3 + 2]); p[k * 3] = p[a * 3] + tv[0]; p[k * 3 + 1] = p[a * 3 + 1] + tv[1]; p[k * 3 + 2] = p[a * 3 + 2] + tv[2]; }
  /** side 0 left, 1 right. r: { x, y, z, w, q? } the hand's joint goes there, turned like q */
  grab(side, r) { const a = side ? B.rArm : B.lArm; if (this.gone[a + 1]) return; this.bendTo(a, a + 1, a + 2, r.x, r.y, r.z, r.w ?? 1, r.pole); if (r.q) { const J = this.jq, h = (a + 2) * 4, f = (a + 1) * 4, t = Body.t5; Q.nlerp(J, h, J, h, r.q, 0, r.w ?? 1); // the forearm turns along with the hand, or the wrist would wring like a cloth
      t[0] = -J[f]; t[1] = -J[f + 1]; t[2] = -J[f + 2]; t[3] = J[f + 3]; Q.mul(t, 0, t, 0, J, h); const n = Math.hypot(t[0], t[3]) || 1, g = 2 * Math.atan2(t[0] / n, t[3] / n), k = (g > Math.PI ? g - 6.2832 : g < -Math.PI ? g + 6.2832 : g) * 0.3; t[0] = Math.sin(k); t[1] = t[2] = 0; t[3] = Math.cos(k); Q.mul(J, f, J, f, t, 0); } this.after(a + 3); }
  /** Feet follow the ground under them, and a foot that stands stays where it stands: it does not slide when the body turns or drifts, but lets go and takes a small step once it is too far off. this.feet(x, z, y) -> ground height */
  plant(dt) {
    const p = this.jp, g0 = this.pos.y, K = this.soles || (this.soles = [0, 1].map(() => ({ on: false, x: 0, z: 0, yaw: 0, ax: NaN, az: 0, ox: 0, oz: 0, oy: 0, from: 0 }))), S = this.fig.scale, walk = Moves.clips[this.base.name].kind === 'gait', H = Body.hf || (Body.hf = new Float32Array(2)); let any = false;
    for (let i = 0; i < 2; i++) {
      const f = (i ? B.rFoot : B.lFoot) * 3, s = K[i], x = p[f], z = p[f + 2], first = !(s.ax === s.ax), mx = x - s.ax, mz = z - s.az, moved = Math.hypot(mx, mz); s.ax = x; s.az = z; if (this.gone[f / 3]) { s.ox = s.oz = s.oy = 0; s.on = false; H[i] = 0; continue; }
      if (first || moved > 0.35) { s.on = false; s.ox = s.oz = s.oy = s.from = 0; } else if (dt > 0) {
        const low = p[f + 1] - g0 - (this.fig.lift || 0) < (this.fig.sole || 0.08) + 0.045 * S, slow = moved / dt < (walk ? 0.55 : 0.4), stand = low && slow, other = K[1 - i], turn = (a) => a - Math.round(a / 6.28319) * 6.28319;
        if (s.on) { const ox = s.x - x, oz = s.z - z, oy = turn(s.yaw - this.yaw), e = Math.hypot(ox, oz), lim = walk ? 0.17 : other.from > 0 ? 0.24 : 0.11; if (!stand || e > lim || Math.abs(oy) > (other.from > 0 ? 1.1 : 0.55)) { s.on = false; s.from = !walk && stand ? Math.max(0.02, e + Math.abs(oy) * 0.12) : 0; } if (e < 0.3) { s.ox = ox; s.oz = oz; s.oy = oy; } }
        if (!s.on) { const k = Math.exp(-dt / (walk ? 0.075 : 0.085)); s.ox *= k; s.oz *= k; s.oy *= k; const e = Math.hypot(s.ox, s.oz) + Math.abs(s.oy) * 0.12; if (s.from > 0 && e < 0.018) s.from = 0; if (stand && s.from === 0 && (walk || e < 0.03)) { s.on = true; s.x = x + s.ox; s.z = z + s.oz; s.yaw = this.yaw + s.oy; } }
      }
      H[i] = clamp(this.feet(x + s.ox, z + s.oz, g0) - g0, -0.55, 0.55); if (s.from > 0) { const e = clamp((Math.hypot(s.ox, s.oz) + Math.abs(s.oy) * 0.12) / s.from); H[i] += Math.sin(Math.PI * Math.sqrt(1 - e)) * Math.min(0.07, 0.025 + s.from * 0.3); } if (Math.abs(H[i]) > 0.012 || Math.abs(s.ox) + Math.abs(s.oz) > 0.002 || Math.abs(s.oy) > 0.01) any = true;
    }
    if (!any) return; const low = Math.min(H[0], H[1], 0), L = Body.hl || (Body.hl = [0, 0]); for (let i = 0; i < 2; i++) L[i] = p[(i ? B.rFoot : B.lFoot) * 3 + 1] + H[i]; if (low < 0) for (let k = 0; k < NB; k++) p[k * 3 + 1] += low;
    for (let i = 0; i < 2; i++) { const a = i ? B.rLeg : B.lLeg, f = a + 2, s = K[i]; if (this.gone[f]) continue; this.bendTo(a, a + 1, f, p[f * 3] + s.ox, L[i], p[f * 3 + 2] + s.oz); if (Math.abs(s.oy) > 0.004) { const d = Body.t6; d[0] = d[2] = 0; d[1] = Math.sin(s.oy / 2); d[3] = Math.cos(s.oy / 2); this.turnBone(f, d); this.turnBone(f + 1, d); } this.after(f + 1); }
  }
  /** Lying down: trunk, thighs and shins each follow the ground they lie on. */
  drape() {
    const p = this.jp, d = Body.t4, G = (k) => this.feet(p[k * 3], p[k * 3 + 2], this.pos.y) - this.pos.y, g0 = clamp(G(0), -0.4, 0.4), swing = (a, b, from, to, rise) => { const x = p[b * 3] - p[a * 3], y = p[b * 3 + 1] - p[a * 3 + 1], z = p[b * 3 + 2] - p[a * 3 + 2]; Q.arc(d, 0, x, y, z, x, y + clamp(rise, -0.3, 0.3), z); for (let k = from; k <= to; k++) this.turnBone(k, d); };
    p[1] += g0; this.chain(); swing(0, 5, 1, 15, G(5) - g0); this.chain(); for (const l of [16, 20]) { swing(l, l + 1, l, l + 3, G(l + 1) - g0); this.chain(l); swing(l + 1, l + 2, l + 1, l + 3, G(l + 2) - G(l + 1)); } this.chain(16);
  }
  /** Joints -> matrices for the skin. */
  skin() {
    const p = this.jp, R = this.jq, F = this.fig, A = F.align, d = Body.t4, t = Body.t6, S = Body.sq; const c0 = this.curl[0], c1 = this.curl[1];
    for (let k = 0; k < NB; k++) {
      if (k === 10 || k === 15) { const s = k === 10 ? 1 : -1, c = k === 10 ? c0 : c1, a = c * 1.25, e = c * 1.7, i = k === 10 ? 0 : 1; tq[0] = 0; tq[1] = 0; tq[2] = Math.sin(-a * s / 2); tq[3] = Math.cos(a / 2); Q.mul(R, k * 4, R, (k - 1) * 4, tq, 0); // fingers close about the palm, at the knuckles and again halfway
        tq[2] = Math.sin(-e * s / 2); tq[3] = Math.cos(e / 2); Q.mul(t, 0, R, k * 4, tq, 0); Q.mul(d, 0, t, 0, A, k * 4); Q.rot(tv, 0, R, k * 4, F.fold[i * 3], F.fold[i * 3 + 1], F.fold[i * 3 + 2]); const j = k * 3; this.place(36 + i, d, 0, p[j] + tv[0], p[j + 1] + tv[1], p[j + 2] + tv[2], F.mid[i * 3], F.mid[i * 3 + 1], F.mid[i * 3 + 2]); }
      Q.mul(d, 0, R, k * 4, A, k * 4); S[k * 4] = d[0]; S[k * 4 + 1] = d[1]; S[k * 4 + 2] = d[2]; S[k * 4 + 3] = d[3]; this.matrix(k, k, d);
    }
    for (let i = 0; i < 2; i++) { // the helpers
      const a = i ? 12 : 7, l = i ? 20 : 16, rel = (p, c, keep) => { t[0] = -R[p * 4]; t[1] = -R[p * 4 + 1]; t[2] = -R[p * 4 + 2]; t[3] = R[p * 4 + 3]; Q.mul(t, 4, t, 0, R, c * 4); const n = Math.hypot(t[4], t[7]); if (n < 1e-3) { t[0] = 0; t[3] = 1; } else { t[0] = t[4] / n; t[3] = t[7] / n; } if (t[3] < 0) { t[0] = -t[0]; t[3] = -t[3]; } const g = 2 * Math.atan2(t[0], t[3]) * keep; t[0] = Math.sin(g / 2); t[1] = t[2] = 0; t[3] = Math.cos(g / 2); };
      rel(a - 1, a, -0.75); Q.mul(d, 0, R, a * 4, t, 0); Q.mul(S, (34 + i) * 4, d, 0, A, a * 4); this.matrix(34 + i, a, S, (34 + i) * 4);
      rel(a + 1, a + 2, 0.62); Q.mul(d, 0, R, (a + 1) * 4, t, 0); Q.mul(d, 0, d, 0, A, (a + 1) * 4); this.matrix(32 + i, a + 1, d);
      Q.nlerp(d, 0, S, (a - 1) * 4, S, (34 + i) * 4, 0.5); this.matrix(24 + i, a, d); Q.nlerp(d, 0, S, a * 4, S, (a + 1) * 4, 0.5); this.matrix(26 + i, a + 1, d); Q.nlerp(d, 0, S, 0, S, l * 4, 0.5); this.matrix(28 + i, l, d); Q.nlerp(d, 0, S, l * 4, S, (l + 1) * 4, 0.5); this.matrix(30 + i, l + 1, d);
    }
    Q.rot(this.top, 0, R, B.head * 4, 0, F.top, 0.02); this.top[0] += p[15]; this.top[1] += p[16]; this.top[2] += p[17];
  }
  /** Skin matrix n: turned like quaternion d (at j) about the joint k. */
  matrix(n, k, d, j = 0) { const p = this.jp, B_ = this.fig.bind, i = k * 3; this.place(n, d, j, p[i], p[i + 1], p[i + 2], B_[i], B_[i + 1], B_[i + 2]); }
  /** The same about any place: (px, py, pz) in the world is (bx, by, bz) of the model. */
  place(n, d, j, px, py, pz, bx, by, bz) {
    const M = this.bones, x = d[j], y = d[j + 1], z = d[j + 2], w = d[j + 3], o = n * 16;
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y + z * w), m2 = 2 * (x * z - y * w), m4 = 2 * (x * y - z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z + x * w), m8 = 2 * (x * z + y * w), m9 = 2 * (y * z - x * w), m10 = 1 - 2 * (x * x + y * y);
      M[o] = m0; M[o + 1] = m1; M[o + 2] = m2; M[o + 3] = 0; M[o + 4] = m4; M[o + 5] = m5; M[o + 6] = m6; M[o + 7] = 0; M[o + 8] = m8; M[o + 9] = m9; M[o + 10] = m10; M[o + 11] = 0; M[o + 12] = px - (m0 * bx + m4 * by + m8 * bz); M[o + 13] = py - (m1 * bx + m5 * by + m9 * bz); M[o + 14] = pz - (m2 * bx + m6 * by + m10 * bz); M[o + 15] = 1;
  }
  at(k, out) { return out.set(this.jp[k * 3], this.jp[k * 3 + 1], this.jp[k * 3 + 2]); }
  /** A place given in a bone's own frame. */
  on(k, x, y, z, out) { Q.rot(tv, 0, this.jq, k * 4, x, y, z); return out.set(this.jp[k * 3] + tv[0], this.jp[k * 3 + 1] + tv[1], this.jp[k * 3 + 2] + tv[2]); }

  // ---- the loose body ------------------------------------------------------------------------------------------------
  /** world(x, z, y) -> ground height; push(p, r) pushes a point out of solids. */
  drop(world, push, vel) {
    const x = new Float32Array(NP * 3), o = new Float32Array(NP * 3), p = this.jp; for (let i = 0; i < NP; i++) for (let k = 0; k < 3; k++) x[i * 3 + k] = i < 16 ? p[PT[i] * 3 + k] : this.top[k]; o.set(x); if (vel) for (let i = 0; i < NP; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] -= vel[k] / 60; if (this.lastJ && this.lastDt) for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) o[i * 3 + k] -= clamp((p[PT[i] * 3 + k] - this.lastJ[PT[i] * 3 + k]) / this.lastDt, -5, 5) / 60;
    const F = this.fig, rest = Body.restPoints(F), len = STICK.map(([a, b]) => dist(rest, a, b)), keep = KEEP.map(([a, b, s]) => dist(rest, a, b) * s); this.loose = { x, o, len, keep, world, push, acc: 0, calm: 0, time: 0, pull: null, pullW: 0, stiff: new Float32Array(NP).fill(1), still: false, wet: 0 }; return this.loose;
  }
  static restPoints(F) { const j = new Float32Array(NP * 3), a = new Float32Array(NB * 3); for (let k = 1; k < NB; k++) for (let c = 0; c < 3; c++) a[k * 3 + c] = a[PARENT[k] * 3 + c] + F.off[k * 3 + c]; for (let i = 0; i < 16; i++) for (let c = 0; c < 3; c++) j[i * 3 + c] = a[PT[i] * 3 + c]; j[48] = a[15]; j[49] = a[16] + F.top; j[50] = a[17] + 0.02; return j; }
  /** Push the loose body at a point of the world. */
  shove(x, y, z, dx, dy, dz, r = 0.35) { const L = this.loose; if (!L) return; L.still = false; L.calm = 0; for (let i = 0; i < NP; i++) { const a = L.x[i * 3] - x, b = L.x[i * 3 + 1] - y, c = L.x[i * 3 + 2] - z, w = Math.exp(-(a * a + b * b + c * c) / (r * r)) / PM[i] / 60; L.o[i * 3] -= dx * w; L.o[i * 3 + 1] -= dy * w; L.o[i * 3 + 2] -= dz * w; } }
  /** The body tries to take up a clip's pose where it lies. w: strength 0..1 */
  strive(name, w, rate = 1, flip = false) { const L = this.loose; if (!L) return; if (!name || !Moves.has(name)) { L.pull = null; return; } if (!L.pull || L.pull.name !== name) L.pull = { name, t: 0, rate, pose: makePose(), flip }; L.pull.rate = rate; L.pullW = w; }
  stepLoose(dt) {
    const L = this.loose; L.time += dt; if (L.still && !L.pull) return; L.acc = Math.min(L.acc + dt, 0.05); const h = 1 / 60; let moved = 0, stepped = false; if (L.pull) this.targets(L, dt);
    while (L.acc >= h) {
      L.acc -= h; stepped = true; const x = L.x, o = L.o; for (let i = 0; i < NP; i++) { const a = i * 3, drag = 0.988; for (let k = 0; k < 3; k++) { const v = (x[a + k] - o[a + k]) * drag; o[a + k] = x[a + k]; x[a + k] += clamp(v, -0.35, 0.35) - (k === 1 ? 9.8 * h * h : 0); } }
      const settle = L.pull ? clamp(1.25 - ((x[1] + x[4]) / 2 - L.world(x[0], x[2], x[1])) / 0.62, 0.04, 1) : 0; if (L.pull) { // muscles only push one part of the body against another: whatever would carry the whole man along or spin him is taken out again
        const w0 = L.pullW * 0.2 * settle; let mx = 0, mz = 0, cx = 0, cz = 0, turn = 0, size = 1e-4; for (let i = 0; i < NP; i++) { const a = i * 3, w = w0 * L.stiff[i]; mx += (L.goal[a] - x[a]) * w / NP; mz += (L.goal[a + 2] - x[a + 2]) * w / NP; cx += x[a] / NP; cz += x[a + 2] / NP; } for (let i = 0; i < NP; i++) { const a = i * 3, w = w0 * L.stiff[i], rx = x[a] - cx, rz = x[a + 2] - cz; turn += rx * ((L.goal[a + 2] - x[a + 2]) * w - mz) - rz * ((L.goal[a] - x[a]) * w - mx); size += rx * rx + rz * rz; } turn /= size;
        for (let i = 0; i < NP; i++) { const w = w0 * L.stiff[i], a = i * 3, rx = x[a] - cx, rz = x[a + 2] - cz; for (let k = 0; k < 3; k++) { const d = (L.goal[a + k] - x[a + k]) * w - (k === 0 ? mx - turn * rz : k === 2 ? mz + turn * rx : 0); x[a + k] += d; o[a + k] += d * 0.75; } }
      }
      for (let n = 0; n < 7; n++) {
        for (let s = 0; s < STICK.length; s++) stick(x, STICK[s][0], STICK[s][1], L.len[s], 1); for (let s = 0; s < KEEP.length; s++) { const [a, b] = KEEP[s], d = dist(x, a, b); if (d < L.keep[s]) stick(x, a, b, L.keep[s], 0.6); }
        this.hinge(x);
      }
      for (let i = 0; i < NP; i++) { const a = i * 3, g = L.world(x[a], x[a + 2], x[a + 1]) + PR[i]; if (L.push && (i & 1) === (L.odd ? 1 : 0)) L.push(x, a, PR[i]); if (x[a + 1] < g) { const deep = g - x[a + 1]; x[a + 1] = g; const f = Math.min(1, 0.55 + deep * 8); o[a] += (x[a] - o[a]) * f; o[a + 2] += (x[a + 2] - o[a + 2]) * f; o[a + 1] = x[a + 1]; if (deep > 0.03 && L.time < 6) L.thud = Math.max(L.thud || 0, deep); } moved = Math.max(moved, Math.abs(x[a] - o[a]) + Math.abs(x[a + 1] - o[a + 1]) + Math.abs(x[a + 2] - o[a + 2])); } L.odd = !L.odd;
    }
    if (stepped) { L.calm = moved < 0.004 ? L.calm + dt : 0; if (L.calm > 0.7 && !L.pull) L.still = true; } this.fromPoints(L);
  }
  hinge(x) { // knees bend forward, elbows back: judged against the way the pelvis and chest face
    const f = Body.f; frame(x, 0, 1, 14, f); for (const [a, b, c] of [[0, 2, 4], [1, 3, 5]]) { const m = [(x[a * 3] + x[c * 3]) / 2 - x[b * 3], (x[a * 3 + 1] + x[c * 3 + 1]) / 2 - x[b * 3 + 1], (x[a * 3 + 2] + x[c * 3 + 2]) / 2 - x[b * 3 + 2]], d = m[0] * f[6] + m[1] * f[7] + m[2] * f[8]; if (d > 0.01) { const k = (d - 0.01) * 0.5; for (let q = 0; q < 3; q++) { x[b * 3 + q] += f[6 + q] * k; x[a * 3 + q] -= f[6 + q] * k * 0.3; x[c * 3 + q] -= f[6 + q] * k * 0.5; } } }
  }
  /** Where the pulled pose would put each particle, laid over the pelvis as it lies now. */
  targets(L, dt) {
    const T = L.pull; T.t += dt * T.rate; Moves.sample(T.name, T.t, T.pose, T.flip); const f = Body.f; frame(L.x, 0, 1, 14, f); const hx = (L.x[0] + L.x[3]) / 2, hy = (L.x[1] + L.x[4]) / 2, hz = (L.x[2] + L.x[5]) / 2; // heading: along the spine when lying, along the front when upright
    const q = T.pose.q; const ub = Q.rot(tv, 0, q, 0, 0, 1, 0), cu = [tv[0], tv[1], tv[2]]; Q.rot(tv, 0, q, 0, 0, 0, 1); const cf = [tv[0], tv[1], tv[2]], lying = Math.abs(cu[1]) < 0.6; let ax, az, bx, bz; if (lying) { ax = f[3]; az = f[5]; bx = cu[0]; bz = cu[2]; } else { ax = f[6]; az = f[8]; bx = cf[0]; bz = cf[2]; if (Math.hypot(ax, az) < 0.3) { ax = f[3] * -Math.sign(f[7] || 1); az = f[5] * -Math.sign(f[7] || 1); } } void ub;
    const want = Math.atan2(ax, az) - Math.atan2(bx, bz); L.head = L.head === undefined ? want : L.head + Math.atan2(Math.sin(want - L.head), Math.cos(want - L.head)) * 0.05; const y0 = Math.sin(L.head / 2), w0 = Math.cos(L.head / 2), R = Body.tR, P = Body.tP, O = this.fig.off, S = this.fig.scale; tq[0] = 0; tq[1] = y0; tq[2] = 0; tq[3] = w0; for (let k = 0; k < NB; k++) Q.mul(R, k * 4, tq, 0, q, k * 4);
    const g = L.world(hx, hz, hy); P[0] = hx; P[1] = g + T.pose.root[1] * S + (this.fig.lift || 0); P[2] = hz; for (let k = 1; k < NB; k++) { const a = PARENT[k]; Q.rot(tv, 0, R, a * 4, O[k * 3], O[k * 3 + 1], O[k * 3 + 2]); P[k * 3] = P[a * 3] + tv[0]; P[k * 3 + 1] = P[a * 3 + 1] + tv[1]; P[k * 3 + 2] = P[a * 3 + 2] + tv[2]; }
    L.goal ||= new Float32Array(NP * 3); for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) L.goal[i * 3 + k] = P[PT[i] * 3 + k]; Q.rot(tv, 0, R, B.head * 4, 0, this.fig.top, 0.02); for (let k = 0; k < 3; k++) L.goal[48 + k] = P[15 + k] + tv[k]; for (let i = 0; i < NP; i++) { const a = i * 3, gy = L.world(L.goal[a], L.goal[a + 2], L.goal[a + 1] + 0.3) - g; L.goal[a + 1] += gy * clamp(1.2 - (L.goal[a + 1] - g)); }
  }
  /** Loose particles -> joint turns, then the same skinning as ever. */
  fromPoints(L) {
    const x = L.x, R = this.jq, p = this.jp, O = this.fig.off, f = Body.f, d = Body.t4; frame(x, 0, 1, 14, f); quat(f, R, 0); frame(x, 8, 9, 14, f, true); quat(f, R, 3 * 4); // pelvis, chest
    Q.nlerp(R, 4, R, 0, R, 12, 0.33); Q.nlerp(R, 8, R, 0, R, 12, 0.67); for (let k = 0; k < 3; k++) p[k] = (x[k] + x[3 + k]) / 2; Q.rot(tv, 0, R, 0, (O[48] + O[60]) / 2, (O[49] + O[61]) / 2, (O[50] + O[62]) / 2); p[0] -= tv[0]; p[1] -= tv[1]; p[2] -= tv[2];
    const aim = (k, par, to, i) => { // bone k follows its parent, then swings so that joint `to` meets particle i
      for (let c = 0; c < 4; c++) R[k * 4 + c] = R[par * 4 + c]; this.after(k); Q.rot(tv, 0, R, k * 4, O[to * 3], O[to * 3 + 1], O[to * 3 + 2]); Q.arc(d, 0, tv[0], tv[1], tv[2], x[i * 3] - p[k * 3], x[i * 3 + 1] - p[k * 3 + 1], x[i * 3 + 2] - p[k * 3 + 2]); this.turnBone(k, d); };
    this.after(1); this.after(2); this.after(3); aim(4, 3, 5, 15); for (let c = 0; c < 4; c++) R[20 + c] = R[16 + c]; this.after(5); Q.rot(tv, 0, R, 20, 0, this.fig.top, 0.02); Q.arc(d, 0, tv[0], tv[1], tv[2], x[48] - p[15], x[49] - p[16], x[50] - p[17]); this.turnBone(5, d);
    for (const [s, a, e, h] of [[6, 8, 10, 12], [11, 9, 11, 13]]) { aim(s, 3, s + 1, a); aim(s + 1, s, s + 2, e); aim(s + 2, s + 1, s + 3, h); for (const k of [s + 3, s + 4]) { for (let c = 0; c < 4; c++) R[k * 4 + c] = R[(k - 1) * 4 + c]; this.after(k); } }
    for (const [l, kn, an, to] of [[16, 2, 4, 6], [20, 3, 5, 7]]) { aim(l, 0, l + 1, kn); aim(l + 1, l, l + 2, an); aim(l + 2, l + 1, l + 3, to); for (let c = 0; c < 4; c++) R[(l + 3) * 4 + c] = R[(l + 2) * 4 + c]; this.after(l + 3); }
    this.skin(); this.pos.set(p[0], Math.min(p[1], L.world(p[0], p[2], p[1])), p[2]);
  }
  /** Back under control: the present shape eases into the clip. heading: which way the body faces */
  gather(name, fade = 0.6, o = {}) { const f = Body.f, L = this.loose; if (!L) return; frame(L.x, 0, 1, 14, f); const lying = Math.abs(f[4]) < 0.6; this.yaw = o.yaw ?? (lying && o.alongSpine ? Math.atan2(f[3], f[5]) : lying ? Math.atan2(f[3], f[5]) + (f[7] > 0 ? Math.PI : 0) : Math.atan2(f[6], f[8])); this.pos.y = L.world(this.pos.x, this.pos.z, this.jp[1]); this.freeze(fade); this.loose = null; const n = Moves.has(name) ? name : 'idle'; this.base = { name: n, t: o.at || 0, rate: o.rate || 1, flip: !!o.flip }; this.old = null; this.fade = 1; }
  /** Which way is the chest? 1: face up, -1: face down, 0: on the side or upright */
  facing() { Q.rot(tv, 0, this.jq, 12, 0, 0, 1); return tv[1] > 0.45 ? 1 : tv[1] < -0.45 ? -1 : 0; }
  remember(dt) { (this.lastJ ||= new Float32Array(NB * 3)).set(this.jp); this.lastDt = dt; }
}
Body.t4 = new Float32Array(4); Body.t5 = new Float32Array(4); Body.t6 = new Float32Array(8); Body.sq = new Float32Array(NS * 4); Body.f = new Float32Array(9); Body.tR = new Float32Array(NB * 4); Body.tP = new Float32Array(NB * 3);

const dist = (x, a, b) => Math.hypot(x[a * 3] - x[b * 3], x[a * 3 + 1] - x[b * 3 + 1], x[a * 3 + 2] - x[b * 3 + 2]);
function stick(x, a, b, len, k) { const A = a * 3, C = b * 3, dx = x[C] - x[A], dy = x[C + 1] - x[A + 1], dz = x[C + 2] - x[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-5, m = PM[a] + PM[b], e = (d - len) / d * k, u = e * PM[b] / m, v = e * PM[a] / m; x[A] += dx * u; x[A + 1] += dy * u; x[A + 2] += dz * u; x[C] -= dx * v; x[C + 1] -= dy * v; x[C + 2] -= dz * v; }
/** Axes from a left and a right point and one above (or, for the chest, the pelvis below): f = side, up, front */
function frame(x, l, r, t, f, below) {
  let sx = x[l * 3] - x[r * 3], sy = x[l * 3 + 1] - x[r * 3 + 1], sz = x[l * 3 + 2] - x[r * 3 + 2], ux, uy, uz; const mx = (x[l * 3] + x[r * 3]) / 2, my = (x[l * 3 + 1] + x[r * 3 + 1]) / 2, mz = (x[l * 3 + 2] + x[r * 3 + 2]) / 2;
  if (below) { ux = mx - (x[0] + x[3]) / 2; uy = my - (x[1] + x[4]) / 2; uz = mz - (x[2] + x[5]) / 2; } else { ux = x[t * 3] - mx; uy = x[t * 3 + 1] - my; uz = x[t * 3 + 2] - mz; }
  let a = 1 / (Math.hypot(sx, sy, sz) || 1); sx *= a; sy *= a; sz *= a; const k = ux * sx + uy * sy + uz * sz; ux -= sx * k; uy -= sy * k; uz -= sz * k; a = 1 / (Math.hypot(ux, uy, uz) || 1); ux *= a; uy *= a; uz *= a; f[0] = sx; f[1] = sy; f[2] = sz; f[3] = ux; f[4] = uy; f[5] = uz; f[6] = sy * uz - sz * uy; f[7] = sz * ux - sx * uz; f[8] = sx * uy - sy * ux;
}
const mq = new THREE.Matrix4(), qq = new THREE.Quaternion();
function quat(f, o, i) { mq.set(f[0], f[3], f[6], 0, f[1], f[4], f[7], 0, f[2], f[5], f[8], 0, 0, 0, 0, 1); qq.setFromRotationMatrix(mq); o[i] = qq.x; o[i + 1] = qq.y; o[i + 2] = qq.z; o[i + 3] = qq.w; }
