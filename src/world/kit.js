// Building with scanned surfaces. Everything put up here is drawn, stops bullets by its real thickness, blocks sight and can be stood on.
import { PROPS } from './things.js';
import * as THREE from 'three';
import { surface, glassMaterial, texture, MATTER } from './surfaces.js';
import { patch, WEATHER, std, leafy, U } from '../render/shared.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { Rng, clamp } from '../core/util.js';

const BASE = import.meta.env.BASE_URL;
export const gltf = new GLTFLoader(); gltf.setMeshoptDecoder(MeshoptDecoder);
const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), m0 = new THREE.Matrix4(), q0 = new THREE.Quaternion(), e0 = new THREE.Euler();

/** Fine stone grain laid over a scan, for when it is right in front of your eyes. */
const grain = (k, tone) => ({ ...WEATHER, key: 'grain', uniforms: { uTone: { value: tone ? new THREE.Color(tone) : new THREE.Color(0, 0, 0) }, tGrain: { value: texture('surfaces/rock_face_03_c.webp', true) }, tGrainN: { value: texture('surfaces/rock_face_03_n.webp', false) }, uGrainK: { value: k } }, fHead: 'uniform sampler2D tGrain, tGrainN; uniform float uGrainK; uniform vec3 uTone;', fMap: 'if ( uTone.r > 0.0 ) { float lu = dot( diffuseColor.rgb, vec3( 0.33 ) ) / dot( uTone, vec3( 0.33 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, uTone * pow( clamp( lu, 0.04, 4.0 ), 0.7 ), 0.78 ); } vec3 gr = texture2D( tGrain, vMapUv * uGrainK ).rgb; diffuseColor.rgb *= mix( 1.0, clamp( dot( gr, vec3( 0.33 ) ) * 3.1, 0.35, 1.7 ), 0.75 );', fNormal: '{ vec3 gn = texture2D( tGrainN, vNormalMapUv * uGrainK ).xyz * 2.0 - 1.0; normal = normalize( normal + tbn * vec3( gn.xy * 0.9, 0.0 ) ); }' });

// average colours of the scans, so that a stone can be asked for in the colour of the land it lies on
const AVG = { boulder_01: '#745e49', namaqualand_boulder_02: '#6d5238', namaqualand_boulder_03: '#745739', namaqualand_boulder_05: '#a88d69', namaqualand_cliff_01: '#655544', namaqualand_cliff_02: '#685646', namaqualand_rocks_01: '#a9856b', rock_face_01: '#72634a', rock_face_02: '#786845', rock_moss_set_01: '#4f3e25', rock_moss_set_02: '#544f3c' };
const toned = (id, tone) => { const c = new THREE.Color(tone), a = new THREE.Color(AVG[id] || '#808080'); return c.setRGB(c.r / a.r, c.g / a.g, c.b / a.b, THREE.LinearSRGBColorSpace); };
/** Model files count picture rows from the top, our pictures are loaded from the bottom: turns the coordinates over, once per geometry. */
export const upright = (g) => { const a = g.attributes.uv; if (a && !a.turned) { for (let i = 0; i < a.count; i++) a.setY(i, 1 - a.getY(i)); a.turned = true; a.needsUpdate = true; } return g; };
const libs = new Map();
/** A scanned thing from public/models: { parts: [{ id, geos: [{ geometry, material, leaf }], min, max }] } */
export function library(id, opt = {}) {
  const key = id + JSON.stringify(opt); if (libs.has(key)) return libs.get(key);
  const p = (async () => {
    const info = await (await fetch(`${BASE}models/${id}/info.json`)).json(), mats = {};
    for (const [n, m] of Object.entries(info.mats)) {
      const t = (k, s) => (m[k] ? texture(`models/${id}/${m[k]}`, s) : null), high = Math.max(...info.kinds.map((k) => k.max[2]));
      mats[n] = m.leaf ? leafy({ map: t('c', true), normalMap: t('n', false), color: opt.tint || '#ffffff' }, { high, sway: opt.sway ?? 1, flutter: opt.flutter ?? 1, snow: opt.snow || 0 })
        : opt.sways ? leafy({ map: t('c', true), normalMap: t('n', false), alphaTest: 0, color: opt.tint || '#ffffff' }, { high, sway: opt.sway ?? 1, flutter: 0, through: 0 })
          : std({ map: t('c', true), normalMap: t('n', false), roughnessMap: t('arm', false), metalnessMap: t('arm', false), aoMap: t('arm', false), metalness: opt.metal ?? 0, roughness: 1, color: opt.tone ? toned(id, opt.tone) : opt.tint || '#ffffff' }, opt.detail || opt.tone ? grain(opt.detail || 2, opt.tone) : WEATHER);
    }
    const names = Object.keys(mats), parts = await Promise.all(info.kinds.map(async (k) => {
      const g = await gltf.loadAsync(`${BASE}models/${id}/${k.file}`), geos = []; g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => { if (!o.isMesh) return; const geometry = upright(o.geometry); geometry.applyMatrix4(o.matrixWorld); const want = o.material.name, name = names.find((n) => n === want) || names.find((n) => n.endsWith('_' + want)) || names.find((n) => n.endsWith(want)) || names[0]; geometry.computeBoundingSphere(); geometry.computeBoundingBox(); geos.push({ geometry, material: mats[name], leaf: info.mats[name].leaf }); });
      const box = new THREE.Box3(); geos.forEach((q) => box.union(q.geometry.boundingBox)); return { id: k.id, geos, box };
    }));
    return { id, parts };
  })(); libs.set(key, p); return p;
}

/** A model from our own art pipeline (public/art/<name>.glb): one mesh with its baked maps. */
export async function art(name, o = {}) {
  const key = 'art:' + name + JSON.stringify(o); if (libs.has(key)) return libs.get(key);
  const p = (async () => {
    const g = await gltf.loadAsync(`${BASE}art/${name}.glb`), out = []; g.scene.updateMatrixWorld(true);
    g.scene.traverse((m) => { if (!m.isMesh) return; const s = m.material, geometry = m.geometry; geometry.applyMatrix4(m.matrixWorld); geometry.computeBoundingBox(); geometry.computeBoundingSphere(); for (const t of [s.map, s.normalMap, s.roughnessMap]) if (t) t.anisotropy = 8;
      out.push({ name: m.name, geometry, material: std({ map: s.map, normalMap: s.normalMap, roughnessMap: s.roughnessMap, metalnessMap: s.metalnessMap, metalness: s.metalnessMap ? 1 : (o.metal ?? 0), roughness: 1, color: o.tint || '#ffffff', side: THREE.FrontSide }, o.patch || WEATHER) }); });
    const box = new THREE.Box3(); out.forEach((q) => box.union(q.geometry.boundingBox)); return { name, geos: out, box };
  })(); libs.set(key, p); return p;
}

export class Kit {
  /** world: gets the colliders. */
  constructor(world, scatter) { this.world = world; this.scatter = scatter; this.group = new THREE.Group(); this.batch = new Map(); this.inst = new Map(); this.things = new Map(); this.stack = [new THREE.Matrix4()]; this.rng = new Rng(77); this.glass = []; this.lights = []; }
  get top() { return this.stack[this.stack.length - 1]; }
  /** Everything built inside f stands at x, y, z turned by yaw. */
  /** A roofed space around where we stand now: no snow lies in it and no rain falls on it. */
  room(w, l, y0, y1) { const e = this.top.elements; (this.rooms ??= []).push([e[12], e[14], w / 2, l / 2, e[0], e[8], e[13] + y0, e[13] + y1]); }
  at(x, y, z, yaw, f) { const m = new THREE.Matrix4().makeRotationY(yaw || 0).setPosition(x, y, z).premultiply(this.top); this.stack.push(m); const r = f(this); this.stack.pop(); return r; }
  point(x, y, z) { return new THREE.Vector3(x, y, z).applyMatrix4(this.top); }
  yaw() { const e = this.top.elements; return Math.atan2(e[8], e[0]); }

  bin(mat) { if (!this.batch.has(mat)) this.batch.set(mat, { pos: [], nor: [], uv: [], edge: [], idx: [] }); return this.batch.get(mat); }
  /** Box with its foot at y. flush: its ends meet other boxes, so they are no edges. o: { yaw, pitch, roll, solid (default true), matter, thick, tile, ref, name, nav (blocks walking, default true) } */
  box(mat, x, y, z, sx, sy, sz, o = {}) {
    const s = surface(mat); const b = this.bin(mat), t = 1 / (o.tile || s.tile);
    const local = m0.compose(v0.set(x, y + sy / 2, z), q0.setFromEuler(e0.set(o.pitch || 0, o.yaw || 0, o.roll || 0, 'YXZ')), v1.set(1, 1, 1)), M = new THREE.Matrix4().multiplyMatrices(this.top, local), hx = sx / 2, hy = sy / 2, hz = sz / 2, off = (o.seed ?? (x * 0.37 + z * 0.71)) % 1;
    const face = (n, u, w, hu, hw, hn) => { const i = b.pos.length / 3; for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { v0.set(n[0] * hn + u[0] * a * hu + w[0] * c * hw, n[1] * hn + u[1] * a * hu + w[1] * c * hw, n[2] * hn + u[2] * a * hu + w[2] * c * hw).applyMatrix4(M); b.pos.push(v0.x, v0.y, v0.z); v1.set(...n).transformDirection(M); b.nor.push(v1.x, v1.y, v1.z); b.uv.push((a * hu + hu) * t + off, (c * hw + hw) * t + (Math.abs(n[1]) < 0.5 ? y * t : off)); b.edge.push(a * hu, c * hw, o.flush && Math.abs(n[0]) < 0.5 ? 1e3 : hu, hw); } b.idx.push(i, i + 1, i + 2, i, i + 2, i + 3); };
    face([0, 0, 1], [1, 0, 0], [0, 1, 0], hx, hy, hz); face([0, 0, -1], [-1, 0, 0], [0, 1, 0], hx, hy, hz); face([1, 0, 0], [0, 0, -1], [0, 1, 0], hz, hy, hx); face([-1, 0, 0], [0, 0, 1], [0, 1, 0], hz, hy, hx); face([0, 1, 0], [1, 0, 0], [0, 0, -1], hx, hz, hy); face([0, -1, 0], [1, 0, 0], [0, 0, 1], hx, hz, hy);
    if (o.solid !== false) return this.world.addBox(M, hx, hy, hz, o.matter || s.matter, { thick: o.thick, ref: o.ref, name: o.name, nav: o.nav, see: o.see });
    return null;
  }
  /** Upright round thing. */
  /** A curved sheet: f(u, v) -> [x, y, z] for u, v in 0..1, seen from both sides. Only drawn; what stops bullets is put up with hit(). */
  sheet(mat, f, nu, nv, su = 1, sv = 1) {
    const s = surface(mat); const b = this.bin(mat), P = [], t = 1 / s.tile, at = (i, j) => P[clamp(j, 0, nv) * (nu + 1) + clamp(i, 0, nu)]; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) P.push(new THREE.Vector3(...f(i / nu, j / nv)).applyMatrix4(this.top));
    for (const e of [1, -1]) { const o = b.pos.length / 3; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const p = at(i, j); v0.subVectors(at(i + 1, j), at(i - 1, j)); v1.subVectors(at(i, j + 1), at(i, j - 1)); v0.cross(v1).normalize().multiplyScalar(e); b.pos.push(p.x + v0.x * 0.004, p.y + v0.y * 0.004, p.z + v0.z * 0.004); b.nor.push(v0.x, v0.y, v0.z); b.uv.push(i / nu * su * t, j / nv * sv * t); b.edge.push(0, 0, 0, 0); if (i < nu && j < nv) { const q = o + j * (nu + 1) + i; if (e > 0) b.idx.push(q, q + 1, q + nu + 1, q + nu + 1, q + 1, q + nu + 2); else b.idx.push(q, q + nu + 1, q + 1, q + 1, q + nu + 1, q + nu + 2); } } }
  }
  /** A box that is only felt, not seen. */
  /** One of the finished models. o: { s, matter, thick, solid (true: a hollow box round it, 'mesh': its own shape, [[x, y, z, sx, sy, sz, matter, thick], ..]: these boxes, false), nav, ref }. false if there is no such model. */
  prop(id, x, y, z, yaw = 0, o = {}) {
    const T = PROPS.get(id); if (!T) return false; const s = o.s || 1, M = new THREE.Matrix4().multiplyMatrices(this.top, m0.compose(v0.set(x, y, z), q0.setFromEuler(e0.set(o.pitch || 0, yaw, o.roll || 0, 'YXZ')), v1.set(s, s, s))); if (!this.things.has(id)) this.things.set(id, []); this.things.get(id).push(M); const k = o.solid ?? true, c = T.lo.map((q, i) => (q + T.hi[i]) / 2 * s), d = T.lo.map((q, i) => (T.hi[i] - q) * s);
    if (k === 'mesh') this.world.addMesh(T.lods[1] || T.lods[0], M, o.matter || 'steel', { nav: o.nav, ref: o.ref }); else if (k) this.at(x, y, z, yaw, () => { for (const [bx, by, bz, sx, sy, sz, matter, thick] of k === true ? [[c[0], 0, c[2], d[0] * 0.92, d[1] * 0.96, d[2] * 0.92, o.matter || 'sheet', o.thick ?? 2]] : k) this.hit(bx, by, bz, sx, sy, sz, matter, { thick, nav: o.nav }); }); return true;
  }
  hit(x, y, z, sx, sy, sz, matter, o = {}) { const M = new THREE.Matrix4().multiplyMatrices(this.top, m0.compose(v0.set(x, y + sy / 2, z), q0.setFromEuler(e0.set(o.pitch || 0, o.yaw || 0, o.roll || 0, 'YXZ')), v1.set(1, 1, 1))); return this.world.addBox(M, sx / 2, sy / 2, sz / 2, matter, { thick: o.thick, nav: o.nav, see: o.see }); }
  tube(mat, x, y, z, r, h, o = {}) {
    const s = surface(mat); const b = this.bin(mat), n = o.seg || 14, t = 1 / s.tile, M = new THREE.Matrix4().multiplyMatrices(this.top, m0.compose(v0.set(x, y, z), q0.setFromEuler(e0.set(o.pitch || 0, o.yaw || 0, o.roll || 0, 'YXZ')), v1.set(1, 1, 1))), i0 = b.pos.length / 3, r1 = o.top ?? r;
    for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2, c = Math.cos(a), d = Math.sin(a); for (const [q, yy] of [[r, 0], [r1, h]]) { v0.set(c * q, yy, d * q).applyMatrix4(M); b.pos.push(v0.x, v0.y, v0.z); v1.set(c, (r - r1) / h, d).normalize().transformDirection(M); b.nor.push(v1.x, v1.y, v1.z); b.uv.push(k / n * Math.max(1, Math.round(6.28 * r * t)), yy * t); b.edge.push(0, yy - h / 2, o.cap === false ? 0 : 1e3, h / 2); } if (k < n) { const j = i0 + k * 2; b.idx.push(j, j + 1, j + 2, j + 2, j + 1, j + 3); } }
    if (o.cap !== false && r1 > 0.01) { const c = b.pos.length / 3; v0.set(0, h, 0).applyMatrix4(M); v1.set(0, 1, 0).transformDirection(M); b.pos.push(v0.x, v0.y, v0.z); b.nor.push(v1.x, v1.y, v1.z); b.uv.push(0.5, 0.5); b.edge.push(0, 0, 0, 0); for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; v0.set(Math.cos(a) * r1, h, Math.sin(a) * r1).applyMatrix4(M); b.pos.push(v0.x, v0.y, v0.z); b.nor.push(v1.x, v1.y, v1.z); b.uv.push(Math.cos(a) * r1 * t, Math.sin(a) * r1 * t); b.edge.push(0, 0, 0, 0); if (k < n) b.idx.push(c, c + k + 2, c + k + 1); } }
    if (o.cap !== false && (o.pitch || o.roll)) { const c = b.pos.length / 3; v0.set(0, 0, 0).applyMatrix4(M); v1.set(0, -1, 0).transformDirection(M); b.pos.push(v0.x, v0.y, v0.z); b.nor.push(v1.x, v1.y, v1.z); b.uv.push(0.5, 0.5); b.edge.push(0, 0, 0, 0); for (let k = 0; k <= n; k++) { const a = k / n * Math.PI * 2; v0.set(Math.cos(a) * r, 0, Math.sin(a) * r).applyMatrix4(M); b.pos.push(v0.x, v0.y, v0.z); b.nor.push(v1.x, v1.y, v1.z); b.uv.push(Math.cos(a) * r * t, Math.sin(a) * r * t); b.edge.push(0, 0, 0, 0); if (k < n) b.idx.push(c, c + k + 1, c + k + 2); } } // one that lies down shows its other end too
    if (o.solid !== false) { const q = r * 0.86; return this.world.addBox(new THREE.Matrix4().multiplyMatrices(M, m0.makeTranslation(0, h / 2, 0)), q, h / 2, q, o.matter || s.matter, { thick: o.thick, ref: o.ref, nav: o.nav }); }
    return null;
  }
  /** A wall from a to b (x, z) with openings: [{ at (metres along), w, y, h, glass, frame }] */
  wall(mat, x0, z0, x1, z1, y, h, th, holes = [], o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0);
    o = { flush: true, ...o }; this.at(x0, y, z0, yaw, () => {
      const cuts = [...holes].sort((a, b) => a.at - b.at); let u = 0;
      for (const c of cuts) { const a = c.at - c.w / 2, b = c.at + c.w / 2; if (a > u) this.box(mat, (u + a) / 2, 0, 0, a - u, h, th, o); if (c.y > 0.01) this.box(mat, c.at, 0, 0, c.w, c.y, th, o); if (c.y + c.h < h - 0.01) this.box(mat, c.at, c.y + c.h, 0, c.w, h - c.y - c.h, th, o);
        if (c.frame) { const f = 0.07, d = th + 0.04; this.box(c.frame, c.at - c.w / 2 + f / 2, c.y, 0, f, c.h, d, { solid: false }); this.box(c.frame, c.at + c.w / 2 - f / 2, c.y, 0, f, c.h, d, { solid: false }); this.box(c.frame, c.at, c.y + c.h - f, 0, c.w, f, d, { solid: false }); if (c.y > 0.05) this.box(c.frame, c.at, c.y, 0, c.w, f, d + 0.06, { solid: false }); if (c.w > 1.7) this.box(c.frame, c.at, c.y, 0, f * 0.7, c.h, d, { solid: false }); }
        if (c.glass) this.pane(c.at, c.y, 0, c.w, c.h, 0, c.glass); u = b; }
      if (o.nav !== false) for (const c of cuts) if (c.y < 0.3 && c.h > 1.7 && !c.glass) { const p = this.point(c.at, 0, 0), q = this.point(c.at, 0, 1); (this.world.doors ||= []).push({ x: p.x, y: p.y, z: p.z, nx: q.x - p.x, nz: q.z - p.z }); }
      if (u < L) this.box(mat, (u + L) / 2, 0, 0, L - u, h, th, o);
    });
  }
  /** Glass that cracks and then falls out. kind: 'glass' or 'armglass' */
  pane(x, y, z, w, h, yaw = 0, kind = 'glass') {
    const M = new THREE.Matrix4().multiplyMatrices(this.top, m0.compose(v0.set(x, y + h / 2, z), q0.setFromEuler(e0.set(0, yaw, 0)), v1.set(1, 1, 1))).clone(), p = { matrix: M, w, h, kind: typeof kind === 'string' ? kind : 'glass', hits: [], broken: false }; p.col = this.world.addBox(M, w / 2, h / 2, 0.01, p.kind, { thick: MATTER[p.kind].thick, ref: p, nav: false, see: true, pane: true }); this.glass.push(p); return p;
  }
  /** Many copies of a scanned thing, each solid if asked. list: [[x, y, z, yaw, scale, tiltX, tiltZ]] in the current frame. */
  async put(src, list, o = {}) {
    const lib = typeof src === 'string' ? await (o.art ? art(src, o.opt) : library(src, o.opt)) : src, part = lib.parts ? lib.parts[o.part || 0] : lib; if (!list.length) return part;
    const ms = list.map(([x, y, z, yaw = 0, s = 1, tx = 0, tz = 0]) => new THREE.Matrix4().multiplyMatrices(this.top, m0.compose(v0.set(x, y, z), q0.setFromEuler(e0.set(tx, yaw, tz, 'YXZ')), v1.set(s, s, s))));
    if (!this.inst.has(part)) this.inst.set(part, { part, o, ms: [] }); this.inst.get(part).ms.push(...ms);
    if (o.solid) { const b = part.box, c = b.getCenter(new THREE.Vector3()), h = b.getSize(new THREE.Vector3()).multiplyScalar(0.5); for (const m of ms) { if (o.solid === 'mesh') this.world.addMesh(part.geos[0].geometry, m, o.matter || 'rock', { nav: o.nav }); else { const M = m.clone().multiply(m0.makeTranslation(c.x, c.y, c.z)), k = v1.setFromMatrixScale(m).x; M.scale(v1.set(1 / k, 1 / k, 1 / k)); this.world.addBox(M, h.x * k, h.y * k, h.z * k, o.matter || 'wood', { thick: o.thick, nav: o.nav, ref: o.ref }); } } }
    return part;
  }
  lamp(x, y, z, color = '#ffd9a0', power = 60, dist = 26) { const p = this.point(x, y, z); this.lights.push({ p, color, power, dist }); }

  finish(maxLights = 8) {
    for (const [name, b] of this.batch) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2)); g.setAttribute('aEdge', new THREE.Float32BufferAttribute(b.edge, 4)); g.setIndex(b.idx); const m = new THREE.Mesh(g, surface(name).mat); m.castShadow = m.receiveShadow = true; m.name = name; this.group.add(m); }
    for (const { part, ms } of this.inst.values()) { const c = part.box.getCenter(new THREE.Vector3()), r = part.box.getSize(new THREE.Vector3()).length() / 2, k = this.scatter.kindOf([part.geos, ...(part.low || [])], r, { cast: 'all', keep: 22, whole: true, near: 0.07, mid: 0.018 }); for (const m of ms) { const p = c.clone().applyMatrix4(m), e = m.elements; k.items.push({ m, x: p.x, y: p.y, z: p.z, r: r * Math.hypot(e[0], e[1], e[2]) }); } }
    for (const [id, ms] of this.things) { const T = PROPS.get(id), material = T.still ||= T.make({ metalness: 0.7 }), b = new THREE.Box3().setFromBufferAttribute(T.lods[0].attributes.position), c = b.getCenter(new THREE.Vector3()), r = b.getSize(new THREE.Vector3()).length() / 2, k = this.scatter.kindOf(T.lods.map((geometry) => [{ geometry, material }]), r, { cast: 'all', keep: 22, whole: true, near: 0.09, mid: 0.026 }); for (const m of ms) { const p = c.clone().applyMatrix4(m), e = m.elements; k.items.push({ m, x: p.x, y: p.y, z: p.z, r: r * Math.hypot(e[0], e[1], e[2]) }); } }
    if (this.glass.length) this.makeGlass();
    this.lights.slice(0, maxLights).forEach((l) => { const p = new THREE.PointLight(l.color, l.power, l.dist, 1.8); p.position.copy(l.p); this.group.add(p); });
    this.batch.clear(); this.inst.clear(); this.things.clear(); return this.group;
  }
  makeGlass() {
    const n = this.glass.length, g = new THREE.PlaneGeometry(1, 1), hits = this.hitAttr = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-9), 4), size = new THREE.InstancedBufferAttribute(new Float32Array(n * 2), 2); g.setAttribute('aHits', hits); g.setAttribute('aSize', size);
    const m = glassMaterial(); patch(m, { ...WEATHER, key: 'pane', vHead: 'attribute vec4 aHits; attribute vec2 aSize; varying vec4 vHits; varying vec2 vP;', vMain: 'vHits = aHits; vP = position.xy * aSize;', fHead: /* glsl */`varying vec4 vHits; varying vec2 vP; float hh( float n ) { return fract( sin( n * 91.345 ) * 47453.5453 ); }
      float crack( vec2 c ) { vec2 d = vP - c; float r = length( d ); if ( r > 1.6 ) return 0.0; float a = atan( d.y, d.x ) / 6.2831853 + 0.5, k = 0.0; for ( int i = 0; i < 13; i ++ ) { float t = hh( float( i ) + c.x * 7.0 ), da = abs( a - t - sin( r * 19.0 + t * 40.0 ) * 0.006 ); da = min( da, 1.0 - da ) * 6.283 * r; k = max( k, smoothstep( 0.006, 0.001, da ) * step( r, 0.35 + hh( float( i ) + 3.0 ) * 1.2 ) ); }
        for ( int i = 1; i < 5; i ++ ) { float q = 0.05 * float( i * i ) * ( 0.8 + 0.4 * hh( floor( a * 13.0 ) + float( i ) ) ); k = max( k, smoothstep( 0.005, 0.001, abs( r - q ) ) * 0.8 ); } return max( k, smoothstep( 0.05, 0.02, r ) ); }`,
      fMap: 'float ck = 0.0; if ( vHits.x > -8.0 ) { if ( distance( vP, vHits.xy ) < 0.009 ) discard; ck = crack( vHits.xy ); } if ( vHits.z > -8.0 ) { if ( distance( vP, vHits.zw ) < 0.009 ) discard; ck = max( ck, crack( vHits.zw ) ); } diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.85, 0.92, 0.94 ), ck ); diffuseColor.a = mix( diffuseColor.a, 0.9, ck );', fRough: WEATHER.fRough + ' roughnessFactor = mix( roughnessFactor, 0.6, ck );' }); m.side = THREE.DoubleSide; m.depthWrite = false;
    const mesh = this.paneMesh = new THREE.InstancedMesh(g, m, n); this.glass.forEach((p, i) => { p.i = i; size.setXY(i, p.w, p.h); mesh.setMatrixAt(i, p.matrix.clone().scale(new THREE.Vector3(p.w, p.h, 1))); }); mesh.computeBoundingSphere(); mesh.renderOrder = 4; mesh.receiveShadow = true; this.group.add(mesh);
  }
  /** Returns true if this shot brought the pane down. */
  hitPane(p, point) {
    if (p.broken) return false; const l = point.clone().applyMatrix4(p.matrix.clone().invert()), A = this.hitAttr; p.hits.push(l); const n = p.hits.length;
    if (p.kind !== 'armglass' && (n > 2 || this.rng.chance(0.22 + 0.3 * (n - 1)))) { p.broken = true; this.paneMesh.setMatrixAt(p.i, new THREE.Matrix4().makeScale(0, 0, 0)); this.paneMesh.instanceMatrix.needsUpdate = true; p.col.off = true; return true; }
    if (p.kind === 'armglass') { const near = p.hits.filter((q) => q.distanceTo(l) < 0.45).length; p.col.thick = Math.min(p.col.thick, MATTER.armglass.thick * Math.max(0.2, 1 - 0.3 * near)); } // every hit close to the last weakens it
    const o = ((n - 1) % 2) * 2; A.array[p.i * 4 + o] = l.x; A.array[p.i * 4 + o + 1] = l.y; A.needsUpdate = true; return false;
  }
}
export { U };
