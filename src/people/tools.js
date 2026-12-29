// What people have in their hands while they work.  In a hand's own frame the thumb is towards +z, the palm faces -y and the right hand's fingers point along -x (the left's along +x).
import * as THREE from 'three';
import { B } from './rig.js';
import { std } from '../render/shared.js';
import { texture, toned } from '../world/surfaces.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), X = V(), Y = V(), Z = V(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
const once = {}, mat = (col, r = 0.8, m = 0, kind = 'plain') => (once[col + kind] ||= Object.assign(new THREE.MeshBasicMaterial({ color: col }), { kind }));
/** What things are made of: a scan, how many metres of it one picture shows, and how it shines. The colour comes from the corners. */
const STUFF = { plain: [null, 1, 0.62, 0.12], gloss: [null, 1, 0.2, 0], wood: ['rough_wood', 0.55, 0.86, 0], bark: ['japanese_zelkova_bark', 0.6, 0.95, 0], steel: ['brushed_concrete', 0.45, 0.46, 0.62], soil: ['brown_mud_02', 1.1, 1, 0], paint: ['green_metal_rust', 0.6, 0.55, 0.1] }, stuff = {};
const made_of = (k) => (stuff[k] ||= (([scan, , roughness, metalness]) => std({ vertexColors: true, roughness, metalness, ...(scan ? { map: texture(`surfaces/${scan}_c.webp`, true), normalMap: texture(`surfaces/${scan}_n.webp`, false) } : {}) }))(STUFF[k]));
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, l, r2 = r, n = 8) => new THREE.CylinderGeometry(r2, r, l, n), mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.raycast = () => {}; return o; };
const WOOD = () => mat('#a07c50', 0.8, 0, 'wood'), OLD = (c = '#75634a') => mat(c, 0.8, 0, 'wood'), BARK = () => mat('#5a4a3a', 1, 0, 'bark'), STEEL = () => mat('#80858a', 0.4, 0.75, 'steel'), DARK = () => mat('#1a1c1e', 0.45), all = (...l) => { const g = new THREE.Group(); g.add(...l); return g; };

/** in the right or left hand, at a place in its frame */
const held = (g0, k, x, y, z) => ({ g: g0, fit(p) { const g = this.g; p.on(k, x, y, z, a); g.position.copy(a); const o = k * 4, J = p.jq; g.quaternion.set(J[o], J[o + 1], J[o + 2], J[o + 3]); } }), right = (g, x = -0.085, y = -0.03, z = 0) => held(g, B.rHand, x, y, z), left = (g, x = 0.085, y = -0.03, z = 0) => held(g, B.lHand, x, y, z);
const palms = (p, y = -0.03) => { p.on(B.lHand, 0.085, y, 0, a); p.on(B.rHand, -0.085, y, 0, b); };
const EYE = [-0.032, 0.09, 0.1];
/** Hands that hold something the head carries: each palm at its place in the head's frame, turned as given. The clip only brings them near. */
const HANDS = { binoculars: { up: [0, 0.80, 0.60], at: [0.066, -0.022, 0.095], pole: [0.55, -1, 0.10] },
  // the right hand alone, only while the clip has it near the face (from: where the clip takes the palm): the spot of the hand (own) goes to that place beside the mouth (to), fingers and palm turned like this
  cigarette: { from: [-0.012, 0.10, 0.075], own: [-0.135, -0.018, 0.012], to: [0, 0, 0.004], f: [0.75, 0.62, 0.1], p: [0.1, 0, -1], pole: [0.45, -1, 0.15] },
  phone: { stays: true, from: [-0.035, 0.09, -0.097], own: [-0.085, -0.042, 0], to: [-0.092, 0.035, -0.075], f: [0, 0.75, -0.65], p: [0.95, 0, -0.3], pole: [0.6, -1, 0.05] },
  radio: { from: [-0.003, 0.09, 0.085], own: [-0.075, -0.045, 0], to: [-0.012, -0.034, 0.058], f: [0.25, 0.95, -0.05], p: [0.75, -0.2, -0.66], pole: [0.5, -1, 0.1] },
  mug: { from: [0.01, 0.09, 0.08], own: [-0.085, -0.055, 0.01], to: [0, -0.03, 0.07], f: [0.25, 0.77, 0.58], p: [0.97, -0.2, -0.15], pole: [0.6, -1, 0.1] } }; HANDS.glass = HANDS.mug;
class Lead {
  constructor(H) { this.H = H; this.w = 0; this.on = 1; this.r = [0, 1].map(() => ({ x: 0, y: 0, z: 0, w: 0, q: new Float32Array(4), pole: V() })); }
  lead(p, dt) {
    this.w = Math.min(1, Math.max(0, this.w + this.on * dt * 2.6)); if (p.loose || (this.on < 0 && !this.w)) { p.busy = null; p.reach[0] = p.reach[1] = null; return; } const H = this.H, E = p.fig.eyes || EYE, J = p.jq, o = B.head * 4, s = this.w * this.w * (3 - 2 * this.w); q.set(J[o], J[o + 1], J[o + 2], J[o + 3]);
    if (H.own) { // one hand
      const r = this.r[1], m = p.fig.face?.mouth, t = B.head * 3; p.on(B.rHand, -0.085, -0.02, 0, a); p.on(B.head, ...H.from, b); const d = H.stays ? 1 : Math.min(1, Math.max(0, (0.34 - a.distanceTo(b)) / 0.24)), k = s * d * d * (3 - 2 * d); if (k < 0.01) { if (this.had) p.reach[1] = null; this.had = false; return; } this.had = true;
      X.set(...H.f).normalize(); Y.set(...H.p); Z.crossVectors(X, Y).normalize(); Y.crossVectors(Z, X).negate(); X.negate(); M.makeBasis(X, Y, Z); r.qq ||= new THREE.Quaternion(); r.qq.setFromRotationMatrix(M).premultiply(q); r.q[0] = r.qq.x; r.q[1] = r.qq.y; r.q[2] = r.qq.z; r.q[3] = r.qq.w;
      if (m) b.set(m[0] - p.fig.bind[t], m[1] - p.fig.bind[t + 1], m[2] - p.fig.bind[t + 2]); else b.set(0, E[1] - 0.075, E[2] + 0.012); p.on(B.head, b.x + H.to[0], b.y + H.to[1], b.z + H.to[2], a); c.set(...H.own).applyQuaternion(r.qq); r.x = a.x - c.x; r.y = a.y - c.y; r.z = a.z - c.z; r.w = k; const yc = Math.cos(p.yaw), ys = Math.sin(p.yaw), x = -H.pole[0], z = H.pole[2]; r.pole.set(x * yc + z * ys, H.pole[1], z * yc - x * ys); p.reach[1] = r; return;
    }
    for (let i = 0; i < 2; i++) { // along the fingers, out of the back of the hand, towards the thumb
      const k = i ? -1 : 1, r = this.r[i]; X.set(...H.up).normalize().multiplyScalar(k); Y.set(k, 0, 0); Z.crossVectors(X, Y); M.makeBasis(X, Y, Z); r.qq ||= new THREE.Quaternion(); r.qq.setFromRotationMatrix(M).premultiply(q); r.q[0] = r.qq.x; r.q[1] = r.qq.y; r.q[2] = r.qq.z; r.q[3] = r.qq.w;
      p.on(B.head, k * H.at[0], E[1] + H.at[1], E[2] + H.at[2], a); c.set(k * 0.085, -0.02, 0).applyQuaternion(r.qq); r.x = a.x - c.x; r.y = a.y - c.y; r.z = a.z - c.z; r.w = s; const yc = Math.cos(p.yaw), ys = Math.sin(p.yaw), x = k * H.pole[0], z = H.pole[2]; r.pole.set(x * yc + z * ys, H.pole[1], z * yc - x * ys); p.reach[i] = r;
    }
  }
}
/** a long tool through both fists: +z runs from one hand to the other, -x is where the right hand's fingers point (or down) */
const pole = (g0, from, down) => ({ g: g0, fit(p) { const g = this.g; palms(p); const [s, e] = from === 'r' ? [b, a] : [a, b]; Z.subVectors(e, s); { const o = B.rHand * 4; c.set(0, 0, from === 'r' ? -0.35 : 0.35).applyQuaternion(q.set(p.jq[o], p.jq[o + 1], p.jq[o + 2], p.jq[o + 3])); Z.add(c).normalize(); } if (down) X.set(0, 1, 0); else { c.set(1, 0, 0); q.set(p.jq[B.rHand * 4], p.jq[B.rHand * 4 + 1], p.jq[B.rHand * 4 + 2], p.jq[B.rHand * 4 + 3]); X.copy(c.applyQuaternion(q)); } Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); g.position.copy(s); g.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); } });
/** something that stands on the ground, x to the left and z ahead of whoever works at it */
const spot = (g0, x, z, turn = 0) => ({ g: g0, still: true, fit(p, floor) { const g = this.g, s = Math.sin(p.yaw), k = Math.cos(p.yaw), wx = p.pos.x + x * k + z * s, wz = p.pos.z - x * s + z * k; g.position.set(wx, floor(wx, wz, p.pos.y + 0.1), wz); g.rotation.set(0, p.yaw + turn, 0); } });

/** a surface from a function of two running numbers 0..1; shade: how light each corner is */
function sheet(n, m, f, shade) {
  const P = [], C = [], I = [], o = [0, 0, 0]; for (let i = 0; i <= n; i++) for (let k = 0; k <= m; k++) { f(i / n, k / m, o); P.push(...o); C.push(...Array(3).fill(shade ? shade(i / n, k / m) : 1)); } for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k, b = a + m + 1; I.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.setIndex(I); g.computeVertexNormals(); return g;
}
const lumpy = (a, k = 1) => 1 + 0.05 * k * Math.sin(a * 3 + 1.3) + 0.035 * k * Math.sin(a * 5 + 4) + 0.015 * k * Math.sin(a * 11), TAU = Math.PI * 2;
/** a piece of a trunk, standing: bark round it, year rings on the cuts */
function trunk(r, h, y = 0, foot = 1, x = 0, z = 0) {
  const cut = (t) => [sheet(12, 30, (i, k, o) => { const a = k * TAU * (t ? -1 : 1), q = r * i * lumpy(a) * 0.985; o[0] = Math.sin(a) * q; o[1] = t ? h : 0; o[2] = Math.cos(a) * q; }, (i, k) => (i > 0.94 ? 0.5 : 0.84 + 0.20 * Math.sin(i * 47 + Math.sin(k * TAU * 3) * 0.7)) * (Math.abs(((k * 5 + 0.2 * i) % 1) - 0.5) < 0.03 && i > 0.25 ? 0.62 : 1)), mat('#86653f', 0.9)];
  const side = sheet(3, 30, (i, k, o) => { const a = k * TAU, q = r * lumpy(a) * (1 + (foot - 1) * (1 - i) ** 2); o[0] = Math.sin(a) * q; o[1] = h * i; o[2] = Math.cos(a) * q; }), G = all(mesh(side, BARK()), mesh(...cut(1)), mesh(...cut(0))); G.position.set(x, y, z); return G;
}
const KIT = {
  cigarette: () => { const g = all(mesh(rod(0.004, 0.07, 0.004, 6), mat('#e8e4d8'), 0, 0.022), mesh(rod(0.0045, 0.012, 0.0045, 6), mat('#ff7a33'), 0, 0.062)); return [{ ...right(g, -0.135, 0, 0.012), ember: true }]; },
  phone: () => [right(mesh(box(0.145, 0.011, 0.07), DARK()), -0.085, -0.036, 0)],
  radio: () => [right(all(mesh(box(0.15, 0.036, 0.06), mat('#23261f')), mesh(rod(0.005, 0.16, 0.004, 6).rotateZ(Math.PI / 2), DARK(), -0.15, 0, 0.018)), -0.075, -0.045, 0)],
  clipboard: () => { const g = new THREE.Group(), i = all(mesh(box(0.23, 0.008, 0.31), mat('#7a5a36')), mesh(box(0.2, 0.004, 0.27), mat('#e9e6dc'), 0, -0.006, -0.01), mesh(box(0.09, 0.014, 0.03), STEEL(), 0, -0.008, 0.14)); i.rotation.y = 0.67; i.position.set(-0.01, 0, 0.015); g.add(i); const pen = mesh(rod(0.004, 0.14, 0.004, 6), DARK()); pen.rotation.set(0.5, 0, 0.5); return [left(g, 0.075, -0.022, 0), right(all(pen), -0.12, -0.035, 0.03)]; },
  wrench: () => [right(all(mesh(box(0.012, 0.024, 0.25), STEEL(), 0, 0, 0.05), mesh(rod(0.024, 0.018, 0.024, 12), STEEL(), 0, 0, 0.178), mesh(box(0.013, 0.017, 0.036), STEEL(), -0.017, 0, 0.204), mesh(box(0.013, 0.017, 0.036), STEEL(), 0.017, 0, 0.204), mesh(rod(0.017, 0.016, 0.017, 10), STEEL(), 0, 0, -0.075)))],
  glass: () => [right(mesh(rod(0.026, 0.1, 0.033, 12).rotateX(Math.PI / 2), mat('#c9a15a', 0.15)), -0.085, -0.05, 0.015)],
  mug: () => [right(all(mesh(rod(0.036, 0.09, 0.038, 12).rotateX(Math.PI / 2), mat('#5e6a58', 0.45, 0.3))), -0.085, -0.055, 0.01)],
  binoculars: () => { const g = new THREE.Group(); for (const s of [-1, 1]) g.add(mesh(rod(0.027, 0.09, 0.022, 12).rotateX(Math.PI / 2), DARK(), s * 0.036, 0, 0.045), mesh(rod(0.022, 0.07, 0.017, 12).rotateX(Math.PI / 2), DARK(), s * 0.033, 0.004, -0.03)); g.add(mesh(box(0.05, 0.022, 0.07), DARK(), 0, 0.004, 0)); return [{ g, fit(p) { const g = this.g, E = p.fig.eyes || EYE; p.on(B.head, 0, E[1], E[2] + 0.075, g.position); const J = p.jq, o = B.head * 4; g.quaternion.set(J[o], J[o + 1], J[o + 2], J[o + 3]); } }]; },
  hammer: () => [right(all(mesh(rod(0.013, 0.34).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.1), mesh(box(0.12, 0.034, 0.036), STEEL(), 0, 0, 0.27))), left(mesh(rod(0.016, 0.5, 0.02, 6).rotateX(Math.PI / 2), WOOD(), 0, 0, 0), 0.085, -0.03, -0.14)],
  axe: () => { const h = new THREE.BufferGeometry(), P = [[0.03, 0.016, -0.03], [0.03, 0.016, 0.03], [-0.1, 0.002, -0.06], [-0.1, 0.002, 0.07], [0.03, -0.016, -0.03], [0.03, -0.016, 0.03], [-0.1, -0.002, -0.06], [-0.1, -0.002, 0.07]], I = [0, 1, 3, 0, 3, 2, 4, 7, 5, 4, 6, 7, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 1, 5, 7, 1, 7, 3, 0, 2, 6, 0, 6, 4]; h.setAttribute('position', new THREE.Float32BufferAttribute(I.flatMap((i) => P[i]), 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(I.length * 2), 2)); h.computeVertexNormals(); const s = STEEL(), g = all(mesh(rod(0.016, 0.86).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.35), mesh(h, s, 0, 0, 0.73)); g.children[1].material = s; const log = all(trunk(0.23, 0.36, 0, 1.22), trunk(0.078, 0.27, 0.36)), pile = new THREE.Group(); for (let i = 0; i < 7; i++) { const w = all(trunk(0.066 + (i % 3) * 0.008, 0.42, -0.21)); w.rotation.order = 'YXZ'; w.rotation.z = Math.PI / 2; w.position.set((i % 3) * 0.02, 0.07 + (i > 3 ? 0.13 : 0), (i > 3 ? i - 3.5 : i) * 0.155); w.rotation.y = (i * 37 % 10) * 0.03; pile.add(w); } return [pole(g, 'l'), spot(log, 0.02, 1.13), spot(pile, 0.95, 0.75, 0.6)]; },
  shovel: () => { const half = (t) => 0.108 * (t < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - ((t - 0.55) / 0.45) ** 2)) * 0.98 + 0.02), side = (k) => sheet(14, 10, (i, u, o) => { const x = (u * 2 - 1) * (k > 0 ? 1 : -1); o[0] = x * half(i); o[1] = 0.03 * x * x * (1 - i * 0.6) - 0.022 * Math.sin(i * 2.6) + k * 0.0016 + 0.016 * Math.exp(-((x / 0.16) ** 2)) * Math.max(0, 1 - i * 1.6); o[2] = 0.92 + i * 0.31; }, (i) => 0.72 + 0.4 * i), g = all(mesh(rod(0.017, 0.98).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.42), mesh(rod(0.015, 0.13).rotateZ(Math.PI / 2), WOOD(), 0, 0, -0.07), mesh(rod(0.022, 0.24, 0.018, 10).rotateX(Math.PI / 2), STEEL(), 0, 0, 0.86), mesh(side(1), STEEL()), mesh(side(-1), STEEL()));
    const m = mesh(sheet(16, 34, (i, k, o) => { const a = k * TAU, n = Math.sin(a * 3 + i * 7) * 0.5 + Math.sin(a * 7 + i * 13) * 0.3 + Math.sin(a * 13 + i * 29) * 0.2, q = 0.62 * i * (1 + 0.12 * n * i); o[0] = Math.sin(a) * q; o[1] = 0.30 * Math.exp(-3.4 * i * i) * (1 + 0.16 * n) - 0.03 * i + (i ? 0.012 * n : 0); o[2] = Math.cos(a) * q; }, (i) => 0.8 + 0.25 * i), mat('#5f4b35', 1, 0, 'soil')); g.children.forEach((o) => o.rotateZ(Math.PI / 2)); return [pole(g, 'r', true), { ...spot(all(m), 1.25, 0.75), soil: true }]; },
  basin: () => { const g = new THREE.Group(), w = OLD(), BOWL = [[0, 0.822], [0.115, 0.822], [0.132, 0.835], [0.198, 0.918], [0.214, 0.922], [0.217, 0.928], [0.212, 0.932], [0.196, 0.928], [0.128, 0.840], [0, 0.832]], turn = (from, to) => sheet(to - from, 40, (i, k, o) => { const [r, y] = BOWL[from + Math.round(i * (to - from))], a = -k * TAU; o[0] = Math.sin(a) * r; o[1] = y; o[2] = Math.cos(a) * r; });
    for (let i = 0; i < 4; i++) g.add(mesh(box(0.66, 0.028, 0.112), w, (i % 2) * 0.012, 0.806, -0.176 + i * 0.1175)); for (const z of [-1, 1]) g.add(mesh(box(0.56, 0.07, 0.022), w, 0, 0.755, z * 0.185), mesh(box(0.022, 0.05, 0.36), w, z * 0.27, 0.26, 0)); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(box(0.046, 0.795, 0.046), w, x * 0.27, 0.396, z * 0.185));
    g.add(mesh(turn(0, 4), mat('#c9cbc2', 0.2, 0, 'gloss')), mesh(turn(3, 7), mat('#1d2a45', 0.2, 0, 'gloss')), mesh(turn(6, 9), mat('#bfc2ba', 0.2, 0, 'gloss')), mesh(sheet(6, 40, (i, k, o) => { const a = k * TAU; o[0] = Math.sin(a) * 0.176 * i; o[1] = 0.9 + 0.0015 * Math.sin(i * 19); o[2] = Math.cos(a) * 0.176 * i; }), mat('#5f6a66', 0.1, 0, 'gloss')), mesh(rod(0.004, 0.02), STEEL(), 0, 0.92, 0.2), mesh(box(0.09, 0.028, 0.055), mat('#8f8a5a', 0.5), 0.25, 0.834, 0.13)); return [spot(g, 0, 0.55)]; },
  crate: () => { const w = OLD('#5a5f40'), d = OLD('#4a4f36'), g = all(); for (let i = 0; i < 3; i++) for (const z of [-1, 1]) g.add(mesh(box(0.47, 0.079, 0.016), w, 0, -0.095 + i * 0.082, z * 0.152)); for (const x of [-1, 1]) { g.add(mesh(box(0.016, 0.245, 0.29), w, x * 0.232, -0.013, 0), mesh(box(0.022, 0.045, 0.30), d, x * 0.25, 0.03, 0)); for (const z of [-1, 1]) g.add(mesh(box(0.048, 0.245, 0.014), d, x * 0.19, -0.013, z * 0.167)); g.add(mesh(box(0.05, 0.012, 0.345), d, x * 0.17, 0.136, 0), mesh(box(0.032, 0.05, 0.008), STEEL(), x * 0.09, 0.095, 0.166)); } g.add(mesh(box(0.45, 0.24, 0.29), mat('#15160f'), 0, -0.02, 0)); for (let i = 0; i < 3; i++) g.add(mesh(box(0.5, 0.018, 0.108), w, 0, 0.122, -0.111 + i * 0.111)); return [{ g, fit(p) { const g = this.g; palms(p); g.position.addVectors(a, b).multiplyScalar(0.5); g.rotation.set(0, p.yaw, 0); } }]; },
};
/** what goes with which movement */
const CURL = { cigarette: [0, 0.3], phone: [0, 0.42], radio: [0, 0.55], clipboard: [0.3, 0.5], wrench: [0, 0.72], glass: [0, 0.5], mug: [0, 0.5], binoculars: [0.62, 0.62], hammer: [0.72, 0.75], axe: [0.75, 0.75], shovel: [0.72, 0.75], crate: [0.35, 0.35] };
export const FOR = { smoke: 'cigarette', phone: 'phone', radio: 'radio', clipboard: 'clipboard', repair: 'wrench', kneel_work: 'wrench', drink: 'mug', binoculars: 'binoculars', hammer: 'hammer', chop: 'axe', dig: 'shovel', wash: 'basin', carry: 'crate' };

/** Everything a part is made of as one mesh: colours go into the corners, scans are laid on by the size of things, the grain along the longest side. */
function whole(root) {
  const L = {}, col = new THREE.Color(), nm = new THREE.Matrix3(), v = V(), n = V(), bb = new THREE.Box3(), size = V(); root.updateMatrixWorld(true); if (root.isMesh) root.matrixWorld.identity(); let seed = 0;
  root.traverse((o) => { if (!o.isMesh) return; const kind = o.material.kind || 'plain', [scan, metres] = STUFF[kind], K = L[kind] ||= { P: [], N: [], C: [], U: [] }, g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, q = g.attributes.normal, t = g.attributes.uv, own = g.attributes.color; if (scan) col.copy(toned(scan, o.material.color)); else col.copy(o.material.color);
    nm.getNormalMatrix(o.matrixWorld); bb.setFromBufferAttribute(p).getSize(size); const S = size.toArray(), up = S.indexOf(Math.max(...S)), round = /Cylinder/.test(o.geometry.type) && Math.PI * Math.min(...S), a = (up + 1) % 3, b = (up + 2) % 3, off = (seed += 0.37) % 1;
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const f = i - i % 3, e = [0, 1, 2].map((k) => Math.abs(q.getComponent(f, k) + q.getComponent(f + 1, k) + q.getComponent(f + 2, k))), end = e[up] > 2.4, A = v.getComponent(a), B = v.getComponent(b); K.U.push((end ? A : round ? t.getX(i) * round : e[a] > e[b] ? B : A) / metres + off, (end ? B : v.getComponent(up)) / metres + off * 1.7);
      n.fromBufferAttribute(q, i).applyMatrix3(nm).normalize(); v.applyMatrix4(o.matrixWorld); K.P.push(v.x, v.y, v.z); K.N.push(n.x, n.y, n.z); const d = own ? own.getX(i) : 1; K.C.push(col.r * d, col.g * d, col.b * d); } });
  const g = new THREE.BufferGeometry(), J = Object.values(L), join = (k) => J.flatMap((x) => x[k]); g.setAttribute('position', new THREE.Float32BufferAttribute(join('P'), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(join('N'), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(join('C'), 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(join('U'), 2)); let at = 0; J.forEach((x, i) => { g.addGroup(at, x.P.length / 3, i); at += x.P.length / 3; }); g.computeBoundingSphere(); return { g, mats: Object.keys(L).map(made_of) };
}
const made = {};
export class Tool {
  constructor(k, scene) {
    this.k = k; this.scene = scene; this.parts = KIT[k](); this.g = new THREE.Group(); const G = (made[k] ||= this.parts.map((p) => whole(p.g)));
    this.parts.forEach((p, i) => { const m = new THREE.Mesh(G[i].g, G[i].mats); m.castShadow = true; m.receiveShadow = true; m.raycast = () => {}; p.g = m; this.g.add(m); }); scene.add(this.g);
  }
  place(body, floor) { if (HANDS[this.k] && !this.lead) { this.body = body; body.busy = this.lead = new Lead(HANDS[this.k]); } const C = CURL[this.k]; if (C) { body.curl[0] = C[0]; body.curl[1] = C[1]; } for (const p of this.parts) { if (p.still && this.set) continue; p.fit(body, floor); } this.set = true; }
  /** the end of a lit cigarette */
  ember(out) { const p = this.parts.find((o) => o.ember); return p ? out.set(0, 0.07, 0).applyQuaternion(p.g.quaternion).add(p.g.position) : null; }
  show(on) { this.g.visible = on; }
  /** out of the hands and on to the ground; what stood there stays */
  drop(game, d) { if (this.lead && this.body.busy === this.lead) { this.body.busy = null; this.body.reach[0] = this.body.reach[1] = null; } for (const p of this.parts) if (!p.still) { p.g.updateMatrixWorld(); game.dropGun(p.g, d); } }
  dispose() { this.scene.remove(this.g); if (this.lead) this.lead.on = -1; }
}
/** A plain stool for whoever sits where nothing stands. */
let seat = null;
export function stool() { if (!seat) { const g = new THREE.Group(), t = WOOD(); g.add(mesh(box(0.4, 0.04, 0.36), t, 0, 0.42)); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(box(0.04, 0.41, 0.04), t, x * 0.16, 0.205, z * 0.14)); g.add(mesh(box(0.3, 0.03, 0.03), t, 0, 0.14, 0.14), mesh(box(0.3, 0.03, 0.03), t, 0, 0.14, -0.14)); seat = whole(g); } const m = new THREE.Mesh(seat.g, seat.mats); m.castShadow = m.receiveShadow = true; return m; }
