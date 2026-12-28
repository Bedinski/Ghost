// What wheels, boots, oil and rotor wash have left on the ground: one mesh laid over the land that only makes it darker or lighter.
import * as THREE from 'three';
import { U } from '../render/shared.js';
import { Rng, clamp } from '../core/util.js';

const RUT = 0, OIL = 1, WORN = 2, FEET = 3, SCORCH = 4;
export class Marks {
  /** tone: [what dug-out ground looks like next to the rest (r, g, b factors)], deep: how strongly edges catch the light */
  constructor(land, { tone = [0.74, 0.72, 0.70], deep = 1, seed = 3, lift = 0.012 } = {}) { this.T = land; this.tone = tone; this.deep = deep; this.r = new Rng(seed); this.lift = lift; this.p = []; this.q = []; this.s = []; this.i = []; }
  vert(x, z, u, v, kind, k, sx, sz) { const T = this.T; this.p.push(x, T.height(x, z) + this.lift, z); this.q.push(u, v, kind + clamp(k, 0, 0.99)); this.s.push(sx, sz); return this.p.length / 3 - 1; }
  /** A strip along points, `half` metres to each side, moved sideways by `off`. */
  strip(P, kind, half, k, off = 0, loop = false, wob = 0) {
    const c = new THREE.CatmullRomCurve3(P.map(([x, z]) => new THREE.Vector3(x, 0, z)), loop, 'centripetal'), L = c.getLength(), n = Math.max(2, Math.round(L / 0.9)), a = new THREE.Vector3(), t = new THREE.Vector3(), w0 = this.r.next() * 50; let last = -1;
    for (let i = 0; i <= n; i++) { c.getPointAt(i / n, a); c.getTangentAt(i / n, t); const l = Math.hypot(t.x, t.z) || 1, sx = t.z / l, sz = -t.x / l, o = off + wob * (Math.sin(i * 0.071 + w0) + 0.6 * Math.sin(i * 0.19 + w0 * 2)); const e = loop ? 1 : clamp(Math.min(i, n - i) / 6), ids = [-1, 0, 1].map((e2) => this.vert(a.x + sx * (o + e2 * half), a.z + sz * (o + e2 * half), e2, i / n * L, kind, k * e, sx, sz)); if (last >= 0) for (const q of [0, 1]) this.i.push(last + q, ids[q], last + q + 1, last + q + 1, ids[q], ids[q + 1]); last = ids[0]; }
  }
  /** Wheel tracks: `passes` cars that did not drive in exactly the same line. */
  ruts(P, { gauge = 0.82, k = 0.7, passes = 3, loop = false, wide = 0.2, spread = 0.5 } = {}) { for (let q = 0; q < passes; q++) { const o = q ? this.r.range(-spread, spread) : 0, kk = k * (q ? this.r.range(0.4, 0.8) : 1); for (const s of [-1, 1]) this.strip(P, RUT, wide, kk, o + s * gauge, loop, 0.14); } if (passes > 2) this.strip(P, WORN, gauge + 0.9, k * 0.45, 0, loop, 0.1); }
  /** A way people walk every day. */
  feet(P, { k = 0.7, loop = false, lines = 2 } = {}) { for (let q = 0; q < lines; q++) this.strip(P, FEET, 0.32, k * this.r.range(0.7, 1), this.r.range(-0.35, 0.35), loop, 0.12); this.strip(P, WORN, 0.75, k * 0.4, 0, loop, 0.1); }
  spot(x, z, r, kind, k) { const n = Math.max(2, Math.min(8, Math.round(r * 1.2))), a = this.r.next() * 6.283, c = Math.cos(a), s = Math.sin(a), sd = Math.floor(this.r.next() * 60) * 10, b = this.p.length / 3; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const u = i / n * 2 - 1, v = j / n * 2 - 1; this.vert(x + (u * c - v * s) * r, z + (u * s + v * c) * r, u, v, kind, k, sd, 0); if (i && j) { const q = b + j * (n + 1) + i; this.i.push(q - n - 2, q - 1, q - n - 1, q - n - 1, q - 1, q); } } }
  oil(x, z, n = 3, d = 1.6) { for (let i = 0; i < n; i++) this.spot(x + this.r.range(-d, d), z + this.r.range(-d, d), this.r.range(0.25, 0.9), OIL, this.r.range(0.5, 0.95)); }
  worn(x, z, r, k = 0.6) { this.spot(x, z, r, WORN, k); }
  scorch(x, z, r, k = 0.7) { this.spot(x, z, r, SCORCH, k); }
  finish() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(this.q, 3)); g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 2)); g.setIndex(this.i);
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -6, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor, uniforms: { uTone: { value: new THREE.Vector3(...this.tone) }, uDeep: { value: this.deep }, uSunDir: U.uSunDir, uHot: U.uHot },
      vertexShader: 'attribute vec3 aQ; attribute vec2 aS; varying vec3 vQ; varying vec2 vS; varying vec3 vW; varying float vD; void main() { vQ = aQ; vS = aS; vW = position; vec4 p = viewMatrix * vec4( position, 1.0 ); vD = - p.z; gl_Position = projectionMatrix * p; }',
      fragmentShader: /* glsl */`uniform vec3 uTone, uSunDir; uniform float uDeep, uHot; varying vec3 vQ; varying vec2 vS; varying vec3 vW; varying float vD;
        float h1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
        float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }
        void main() { if ( uHot > 0.0 ) discard;
          int kind = int( floor( vQ.z ) ); float k = fract( vQ.z ), u = vQ.x, v = vQ.y, px = fwidth( vW.x ) + fwidth( vW.z ), near = smoothstep( 0.12, 0.02, px ); vec3 c = vec3( 1.0 ); vec2 sun = normalize( uSunDir.xz + 1e-4 ) * clamp( length( uSunDir.xz ) / max( 0.2, uSunDir.y ), 0.0, 2.2 );
          if ( kind == ${RUT} ) { float gaps = smoothstep( 0.18, 0.55, vn( vec2( v * 0.23, vS.x * 3.0 + 7.0 ) ) * 0.6 + vn( vec2( v * 1.3, 3.0 ) ) * 0.4 ), a = abs( u ), bed = smoothstep( 0.86, 0.62, a ), rim = smoothstep( 0.55, 0.80, a ) * smoothstep( 1.0, 0.84, a );
            float tread = smoothstep( 0.35, 0.65, abs( fract( v * 7.5 + a * 1.6 ) - 0.5 ) * 2.0 ); float slope = ( rim > 0.0 ? sign( u ) * ( a > 0.8 ? -1.0 : 1.0 ) : 0.0 ) * rim; k *= gaps;
            c = mix( vec3( 1.0 ), uTone, bed * k * mix( 0.85, 0.65 + 0.5 * tread, near ) ); c *= 1.0 - dot( vS, sun ) * slope * 0.42 * uDeep * k; c += rim * 0.06 * k; }
          else if ( kind == ${OIL} ) { float d = length( vec2( u, v ) ) + ( vn( vec2( u, v ) * 2.6 + vS.x ) - 0.5 ) * 0.75 + ( vn( vec2( u, v ) * 8.0 + vS.x ) - 0.5 ) * 0.22; c = mix( vec3( 1.0 ), vec3( 0.36, 0.34, 0.33 ), smoothstep( 0.78, 0.45, d ) * k * smoothstep( 1.0, 0.85, length( vec2( u, v ) ) ) ); }
          else if ( kind == ${FEET} ) { float s = floor( v / 0.42 ), side = mod( s, 2.0 ) * 2.0 - 1.0; vec2 q = vec2( ( u - side * 0.40 + ( h1( vec2( s, 2.0 ) ) - 0.5 ) * 0.25 ) * 0.32, ( fract( v / 0.42 ) - 0.5 ) * 0.42 + ( h1( vec2( s, 5.0 ) ) - 0.5 ) * 0.06 ); float w = 0.052 * ( 1.0 - 0.25 * smoothstep( 0.02, -0.06, q.y ) ), d = length( vec2( q.x / w, q.y / 0.135 ) ), on = step( 0.25, h1( vec2( s, 9.0 ) ) );
            float bed = smoothstep( 1.05, 0.85, d ), rim = smoothstep( 0.8, 1.05, d ) * smoothstep( 1.35, 1.08, d ); c = mix( vec3( 1.0 ), uTone, bed * k * on ); c *= 1.0 - dot( vS, sun ) * sign( q.x ) * rim * 0.34 * uDeep * k * on; c = mix( vec3( 1.0 ), c, near ); }
          else { float n = vn( vW.xz * 0.9 + vS.x * 0.01 ) * 0.6 + vn( vW.xz * 3.7 ) * 0.4; if ( kind == ${WORN} && abs( vS.x ) <= 1.0 ) { float e = smoothstep( 1.0, 0.25, abs( u ) + ( n - 0.5 ) * 0.7 ); c = mix( vec3( 1.0 ), mix( uTone, vec3( 1.0 ), 0.35 ), e * k ); }
            else { float r = length( vec2( u, v ) ); if ( kind == ${WORN} ) c = mix( vec3( 1.0 ), mix( uTone, vec3( 1.0 ), 0.3 ), smoothstep( 1.0, 0.3, r + ( n - 0.5 ) * 0.9 ) * k ); else { float a = atan( v, u ), ray = vn( vec2( a * 7.0, vS.x ) ) * 0.6 + vn( vec2( a * 21.0, r * 3.0 ) ) * 0.4; c = mix( vec3( 1.0 ), vec3( 0.42, 0.40, 0.38 ), smoothstep( 1.0, 0.1, r + ( ray - 0.5 ) * 0.8 ) * k ); } } }
          gl_FragColor = vec4( mix( vec3( 1.0 ), c, exp( - vD * 0.0012 ) ), 1.0 ); }` });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.raycast = () => {}; o.renderOrder = 0.5; o.matrixAutoUpdate = false; return o;
  }
}
