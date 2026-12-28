// The picture after the world is drawn: contact shade, glow, the glass of the scope, film response, thermal and x-ray looks.
import * as THREE from 'three';

const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4( position.xy, 0.0, 1.0 ); }';
class Pass {
  constructor(fs, uniforms, defines = {}) { this.m = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms, defines, depthTest: false, depthWrite: false }); this.q = new THREE.Mesh(tri, this.m); this.q.frustumCulled = false; this.u = uniforms; }
  render(r, to) { r.setRenderTarget(to); r.render(this.q, cam); }
}
const u = (v) => ({ value: v });

const AO = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 uInvProj; uniform vec2 uRes; uniform float uProjY; uniform float uRadius; uniform float uFar;
vec3 at( vec2 uv ) { float d = texture2D( tDepth, uv ).r; vec4 p = uInvProj * vec4( uv * 2.0 - 1.0, DEPTH_NDC( d ), 1.0 ); return p.xyz / p.w; }
float ign( vec2 p ) { return fract( 52.9829189 * fract( dot( p, vec2( 0.06711056, 0.00583715 ) ) ) ); }
void main() {
  float d0 = texture2D( tDepth, vUv ).r; if ( SKY( d0 ) ) { gl_FragColor = vec4( 1.0, 0.0, 0.0, 1.0 ); return; }
  vec3 p = at( vUv ); vec2 px = 1.0 / uRes; float z = - p.z;
  vec3 r = at( vUv + vec2( px.x, 0.0 ) ), l = at( vUv - vec2( px.x, 0.0 ) ), t = at( vUv + vec2( 0.0, px.y ) ), b = at( vUv - vec2( 0.0, px.y ) );
  vec3 dx = abs( r.z - p.z ) < abs( l.z - p.z ) ? r - p : p - l, dy = abs( t.z - p.z ) < abs( b.z - p.z ) ? t - p : p - b; vec3 n = normalize( cross( dx, dy ) );
  float rad = uRadius * uProjY / z * 0.5; rad = clamp( rad, 2.0 * px.y, 0.18 ); float phi = ign( gl_FragCoord.xy ) * 6.2831853, occ = 0.0;
  float world = rad * z / uProjY * 2.0; vec2 asp = vec2( uRes.y / uRes.x, 1.0 );
  for ( int i = 0; i < 12; i ++ ) { float f = ( float( i ) + 0.5 ) / 12.0, a = float( i ) * 2.3999632 + phi; vec2 q = vUv + vec2( cos( a ), sin( a ) ) * sqrt( f ) * rad * asp;
    vec3 v = at( q ) - p; float vv = dot( v, v ), vn = dot( v, n ) - 0.004 * z * 0.05 - 0.01; float fall = max( 0.0, 1.0 - vv / ( world * world ) ); occ += fall * max( 0.0, vn ) / sqrt( vv + 1e-4 ); }
  float ao = clamp( 1.0 - occ * 2.4 / 12.0 * 1.6, 0.0, 1.0 ); gl_FragColor = vec4( mix( ao, 1.0, smoothstep( uFar * 0.6, uFar, z ) ), z / 4000.0, 0.0, 1.0 );
}`;
const AOBLUR = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tAO; uniform vec2 uDir;
void main() { vec2 c = texture2D( tAO, vUv ).rg; float s = c.r, w = 1.0; for ( int i = 1; i <= 3; i ++ ) for ( int k = -1; k <= 1; k += 2 ) { vec2 q = texture2D( tAO, vUv + uDir * float( i * k ) * 1.5 ).rg; float g = exp( - float( i * i ) * 0.16 ) * exp( - abs( q.g - c.g ) / ( c.g * 0.04 + 1e-6 ) ); s += q.r * g; w += g; } gl_FragColor = vec4( s / w, c.g, 0.0, 1.0 ); }`;
const DOWN = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tIn; uniform vec2 uPx; uniform float uFirst;
vec3 s( vec2 o ) { vec3 c = texture2D( tIn, vUv + o * uPx ).rgb; if ( isnan( c.r + c.g + c.b ) || isinf( c.r + c.g + c.b ) ) c = vec3( 0.0 ); return uFirst > 0.5 ? min( c, vec3( 60.0 ) ) / ( 1.0 + max( c.r, max( c.g, c.b ) ) * 0.25 ) : c; }
void main() { vec3 e = s( vec2( 0.0 ) ), a = s( vec2( -2.0, 2.0 ) ), b = s( vec2( 0.0, 2.0 ) ), c = s( vec2( 2.0, 2.0 ) ), d = s( vec2( -2.0, 0.0 ) ), f = s( vec2( 2.0, 0.0 ) ), g = s( vec2( -2.0, -2.0 ) ), h = s( vec2( 0.0, -2.0 ) ), i = s( vec2( 2.0, -2.0 ) ), j = s( vec2( -1.0, 1.0 ) ), k = s( vec2( 1.0, 1.0 ) ), l = s( vec2( -1.0, -1.0 ) ), m = s( vec2( 1.0, -1.0 ) );
  vec3 r = e * 0.125 + ( a + c + g + i ) * 0.03125 + ( b + d + f + h ) * 0.0625 + ( j + k + l + m ) * 0.125; if ( uFirst > 0.5 ) { float lum = dot( r, vec3( 0.3, 0.6, 0.1 ) ); r *= smoothstep( 0.55, 1.6, lum ); } gl_FragColor = vec4( r, 1.0 ); }`;
const UP = /* glsl */`
precision highp float; varying vec2 vUv; uniform sampler2D tIn; uniform sampler2D tAdd; uniform vec2 uPx; uniform float uK;
void main() { vec3 c = vec3( 0.0 ); for ( int x = -1; x <= 1; x ++ ) for ( int y = -1; y <= 1; y ++ ) c += texture2D( tIn, vUv + vec2( x, y ) * uPx ).rgb * ( x == 0 ? 2.0 : 1.0 ) * ( y == 0 ? 2.0 : 1.0 ); gl_FragColor = vec4( texture2D( tAdd, vUv ).rgb + c / 16.0 * uK, 1.0 ); }`;

const FINAL = /* glsl */`
precision highp float; varying vec2 vUv;
uniform sampler2D tCol, tDepth, tAO, tBloom; uniform vec2 uRes; uniform float uTime, uExposure, uBloom, uAO, uGrain, uVignette, uSat, uContrast, uHurt, uHeat, uFlash, uSharp, uWarp, uXray, uThermal, uNight, uFade, uSlow, uBlood, uInk, uInkK;
uniform vec3 uLift, uGain; uniform mat4 uInvProj; uniform vec4 uScope; // on, radius (of half height), breath sway x y
uniform vec3 uHeatP; uniform vec4 uShock; uniform float uBlur;
float hash( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }
float n2( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( hash( i ), hash( i + vec2( 1, 0 ) ), f.x ), mix( hash( i + vec2( 0, 1 ) ), hash( i + vec2( 1, 1 ) ), f.x ), f.y ); }
float depthAt( vec2 uv ) { float d = texture2D( tDepth, uv ).r; if ( SKY( d ) ) return 1e5; vec4 p = uInvProj * vec4( uv * 2.0 - 1.0, DEPTH_NDC( d ), 1.0 ); return - p.z / p.w; }
vec3 agx( vec3 c ) { // AgX by Troy Sobotka, fitted by Benjamin Wrensch
  const mat3 a = mat3( 0.842479062253094, 0.0423282422610123, 0.0423756549057051, 0.0784335999999992, 0.878468636469772, 0.0784336, 0.0792237451477643, 0.0791661274605434, 0.879142973793104 );
  c = a * c; c = clamp( ( log2( max( c, 1e-10 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 ); vec3 x2 = c * c, x4 = x2 * x2;
  return 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232; }
vec3 agxOut( vec3 c ) { const mat3 b = mat3( 1.19687900512017, -0.0528968517574562, -0.0529716355144438, -0.0980208811401368, 1.15190312990417, -0.0980434501171241, -0.0990297440797205, -0.0989611768448433, 1.15107367264116 ); return b * c; }
vec3 thermal( float t ) { return mix( vec3( 0.03, 0.035, 0.04 ), vec3( 1.0 ), smoothstep( 0.0, 1.0, t ) ); }
void main() {
  vec2 uv = vUv, c = uv - 0.5; c.x *= uRes.x / uRes.y; float r = length( c ) * 2.0; vec2 sc = c * 2.0; float edge = 1.0, sr = 0.0;
  if ( uScope.x > 0.0 ) { sr = length( sc ) / uScope.y; float k = 1.0 + 0.035 * uScope.x * pow( min( sr, 1.3 ), 4.0 ); uv = ( ( c / k ) / vec2( uRes.x / uRes.y, 1.0 ) ) + 0.5; }
  if ( uShock.w > 0.0 ) { vec2 q = ( vUv - uShock.xy ) * vec2( uRes.x / uRes.y, 1.0 ); float d = length( q ), w = exp( - pow( ( d - uShock.z ) * 22.0, 2.0 ) ) * uShock.w; uv -= normalize( q + 1e-5 ) * w * 0.03 / vec2( uRes.x / uRes.y, 1.0 ); }
  float dist = depthAt( uv );
  if ( uHeat > 0.0 ) { float far = smoothstep( 40.0, 400.0, dist ); vec2 h = vec2( n2( uv * vec2( 60.0, 22.0 ) * uHeatP.x + vec2( 0.0, - uTime * 1.6 ) ), n2( uv * vec2( 48.0, 30.0 ) * uHeatP.x + vec2( 7.0, - uTime * 2.1 ) ) ) - 0.5; uv += h * uHeat * far * 0.0035 * uHeatP.y; }
  vec2 px = 1.0 / uRes; vec3 col;
  float ca = ( uScope.x > 0.0 ? 0.0028 * pow( min( sr, 1.0 ), 5.0 ) : 0.00012 * r * r ) + uSlow * 0.0006 * r * r;
  vec2 dir = normalize( c + 1e-5 ) * ca;
  col = vec3( texture2D( tCol, uv + dir ).r, texture2D( tCol, uv ).g, texture2D( tCol, uv - dir ).b );
  if ( uBlur > 0.0 ) { vec3 s = col; float a0 = hash( gl_FragCoord.xy ) * 6.28; for ( int i = 0; i < 16; i ++ ) { float a = a0 + float( i ) * 2.4, l = sqrt( float( i ) / 16.0 ) * uBlur; s += texture2D( tCol, uv + vec2( cos( a ) * uRes.y / uRes.x, sin( a ) ) * l ).rgb; } col = s / 17.0; }
  if ( uSharp > 0.0 && uBlur <= 0.0 ) { vec3 b = texture2D( tCol, uv + vec2( px.x, 0 ) ).rgb + texture2D( tCol, uv - vec2( px.x, 0 ) ).rgb + texture2D( tCol, uv + vec2( 0, px.y ) ).rgb + texture2D( tCol, uv - vec2( 0, px.y ) ).rgb; vec3 h = clamp( col * 4.0 - b, - col * 0.8, col * 0.8 ); col = max( vec3( 0.0 ), col + h * uSharp ); }
  float ao = mix( 1.0, texture2D( tAO, uv ).r, uAO ); vec3 lum3 = vec3( 0.2126, 0.7152, 0.0722 ); col *= mix( ao, 1.0, clamp( dot( col, lum3 ) * 0.25, 0.0, 0.6 ) );
  if ( uInk > 0.0 && dist < 9e4 ) { vec2 o = px * ( 0.75 + uRes.y / 2160.0 ); float a = depthAt( uv + vec2( o.x, 0.0 ) ), b = depthAt( uv - vec2( o.x, 0.0 ) ), c1 = depthAt( uv + vec2( 0.0, o.y ) ), d1 = depthAt( uv - vec2( 0.0, o.y ) ); float k = max( a + b - 2.0 * dist, c1 + d1 - 2.0 * dist ); vec3 e1 = abs( texture2D( tCol, uv + vec2( o.x, 0.0 ) ).rgb - texture2D( tCol, uv - vec2( o.x, 0.0 ) ).rgb ) + abs( texture2D( tCol, uv + vec2( 0.0, o.y ) ).rgb - texture2D( tCol, uv - vec2( 0.0, o.y ) ).rgb ); float seen = smoothstep( 0.015, 0.06, dot( e1, lum3 ) / ( dot( col, lum3 ) + 0.01 ) ); col *= 1.0 - uInk * seen * smoothstep( 0.012, 0.05, k / dist * uInkK ) * smoothstep( 260.0, 60.0, dist * uInkK ); } // a thin line where a shape stands before something further off
  col += texture2D( tBloom, uv ).rgb * uBloom; float raw = dot( col, lum3 );
  col *= uExposure;
  if ( uNight > 0.5 ) { float l = pow( raw * uExposure * 5.0, 0.7 ); col = vec3( 0.12, 0.95, 0.32 ) * l * ( 0.85 + 0.3 * hash( gl_FragCoord.xy + uTime ) ); }
  if ( uThermal > 0.5 ) { float t = dist > 9e4 ? 0.02 : clamp( texture2D( tCol, uv ).r, 0.0, 1.2 ); t += ( hash( gl_FragCoord.xy + uTime ) - 0.5 ) * 0.035; col = mix( vec3( 0.015, 0.022, 0.03 ), vec3( 0.42, 0.46, 0.47 ), smoothstep( 0.0, 0.3, t ) ); col = mix( col, vec3( 1.0, 0.93, 0.78 ) * 1.05, smoothstep( 0.34, 0.85, t ) ); }
  else col = agx( max( col, 0.0 ) );
  float l = dot( col, lum3 ); col = mix( vec3( l ), col, uSat ); col = ( col - 0.5 ) * uContrast + 0.5; col = col * uGain + uLift * ( 1.0 - col );
  if ( uThermal < 0.5 ) col = agxOut( max( col, 0.0 ) ); col = clamp( col, 0.0, 1.0 );
  if ( uXray > 0.0 ) { float g = dot( col, lum3 ); col = mix( col, mix( col, vec3( g ) * vec3( 0.72, 0.9, 1.1 ), 0.35 ), uXray ); }
  if ( uScope.x > 0.0 ) { // the glass: dark at the rim, a soft crescent when the eye drifts, nothing but the tube outside
    vec2 e = sc - uScope.zw * 1.4; float shade = smoothstep( 1.02, 0.80, length( e ) / uScope.y ); float in_ = smoothstep( 1.0, 0.992, sr );
    col *= mix( 1.0, 0.25 + 0.75 * shade, uScope.x ); float ring = smoothstep( 0.985, 1.0, sr ) * smoothstep( 1.12, 1.0, sr );
    vec3 tube = vec3( 0.006 ) + vec3( 0.05, 0.055, 0.06 ) * ring * ( 0.35 + 0.65 * smoothstep( -0.4, 1.0, dot( normalize( sc + 1e-5 ), normalize( vec2( -0.5, 0.8 ) ) ) ) );
    tube += vec3( 0.03 ) * exp( - pow( ( sr - 1.045 ) * 90.0, 2.0 ) ) ; tube *= 1.0 - 0.75 * smoothstep( 1.05, 1.5, sr ); col = mix( mix( col, tube, uScope.x ), col, in_ );
    col += vec3( 0.10, 0.16, 0.22 ) * 0.12 * smoothstep( 0.75, 1.0, sr ) * in_ * max( 0.0, dot( normalize( sc + 1e-5 ), vec2( 0.6, 0.8 ) ) ); }
  else col *= 1.0 - uVignette * smoothstep( 0.5, 2.2, r );
  if ( uHurt > 0.0 ) { float v = smoothstep( 1.5 - uHurt * 0.9, 2.3, r + n2( c * 6.0 ) * 0.5 ); col = mix( col, vec3( 0.28, 0.0, 0.0 ) * ( 0.4 + col ), v * min( 1.0, uHurt * 1.3 ) ); }
  if ( uSlow > 0.0 ) { col *= 1.0 - 0.35 * uSlow * smoothstep( 0.6, 2.0, r ); }
  col += ( hash( gl_FragCoord.xy + fract( uTime ) * 61.0 ) - 0.5 ) * uGrain * ( 1.0 - 0.6 * l );
  col = mix( col, vec3( 1.0 ), uFlash ); col *= 1.0 - uFade; gl_FragColor = vec4( col, 1.0 );
}`;

export class Post {
  constructor(renderer) {
    this.r = renderer; const rev = renderer.capabilities.reversedDepthBuffer; this.rev = rev;
    const D = rev ? { 'DEPTH_NDC(d)': '(d)', 'SKY(d)': '((d) <= 0.0)' } : { 'DEPTH_NDC(d)': '((d) * 2.0 - 1.0)', 'SKY(d)': '((d) >= 1.0)' };
    this.ao = new Pass(AO, { tDepth: u(null), uInvProj: u(new THREE.Matrix4()), uRes: u(new THREE.Vector2()), uProjY: u(1), uRadius: u(0.9), uFar: u(500) }, D);
    this.blur = new Pass(AOBLUR, { tAO: u(null), uDir: u(new THREE.Vector2()) });
    this.down = new Pass(DOWN, { tIn: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) });
    this.up = new Pass(UP, { tIn: u(null), tAdd: u(null), uPx: u(new THREE.Vector2()), uK: u(1) });
    this.final = new Pass(FINAL, {
      tCol: u(null), tDepth: u(null), tAO: u(null), tBloom: u(null), uRes: u(new THREE.Vector2()), uTime: u(0), uExposure: u(1), uBloom: u(0.05), uAO: u(0.9), uGrain: u(0.012), uVignette: u(0.35), uSat: u(1.12), uContrast: u(1.06),
      uHurt: u(0), uHeat: u(0), uFlash: u(0), uSharp: u(0.12), uWarp: u(0), uXray: u(0), uThermal: u(0), uNight: u(0), uFade: u(0), uSlow: u(0), uBlood: u(0), uInk: u(0.42), uInkK: u(1), uLift: u(new THREE.Vector3()), uGain: u(new THREE.Vector3(1, 1, 1)),
      uInvProj: u(new THREE.Matrix4()), uScope: u(new THREE.Vector4(0, 0.94, 0, 0)), uHeatP: u(new THREE.Vector3(1, 1, 0)), uShock: u(new THREE.Vector4()), uBlur: u(0),
    }, D);
    this.u = this.final.u; this.useAO = true; this.samples = 4;
  }
  setSize(w, h) {
    for (const t of [this.main, this.ao1, this.ao2, ...(this.chain || []), ...(this.ups || [])]) t && t.dispose();
    const depth = new THREE.DepthTexture(w, h, THREE.FloatType); depth.minFilter = depth.magFilter = THREE.NearestFilter;
    this.main = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: this.samples, depthTexture: depth, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    const o = { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false }, aw = Math.ceil(w / 2), ah = Math.ceil(h / 2); this.ao1 = new THREE.WebGLRenderTarget(aw, ah, o); this.ao2 = new THREE.WebGLRenderTarget(aw, ah, o);
    this.chain = []; this.ups = []; let x = w, y = h; for (let i = 0; i < 6; i++) { x = Math.max(2, x >> 1); y = Math.max(2, y >> 1); const q = { type: THREE.HalfFloatType, depthBuffer: false }; this.chain.push(new THREE.WebGLRenderTarget(x, y, q)); if (i < 5) this.ups.push(new THREE.WebGLRenderTarget(x, y, q)); }
    this.w = w; this.h = h; this.u.uRes.value.set(w, h);
  }
  render(scene, camera, time) {
    const r = this.r, U = this.u; r.setRenderTarget(this.main); r.clear(); r.render(scene, camera);
    const inv = camera.projectionMatrixInverse;
    if (this.useAO && U.uAO.value > 0) {
      const a = this.ao.u; a.tDepth.value = this.main.depthTexture; a.uInvProj.value.copy(inv); a.uRes.value.set(this.ao1.width, this.ao1.height); a.uProjY.value = camera.projectionMatrix.elements[5]; a.uFar.value = 260 * camera.projectionMatrix.elements[5]; this.ao.render(r, this.ao1);
      const b = this.blur.u; b.tAO.value = this.ao1.texture; b.uDir.value.set(1 / this.ao1.width, 0); this.blur.render(r, this.ao2); b.tAO.value = this.ao2.texture; b.uDir.value.set(0, 1 / this.ao1.height); this.blur.render(r, this.ao1);
    }
    let src = this.main.texture, w = this.w, h = this.h; this.chain.forEach((t, i) => { const d = this.down.u; d.tIn.value = src; d.uPx.value.set(1 / w, 1 / h); d.uFirst.value = i ? 0 : 1; this.down.render(r, t); src = t.texture; w = t.width; h = t.height; });
    for (let i = 4; i >= 0; i--) { const p = this.up.u; p.tIn.value = src; p.tAdd.value = this.chain[i].texture; p.uPx.value.set(1 / w, 1 / h); p.uK.value = 0.9; this.up.render(r, this.ups[i]); src = this.ups[i].texture; w = this.ups[i].width; h = this.ups[i].height; }
    U.tCol.value = this.main.texture; U.tDepth.value = this.main.depthTexture; U.tAO.value = this.ao1.texture; U.tBloom.value = src; U.uInvProj.value.copy(inv); U.uInkK.value = 1.9 / camera.projectionMatrix.elements[5]; U.uTime.value = time % 1000; this.final.render(r, null);
  }
}
