// The land: one height field, drawn as nested patches that sharpen with zoom as well as nearness, painted from five scans.
import * as THREE from 'three';
import { mirror } from '../render/probe.js';
import { patch, U } from '../render/shared.js';
import { groundArrays } from './surfaces.js';
import { clamp, lerp, smooth, noise2, ridged } from '../core/util.js';
import { wear, read, blunt } from './erode.js';

const N = 1024, FAR_N = 320, M_ = 512;

export class Terrain {
  /** def: { size (metres across), height(x,z), far: size of the outer land, layers: [5 scan names], tiles: [5 metres], tint: [5 colours], paint(x,z,h,slope) -> [w0,w1,w2,w3] (rest: layer 4 on steep ground),
   *  matter: [5 names], cliff: slope where rock begins, wetness } */
  constructor(def) { this.def = def; this.size = def.size; this.cell = def.size / (N - 1); this.half = def.size / 2; this.group = new THREE.Group(); }

  async build(sunDir, say = () => {}) {
    const d = this.def, H = this.H = new Float32Array(N * N), c = this.cell, half = this.half, rest = () => new Promise((r) => setTimeout(r));
    for (let j = 0; j < N; j++) { const z = j * c - half; for (let i = 0; i < N; i++) H[j * N + i] = d.height(i * c - half, z); if (j % 128 === 0) { say(j / N * 0.4); await rest(); } }
    if (d.wild) await this.rain(rest);
    if (d.after) d.after(this);
    // normals, paint
    const nrm = new Uint8Array(N * N * 4), pnt = new Uint8Array(N * N * 4); this.paintData = pnt; const cliff = d.cliff ?? 0.72;
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const o = (j * N + i) * 4, l = H[j * N + Math.max(0, i - 1)], r = H[j * N + Math.min(N - 1, i + 1)], u = H[Math.max(0, j - 1) * N + i], b = H[Math.min(N - 1, j + 1) * N + i]; let nx = (l - r) / (2 * c), nz = (u - b) / (2 * c); const il = 1 / Math.hypot(nx, 1, nz); nx *= il; nz *= il;
        nrm[o] = nx * 127 + 128; nrm[o + 1] = il * 255; nrm[o + 2] = nz * 127 + 128; nrm[o + 3] = 255; const w = d.paint(i * c - half, j * c - half, H[j * N + i], il); for (let k = 0; k < 4; k++) pnt[o + k] = clamp(w[k]) * 255;
      }
      if (j % 128 === 0) { say(0.5 + j / N * 0.25); await rest(); }
    }
    const tex = (data, fmt, type, filt) => { const t = new THREE.DataTexture(data, N, N, fmt, type); t.minFilter = t.magFilter = filt; t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping; t.needsUpdate = true; return t; };
    this.tH = tex(H, THREE.RedFormat, THREE.FloatType, THREE.NearestFilter); this.tN = tex(nrm, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter); this.tP = tex(pnt, THREE.RGBAFormat, THREE.UnsignedByteType, THREE.LinearFilter);
    this.shade(sunDir); say(0.85); await rest();
    const [cA, cB, means] = await groundArrays(d.layers, d.res || 1024); this.arrays = [cA, cB]; this.means = means; this.makeMaterial(cA, cB); this.makePatches(); if (d.far) { if (d.wild) await this.rainFar(rest); this.makeFar(); } say(1);
  }

  /** Lets water shape the hills: valleys first on a coarse grid, then fine gullies. */
  async rain(rest) {
    const d = this.def, H = this.H, c = this.cell, half = this.half, w = [0, 0], slow = async () => { await rest(); }, S = new Float32Array(M_ * M_), D2 = this.worn = new Float32Array(N * N); for (let j = 0; j < M_; j++) for (let i = 0; i < M_; i++) S[j * M_ + i] = H[j * 2 * N + i * 2];
    const S0 = S.slice(); blunt(S, M_, 4, 3.2); blunt(S, M_, 9, 9); const D = await wear(S, M_, c * 2, { drops: d.drops ?? 0.6, seed: 7, rest: slow }); for (let o = 0; o < D.length; o++) D[o] += S[o] - S0[o]; const k = 0.5 / (M_ - 1), W = new Float32Array(N * N), Up = new Float32Array(N * N);
    for (let j = 0; j < N; j++) { const z = j * c - half; for (let i = 0; i < N; i++) { const x = i * c - half, o = j * N + i; d.wild(x, z, w); const e = w[0] * smooth(0, 34, half - Math.max(Math.abs(x), Math.abs(z))); W[o] = e; Up[o] = w[1]; if (e > 0) { const q = Math.min(read(D, M_, i * k, j * k), w[1]) * e; H[o] += q; D2[o] = q; } } if (j % 128 === 0) await rest(); }
    const F = await wear(H, N, c, { drops: 0.16, life: 40, rate: 0.35, seed: 8, rest: slow }); for (let o = 0; o < F.length; o++) if (W[o] > 0) { const q = Math.min(F[o], Up[o] * 0.1) * W[o]; H[o] += q; D2[o] += q; }
    if (d.crag) await this.crags(H, N, c, half, d.crag, (o) => W[o], (o) => Up[o], slow);
    for (let q = 0; q < 2; q++) for (let j = 2; j < N - 2; j++) for (let i = 2; i < N - 2; i++) { const o = j * N + i, m = Math.max(H[o - 2], H[o + 2], H[o - 2 * N], H[o + 2 * N], H[o - 2 - 2 * N], H[o + 2 - 2 * N], H[o - 2 + 2 * N], H[o + 2 + 2 * N]) + 0.7; if (H[o] > m) H[o] = m; } // nothing stands alone like a needle
  }
  /** Running water alone leaves soft folds like cloth. Here steep ground breaks into ledges, buttresses and loose blocks. k: { step: metres between ledges, ledge: 0..1, rough: metres } */
  async crags(H, n, c, half, k, weight, up, slow) {
    const G = H.slice(); for (let j = 1; j < n - 1; j++) { for (let i = 1; i < n - 1; i++) {
      const o = j * n + i, w = weight(o); if (w <= 0.01) continue; const s = smooth(0.38, 0.85, Math.hypot(G[o + 1] - G[o - 1], G[o + n] - G[o - n]) / (2 * c)) * w; if (s <= 0.01) continue; const x = i * c - half, z = j * c - half, u = 1 / k.step, bend = (noise2(x * u * 0.10, z * u * 0.10) * 1.5 + noise2(x * u * 0.45, z * u * 0.45) * 0.4) * k.step, v = (G[o] + bend) * u, f = Math.floor(v), hard = 0.55 + 0.45 * noise2(x * u * 0.22 + 7, z * u * 0.22 + f * 3.1);
      let q = ((f + smooth(0.30, 0.72, v - f)) * k.step - bend - G[o]) * k.ledge * clamp(hard); q += (ridged(x * u * 0.5 + 3, z * u * 0.5 + f * 1.7, 4) - 0.5) * k.rough + noise2(x * u * 2.3 + f * 5.3, z * u * 2.3) * k.rough * 0.28; H[o] += Math.min(q, up(o)) * s;
    } if (j % 96 === 0) await slow(); }
  }
  /** The mountains beyond, worn the same way. */
  async rainFar(rest) {
    const d = this.def, hf = d.farHeight || d.height, S = d.far, q = S / (M_ - 1), H = this.F = new Float32Array(M_ * M_), inner = this.half; for (let j = 0; j < M_; j++) { for (let i = 0; i < M_; i++) H[j * M_ + i] = hf(i * q - S / 2, j * q - S / 2); if (j % 64 === 0) await rest(); } const H0 = H.slice(); blunt(H, M_, 3, 14); blunt(H, M_, 7, 44);
    const D = await wear(H, M_, q, { drops: d.farDrops ?? 0.8, seed: 9, rest: async () => { await rest(); } }), T = new Uint8Array(M_ * M_ * 4); this.FD = D; for (let o = 0; o < D.length; o++) { D[o] += H[o] - H0[o]; H[o] = H0[o]; } for (let j = 0; j < M_; j++) for (let i = 0; i < M_; i++) H[j * M_ + i] += D[j * M_ + i] * smooth(inner + 4, inner + 200, Math.max(Math.abs(i * q - S / 2), Math.abs(j * q - S / 2)));
    if (d.crag) await this.crags(H, M_, q, S / 2, { step: d.crag.step * 6, ledge: d.crag.ledge, rough: d.crag.rough * 7 }, (o) => smooth(inner + 20, inner + 240, Math.max(Math.abs((o % M_) * q - S / 2), Math.abs(((o / M_) | 0) * q - S / 2))), () => 1e9, async () => { await rest(); });
    for (let j = 0; j < M_; j++) for (let i = 0; i < M_; i++) { const a = (H[j * M_ + Math.max(0, i - 1)] - H[j * M_ + Math.min(M_ - 1, i + 1)]) / (2 * q), b = (H[Math.max(0, j - 1) * M_ + i] - H[Math.min(M_ - 1, j + 1) * M_ + i]) / (2 * q), l = 1 / Math.hypot(a, 1, b), o = (j * M_ + i) * 4; T[o] = a * l * 127 + 128; T[o + 1] = l * 255; T[o + 2] = b * l * 127 + 128; T[o + 3] = clamp(0.5 + D[j * M_ + i] / 60) * 255; }
    const t = this.tF = new THREE.DataTexture(T, M_, M_, THREE.RGBAFormat, THREE.UnsignedByteType); t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  }
  /** Ground beyond the near land. */
  beyond(x, z) { const S = this.def.far; return this.F && Math.abs(x) < S / 2 && Math.abs(z) < S / 2 ? read(this.F, M_, x / S + 0.5, z / S + 0.5) : (this.def.farHeight || this.def.height)(x, z); }
  /** For each spot the height below which hills keep the sun away. */
  shade(sun) {
    const M = 512, q = this.size / M, out = new Uint16Array(M * M), hx = Math.hypot(sun.x, sun.z) || 1e-3, dx = sun.x / hx, dz = sun.z / hx, tan = sun.y / hx, toHalf = THREE.DataUtils.toHalfFloat;
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i + 0.5) * q - this.half, z = (j + 0.5) * q - this.half; let m = -500, t = 6; for (let k = 0; k < 40; k++) { const px = x + dx * t, pz = z + dz * t; if (Math.abs(px) > this.half || Math.abs(pz) > this.half) break; const h = this.raw(px, pz) - t * tan; if (h > m) m = h; t *= 1.13; t += 1.5; } out[j * M + i] = toHalf(m); }
    const t = new THREE.DataTexture(out, M, M, THREE.RedFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uShade.value = t; U.uShadeBox.value.set(0, 0, this.size, 1.6); this.tS = t;
  }
  raw(x, z) { const i = clamp(Math.round((x + this.half) / this.cell), 0, N - 1), j = clamp(Math.round((z + this.half) / this.cell), 0, N - 1); return this.H[j * N + i]; }
  /** Height of the ground exactly as drawn. */
  height(x, z) {
    let u = (x + this.half) / this.cell, v = (z + this.half) / this.cell; if (u < 0 || v < 0 || u >= N - 1 || v >= N - 1) return this.F ? this.beyond(x, z) : this.def.height(x, z);
    const i = u | 0, j = v | 0, o = j * N + i, H = this.H; u -= i; v -= j; return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + N] * (1 - u) + H[o + N + 1] * u) * v;
  }
  normal(x, z, out) { const e = 0.8, a = this.height(x - e, z) - this.height(x + e, z), b = this.height(x, z - e) - this.height(x, z + e); return out.set(a, 2 * e, b).normalize(); }
  layerAt(x, z) { const i = clamp(Math.round((x + this.half) / this.cell), 0, N - 1), j = clamp(Math.round((z + this.half) / this.cell), 0, N - 1), o = (j * N + i) * 4; let k = 4, m = 255; const p = this.paintData; for (let q = 0; q < 4; q++) m -= p[o + q]; m = Math.max(m, 0); for (let q = 0; q < 4; q++) if (p[o + q] > m) { m = p[o + q]; k = q; } return k; }
  matterAt(x, z) { return this.def.matter[this.layerAt(x, z)]; }
  /** First meeting of a ray with the ground, or -1. */
  ray(ox, oy, oz, dx, dy, dz, max) {
    let t = 0, prev = oy - this.height(ox, oz); if (prev < 0) return 0; const top = this.def.top ?? 400;
    while (t < max) { const y = oy + dy * t; if (dy > 0 && y > top) return -1; const step = Math.max(0.35, Math.min(prev * 0.6, 24)), n = Math.min(max, t + step), g = oy + dy * n - this.height(ox + dx * n, oz + dz * n); if (g <= 0) { let a = t, b = n; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (oy + dy * m - this.height(ox + dx * m, oz + dz * m) > 0) a = m; else b = m; } return (a + b) / 2; } prev = g; t = n; if (n >= max) break; }
    return -1;
  }

  makeMaterial(cA, cB) {
    const d = this.def, tint = d.tint.map((c, i) => { const t = new THREE.Color(c), m = this.means[i]; t.r /= m[0]; t.g /= m[1]; t.b /= m[2]; return t; }), // the colour asked for is the average the ground ends up with
      u = this.u = {
      tH: { value: this.tH }, tNrm: { value: this.tN }, tP: { value: this.tP }, tA: { value: cA }, tB: { value: cB }, uLand: { value: new THREE.Vector4(this.half, this.size, 1 / N, this.cell) }, uTile: { value: d.tiles }, uTint: { value: tint }, uAvg: { value: d.tint.map((c) => new THREE.Color(c)) }, uMono: { value: d.mono || [0.35, 0.35, 0.35, 0.35, 0.35] }, uCliff: { value: d.cliff ?? 0.72 },
      uRoad: { value: d.puddle ?? 0 }, uBump: { value: d.bump ?? 1 }, uFarLand: { value: 0 }, uRock: { value: d.matter && d.matter[4] === 'rock' ? 1 : 0 }, uTracks: { value: d.sparkle ?? 0 }, uBeds: { value: d.crag?.beds ?? 0 },
    };
    const vHead = /* glsl */`uniform sampler2D tH; uniform vec4 uLand; attribute vec4 patchAt; varying vec3 vLand;
      float landAt( vec2 xz ) { vec2 g = clamp( ( xz + uLand.x ) / uLand.w, vec2( 0.0 ), vec2( 1022.999 ) ); ivec2 i = ivec2( g ); vec2 f = g - vec2( i ); float a = texelFetch( tH, i, 0 ).r, b = texelFetch( tH, i + ivec2( 1, 0 ), 0 ).r, c = texelFetch( tH, i + ivec2( 0, 1 ), 0 ).r, e = texelFetch( tH, i + ivec2( 1, 1 ), 0 ).r; return mix( mix( a, b, f.x ), mix( c, e, f.x ), f.y ); }`;
    const vMain = /* glsl */`{ vec2 xz = position.xz * patchAt.z + patchAt.xy; transformed = vec3( xz.x, landAt( xz ) - position.y * patchAt.w, xz.y ); vLand = transformed; }`;
    const fHead = /* glsl */`precision highp sampler2DArray; uniform sampler2D tNrm, tP; uniform sampler2DArray tA, tB; uniform vec4 uLand; uniform float uTile[ 5 ]; uniform vec3 uTint[ 5 ], uAvg[ 5 ]; uniform float uMono[ 5 ]; uniform float uCliff, uRoad, uBump, uFarLand, uTracks, uRock, uBeds; varying vec3 vLand; vec3 gN; float gR, gO;
      float h1( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); }
      float vn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h1( i ), h1( i + vec2( 1, 0 ) ), f.x ), mix( h1( i + vec2( 0, 1 ) ), h1( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void takeA( int l, vec2 uv, vec2 gx, vec2 gy, float mixer, out vec4 a, out vec4 b ) { // two offsets of the same scan, so its repeat cannot be counted from a ridge
        vec2 o = vec2( 0.37, 0.61 ); mat2 r = mat2( 0.766, 0.643, -0.643, 0.766 ); vec4 a0 = textureGrad( tA, vec3( uv, float( l ) ), gx, gy ), a1 = textureGrad( tA, vec3( r * uv * 0.83 + o, float( l ) ), r * gx * 0.83, r * gy * 0.83 ); float k = smoothstep( 0.35, 0.65, mixer + ( a1.a - a0.a ) * 0.35 );
        a = mix( a0, a1, k ); vec4 b0 = textureGrad( tB, vec3( uv, float( l ) ), gx, gy ), b1 = textureGrad( tB, vec3( r * uv * 0.83 + o, float( l ) ), r * gx * 0.83, r * gy * 0.83 ); b1.xy = ( ( b1.xy * 2.0 - 1.0 ) * r ) * 0.5 + 0.5; b = mix( b0, b1, k ); }`;
    const fMap = /* glsl */`{
      vec2 luv = ( vLand.xz + uLand.x ) / uLand.w; luv = ( luv + 0.5 ) * uLand.z; vec3 gn = texture2D( tNrm, luv ).xyz; vec3 N = normalize( vec3( gn.x * 2.0 - 1.0, max( gn.y, 0.05 ), gn.z * 2.0 - 1.0 ) ); vec4 P = texture2D( tP, luv );
      float jag = vn( vLand.xz * 0.35 ) - 0.5 + ( vn( vLand.xz * 1.7 ) - 0.5 ) * 0.5; float steep = smoothstep( uCliff + 0.07, uCliff - 0.07, N.y + jag * 0.10 ); P *= 1.0 - steep; float w[ 5 ]; w[ 0 ] = P.r; w[ 1 ] = P.g; w[ 2 ] = P.b; w[ 3 ] = P.a; w[ 4 ] = max( steep, 1.0 - P.r - P.g - P.b - P.a );
      vec4 A[ 5 ]; vec4 B[ 5 ]; float top = 0.0; float mx = vn( vLand.xz * 0.11 ) * 0.6 + vn( vLand.xz * 0.43 + 9.0 ) * 0.4; vec2 px = dFdx( vLand.xz ), py = dFdy( vLand.xz ); vec3 dX = dFdx( vLand ), dY = dFdy( vLand ); float foot = max( min( length( dX ), length( dY ) ), 1e-4 ); // metres of ground in one pixel: where a scan would be seen many times over, a larger one takes its place
      float tilt = smoothstep( 0.86, 0.66, N.y ), turn = smoothstep( 0.40, 0.60, abs( N.x ) / max( abs( N.x ) + abs( N.z ), 1e-3 ) );
      for ( int l = 0; l < 4; l ++ ) { A[ l ] = vec4( 0.0 ); B[ l ] = vec4( 0.5, 0.5, 1.0, 1.0 ); if ( w[ l ] > 0.01 ) { float t = 1.0 / uTile[ l ]; if ( tilt < 0.99 ) takeA( l, vLand.xz * t, px * t, py * t, mx, A[ l ], B[ l ] ); if ( tilt > 0.01 ) { /* on a slope the scan is laid on from the side, or it smears downhill */ vec4 sa = vec4( 0.0 ), sb = vec4( 0.0 ), qa, qb; if ( turn > 0.01 ) { takeA( l, vLand.zy * t, dX.zy * t, dY.zy * t, mx, qa, qb ); sa += qa * turn; sb += vec4( 0.5, qb.x, qb.zw ) * turn; } if ( turn < 0.99 ) { takeA( l, vLand.xy * t, dX.xy * t, dY.xy * t, mx, qa, qb ); sa += qa * ( 1.0 - turn ); sb += vec4( qb.x, 0.5, qb.zw ) * ( 1.0 - turn ); } A[ l ] = mix( A[ l ], sa, tilt ); B[ l ] = mix( B[ l ], sb, tilt ); } float many = smoothstep( 70.0, 18.0, 1.0 / ( t * foot ) ); if ( many > 0.01 ) { float g = t * 0.163; mat2 r = mat2( 0.454, 0.891, -0.891, 0.454 ); vec4 c = textureGrad( tA, vec3( r * vLand.xz * g + 0.29, float( l ) ), r * px * g, r * py * g ); A[ l ] = mix( A[ l ], mix( c, vec4( uAvg[ l ] / uTint[ l ], c.a ), 0.35 ), many * 0.85 ); B[ l ].xy = mix( B[ l ].xy, vec2( 0.5 ), many * 0.6 ); } top = max( top, w[ l ] + A[ l ].a * 0.55 ); } }
      A[ 4 ] = vec4( 0.0 ); B[ 4 ] = vec4( 0.5, 0.5, 1.0, 1.0 ); vec3 cliffN = N;
      if ( w[ 4 ] > 0.01 ) { float t = 1.0 / uTile[ 4 ]; vec3 bw = pow( abs( N ), vec3( 5.0 ) ); bw /= bw.x + bw.y + bw.z; vec4 a = vec4( 0.0 ), b = vec4( 0.0 ); vec2 nn = vec2( 0.0 ); vec3 add = vec3( 0.0 );
        if ( bw.x > 0.02 ) { vec4 q = textureGrad( tA, vec3( vLand.zy * t, 4.0 ), dX.zy * t, dY.zy * t ), e = textureGrad( tB, vec3( vLand.zy * t, 4.0 ), dX.zy * t, dY.zy * t ); a += q * bw.x; b += e * bw.x; vec2 m = e.xy * 2.0 - 1.0; add += vec3( 0.0, m.y, m.x ) * bw.x; }
        if ( bw.y > 0.02 ) { vec4 q = textureGrad( tA, vec3( vLand.xz * t, 4.0 ), dX.xz * t, dY.xz * t ), e = textureGrad( tB, vec3( vLand.xz * t, 4.0 ), dX.xz * t, dY.xz * t ); a += q * bw.y; b += e * bw.y; vec2 m = e.xy * 2.0 - 1.0; add += vec3( m.x, 0.0, m.y ) * bw.y; }
        if ( bw.z > 0.02 ) { vec4 q = textureGrad( tA, vec3( vLand.xy * t, 4.0 ), dX.xy * t, dY.xy * t ), e = textureGrad( tB, vec3( vLand.xy * t, 4.0 ), dX.xy * t, dY.xy * t ); a += q * bw.z; b += e * bw.z; vec2 m = e.xy * 2.0 - 1.0; add += vec3( m.x, m.y, 0.0 ) * bw.z; }
        { float g = t * 0.171, big = 0.0; if ( bw.x > 0.15 ) big += dot( textureGrad( tA, vec3( vLand.zy * g + 0.43, 4.0 ), dX.zy * g, dY.zy * g ).rgb * uTint[ 4 ], vec3( 0.3333 ) ) * bw.x; if ( bw.y > 0.15 ) big += dot( textureGrad( tA, vec3( vLand.xz * g + 0.43, 4.0 ), dX.xz * g, dY.xz * g ).rgb * uTint[ 4 ], vec3( 0.3333 ) ) * bw.y; if ( bw.z > 0.15 ) big += dot( textureGrad( tA, vec3( vLand.xy * g + 0.43, 4.0 ), dX.xy * g, dY.xy * g ).rgb * uTint[ 4 ], vec3( 0.3333 ) ) * bw.z; // the same stone six times larger under it: no repeat to be seen on a whole face
          big /= dot( uAvg[ 4 ], vec3( 0.3333 ) ); float blot = vn( vLand.xz * 0.037 + vLand.y * 0.021 ) * 0.6 + vn( vec2( vLand.x - vLand.z, vLand.y * 1.3 ) * 0.083 + vn( vLand.xz * 0.05 ) * 2.0 ) * 0.4, many = smoothstep( 80.0, 22.0, 1.0 / ( t * foot ) ); a.rgb = mix( a.rgb, uAvg[ 4 ] / uTint[ 4 ], many * 0.45 ); b.xy = mix( b.xy, vec2( 0.5 ), many * 0.5 ); add *= 1.0 - many * 0.5;
          vec3 wide = vec3( 0.0 ); if ( bw.x > 0.15 ) { vec2 m = textureGrad( tB, vec3( vLand.zy * g + 0.43, 4.0 ), dX.zy * g, dY.zy * g ).xy * 2.0 - 1.0; wide += vec3( 0.0, m.y, m.x ) * bw.x; } if ( bw.z > 0.15 ) { vec2 m = textureGrad( tB, vec3( vLand.xy * g + 0.43, 4.0 ), dX.xy * g, dY.xy * g ).xy * 2.0 - 1.0; wide += vec3( m.x, m.y, 0.0 ) * bw.z; } add += wide * ( 0.55 + 0.75 * many ); // relief of whole rock faces
          float hang = vLand.y + vn( vLand.xz * 0.006 ) * 34.0 + vn( vLand.xz * 0.05 ) * 1.6, close = 1.0 - smoothstep( 0.05, 0.30, foot ); a.rgb *= 1.0 + uBeds * ( ( vn( vec2( hang * 0.045, 3.0 ) ) - 0.5 ) * 0.34 + ( vn( vec2( hang * 0.13, 7.0 ) ) - 0.5 ) * 0.16 * ( 1.0 - smoothstep( 0.6, 2.0, foot ) ) + ( vn( vec2( hang * 0.7, 11.0 ) ) - 0.5 ) * 0.26 * close ); a.rgb *= mix( 1.0, clamp( big, 0.35, 2.0 ), 0.55 ) * ( 0.80 + 0.36 * blot ); }
        A[ 4 ] = a; B[ 4 ] = b; cliffN = normalize( N + add * 0.9 * uBump ); top = max( top, w[ 4 ] + a.a * 0.55 ); }
      float nd = smoothstep( 46.0, 8.0, vFogDepth ) * uRock; vec3 fine = vec3( 1.0 ), fineN = vec3( 0.0 );
      if ( nd > 0.01 && w[ 3 ] + w[ 4 ] > 0.02 ) { // rock seen from close by: the same stone again, five times finer, so that it has grain and cracks at arm's length
        float t = 5.3 / uTile[ 4 ]; vec3 bw = pow( abs( N ), vec3( 5.0 ) ); bw /= bw.x + bw.y + bw.z; bw = max( bw - 0.12, 0.0 ); bw /= bw.x + bw.y + bw.z; vec3 q = vec3( 0.0 );
        if ( bw.x > 0.0 ) { vec2 u = vLand.zy * t + 0.31; q += textureGrad( tA, vec3( u, 4.0 ), dX.zy * t, dY.zy * t ).rgb * bw.x; vec2 m = textureGrad( tB, vec3( u, 4.0 ), dX.zy * t, dY.zy * t ).xy * 2.0 - 1.0; fineN += vec3( 0.0, m.y, m.x ) * bw.x; }
        if ( bw.y > 0.0 ) { vec2 u = vLand.xz * t + 0.57; q += textureGrad( tA, vec3( u, 4.0 ), dX.xz * t, dY.xz * t ).rgb * bw.y; vec2 m = textureGrad( tB, vec3( u, 4.0 ), dX.xz * t, dY.xz * t ).xy * 2.0 - 1.0; fineN += vec3( m.x, 0.0, m.y ) * bw.y; }
        if ( bw.z > 0.0 ) { vec2 u = vLand.xy * t + 0.83; q += textureGrad( tA, vec3( u, 4.0 ), dX.xy * t, dY.xy * t ).rgb * bw.z; vec2 m = textureGrad( tB, vec3( u, 4.0 ), dX.xy * t, dY.xy * t ).xy * 2.0 - 1.0; fineN += vec3( m.x, m.y, 0.0 ) * bw.z; }
        q *= uTint[ 4 ] / uAvg[ 4 ]; fine = mix( vec3( 1.0 ), clamp( mix( vec3( dot( q, vec3( 0.3333 ) ) ), q, 0.35 ), 0.35, 1.8 ), 0.85 * nd ); fineN *= 0.8 * nd * uBump; cliffN = normalize( cliffN + fineN ); }
      vec3 col = vec3( 0.0 ); vec3 nsum = vec3( 0.0 ); float s = 0.0; gR = 0.0; gO = 0.0;
      for ( int l = 0; l < 5; l ++ ) { if ( w[ l ] <= 0.01 ) continue; float k = max( 0.0, w[ l ] + A[ l ].a * 0.55 - top + 0.18 ); vec3 q = A[ l ].rgb * uTint[ l ]; if ( l >= 3 ) q *= fine; col += mix( q, uAvg[ l ] * dot( q / uAvg[ l ], vec3( 0.3333 ) ), uMono[ l ] ) * k; vec2 m = B[ l ].xy * 2.0 - 1.0; nsum += ( l == 4 ? cliffN : normalize( N + vec3( m.x, 0.0, m.y ) * 0.9 * uBump + ( l == 3 ? fineN : vec3( 0.0 ) ) ) ) * k; gR += B[ l ].z * k; gO += B[ l ].w * k; s += k; }
      s = max( s, 1e-4 ); col /= s; gR /= s; gO /= s; gN = normalize( nsum ); float macro = vn( vLand.xz * 0.013 ) * 0.6 + vn( vLand.xz * 0.05 + 3.0 ) * 0.4; col *= 0.80 + 0.40 * macro; diffuseColor.rgb *= col;
      if ( uTracks > 0.0 ) { float g = h1( floor( vLand.xz * 190.0 ) ); vec3 V = normalize( cameraPosition - vWPos ); float q = pow( max( 0.0, dot( normalize( V + uSunDir ), normalize( gN + ( vec3( h1( floor( vLand.xz * 190.0 ) + 1.0 ), 0.5, h1( floor( vLand.xz * 190.0 ) + 2.0 ) ) - 0.5 ) * 0.9 ) ) ), 60.0 ); diffuseColor.rgb += step( 0.93, g ) * q * uTracks * smoothstep( 40.0, 5.0, vFogDepth ); }
      if ( uWet > 0.0 ) { float hole = smoothstep( 0.60, 0.84, vn( vLand.xz * 0.13 ) * 0.60 + vn( vLand.xz * 0.43 ) * 0.30 + ( 1.0 - gR ) * 0.16 + uRoad ) * step( 0.97, N.y ); diffuseColor.rgb *= mix( 0.55, 0.32, hole ); gR = mix( gR * 0.62, 0.07, smoothstep( 0.0, 0.9, hole ) ); gO *= 1.0 - 0.72 * hole; gN = normalize( mix( gN, vec3( 0.0, 1.0, 0.0 ), hole ) );
        if ( hole > 0.2 ) { vec2 q = vLand.xz * 5.0; vec2 c = floor( q ); float t0 = h1( c ), ph = fract( uTime * 1.4 + t0 ); vec2 e = fract( q ) - 0.5 - ( vec2( h1( c + 3.0 ), h1( c + 7.0 ) ) - 0.5 ) * 0.4; float r = length( e ); gN.xz += normalize( e + 1e-4 ) * sin( ( r - ph * 0.5 ) * 60.0 ) * exp( - pow( ( r - ph * 0.5 ) * 14.0, 2.0 ) ) * ( 1.0 - ph ) * 0.35 * uWet; gN = normalize( gN ); } } }`;
    const mat = this.mat = patch(new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }), {
      key: 'land', uniforms: u, vHead, vMain, vNormal: 'objectNormal = vec3( 0.0, 1.0, 0.0 );', fHead, fMap, edit: (s) => { mirror(s, 'gN'); s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n{ float k = smoothstep( 0.25, 0.6, material.roughness ); material.specularF90 *= mix( 1.0, 0.10, k ); }'); }, // rough ground shades itself: no glare against the light
      fRough: 'roughnessFactor = clamp( mix( mix( gR, 0.86 + gR * 0.14, smoothstep( 0.08, 0.22, gR ) ), clamp( gR * 0.95 - 0.06, 0.05, 0.5 ), uProbeAt.w ), 0.03, 1.0 );', fNormal: 'normal = normalize( ( viewMatrix * vec4( gN, 0.0 ) ).xyz );',
      fEnd: 'reflectedLight.directSpecular *= mix( 1.0, 0.3, smoothstep( 0.25, 0.6, roughnessFactor ) ); reflectedLight.indirectDiffuse *= gO; outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular * gO * mix( 1.0, 0.3, smoothstep( 0.25, 0.6, roughnessFactor ) );',
    });
    this.shaderParts = { vHead, vMain, fHead, fMap }; return mat;
  }

  makePatches() {
    const G = 48, pos = [], idx = [], g = new THREE.InstancedBufferGeometry();
    for (let j = -1; j <= G + 1; j++) for (let i = -1; i <= G + 1; i++) { const s = i < 0 || j < 0 || i > G || j > G; pos.push(clamp(i, 0, G) / G, s ? 1 : 0, clamp(j, 0, G) / G); }
    const W = G + 3; for (let j = 0; j < G + 2; j++) for (let i = 0; i < G + 2; i++) { const a = j * W + i; idx.push(a, a + W, a + 1, a + 1, a + W, a + W + 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(pos.length).fill(0).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setIndex(idx); this.at = new THREE.InstancedBufferAttribute(new Float32Array(4 * 900), 4); this.at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('patchAt', this.at); g.instanceCount = 0;
    const m = this.mesh = new THREE.Mesh(g, this.mat); m.frustumCulled = false; m.receiveShadow = true; this.group.add(m);
    // rough height span of each quarter, for culling
    this.spans = []; for (let l = 0; l <= 5; l++) { const n = 1 << l, a = new Float32Array(n * n * 2), q = (N - 1) / n; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let lo = 1e9, hi = -1e9; const st = Math.max(1, Math.floor(q / 16)); for (let y = Math.floor(j * q); y <= Math.min(N - 1, (j + 1) * q); y += st) for (let x = Math.floor(i * q); x <= Math.min(N - 1, (i + 1) * q); x += st) { const h = this.H[y * N + x]; if (h < lo) lo = h; if (h > hi) hi = h; } a[(j * n + i) * 2] = lo - 1; a[(j * n + i) * 2 + 1] = hi + 1; } this.spans.push(a); }
    this.fr = new THREE.Frustum(); this.box = new THREE.Box3(); this.pm = new THREE.Matrix4();
  }
  update(cam, near) {
    const fr = this.fr.setFromProjectionMatrix(this.pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem, cam.reversedDepth), zoom = cam.projectionMatrix.elements[5], A = this.at.array; let n = 0; const cx = cam.position.x, cy = cam.position.y, cz = cam.position.z, S = this.size, half = this.half;
    const go = (l, i, j) => {
      const s = S / (1 << l), x = i * s - half, z = j * s - half, sp = this.spans[l], o = (j * (1 << l) + i) * 2, b = this.box; b.min.set(x, sp[o], z); b.max.set(x + s, sp[o + 1], z + s); const d = Math.max(0.5, Math.hypot(Math.max(x - cx, 0, cx - x - s), Math.max(b.min.y - cy, 0, cy - b.max.y), Math.max(z - cz, 0, cz - z - s)));
      const seen = fr.intersectsBox(b), close = Math.hypot(Math.max(x - near.x, 0, near.x - x - s), Math.max(z - near.z, 0, near.z - z - s)) < 60; if (!seen && !close) return;
      if (l < 5 && (seen ? s * zoom / d > 0.55 : s > 90)) { go(l + 1, i * 2, j * 2); go(l + 1, i * 2 + 1, j * 2); go(l + 1, i * 2, j * 2 + 1); go(l + 1, i * 2 + 1, j * 2 + 1); return; }
      if (n < 900) { A[n * 4] = x; A[n * 4 + 1] = z; A[n * 4 + 2] = s; A[n * 4 + 3] = s * 0.05 + 0.3; n++; }
    }; go(0, 0, 0); this.mesh.geometry.instanceCount = n; this.at.needsUpdate = true; this.at.clearUpdateRanges(); this.at.addUpdateRange(0, n * 4);
  }

  /** Mountains (or whatever lies beyond) as one coarse sheet with a hole where the near land is. */
  makeFar() {
    const d = this.def, S = d.far, F = FAR_N, q = S / F, pos = [], nor = [], idx = [], P = [], hf = this.F ? (x, z) => this.beyond(x, z) : d.farHeight || d.height, inner = this.half; const at = (i) => { const t = (i / F) * 2 - 1; return Math.sign(t) * lerp(Math.abs(t), t * t, 0.55) * S / 2; };
    for (let j = 0; j <= F; j++) for (let i = 0; i <= F; i++) { const x = at(i), z = at(j), m = Math.max(Math.abs(x), Math.abs(z)); let h = hf(x, z); if (m < inner + q) h -= clamp((inner + q - m) / q) * 5; const e = 14, a = hf(x - e, z) - hf(x + e, z), b = hf(x, z - e) - hf(x, z + e), l = 1 / Math.hypot(a, 2 * e, b); pos.push(x, h, z); nor.push(a * l, 2 * e * l, b * l); P.push(...d.paint(x, z, h, 2 * e * l)); }
    for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) { const x0 = at(i), x1 = at(i + 1), z0 = at(j), z1 = at(j + 1); if (Math.max(Math.abs(x0), Math.abs(x1)) < inner - 2 && Math.max(Math.abs(z0), Math.abs(z1)) < inner - 2) continue; const a = j * (F + 1) + i; idx.push(a, a + F + 1, a + 1, a + 1, a + F + 1, a + F + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('aP', new THREE.Float32BufferAttribute(P, 4)); g.setIndex(idx);
    const worn = !!this.F, { fHead, fMap } = this.shaderParts, m = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
      key: 'landFar' + worn, uniforms: { ...this.u, tFar: { value: this.tF || null }, uFarS: { value: S } }, vHead: 'attribute vec4 aP; varying vec4 vP; varying vec3 vLand; varying vec3 vGN;', vMain: 'vLand = position; vP = aP; vGN = normal;', fHead: fHead + '\nvarying vec4 vP; varying vec3 vGN; uniform sampler2D tFar; uniform float uFarS;',
      fMap: fMap.replace(/vec2 luv = [\s\S]*?vec4 P = texture2D\( tP, luv \);/, worn ? `vec3 fn = texture2D( tFar, ( vLand.xz / uFarS + 0.5 ) * ${((M_ - 1) / M_).toFixed(6)} + ${(0.5 / M_).toFixed(6)} ).xyz; vec3 N = normalize( vec3( fn.x * 2.0 - 1.0, max( fn.y, 0.05 ), fn.z * 2.0 - 1.0 ) ); vec4 P = vP;` : 'vec3 N = normalize( vGN ); vec4 P = vP;').replace(/1\.0 \/ uTile\[ l \]/g, '0.12 / uTile[ l ]').replace(/1\.0 \/ uTile\[ 4 \]/g, '0.10 / uTile[ 4 ]'),
      fRough: 'roughnessFactor = clamp( gR, 0.2, 1.0 );', fNormal: 'normal = normalize( ( viewMatrix * vec4( gN, 0.0 ) ).xyz );',
    });
    this.farMesh = new THREE.Mesh(g, m); this.farMesh.receiveShadow = false; this.farMesh.frustumCulled = false; this.group.add(this.farMesh);
  }
  dispose() { for (const t of [this.tH, this.tN, this.tP, this.tS, this.tF, ...(this.arrays || [])]) t && t.dispose(); }
}
