// The soft dark under people and vehicles where little light gets in: it sets them on the ground.
import * as THREE from 'three';
import { U } from '../render/shared.js';
import { B } from '../people/rig.js';
import { clamp } from '../core/util.js';
const m = new THREE.Matrix4(), n = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3();
export class Shade {
  constructor(game, max) {
    this.g = game; this.max = max; const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2); this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); g.setAttribute('aS', this.a);
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4,
      vertexShader: 'attribute vec2 aS; varying vec2 q; varying vec2 vS; varying float vD; void main() { q = position.xz; vS = aS; vec4 p = viewMatrix * instanceMatrix * vec4( position, 1.0 ); vD = - p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'varying vec2 q; varying vec2 vS; varying float vD; void main() { vec2 p = abs( q ); float a = vS.y > 0.5 ? smoothstep( 1.0, 0.55, p.x ) * smoothstep( 1.0, 0.72, p.y ) : pow( max( 0.0, 1.0 - dot( q, q ) ), 1.5 ); a *= vS.x * exp( - vD * 0.0011 ); if ( a < 0.004 ) discard; gl_FragColor = vec4( 0.0, 0.0, 0.0, a ); }' });
    this.mesh = new THREE.InstancedMesh(g, mat, max); this.mesh.frustumCulled = false; this.mesh.raycast = () => {}; this.mesh.renderOrder = 1; this.mesh.count = 0; game.scene.add(this.mesh);
  }
  put(px, py, pz, hx, hz, yaw, dark, box = 0) { // flat on the ground, turned by yaw
    if (this.i >= this.max || dark < 0.02) return; const c = Math.cos(yaw), s = Math.sin(yaw); if (this.flat) n.set(0, 1, 0); else n.copy(this.n); x.set(c, 0, -s); x.addScaledVector(n, -x.dot(n)).normalize(); z.crossVectors(x, n); m.makeBasis(x, n, z); const e = m.elements; for (let k = 0; k < 3; k++) { e[k] *= hx; e[8 + k] *= hz; } e[12] = px + n.x * 0.02; e[13] = py + n.y * 0.02; e[14] = pz + n.z * 0.02; this.mesh.setMatrixAt(this.i, m); this.a.setXY(this.i, dark, box); this.i++;
  }
  ground(o, px, py, pz) { const t = this.g.time; if (!o.shN || t > o.shT) { o.shT = t + 0.3; o.shN ||= new THREE.Vector3(0, 1, 0); o.shF = Math.abs(this.g.land.height(px, pz) - py) > 0.25; if (!o.shF) this.g.land.normal(px, pz, o.shN); } this.n = o.shN; this.flat = o.shF; }
  update(people, cars, me) {
    this.mesh.visible = !(U.uHot.value > 0); if (!this.mesh.visible) return; this.i = 0;
    for (const s of people) if (!s.gone && !s.driver && s.person.mesh.visible) this.body(s, s.body, s.pos);
    if (me && me.person.mesh.visible) this.body(me, me.person.body, me.pos);
    for (const c of cars) if (!c.gone && c.group.visible) { const up = clamp(1 - (c.K.air ? (c.pos.y - this.g.land.height(c.pos.x, c.pos.z)) / 6 : 0)); if (up > 0) { this.n = n.set(0, 1, 0).applyQuaternion(c.quat).clone(); this.flat = false; const k = c.K.air ? 0.72 : 1.14; this.put(c.pos.x, c.pos.y, c.pos.z, c.half[0] * k * 1.12, c.half[1] * k, c.yaw, 0.82 * up, 1); } }
    this.mesh.count = this.i; this.mesh.instanceMatrix.needsUpdate = true; this.a.needsUpdate = true;
  }
  body(o, b, pos) {
    const p = b.jp; this.ground(o, pos.x, pos.y, pos.z); const g = (k) => { const X = p[k * 3], Z = p[k * 3 + 2]; return this.flat ? pos.y : pos.y - (this.n.x * (X - pos.x) + this.n.z * (Z - pos.z)) / Math.max(0.3, this.n.y); };
    for (const [k, r, d, h0] of SPOTS) { const y = g(k), h = p[k * 3 + 1] - y; this.put(p[k * 3], y, p[k * 3 + 2], r, r, 0, d * clamp(1 - (h - 0.1) / h0)); }
  }
}
const SPOTS = [[B.lFoot, 0.24, 0.6, 0.35], [B.rFoot, 0.24, 0.6, 0.35], [B.hips, 0.5, 0.62, 1.25], [B.chest, 0.44, 0.6, 0.9], [B.lShin, 0.3, 0.5, 0.45], [B.rShin, 0.3, 0.5, 0.45], [B.head, 0.26, 0.5, 0.6]];
