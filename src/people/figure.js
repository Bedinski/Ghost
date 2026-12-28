// What a person looks like, whole or not. One shared model per outfit; every person has a skeleton texture and a set of wounds of their own.
import * as THREE from 'three';
import { patch } from '../render/shared.js';
import { texture } from '../world/surfaces.js';
import { Body, Moves, NB, B } from './rig.js';
import { clamp, rnd } from '../core/util.js';

const BASE = import.meta.env.BASE_URL, figs = new Map();
export const LIMB = { torso: 0, head: 1, lArm: 2, rArm: 3, lLeg: 4, rLeg: 5 };
export const JOINTS = { 1: [B.neck, B.head], 2: [B.lArm, B.lFore, B.lHand], 3: [B.rArm, B.rFore, B.rHand], 4: [B.lLeg, B.lShin, B.lFoot, B.lToe], 5: [B.rLeg, B.rShin, B.rFoot, B.rToe] };
const HUGE = new THREE.Sphere(new THREE.Vector3(), 1e5), MAXW = 12, MAXG = 5;

export async function loadFigure(id) {
  if (figs.has(id)) return figs.get(id);
  const p = (async () => {
    const [info, buf] = await Promise.all([fetch(`${BASE}people/${id}.json`).then((r) => r.json()), fetch(`${BASE}people/${id}.bin`).then((r) => r.arrayBuffer()), Moves.load()]), F = { id, ...info, lods: [] }; for (const k of ['bind', 'align', 'off']) F[k] = Float32Array.from(info[k]);
    for (const l of info.lods) {
      let a = l.at; const n = l.n, pad = n % 2 ? 2 : 0, q = new Uint16Array(buf, a, n * 3); a += n * 6 + pad; const nor = new Int8Array(buf, a, n * 4); a += n * 4; const uv = new Uint16Array(buf, a, n * 2); a += n * 4; const bi = new Uint8Array(buf, a, n * 4); a += n * 4; const bw = new Uint8Array(buf, a, n * 4); a += n * 4; const cut = new Uint8Array(buf, a, n * 2); a += n * 2 + pad; const ix = new Uint16Array(buf, a, l.i);
      const pos = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) pos[i] = info.lo[i % 3] + q[i] / 65535 * (info.hi[i % 3] - info.lo[i % 3]); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setAttribute('skinIndex', new THREE.BufferAttribute(bi, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(bw, 4, true)); g.setAttribute('aCut', new THREE.BufferAttribute(cut, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.9, 0), 3); F.lods.push(g);
    }
    // the clips were made for one body; find how high this one's hips must be so that its soles touch
    F.lift = 0; const b = new Body(F); b.pos.set(0, 0, 0); b.update(0); F.lift = F.sole - Math.min(b.jp[B.lFoot * 3 + 1], b.jp[B.rFoot * 3 + 1]); b.dispose();
    F.maps = { map: texture(`people/${id}_c.webp`, true, false), normalMap: texture(`people/${id}_n.webp`, false, false), roughnessMap: texture(`people/${id}_r.webp`, false, false) }; for (const t of Object.values(F.maps)) t.flipY = false; F.cloth = await clothColour(id); return F;
  })(); figs.set(id, p); return p;
}
async function clothColour(id) { const i = new Image(); i.src = `${BASE}people/${id}_s.webp`; await i.decode(); const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 8, 8); const d = g.getImageData(0, 0, 8, 8).data; let r = 0, q = 0, b = 0; for (let k = 0; k < 256; k += 4) { r += d[k]; q += d[k + 1]; b += d[k + 2]; } return new THREE.Color(r / 16320, q / 16320, b / 16320).convertSRGBToLinear(); }

const V_HEAD = /* glsl */`attribute vec2 aCut; flat varying float vLimb; varying float vAlong; varying vec3 vBind;`;
const V_MAIN = /* glsl */`vLimb = floor( aCut.x / 40.0 + 0.5 ); vAlong = aCut.y / 51.0 - 1.0; vBind = position;`;
const CUTS = /* glsl */`
  flat varying float vLimb; varying float vAlong; varying vec3 vBind; uniform float uCut[ 6 ]; uniform vec4 uPiece; uniform vec4 uGouge[ ${MAXG} ]; uniform int uGn; uniform float uTorn;
  float gh( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  float gn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( gh( i ), gh( i + vec3( 1, 0, 0 ) ), f.x ), mix( gh( i + vec3( 0, 1, 0 ) ), gh( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( gh( i + vec3( 0, 0, 1 ) ), gh( i + vec3( 1, 0, 1 ) ), f.x ), mix( gh( i + vec3( 0, 1, 1 ) ), gh( i + vec3( 1, 1, 1 ) ), f.x ), f.y ), f.z ); }
  float jag() { return ( gn( vBind * 21.0 ) - 0.5 ) * 0.20 + ( gn( vBind * 46.0 ) - 0.5 ) * 0.05; }
  bool missing() { if ( uTorn < 0.5 ) return false; float a = vAlong + jag();
    if ( uPiece.x > 0.5 ) { if ( abs( vLimb - uPiece.x ) > 0.5 || a < uPiece.y || a > uPiece.z ) return true; }
    else if ( vLimb > 0.5 && a > uCut[ int( vLimb + 0.5 ) ] ) return true;
    for ( int i = 0; i < uGn; i ++ ) { vec3 d = vBind - uGouge[ i ].xyz; if ( length( d ) < uGouge[ i ].w * ( 0.72 + 0.56 * gn( vBind * 42.0 ) ) ) return true; } return false; }`;
const F_HEAD = CUTS + /* glsl */`
  uniform vec4 uW[ ${MAXW} ]; uniform vec4 uWt[ ${MAXW} ]; uniform int uWn; uniform float uSplat, uSoak, uXrayOn; uniform vec4 uCapP[ 6 ]; uniform vec4 uCapN[ 6 ]; uniform vec3 uCapX[ 6 ]; uniform vec4 uGougeW[ ${MAXG} ]; float gFlesh; vec3 gFn; float gBlood;
  vec3 meat( vec3 p ) { float a = gn( p * 13.0 ), b = gn( p * vec3( 9.0, 34.0, 9.0 ) + 5.0 ); vec3 m = mix( vec3( 0.20, 0.006, 0.012 ), vec3( 0.36, 0.022, 0.028 ), smoothstep( 0.42, 0.52, a ) ); return mix( m, vec3( 0.50, 0.075, 0.065 ), smoothstep( 0.66, 0.70, b ) * 0.7 ) * 0.5; }
  // a limb seen end on, drawn rather than photographed: rim, fat, bundles of muscle, clean bone with its marrow. k: 0 one bone, 1 two bones, 2 torn neck
  vec4 gore( float k, vec2 c ) { float r = length( c ), a = atan( c.y, c.x ); float w = 0.018, sm = r + ( gn( vec3( c * 3.0, k ) ) - 0.5 ) * 0.10; vec2 q = vec2( a * 0.9549, r * 2.2 ); float cell = 9.0, two = 9.0; 
    for ( int i = 0; i < 7; i ++ ) { float t = float( i ) * 0.8976 + 0.3; vec2 o = vec2( cos( t ), sin( t ) ) * ( mod( float( i ), 2.0 ) < 0.5 ? 0.62 : 0.42 ); float d = length( c - o ); if ( d < cell ) { two = cell; cell = d; } else two = min( two, d ); } float seam = smoothstep( 0.075, 0.03, two - cell );
    vec3 m = mix( vec3( 0.30, 0.012, 0.018 ), vec3( 0.43, 0.030, 0.034 ), smoothstep( 0.30, 0.20, cell ) ); m = mix( m, vec3( 0.62, 0.17, 0.13 ), seam * 0.75 ); m = mix( m, vec3( 0.80, 0.47, 0.30 ), smoothstep( 0.84 - w, 0.84 + w, sm ) ); m = mix( m, vec3( 0.34, 0.03, 0.03 ), smoothstep( 0.94 - w, 0.94 + w, sm ) ); float h = seam * -0.3 + smoothstep( 0.30, 0.0, cell ) * 0.5;
    float b = 9.0, br = 0.25; if ( k < 0.5 ) b = length( c - vec2( 0.03, -0.02 ) ); else if ( k < 1.5 ) { b = min( length( c - vec2( 0.30, 0.04 ) ), length( c - vec2( -0.27, -0.05 ) ) ); br = 0.17; } else { b = length( c - vec2( 0.0, -0.30 ) ) + 0.03 * sin( a * 7.0 ); br = 0.24; float p = abs( length( c - vec2( 0.0, 0.26 ) ) - 0.14 ); m = mix( m, vec3( 0.80, 0.52, 0.42 ), smoothstep( 0.05, 0.03, p ) ); m = mix( m, vec3( 0.03, 0.002, 0.003 ), smoothstep( 0.12, 0.10, length( c - vec2( 0.0, 0.26 ) ) ) ); }
    m = mix( m, vec3( 0.10, 0.004, 0.006 ), smoothstep( br + 0.07, br + 0.03, b ) ); m = mix( m, vec3( 0.86, 0.77, 0.58 ), smoothstep( br + w, br - w, b ) ); m = mix( m, vec3( 0.52, 0.09, 0.06 ), smoothstep( br * 0.52 + w, br * 0.52 - w, b ) ); return vec4( m, h + smoothstep( br + 0.05, br, b ) * 0.8 ); }`;
const F_MAP = /* glsl */`
  if ( missing() ) discard; gFlesh = 0.0; gFn = vec3( 0.0 ); gBlood = 0.0; vec3 fresh = vec3( 0.105, 0.0022, 0.0042 );
  if ( ! gl_FrontFacing ) { // looking into the body: the plane of the cut is worked out per pixel, so a stump is solid however ragged its edge
    vec3 ray = normalize( vWPos - cameraPosition ); float far = distance( vWPos, cameraPosition ), best = 1e9, inner = 0.0; gFn = - ray;
    if ( uTorn > 0.5 ) { float a = vAlong; if ( uPiece.x > 0.5 ) inner = 1.0; else if ( vLimb > 0.5 && uCut[ int( vLimb + 0.5 ) ] < 9.0 ) inner = 1.0; for ( int i = 0; i < uGn; i ++ ) inner = max( inner, smoothstep( 0.32, 0.2, length( vBind - uGouge[ i ].xyz ) ) ); }
    gFlesh = inner; diffuseColor.rgb = mix( diffuseColor.rgb, meat( vBind ) * 0.45, inner );
    if ( uTorn > 0.5 ) for ( int l = 1; l < 6; l ++ ) { if ( uCapN[ l ].w < 0.5 ) continue; float dn = dot( ray, uCapN[ l ].xyz ); if ( dn > -0.02 ) continue; float t = dot( uCapP[ l ].xyz - cameraPosition, uCapN[ l ].xyz ) / dn; if ( t > far + 0.05 || t < 0.0 || t > best ) continue;
      vec3 h = cameraPosition + ray * t - uCapP[ l ].xyz; vec3 X = uCapX[ l ], Y = cross( uCapN[ l ].xyz, X ); vec2 c = vec2( dot( h, X ), dot( h, Y ) ) / uCapP[ l ].w; float r = length( c ); if ( r > 1.5 ) continue; best = t; inner = 1.0; gFlesh = 1.0; c *= min( 1.0, 0.97 / max( r, 1e-3 ) );
      float k = uCapN[ l ].w - 1.0; vec4 g = gore( k, c ); float e = 0.02, gx = gore( k, c + vec2( e, 0.0 ) ).w - g.w, gy = gore( k, c + vec2( 0.0, e ) ).w - g.w; diffuseColor.rgb = g.rgb * vec3( 0.62, 0.55, 0.55 ); gFn = normalize( uCapN[ l ].xyz - ( X * gx + Y * gy ) * 2.2 ); }
    if ( uTorn > 0.5 && uPiece.x < 0.5 ) for ( int i = 0; i < uGn; i ++ ) { vec3 oc = cameraPosition - uGougeW[ i ].xyz; float R = uGougeW[ i ].w * 1.02, b = dot( oc, ray ), q = b * b - dot( oc, oc ) + R * R; if ( q < 0.0 ) continue; float t = - b + sqrt( q ); if ( t > far || t > best ) continue; best = t; inner = 1.0; gFlesh = 1.0; // a crater, not a hollow shell
      vec3 h = ( oc + ray * t ) / R; float dp = - dot( h, ray ); vec3 m = mix( vec3( 0.09, 0.003, 0.006 ), vec3( 0.36, 0.018, 0.024 ), smoothstep( 0.42, 0.50, gn( h * 3.2 ) ) ); m = mix( m, vec3( 0.62, 0.14, 0.12 ), smoothstep( 0.70, 0.74, gn( h * 5.0 + 3.0 ) ) ); diffuseColor.rgb = m * 0.5; gFn = normalize( - h + ( vec3( gn( h * 4.0 ), gn( h * 4.0 + 7.0 ), gn( h * 4.0 + 13.0 ) ) - 0.5 ) * 0.8 ); }
    gBlood = 0.45 * inner;
  } else {
    float lum = clamp( dot( diffuseColor.rgb, vec3( 0.4 ) ) * 2.0, 0.25, 1.0 ), soak = 0.0;
    for ( int i = 0; i < uWn; i ++ ) { vec3 d = vBind - uW[ i ].xyz; float r = length( d ); if ( r > uWt[ i ].z * 1.6 + 0.08 ) continue; float n = gn( vBind * 17.0 ), n2 = gn( vBind * 38.0 );
      vec3 s = vec3( d.x, d.y > 0.0 ? d.y * 1.5 : d.y * 0.5, d.z ); float run = length( s ) + ( n - 0.5 ) * 0.05 + ( n2 - 0.5 ) * 0.014; soak = max( soak, smoothstep( uWt[ i ].z, uWt[ i ].z * 0.93, run ) );
      float h = uW[ i ].w, e = r + ( n2 - 0.5 ) * h * 0.9; float rim = smoothstep( h * 2.1, h * 1.9, e ); if ( rim > 0.0 ) { vec3 m = mix( vec3( 0.36, 0.02, 0.026 ), vec3( 0.60, 0.13, 0.11 ), smoothstep( h * 1.25, h * 1.35, e ) ); diffuseColor.rgb = mix( diffuseColor.rgb, m, rim ); gFlesh = max( gFlesh, rim * 0.9 ); vec3 dir = normalize( d + 1e-5 ); gFn += dir * smoothstep( h * 2.2, h, e ) * smoothstep( h * 0.4, h, e ); float hole = smoothstep( h * 1.02, h * 0.92, e ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.018, 0.001, 0.001 ), hole ); gBlood = max( gBlood, rim ); } }
    if ( uTorn > 0.5 ) { float a = vAlong + jag(), q = 9.0; if ( uPiece.x > 0.5 ) q = min( a - uPiece.y, uPiece.z - a ); else if ( vLimb > 0.5 ) q = uCut[ int( vLimb + 0.5 ) ] - a; soak = max( soak, smoothstep( 0.34, 0.30, q + ( gn( vBind * 13.0 ) - 0.5 ) * 0.42 ) ); float raw = smoothstep( 0.052, 0.044, q ); diffuseColor.rgb = mix( diffuseColor.rgb, meat( vBind ), raw ); gFlesh = max( gFlesh, raw );
      for ( int i = 0; i < uGn; i ++ ) { vec3 d = vBind - uGouge[ i ].xyz; float e = length( d ) / uGouge[ i ].w - ( 0.72 + 0.56 * gn( vBind * 42.0 ) ); float rw = smoothstep( 0.20, 0.17, e ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.30, 0.10, 0.075 ), rw ); gFlesh = max( gFlesh, rw ); soak = max( soak, smoothstep( 1.02, 0.94, e + ( gn( vBind * 15.0 ) - 0.5 ) * 0.9 ) ); } }
    if ( uSplat > 0.0 ) { float n = gn( vBind * 23.0 ) * 0.7 + gn( vBind * 47.0 ) * 0.3; soak = max( soak, smoothstep( 1.0 - uSplat * 0.62, 1.015 - uSplat * 0.62, n + 0.12 ) ); }
    soak = max( soak, uSoak * smoothstep( 0.35, 0.65, gn( vBind * 6.0 ) + uSoak * 0.4 ) ); float keep = 1.0 - gFlesh; diffuseColor.rgb = mix( diffuseColor.rgb, fresh * ( 0.62 + 0.5 * lum ), soak * 0.94 * keep ); gBlood = max( gBlood, soak );
  }`;
const F_ROUGH = 'roughnessFactor = mix( max( roughnessFactor, 0.5 ), 0.38, gBlood ); metalnessFactor *= 1.0 - max( gBlood, gFlesh );';
const F_END = /* glsl */`{ float rm = pow( clamp( 1.0 - dot( normal, normalize( vViewPosition ) ), 0.0, 1.0 ), 3.2 ); vec3 up = normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ); outgoingLight += ( uFogCol * 0.55 + directLight.color * 0.10 ) * rm * ( 0.35 + 0.65 * max( 0.0, dot( normal, up ) * 0.5 + 0.5 ) ) * ( 0.25 + diffuseColor.rgb ) * ( 1.0 - gFlesh ); }`;
const F_NORM = 'if ( ! gl_FrontFacing ) normal = normalize( ( viewMatrix * vec4( gFn, 0.0 ) ).xyz ); else if ( dot( gFn, gFn ) > 0.0 ) normal = normalize( normal + ( viewMatrix * vec4( gFn, 0.0 ) ).xyz * 0.5 );';

const depthPlain = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
export function wounds() { // the uniforms that belong to one person
  return { uCut: { value: [99, 99, 99, 99, 99, 99] }, uPiece: { value: new THREE.Vector4() }, uGouge: { value: Array.from({ length: MAXG }, () => new THREE.Vector4()) }, uGougeW: { value: Array.from({ length: MAXG }, () => new THREE.Vector4()) }, uGn: { value: 0 }, uTorn: { value: 0 }, uW: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, uWt: { value: Array.from({ length: MAXW }, () => new THREE.Vector4()) }, uWn: { value: 0 }, uSplat: { value: 0 }, uSoak: { value: 0 }, uXrayOn: { value: 0 }, uCapP: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uCapN: { value: Array.from({ length: 6 }, () => new THREE.Vector4()) }, uCapX: { value: Array.from({ length: 6 }, () => new THREE.Vector3()) } };
}
function skinMaterial(F, u) { return patch(new THREE.MeshStandardMaterial({ ...F.maps, metalnessMap: F.maps.roughnessMap, metalness: 0.6, roughness: 1, side: THREE.DoubleSide, envMapIntensity: 1 }), { key: 'person', uniforms: u, vHead: V_HEAD, vMain: V_MAIN, fHead: F_HEAD, fMap: F_MAP, fRough: F_ROUGH, fNormal: F_NORM, fEnd: F_END }); }
function skinDepth(u) { const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); d.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + V_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + V_MAIN); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + CUTS).replace('#include <map_fragment>', '#include <map_fragment>\nif ( missing() ) discard;'); }; d.customProgramCacheKey = () => 'personDepth'; return d; }

const v0 = new THREE.Vector3(), v1 = new THREE.Vector3(), m0 = new THREE.Matrix4(), IDM = new THREE.Matrix4();
export class Person {
  constructor(F) {
    this.F = F; this.body = new Body(F); this.u = wounds(); this.mat = skinMaterial(F, this.u); this.torn = false; const m = this.mesh = new THREE.SkinnedMesh(F.lods[0], this.mat); m.skeleton = this.body.skeleton; m.bindMode = 'detached'; m.bindMatrix.copy(IDM); m.bindMatrixInverse.copy(IDM); m.frustumCulled = false; m.boundingSphere = HUGE; m.castShadow = m.receiveShadow = true; m.customDepthMaterial = depthPlain; m.matrixAutoUpdate = false; m.raycast = () => {}; this.lod = 0; this.pieces = []; this.stains = [];
  }
  detail(l) { l = Math.min(l, 2); if (l !== this.lod) { this.lod = l; this.mesh.geometry = this.F.lods[l]; } }
  dispose() { this.body.dispose(); this.mat.dispose(); if (this.depth) this.depth.dispose(); }
  mark() { if (this.torn) return; this.torn = true; this.u.uTorn.value = 1; this.depth = skinDepth(this.u); this.mesh.customDepthMaterial = this.depth; }

  /** A hole in the skin. p: place on the model as built, r: radius in metres, to: how far its blood will spread, rate: how fast. */
  hole(p, r, to, rate) { const u = this.u; let i = u.uWn.value; if (i >= MAXW) i = rnd.int(3, MAXW - 1); else u.uWn.value++; u.uW.value[i].set(p.x, p.y, p.z, r); u.uWt.value[i].set(0, 0, r * 1.5, 0); this.stains[i] = { to, rate }; return i; }
  gouge(p, r, bone = 5) { this.mark(); const u = this.u, i = Math.min(u.uGn.value, MAXG - 1); (this.craters ||= [])[i] = { p: p.clone(), bone, r }; u.uGouge.value[i].set(p.x, p.y, p.z, r); if (u.uGn.value < MAXG) u.uGn.value++; }
  bleed(dt) { const T = this.u.uWt.value; for (let i = 0; i < this.stains.length; i++) { const s = this.stains[i]; if (s && T[i].z < s.to) T[i].z += (s.to - T[i].z) * (1 - Math.exp(-s.rate * dt)); } }
  /** Takes a limb off at `along` (see pack.py: 0 shoulder or hip, 1 elbow or knee, 2 wrist or ankle). kind: 0 thigh, 1 forearm, 2 torn */
  cut(limb, along, kind = 2) { this.mark(); const C = this.u.uCut.value, was = C[limb]; if (along >= was) return null; C[limb] = along; this.cuts = this.cuts || {}; this.cuts[limb] = { along, kind }; const J = JOINTS[limb]; for (let k = 0; k < J.length; k++) if (k >= along) { this.body.gone[J[k]] = 1; } if (limb < 4 && limb > 1) this.body.gone[J[2] + 1] = along < 2.4 ? 1 : 0; return was; }
  /** Bone, place and direction of a point along a limb. */
  along(limb, a, pos, dir) { const J = JOINTS[limb], b = this.body, i = clamp(Math.floor(a), 0, J.length - 1); b.at(J[i], pos); if (limb === 1) { if (i >= 1 || J.length < 2) v0.set(b.top[0], b.top[1], b.top[2]); else b.at(J[1], v0); } else if (i + 1 < J.length) b.at(J[i + 1], v0); else b.on(J[i], limb === 2 ? this.F.tip : limb === 3 ? -this.F.tip : 0, 0, limb > 3 ? 0.12 : 0, v0); dir.subVectors(v0, pos); pos.addScaledVector(dir, a - i); dir.normalize(); return J[i]; }
  radius(limb, a) { return limb === 1 ? (a < 0.8 ? 0.075 : 0.10) : limb < 4 ? (a < 1 ? 0.068 : a < 1.8 ? 0.052 : 0.04) : a < 1 ? 0.105 - 0.03 * a : 0.072 - 0.018 * (a - 1); }
  caps() { if (this.craters) this.craters.forEach((c, i) => { const M = this.body.bones, o = c.bone * 16, { x, y, z } = c.p; this.u.uGougeW.value[i].set(M[o] * x + M[o + 4] * y + M[o + 8] * z + M[o + 12], M[o + 1] * x + M[o + 5] * y + M[o + 9] * z + M[o + 13], M[o + 2] * x + M[o + 6] * y + M[o + 10] * z + M[o + 14], c.r); }); if (!this.cuts) return; for (const l in this.cuts) { const c = this.cuts[l], k = this.along(+l, c.along - 0.02, v0, v1b); this.capAt(this.u, +l, v0b.copy(v0), v1b, k, c, 1); } }
  capAt(u, l, pos, dir, bone, c, sign) { const N = u.uCapN.value[l], P = u.uCapP.value[l], X = u.uCapX.value[l]; N.set(dir.x * sign, dir.y * sign, dir.z * sign, 1 + c.kind); P.set(pos.x, pos.y, pos.z, this.radius(l, c.along) * (this.F.height / 1.8) * 1.12); this.body.on(bone, 0, 0, 1, X); X.sub(this.body.at(bone, v2)); X.addScaledVector(dir, -X.dot(dir)); if (X.lengthSq() < 1e-4) X.set(1, 0, 0); X.normalize(); }

  /** Where a ray goes in and out of the skin: [{ t, n, bind, limb, along, bone, uv, enter }] sorted. Uses the middle detail level. */
  pierce(o, d, max = 1e9) {
    const g = this.F.lods[1], P = g.attributes.position.array, S = g.attributes.skinIndex.array, Wt = g.attributes.skinWeight.array, C = g.attributes.aCut.array, I = g.index.array, n = P.length / 3, M = this.body.bones, X = Person.X && Person.X.length >= P.length ? Person.X : (Person.X = new Float32Array(Math.max(P.length, 40000))), out = [];
    for (let i = 0; i < n; i++) { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; let a = 0, b = 0, c = 0; for (let k = 0; k < 4; k++) { const w = Wt[i * 4 + k]; if (!w) break; const m = S[i * 4 + k] * 16, q = w / 255; a += (M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12]) * q; b += (M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13]) * q; c += (M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14]) * q; } X[i * 3] = a; X[i * 3 + 1] = b; X[i * 3 + 2] = c; }
    const cut = this.u.uCut.value; for (let t = 0; t < I.length; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ex = X[b] - X[a], ey = X[b + 1] - X[a + 1], ez = X[b + 2] - X[a + 2], fx = X[c] - X[a], fy = X[c + 1] - X[a + 1], fz = X[c + 2] - X[a + 2], px = d.y * fz - d.z * fy, py = d.z * fx - d.x * fz, pz = d.x * fy - d.y * fx, det = ex * px + ey * py + ez * pz; if (Math.abs(det) < 1e-12) continue; const iv = 1 / det, tx = o.x - X[a], ty = o.y - X[a + 1], tz = o.z - X[a + 2], u = (tx * px + ty * py + tz * pz) * iv; if (u < 0 || u > 1) continue; const qx = ty * ez - tz * ey, qy = tz * ex - tx * ez, qz = tx * ey - ty * ex, v = (d.x * qx + d.y * qy + d.z * qz) * iv; if (v < 0 || u + v > 1) continue; const s = (fx * qx + fy * qy + fz * qz) * iv; if (s < 0 || s > max) continue;
      const w = 1 - u - v, la = C[I[t] * 2], limb = Math.round(la / 40), al = (C[I[t] * 2 + 1] * w + C[I[t + 1] * 2 + 1] * u + C[I[t + 2] * 2 + 1] * v) / 51 - 1; if (limb && al > cut[limb]) continue; const nx = ey * fz - ez * fy, ny = ez * fx - ex * fz, nz = ex * fy - ey * fx, l = 1 / (Math.hypot(nx, ny, nz) || 1), i0 = I[t] * 4;
      out.push({ t: s, n: new THREE.Vector3(nx * l, ny * l, nz * l), enter: det > 0, bind: new THREE.Vector3(P[a] * w + P[b] * u + P[c] * v, P[a + 1] * w + P[b + 1] * u + P[c + 1] * v, P[a + 2] * w + P[b + 2] * u + P[c + 2] * v), limb, along: al, bone: S[i0] });
    } out.sort((p, q) => p.t - q.t); return out;
  }
}
const v0b = new THREE.Vector3(), v1b = new THREE.Vector3(), v2 = new THREE.Vector3();

/** A limb that has come off: the pose it had, thrown as one stiff piece. */
export class Piece {
  constructor(person, limb, from, to, kind, vel) {
    const p = this.person = person, b = p.body; this.limb = limb; this.u = wounds(); const u = this.u; u.uTorn.value = 1; u.uPiece.value.set(limb, from, to, 0); u.uW.value = p.u.uW.value.map((q) => q.clone()); u.uWt.value = p.u.uWt.value.map((q) => q.clone()); u.uWn.value = p.u.uWn.value; u.uSoak.value = 0.25;
    this.mat = skinMaterial(p.F, u); this.bones0 = new Float32Array(b.bones); this.bones = new Float32Array(b.bones); this.tex = new THREE.DataTexture(this.bones, 12, 12, THREE.RGBAFormat, THREE.FloatType); this.tex.needsUpdate = true; const m = this.mesh = new THREE.SkinnedMesh(p.F.lods[p.lod], this.mat); m.skeleton = { boneTexture: this.tex, bones: [], boneMatrices: this.bones, frame: -1, update() {}, computeBoneTexture() { return this; }, dispose() {} }; m.bindMode = 'detached'; m.frustumCulled = false; m.boundingSphere = HUGE; m.castShadow = m.receiveShadow = true; this.depth = skinDepth(u); m.customDepthMaterial = this.depth; m.matrixAutoUpdate = false; m.raycast = () => {};
    const a = this.a = new THREE.Vector3(), d = this.d0 = new THREE.Vector3(), e = this.e = new THREE.Vector3(), t = new THREE.Vector3(); this.c = { along: from, kind }; const bone = p.along(limb, from + 0.02, a, d); p.capAt(u, limb, a, d, bone, this.c, -1); this.N0 = d.clone().negate(); this.X0 = u.uCapX.value[limb].clone(); p.along(limb, limb === 1 ? 1.95 : Math.min(to, limb < 4 ? 2.6 : 2.9), e, t); this.r = p.radius(limb, from) * 0.85; this.r2 = limb === 1 ? 0.09 : this.r * 0.75; if (a.distanceTo(e) < 0.08) e.copy(a).addScaledVector(d, 0.1); this.len = a.distanceTo(e); this.dir = e.clone().sub(a).normalize(); this.dir0 = this.dir.clone(); this.a0 = a.clone(); this.q = new THREE.Quaternion(); const sp = () => (rnd.next() - 0.5) * 3.2; this.va = vel.clone().add(new THREE.Vector3(sp(), 1 + rnd.next() * 1.8, sp())); this.ve = vel.clone().add(new THREE.Vector3(sp() * 1.6, 0.5 + rnd.next() * 3, sp() * 1.6)); this.spin = (rnd.next() - 0.5) * 8; this.time = 0; this.still = false; this.drip = 0; for (let k = 0; k < NB; k++) void k;
  }
  update(dt, ground, blood) {
    if (this.still) return; this.time += dt; const n = Math.ceil(dt / 0.012), h = dt / n; for (let i = 0; i < n; i++) { for (const [p, v, r] of [[this.a, this.va, this.r], [this.e, this.ve, this.r2]]) { v.y -= 9.8 * h; p.addScaledVector(v, h); const g = ground(p.x, p.z, p.y) + r; if (p.y < g) { p.y = g; if (v.y < -1.2) { if (blood) blood(p, Math.min(1, -v.y / 5)); v.y *= -0.22; } else v.y = 0; const f = Math.exp(-h * 9); v.x *= f; v.z *= f; this.spin *= f; } } v0.subVectors(this.e, this.a); const l = v0.length() || 1e-4, k = (l - this.len) / l * 0.5; this.a.addScaledVector(v0, k); this.e.addScaledVector(v0, -k); v0.multiplyScalar(1 / l); const rv = v1.subVectors(this.ve, this.va).dot(v0) * 0.5; this.va.addScaledVector(v0, rv); this.ve.addScaledVector(v0, -rv); }
    v0.subVectors(this.e, this.a).normalize(); qa.setFromUnitVectors(this.dir, v0); this.q.premultiply(qa); qa.setFromAxisAngle(v0, this.spin * dt); this.q.premultiply(qa); this.dir.copy(v0); m0.makeRotationFromQuaternion(this.q); v1.copy(this.a0).applyQuaternion(this.q); m0.setPosition(this.a.x - v1.x, this.a.y - v1.y, this.a.z - v1.z); const A = m0.elements, S = this.bones0, D = this.bones;
    for (let k = 0; k < NB; k++) { const o = k * 16; for (let c = 0; c < 4; c++) { const x = S[o + c * 4], y = S[o + c * 4 + 1], z = S[o + c * 4 + 2], w = S[o + c * 4 + 3]; for (let r = 0; r < 3; r++) D[o + c * 4 + r] = A[r] * x + A[4 + r] * y + A[8 + r] * z + A[12 + r] * w; D[o + c * 4 + 3] = w; } } this.tex.needsUpdate = true;
    const N = this.u.uCapN.value[this.limb], P = this.u.uCapP.value[this.limb]; v1.copy(this.N0).applyQuaternion(this.q); N.set(v1.x, v1.y, v1.z, N.w); P.set(this.a.x, this.a.y, this.a.z, P.w); this.u.uCapX.value[this.limb].copy(this.X0).applyQuaternion(this.q); if (this.time > 1.2 && this.va.lengthSq() + this.ve.lengthSq() < 0.02 || this.time > 9) this.still = true;
  }
  dispose() { this.tex.dispose(); this.mat.dispose(); this.depth.dispose(); }
}
const qa = new THREE.Quaternion();
