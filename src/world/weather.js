// What falls from the sky, and water that stands or runs.
import * as THREE from 'three';
import { std, U } from '../render/shared.js';
import { Rng, clamp } from '../core/util.js';

const f = new THREE.Vector3(), r = new THREE.Vector3(), up = new THREE.Vector3(), ID = new THREE.Matrix3();
/** Rain or snow in a box that goes along with the camera. Through the scope the box lies out along the line of sight, so there is weather in the glass too. */
export class Fall {
  constructor(kind, amount = 1) {
    const snow = this.snow = kind === 'snow', n = Math.round((snow ? 7000 : 5200) * amount), q = new THREE.InstancedBufferGeometry(), R = new Rng(5), s = new Float32Array(n * 4); for (let i = 0; i < s.length; i++) s[i] = R.next();
    q.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); q.setIndex([0, 1, 2, 0, 2, 3]); q.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4)); q.instanceCount = n;
    const u = this.u = { uCen: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(24, 18, 24) }, uVel: { value: new THREE.Vector3() }, uB: { value: new THREE.Matrix3() }, uT: { value: 0 }, uPix: { value: 0.001 }, uSize: { value: new THREE.Vector2(...(snow ? [0.022, 0.022] : [0.005, 0.42])) }, uSnow: { value: snow ? 1 : 0 }, uFogCol: U.uFogCol, uA: { value: snow ? 0.9 : 0.34 } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: u, side: THREE.DoubleSide,
      vertexShader: /* glsl */`attribute vec4 aSeed; uniform vec3 uCen, uBox, uVel; uniform mat3 uB; uniform float uT, uPix, uSnow; uniform vec2 uSize; varying float vA; varying vec2 vP;
        void main() { float sp = 0.75 + 0.5 * aSeed.w; vec3 l = aSeed.xyz * uBox + ( transpose( uB ) * uVel ) * uT * sp - ( transpose( uB ) * uCen ); if ( uSnow > 0.5 ) l.xz += vec2( sin( uT * 1.1 * sp + aSeed.x * 40.0 ), cos( uT * 0.9 * sp + aSeed.z * 40.0 ) ) * 0.35;
          l = mod( l, uBox ) - uBox * 0.5; vec3 p = uCen + uB * l, c = p - cameraPosition; float D = length( c ); float w = max( uSize.x * ( uSnow > 0.5 ? 0.6 + aSeed.y : 1.0 ), D * uPix ), k = min( 1.0, uSize.x / w );
          vec3 ax = uSnow > 0.5 ? normalize( vec3( viewMatrix[ 0 ][ 1 ], viewMatrix[ 1 ][ 1 ], viewMatrix[ 2 ][ 1 ] ) ) : normalize( uVel ), sd = normalize( cross( ax, c ) ); vec3 e = abs( l ) / ( uBox * 0.5 );
          vA = ( uSnow > 0.5 ? k * k : k ) * smoothstep( 0.5, 2.2, D ) * smoothstep( 1.0, 0.8, max( e.x, max( e.y, e.z ) ) ); vP = vec2( position.x * 2.0, position.y * 2.0 - 1.0 );
          p += sd * position.x * w + ax * ( position.y - 0.5 ) * ( uSnow > 0.5 ? w : uSize.y * sp ); gl_Position = projectionMatrix * viewMatrix * vec4( p, 1.0 ); }`,
      fragmentShader: /* glsl */`uniform vec3 uFogCol; uniform float uSnow, uA; varying float vA; varying vec2 vP; void main() { float a = uSnow > 0.5 ? smoothstep( 1.0, 0.25, length( vP ) ) : ( 1.0 - abs( vP.x ) ) * ( 1.0 - vP.y * vP.y ); gl_FragColor = vec4( uFogCol * ( uSnow > 0.5 ? 1.55 : 1.9 ) + ( uSnow > 0.5 ? 0.12 : 0.05 ), a * vA * uA ); }` });
    this.mesh = new THREE.Mesh(q, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; this.mesh.raycast = () => {}; this.mesh.castShadow = false;
  }
  update(cam, time, wind) {
    const u = this.u, F = cam.projectionMatrix.elements[5], far = F > 4; this.mesh.visible = !(U.uHot.value > 0); u.uT.value = time; u.uVel.value.set(wind.x * (this.snow ? 0.8 : 1), this.snow ? -1.25 : -9.5, wind.z * (this.snow ? 0.8 : 1)); u.uPix.value = 1.3 / (innerHeight * F) * 2;
    cam.getWorldDirection(f); if (!far) { u.uB.value.copy(ID); u.uBox.value.set(26, 18, 26); u.uCen.value.copy(cam.position).addScaledVector(f, 7); return; }
    const R = clamp(5.5 * F, 25, 130), w = Math.max(5, 2.9 * R / F * 1.9); r.crossVectors(f, up.set(0, 1, 0)).normalize(); up.crossVectors(r, f).normalize(); u.uB.value.set(r.x, up.x, -f.x, r.y, up.y, -f.y, r.z, up.z, -f.z); u.uBox.value.set(w, w, R * 1.7); u.uCen.value.copy(cam.position).addScaledVector(f, R);
  }
  dispose() { this.mesh.geometry.dispose(); this.mesh.material.dispose(); }
}

/** Water at one level wherever the land lies below it. area: [x0, z0, x1, z1]; flow: metres per second */
export function water(land, level, area, { color = '#3a4430', shallow = '#6d6a4a', flow = [0.6, 0], step = 2.5, clear = 0.9, rough = 0.1, rain = 0, bank = null } = {}) { // bank: [colour of the trees along it, how high they stand in the mirror]
  const [x0, z0, x1, z1] = area, nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), H = new Float32Array((nx + 1) * (nz + 1)), P = [], D = [], I = [], id = new Int32Array(H.length).fill(-1); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) H[j * (nx + 1) + i] = level - land.height(x0 + i * step, z0 + j * step);
  const at = (i, j) => { const k = j * (nx + 1) + i; if (id[k] < 0) { id[k] = P.length / 3; P.push(x0 + i * step, level, z0 + j * step); D.push(H[k]); } return id[k]; };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; if (Math.max(H[k], H[k + 1], H[k + nx + 1], H[k + nx + 2]) < -0.05) continue; const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); I.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(D, 1)); g.setIndex(I);
  const m = std({ color: '#ffffff', roughness: rough, metalness: 0, transparent: true, envMapIntensity: 1.2 }, { key: 'water', uniforms: { uFlow: { value: new THREE.Vector2(...flow) }, uDeepC: { value: new THREE.Color(color) }, uShal: { value: new THREE.Color(shallow) }, uClear: { value: clear }, uRain: { value: rain }, uBank: { value: bank ? new THREE.Vector4(...new THREE.Color(bank[0]).toArray(), bank[1]) : new THREE.Vector4() } }, vHead: 'attribute float aDeep; varying float vDeep;', vMain: 'vDeep = aDeep;',
    fHead: /* glsl */`varying float vDeep; uniform vec2 uFlow; uniform vec3 uDeepC, uShal; uniform float uClear, uRain; uniform vec4 uBank;
      float wn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); vec4 h = fract( sin( vec4( dot( i, vec2( 127.1, 311.7 ) ), dot( i + vec2( 1, 0 ), vec2( 127.1, 311.7 ) ), dot( i + vec2( 0, 1 ), vec2( 127.1, 311.7 ) ), dot( i + vec2( 1, 1 ), vec2( 127.1, 311.7 ) ) ) ) * 43758.5453 ); return mix( mix( h.x, h.y, f.x ), mix( h.z, h.w, f.x ), f.y ); }
      float wave( vec2 p ) { return wn( p * 0.55 - uFlow * uTime * 0.55 ) * 1.0 + wn( p * 1.7 + vec2( 3.1, 7.7 ) - uFlow * uTime * 2.1 ) * 0.42 + wn( p * 4.6 - uFlow * uTime * 5.0 + 9.0 ) * 0.14; }`,
    fMap: /* glsl */`float wd = max( 0.0, vDeep + ( wave( vWPos.xz * 1.3 ) - 0.8 ) * 0.12 ); diffuseColor.rgb = mix( uShal, uDeepC, smoothstep( 0.0, 1.3, wd ) ); float foam = smoothstep( 0.16, 0.02, wd ) * smoothstep( 0.75, 1.0, wave( vWPos.xz * 2.4 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.7, 0.7, 0.62 ), foam * 0.5 ); diffuseColor.a = smoothstep( 0.0, uClear, wd ) * 0.72 + smoothstep( 0.0, 0.08, wd ) * 0.24;`,
    fNormal: /* glsl */`{ float D = distance( vWPos, cameraPosition ), fade = 1.0 / ( 1.0 + D * 0.006 ); vec2 p = vWPos.xz; float e = 0.12 + D * 0.0006, h0 = wave( p ), hx = wave( p + vec2( e, 0.0 ) ), hz = wave( p + vec2( 0.0, e ) ); vec3 nW = normalize( vec3( ( h0 - hx ) / e * 0.09 * fade, 1.0, ( h0 - hz ) / e * 0.09 * fade ) );
      if ( uRain > 0.0 && D < 60.0 ) { for ( int k = 0; k < 2; k ++ ) { vec2 q = p * ( 2.2 + float( k ) ) + float( k ) * 5.3, c = floor( q ), l = fract( q ) - 0.5; float h = fract( sin( dot( c, vec2( 41.3, 289.1 ) ) ) * 45758.5 ), t = fract( uTime * 1.3 + h ), s = length( l ) - t * 0.45; nW.xz += normalize( l + 1e-4 ) * sin( s * 60.0 ) * exp( - s * s * 500.0 ) * ( 1.0 - t ) * 0.35 * uRain; } nW = normalize( nW ); }
      normal = normalize( ( viewMatrix * vec4( nW, 0.0 ) ).xyz ); }`,
    fEnd: /* glsl */`if ( uBank.w > 0.0 ) { vec3 v = normalize( vWPos - cameraPosition ), n = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), m = reflect( v, n ); vec2 a = normalize( m.xz + 1e-5 ); float across = abs( a.x * uFlow.y - a.y * uFlow.x ) / max( 1e-3, length( uFlow ) ); // the forest on the banks stands upside down in the river
      float q = atan( a.y, a.x ), top = uBank.w * mix( 0.10, 1.0, across ) * ( 0.25 + 0.9 * wn( vec2( q * 7.0 + vWPos.x * 0.02, vWPos.z * 0.03 ) ) + 0.35 * wn( vec2( q * 31.0, vWPos.x * 0.11 ) ) ), dark = 1.0 - smoothstep( top * 0.55, top, m.y ), F = pow( 1.0 - clamp( - dot( v, n ), 0.0, 1.0 ), 5.0 ); outgoingLight = outgoingLight - reflectedLight.directDiffuse * F * 0.8 - reflectedLight.indirectDiffuse * F * 0.8 + reflectedLight.indirectSpecular * dark * ( uBank.rgb * ( 1.6 + 2.4 * wn( vWPos.xz * vec2( 0.05, 0.4 ) + q * 5.0 ) ) - 1.0 ); }` });
  const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.raycast = () => {}; w.renderOrder = 2; g.computeBoundingSphere(); return w;
}

/** Water in a round basin, moved by what falls into it. */
export function basin(x, y, z, r, o = {}) {
  const w = water({ height: () => y - 1.3 }, y, [x - 1, z - 1, x + 1, z + 1], { color: '#0c2c33', shallow: '#123c43', flow: [0.25, 0.18], rough: 0.05, rain: 1, ...o }), g = new THREE.CircleGeometry(r, 72); g.rotateX(-Math.PI / 2); g.translate(x, y, z); g.setAttribute('aDeep', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(1.3), 1)); w.geometry.dispose(); w.geometry = g; w.material.emissive.set(o.glow || '#000000'); w.material.emissiveIntensity = o.power ?? 0.2; g.computeBoundingSphere(); return w;
}
/** Water running over the lip of a bowl, all the way round. */
export function curtain(x, z, r0, y0, r1, y1, { color = '#bfe6ee', power = 0.35 } = {}) {
  const n = 72, m = 10, P = [], Q = [], I = []; for (let j = 0; j <= m; j++) { const t = j / m, r = r0 + (r1 - r0) * Math.sqrt(t), y = y0 + (y1 - y0) * t; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; P.push(x + Math.cos(a) * r, y, z + Math.sin(a) * r); Q.push(i / n, t); if (i < n && j < m) { const k = j * (n + 1) + i; I.push(k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(Q, 2)); g.setIndex(I);
  const w = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: U.uTime, uC: { value: new THREE.Color(color).multiplyScalar(power) }, uLong: { value: r0 * 6.28 }, uTall: { value: Math.abs(y0 - y1) } }, vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }',
    fragmentShader: `uniform float uTime, uLong, uTall; uniform vec3 uC; varying vec2 vUv; float h( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float n( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( h( i ), h( i + vec2( 1, 0 ) ), f.x ), mix( h( i + vec2( 0, 1 ) ), h( i + vec2( 1, 1 ) ), f.x ), f.y ); }
      void main() { float t = vUv.y, s = vUv.x * uLong, y = sqrt( t ) * uTall; float strand = n( vec2( s * 5.0, y * 0.5 - uTime * 0.7 ) ), fine = n( vec2( s * 21.0, y * 2.2 - uTime * 5.5 ) ), drops = n( vec2( s * 34.0, y * 11.0 - uTime * 14.0 ) ); float a = smoothstep( 0.30 + 0.28 * t, 0.78, strand ) * ( 0.35 + 0.65 * fine ) * mix( 1.0, smoothstep( 0.35, 0.8, drops ), t * 0.8 ); gl_FragColor = vec4( uC * ( 0.7 + 0.8 * fine ), a * 0.62 ); }` })); w.raycast = () => {}; w.renderOrder = 3; return w;
}

/** Light that street lamps throw on the ground and into the rain, without costing a light each. list: [[x, y of the ground, z, height of the lamp]] */
export function pools(list, { color = '#ffc98a', r = 7, power = 0.5 } = {}) {
  const P = [], Q = [], I = []; const quad = (a, b, c, d, k) => { const i = P.length / 3; for (const v of [a, b, c, d]) P.push(...v); Q.push(-1, -1, k, 1, -1, k, 1, 1, k, -1, 1, k); I.push(i, i + 1, i + 2, i, i + 2, i + 3); };
  for (const [x, y, z, h] of list) { quad([x - r, y + 0.03, z + r], [x + r, y + 0.03, z + r], [x + r, y + 0.03, z - r], [x - r, y + 0.03, z - r], 0); for (const [a, b] of [[1, 0], [0, 1]]) { const w = h * 0.62; quad([x - a * w, y, z - b * w], [x + a * w, y, z + b * w], [x + a * w, y + h, z + b * w], [x - a * w, y + h, z - b * w], 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 3)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, uniforms: { uC: { value: new THREE.Color(color).multiplyScalar(power) } },
    vertexShader: 'attribute vec3 aQ; varying vec3 vQ; varying float vD; void main() { vQ = aQ; vec4 p = viewMatrix * vec4( position, 1.0 ); vD = - p.z; gl_Position = projectionMatrix * p; }',
    fragmentShader: 'uniform vec3 uC; varying vec3 vQ; varying float vD; void main() { float a; if ( vQ.z < 0.5 ) { float d = length( vQ.xy ); a = pow( max( 0.0, 1.0 - d ), 1.6 ) * 0.9; } else { float t = 0.5 - 0.5 * vQ.y, w = abs( vQ.x ) / max( 0.04, t ); a = pow( max( 0.0, 1.0 - w ), 1.3 ) * ( 1.0 - t ) * 0.10; } gl_FragColor = vec4( uC * a * exp( - vD * 0.0012 ), 1.0 ); }' })); m.raycast = () => {}; m.renderOrder = 3; m.onBeforeRender = () => {}; return m;
}
