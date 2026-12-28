// What people have in their hands while they work.  In a hand's own frame the thumb is towards +z, the palm faces -y and the right hand's fingers point along -x (the left's along +x).
import * as THREE from 'three';
import { B } from './rig.js';
import { std } from '../render/shared.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), a = V(), b = V(), c = V(), X = V(), Y = V(), Z = V(), M = new THREE.Matrix4(), q = new THREE.Quaternion();
const once = {}, mat = (col, r = 0.8, m = 0) => (once[col] ||= std({ color: col, roughness: r, metalness: m }));
const box = (x, y, z) => new THREE.BoxGeometry(x, y, z), rod = (r, l, r2 = r, n = 8) => new THREE.CylinderGeometry(r2, r, l, n), mesh = (g, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); o.castShadow = true; o.raycast = () => {}; return o; };
const WOOD = () => mat('#8a6a42'), STEEL = () => mat('#7d8387', 0.4, 0.75), DARK = () => mat('#1a1c1e', 0.45), all = (...l) => { const g = new THREE.Group(); g.add(...l); return g; };

/** in the right or left hand, at a place in its frame */
const held = (g0, k, x, y, z) => ({ g: g0, fit(p) { const g = this.g; p.on(k, x, y, z, a); g.position.copy(a); const o = k * 4, J = p.jq; g.quaternion.set(J[o], J[o + 1], J[o + 2], J[o + 3]); } }), right = (g, x = -0.085, y = -0.03, z = 0) => held(g, B.rHand, x, y, z), left = (g, x = 0.085, y = -0.03, z = 0) => held(g, B.lHand, x, y, z);
const palms = (p, y = -0.03) => { p.on(B.lHand, 0.085, y, 0, a); p.on(B.rHand, -0.085, y, 0, b); };
/** a long tool through both fists: +z runs from one hand to the other, -x is where the right hand's fingers point (or down) */
const pole = (g0, from, down) => ({ g: g0, fit(p) { const g = this.g; palms(p); const [s, e] = from === 'r' ? [b, a] : [a, b]; Z.subVectors(e, s); { const o = B.rHand * 4; c.set(0, 0, from === 'r' ? -0.35 : 0.35).applyQuaternion(q.set(p.jq[o], p.jq[o + 1], p.jq[o + 2], p.jq[o + 3])); Z.add(c).normalize(); } if (down) X.set(0, 1, 0); else { c.set(1, 0, 0); q.set(p.jq[B.rHand * 4], p.jq[B.rHand * 4 + 1], p.jq[B.rHand * 4 + 2], p.jq[B.rHand * 4 + 3]); X.copy(c.applyQuaternion(q)); } Y.crossVectors(Z, X).normalize(); X.crossVectors(Y, Z); g.position.copy(s); g.quaternion.setFromRotationMatrix(M.makeBasis(X, Y, Z)); } });
/** something that stands on the ground, x to the left and z ahead of whoever works at it */
const spot = (g0, x, z, turn = 0) => ({ g: g0, still: true, fit(p, floor) { const g = this.g, s = Math.sin(p.yaw), k = Math.cos(p.yaw), wx = p.pos.x + x * k + z * s, wz = p.pos.z - x * s + z * k; g.position.set(wx, floor(wx, wz, p.pos.y + 0.1), wz); g.rotation.set(0, p.yaw + turn, 0); } });

const KIT = {
  cigarette: () => { const g = all(mesh(rod(0.004, 0.07, 0.004, 6), mat('#e8e4d8'), 0, 0.022), mesh(rod(0.0045, 0.012, 0.0045, 6), mat('#ff7a33'), 0, 0.062)); return [{ ...right(g, -0.135, 0, 0.012), ember: true }]; },
  phone: () => [right(mesh(box(0.145, 0.011, 0.07), DARK()), -0.085, -0.036, 0)],
  radio: () => [right(all(mesh(box(0.15, 0.036, 0.06), mat('#23261f')), mesh(rod(0.005, 0.16, 0.004, 6).rotateZ(Math.PI / 2), DARK(), -0.15, 0, 0.018)), -0.075, -0.045, 0)],
  clipboard: () => { const g = new THREE.Group(), i = all(mesh(box(0.23, 0.008, 0.31), mat('#7a5a36')), mesh(box(0.2, 0.004, 0.27), mat('#e9e6dc'), 0, -0.006, -0.01), mesh(box(0.09, 0.014, 0.03), STEEL(), 0, -0.008, 0.14)); i.rotation.y = 0.67; i.position.set(-0.01, 0, 0.015); g.add(i); const pen = mesh(rod(0.004, 0.14, 0.004, 6), DARK()); pen.rotation.set(0.5, 0, 0.5); return [left(g, 0.075, -0.022, 0), right(all(pen), -0.12, -0.035, 0.03)]; },
  wrench: () => [right(all(mesh(box(0.012, 0.024, 0.25), STEEL(), 0, 0, 0.05), mesh(box(0.05, 0.022, 0.05), STEEL(), -0.006, 0, 0.18)))],
  glass: () => [right(mesh(rod(0.026, 0.1, 0.033, 12).rotateX(Math.PI / 2), mat('#c9a15a', 0.15)), -0.085, -0.05, 0.015)],
  mug: () => [right(all(mesh(rod(0.036, 0.09, 0.038, 12).rotateX(Math.PI / 2), mat('#5e6a58', 0.45, 0.3))), -0.085, -0.055, 0.01)],
  binoculars: () => { const g = new THREE.Group(); for (const s of [-1, 1]) g.add(mesh(rod(0.027, 0.09, 0.022, 12).rotateX(Math.PI / 2), DARK(), s * 0.036, 0, 0.045), mesh(rod(0.022, 0.07, 0.017, 12).rotateX(Math.PI / 2), DARK(), s * 0.033, 0.004, -0.03)); g.add(mesh(box(0.05, 0.022, 0.07), DARK(), 0, 0.004, 0)); return [{ g, fit(p) { const g = this.g; palms(p, -0.02); g.position.addVectors(a, b).multiplyScalar(0.5); const J = p.jq, o = B.head * 4; g.quaternion.set(J[o], J[o + 1], J[o + 2], J[o + 3]); } }]; },
  hammer: () => [right(all(mesh(rod(0.013, 0.34).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.1), mesh(box(0.12, 0.034, 0.036), STEEL(), 0, 0, 0.27))), left(mesh(rod(0.016, 0.5, 0.02, 6).rotateX(Math.PI / 2), WOOD(), 0, 0, 0), 0.085, -0.03, -0.14)],
  axe: () => { const h = new THREE.BufferGeometry(), P = [[0.03, 0.016, -0.03], [0.03, 0.016, 0.03], [-0.1, 0.002, -0.06], [-0.1, 0.002, 0.07], [0.03, -0.016, -0.03], [0.03, -0.016, 0.03], [-0.1, -0.002, -0.06], [-0.1, -0.002, 0.07]], I = [0, 1, 3, 0, 3, 2, 4, 7, 5, 4, 6, 7, 0, 4, 5, 0, 5, 1, 2, 3, 7, 2, 7, 6, 1, 5, 7, 1, 7, 3, 0, 2, 6, 0, 6, 4]; h.setAttribute('position', new THREE.Float32BufferAttribute(I.flatMap((i) => P[i]), 3)); h.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(I.length * 2), 2)); h.computeVertexNormals(); const s = STEEL(), g = all(mesh(rod(0.016, 0.86).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.35), mesh(h, s, 0, 0, 0.73)); g.children[1].material = s; const log = all(mesh(rod(0.23, 0.36, 0.22, 14), mat('#6d5236', 0.95), 0, 0.18), mesh(rod(0.08, 0.26, 0.078, 9), mat('#a07a4c', 0.95), 0, 0.49)), pile = new THREE.Group(); for (let i = 0; i < 7; i++) { const w = mesh(rod(0.075, 0.42, 0.075, 7).rotateZ(Math.PI / 2), mat(i & 1 ? '#a07a4c' : '#7a5c3a', 0.95), (i % 3) * 0.02, 0.07 + (i > 3 ? 0.13 : 0), (i > 3 ? i - 3.5 : i) * 0.16); w.rotation.y = (i * 37 % 10) * 0.03; pile.add(w); } return [pole(g, 'l'), spot(log, 0.02, 1.13), spot(pile, 0.95, 0.75, 0.6)]; },
  shovel: () => { const bl = mesh(box(0.2, 0.012, 0.27), STEEL(), 0, 0, 1.07), g = all(mesh(rod(0.016, 1.0).rotateX(Math.PI / 2), WOOD(), 0, 0, 0.45), mesh(rod(0.014, 0.12).rotateZ(Math.PI / 2), WOOD(), 0, 0, -0.05), bl); const m = mesh(new THREE.ConeGeometry(0.55, 0.3, 11, 2), mat('#6b5338', 1)), P = m.geometry.attributes.position; for (let i = 0; i < P.count; i++) { const n = Math.sin(P.getX(i) * 31 + P.getZ(i) * 17); P.setXYZ(i, P.getX(i) * (1 + n * 0.12), P.getY(i) * (1 + n * 0.15), P.getZ(i) * (1 - n * 0.1)); } m.geometry.computeVertexNormals(); g.children.forEach((o) => o.rotateZ(Math.PI / 2)); return [pole(g, 'r', true), { ...spot(all(m), 1.25, 0.75), soil: true }]; },
  basin: () => { const g = new THREE.Group(), t = mat('#59603f', 0.7); g.add(mesh(box(0.62, 0.03, 0.44), t, 0, 0.8), mesh(rod(0.13, 0.1, 0.2, 18), mat('#9fa8a6', 0.35, 0.5), 0, 0.865), mesh(rod(0.185, 0.004, 0.185, 18), mat('#7f9aa0', 0.08), 0, 0.905)); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(box(0.03, 0.8, 0.03), t, x * 0.28, 0.4, z * 0.19)); return [spot(g, 0, 0.55)]; },
  crate: () => { const g = all(mesh(box(0.5, 0.28, 0.34), mat('#5b6a3c')), mesh(box(0.51, 0.05, 0.35), mat('#3f4a2b'), 0, 0.05)); return [{ g, fit(p) { const g = this.g; palms(p); g.position.addVectors(a, b).multiplyScalar(0.5); g.rotation.set(0, p.yaw, 0); } }]; },
};
/** what goes with which movement */
const CURL = { cigarette: [0, 0.3], phone: [0, 0.42], radio: [0, 0.55], clipboard: [0.3, 0.5], wrench: [0, 0.72], glass: [0, 0.5], mug: [0, 0.5], binoculars: [0.5, 0.5], hammer: [0.72, 0.75], axe: [0.75, 0.75], shovel: [0.72, 0.75], crate: [0.35, 0.35] };
export const FOR = { smoke: 'cigarette', phone: 'phone', radio: 'radio', clipboard: 'clipboard', repair: 'wrench', kneel_work: 'wrench', drink: 'mug', binoculars: 'binoculars', hammer: 'hammer', chop: 'axe', dig: 'shovel', wash: 'basin', carry: 'crate' };

/** Everything a part is made of as one mesh: colours go into the corners. */
function whole(root) {
  const P = [], N = [], C = [], col = new THREE.Color(), nm = new THREE.Matrix3(), v = V(); root.updateMatrixWorld(true); if (root.isMesh) root.matrixWorld.identity();
  root.traverse((o) => { if (!o.isMesh) return; const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.attributes.position, n = g.attributes.normal; col.copy(o.material.color); nm.getNormalMatrix(o.matrixWorld); for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld); P.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(nm).normalize(); N.push(v.x, v.y, v.z); C.push(col.r, col.g, col.b); } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3 * 2), 2)); g.computeBoundingSphere(); return g;
}
const made = {}; let skin = null;
export class Tool {
  constructor(k, scene) {
    this.k = k; this.scene = scene; this.parts = KIT[k](); this.g = new THREE.Group(); const G = (made[k] ||= this.parts.map((p) => whole(p.g))); skin ||= std({ vertexColors: true, roughness: 0.62, metalness: 0.12 });
    this.parts.forEach((p, i) => { const m = new THREE.Mesh(G[i], skin); m.castShadow = true; m.receiveShadow = true; m.raycast = () => {}; p.g = m; this.g.add(m); }); scene.add(this.g);
  }
  place(body, floor) { const C = CURL[this.k]; if (C) { body.curl[0] = C[0]; body.curl[1] = C[1]; } for (const p of this.parts) { if (p.still && this.set) continue; p.fit(body, floor); } this.set = true; }
  /** the end of a lit cigarette */
  ember(out) { const p = this.parts.find((o) => o.ember); return p ? out.set(0, 0.07, 0).applyQuaternion(p.g.quaternion).add(p.g.position) : null; }
  show(on) { this.g.visible = on; }
  /** out of the hands and on to the ground; what stood there stays */
  drop(game, d) { for (const p of this.parts) if (!p.still) { p.g.updateMatrixWorld(); game.dropGun(p.g, d); } }
  dispose() { this.scene.remove(this.g); }
}
/** A plain stool for whoever sits where nothing stands. */
export function stool() { const g = new THREE.Group(), t = WOOD(); g.add(mesh(box(0.4, 0.04, 0.36), t, 0, 0.42)); for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) g.add(mesh(box(0.04, 0.41, 0.04), t, x * 0.16, 0.205, z * 0.14)); g.add(mesh(box(0.3, 0.03, 0.03), t, 0, 0.14, 0.14), mesh(box(0.3, 0.03, 0.03), t, 0, 0.14, -0.14)); return g; }
