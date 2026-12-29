// What every material in the world has in common: the air between you and it, the sun with three shadow
// volumes (around the player, the middle ground, and the place being watched), and hills that shade valleys.
import * as THREE from 'three';

export const U = {
  uTime: { value: 0 },
  uSunDir: { value: new THREE.Vector3(0.4, 0.6, 0.3).normalize() },
  uSunCol: { value: new THREE.Color(1, 0.9, 0.75) },
  uFogCol: { value: new THREE.Color(0.7, 0.75, 0.8) },
  uFogSun: { value: new THREE.Color(1, 0.85, 0.6) },
  uFog: { value: new THREE.Vector4(0.0006, 0.012, 0, 1) }, // density at base, falloff with height, base height, strongest it may get
  uShade: { value: null }, // height below which the land shades you
  uShadeBox: { value: new THREE.Vector4(0, 0, 1000, 1) }, // centre x z, size, softness in metres
  uWind: { value: new THREE.Vector4(1, 0, 0.5, 0) }, // direction x z, strength, gust phase
  uWet: { value: 0 }, // rain: darker and shinier
  uProbe: { value: new THREE.CubeTexture() }, uProbeAt: { value: new THREE.Vector4(0, 0, 0, 0) }, uProbeLo: { value: new THREE.Vector3() }, uProbeHi: { value: new THREE.Vector3() }, // what wet ground mirrors, see probe.js
  uSnow: { value: 0 }, // snow lying on what faces up
  uRoomA: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, uRoomB: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, // under a roof: centre x z, half width and length; cos and sin of its turn, floor, ceiling
  uHot: { value: 0 }, // thermal sight: everything shows how warm it is instead of its colour
  uNearFade: { value: new THREE.Vector4(0, 0, 0, 0) }, // camera position and radius in which plants dissolve
};

const C = THREE.ShaderChunk;

C.fog_pars_vertex = /* glsl */`
#ifdef USE_FOG
  varying float vFogDepth;
  varying vec3 vWPos;
#endif`;
C.fog_vertex = /* glsl */`
#ifdef USE_FOG
  vFogDepth = - mvPosition.z;
  vec4 wpF = vec4( transformed, 1.0 );
  #ifdef USE_INSTANCING
    wpF = instanceMatrix * wpF;
  #endif
  vWPos = ( modelMatrix * wpF ).xyz;
#endif`;
C.fog_pars_fragment = /* glsl */`
#ifdef USE_FOG
  uniform vec3 fogColor;
  uniform float fogDensity;
  uniform float fogNear;
  uniform float fogFar;
  varying float vFogDepth;
  varying vec3 vWPos;
  uniform vec3 uSunDir;
  uniform vec3 uFogCol;
  uniform vec3 uFogSun;
  uniform vec4 uFog;
  uniform sampler2D uShade;
  uniform vec4 uShadeBox;
  uniform float uTime;
  uniform float uHot;
  #ifndef HEAT
    #define HEAT 0.0
  #endif
  float airAmount( vec3 from, vec3 to ) {
    vec3 d = to - from; float l = length( d );
    float h0 = exp( - uFog.y * max( from.y - uFog.z, -40.0 ) ), dy = uFog.y * d.y;
    float k = abs( dy ) < 1e-3 ? 1.0 : ( 1.0 - exp( - dy ) ) / dy;
    return min( uFog.w, 1.0 - exp( - uFog.x * h0 * k * l ) );
  }
  vec3 airColour( vec3 dir ) {
    float s = max( dot( dir, uSunDir ), 0.0 );
    return uFogCol + uFogSun * ( pow( s, 6.0 ) * 0.45 + pow( s, 48.0 ) * 0.6 );
  }
  float landShade( vec3 p ) {
    vec2 uv = ( p.xz - uShadeBox.xy ) / uShadeBox.z + 0.5;
    if ( uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0 ) return 1.0;
    float h = texture2D( uShade, uv ).r; return smoothstep( - uShadeBox.w, uShadeBox.w, p.y + 0.6 - h );
  }
#endif`;
C.fog_fragment = /* glsl */`
#ifdef USE_FOG
  { vec3 d = vWPos - cameraPosition; float a = airAmount( cameraPosition, vWPos );
    gl_FragColor.rgb = mix( gl_FragColor.rgb, airColour( normalize( d ) ), a );
    if ( uHot > 0.0 ) gl_FragColor.rgb = vec3( max( HEAT * exp( - length( d ) * 0.00035 ), 0.045 + 0.2 * ( 1.0 - exp( - 1.5 * uHot * dot( gl_FragColor.rgb, vec3( 0.333 ) ) ) ) ) ); }
#endif`;

// One sun, three shadow maps: the first volume that holds the point answers. Lights 1 and 2 only carry a map.
const begin = C.lights_fragment_begin, from = begin.indexOf('#if ( NUM_DIR_LIGHTS > 0 )'), to = begin.indexOf('#if ( NUM_RECT_AREA_LIGHTS > 0 )');
C.lights_fragment_begin = begin.slice(0, from) + /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  float sunSeen = 1.0;
  #ifdef USE_FOG
    sunSeen = landShade( vWPos );
  #endif
  #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 2
  if ( receiveShadow ) {
    vec3 cA = vDirectionalShadowCoord[ 0 ].xyz, cB = vDirectionalShadowCoord[ 1 ].xyz, cC = vDirectionalShadowCoord[ 2 ].xyz;
    vec2 eA = abs( cA.xy - 0.5 ), eB = abs( cB.xy - 0.5 ), eC = abs( cC.xy - 0.5 );
    float wA = 1.0 - smoothstep( 0.42, 0.49, max( eA.x, eA.y ) ), wB = 1.0 - smoothstep( 0.44, 0.495, max( eB.x, eB.y ) ), wC = 1.0 - smoothstep( 0.45, 0.495, max( eC.x, eC.y ) );
    float s = 1.0;
    #define SH( i ) getShadow( directionalShadowMap[ i ], directionalLightShadows[ i ].shadowMapSize, 1.0, directionalLightShadows[ i ].shadowBias, directionalLightShadows[ i ].shadowRadius, vDirectionalShadowCoord[ i ] )
    if ( wC > 0.0 ) s = mix( s, SH( 2 ), wC );
    if ( wB > 0.0 && wC < 1.0 ) s = mix( SH( 1 ), s, wC );
    if ( wA > 0.0 ) s = mix( s, SH( 0 ), wA );
    sunSeen = min( sunSeen, s );
  }
  #endif
  directLight.color *= sunSeen;
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
` + begin.slice(to);

let keys = 0;
/** Gives a material the shared uniforms, plus optional GLSL of its own.
 *  o: { key, uniforms, vHead, vMain (after begin_vertex), vNormal (after beginnormal_vertex), fHead, fMap (after map_fragment), fNormal (after normal_fragment_maps), fRough (after roughnessmap), fEmis, fEnd (before tonemapping), fStart } */
export function patch(mat, o = {}) {
  const key = o.key || (o.vHead || o.fHead || o.fMap || o.vMain ? `p${++keys}` : 'plain');
  mat.fog = true; mat.userData.patch = o;
  mat.onBeforeCompile = (s) => {
    for (const k in U) s.uniforms[k] = U[k];
    if (o.uniforms) Object.assign(s.uniforms, o.uniforms);
    let v = s.vertexShader, f = s.fragmentShader;
    if (o.vHead || o.vMain) v = v.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind;\n' + (o.vHead || ''));
    if (o.vNormal) v = v.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vNormal);
    if (o.vMain) v = v.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vMain);
    if (o.vEnd) v = v.replace(/\}\s*$/, o.vEnd + '\n}');
    // the fog functions must be known before the lights use them
    f = f.replace('#include <fog_pars_fragment>', '').replace('#include <common>', '#include <common>\n#include <fog_pars_fragment>\nuniform float uWet; uniform float uSnow; uniform vec4 uRoomA[ 8 ], uRoomB[ 8 ];\n' + (o.fHead || ''));
    if (o.fStart) f = f.replace('#include <map_fragment>', o.fStart + '\n#include <map_fragment>');
    if (o.fMap) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.fMap);
    if (o.fRough) f = f.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n' + o.fRough);
    if (o.fNormal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.fNormal);
    if (o.fEmis) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + o.fEmis);
    if (o.fEnd) f = f.replace('#include <opaque_fragment>', o.fEnd + '\n#include <opaque_fragment>');
    if (o.fLast) f = f.replace('#include <tonemapping_fragment>', o.fLast + '\n#include <tonemapping_fragment>');
    s.vertexShader = v; s.fragmentShader = f; if (o.edit) o.edit(s);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

/** Rain darkens and polishes; snow lies on what looks up. For plain props and buildings. */
export const WEATHER = {
  key: 'weather',
  fRough: /* glsl */`
    { vec3 nW = normalize( transformNormalByInverseViewMatrix( normalize( vNormal ), viewMatrix ) ); if ( ! gl_FrontFacing ) nW = - nW;
      float up = smoothstep( 0.35, 0.8, nW.y ), dry = 0.0; if ( uSnow + uWet > 0.0 ) for ( int i = 0; i < 8; i ++ ) { vec4 a = uRoomA[ i ], b = uRoomB[ i ]; vec2 q = vWPos.xz - a.xy; q = vec2( q.x * b.x - q.y * b.y, q.x * b.y + q.y * b.x ); if ( abs( q.x ) < a.z && abs( q.y ) < a.w && vWPos.y > b.z && vWPos.y < b.w ) dry = 1.0; }
      if ( uWet > 0.0 && dry < 0.5 ) { diffuseColor.rgb *= mix( 1.0, 0.62, uWet * ( 1.0 - metalnessFactor ) ); roughnessFactor = mix( roughnessFactor, roughnessFactor * mix( 0.55, 0.25, up ), uWet ); }
      if ( uSnow > 0.0 && dry < 0.5 ) { vec2 sp = vWPos.xz * 7.0, si = floor( sp ), sf = fract( sp ); sf = sf * sf * ( 3.0 - 2.0 * sf ); vec4 sh = fract( sin( vec4( dot( si, vec2( 12.9898, 78.233 ) ), dot( si + vec2( 1.0, 0.0 ), vec2( 12.9898, 78.233 ) ), dot( si + vec2( 0.0, 1.0 ), vec2( 12.9898, 78.233 ) ), dot( si + 1.0, vec2( 12.9898, 78.233 ) ) ) ) * 43758.5453 ); float n = mix( mix( sh.x, sh.y, sf.x ), mix( sh.z, sh.w, sf.x ), sf.y ); float s = uSnow * smoothstep( 0.45, 0.72, nW.y + ( n - 0.5 ) * 0.12 );
        diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.82, 0.86, 0.92 ), s ); roughnessFactor = mix( roughnessFactor, 0.85, s ); metalnessFactor *= 1.0 - s; } }`,
};

export const std = (p, o = WEATHER) => patch(new THREE.MeshStandardMaterial(p), o);

/** Leaves: cut out, lit through from behind, moved by the wind, and dissolving when they would fill the lens. */
export function leafy(p, { sway = 1, high = 1, flutter = 1, through = 0.7, snow = 0, round = false, vary = 0 } = {}) { // round: painted cards that carry the normals of the whole crown; vary: how much one plant differs from the next in colour
  const u = { uSway: { value: sway }, uHigh: { value: high }, uFlutter: { value: flutter }, uThrough: { value: through }, uVary: { value: vary } }, cut = (p.alphaTest ?? 0.45) > 0;
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, alphaTest: 0.45, roughness: round ? 0.92 : 0.75, metalness: 0, alphaToCoverage: cut, ...p });
  const vHead = /* glsl */`uniform float uSway; uniform float uHigh; uniform float uFlutter;
    vec3 windMove( vec3 p, vec3 base ) {
      float h = clamp( p.y / uHigh, 0.0, 1.5 ), g = uTime * 0.9 - dot( base.xz, uWind.xy ) * 0.06;
      float gust = 0.55 + 0.45 * sin( g ) + 0.25 * sin( g * 2.7 + 1.3 );
      vec3 o = vec3( uWind.x, -0.15 * h, uWind.y ) * h * h * uSway * uWind.z * gust * 0.055 * uHigh;
      float f = sin( uTime * 7.0 + p.x * 9.0 + p.z * 7.0 + base.x ) * cos( uTime * 5.3 + p.y * 8.0 + base.z );
      return o + vec3( f, f * 0.6, -f ) * 0.012 * uFlutter * uWind.z * min( 1.0, h * 2.0 );
    }`;
  const vMain = /* glsl */`{ vec3 base = vec3( 0.0 );
    #ifdef USE_INSTANCING
      base = instanceMatrix[ 3 ].xyz; vec3 mv = windMove( transformed, base ); transformed += transpose( mat3( instanceMatrix ) ) * mv / max( 1e-4, dot( instanceMatrix[ 0 ].xyz, instanceMatrix[ 0 ].xyz ) );
    #else
      transformed += windMove( transformed, base );
    #endif
    }`;
  patch(m, {
    key: 'leafy' + (p.alphaMap ? 'A' : '') + (round ? 'R' : '') + (cut ? 'C' : '') + snow, uniforms: { ...u, uSnowy: { value: snow } }, vHead: vHead + '\nattribute float aOcc; varying vec2 vLeaf;', vMain: vMain.replace('vec3 base = vec3( 0.0 );', 'vec3 base = vec3( 0.0 ); vLeaf.x = aOcc;').replace(/\}$/, 'vLeaf.y = fract( sin( dot( floor( base.xz * 3.0 ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }'),
    fHead: 'uniform float uThrough, uVary; uniform vec4 uNearFade; uniform float uSnowy; varying vec2 vLeaf;',
    fMap: /* glsl */`diffuseColor.rgb *= mix( vec3( 1.0 ), vec3( 0.20, 0.25, 0.24 ), vLeaf.x ); diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 0.70, 0.84, 0.88 ), vec3( 1.32, 1.14, 0.70 ), vLeaf.y ) * ( 0.86 + 0.28 * fract( vLeaf.y * 7.31 ) ), uVary );
    { float nd = distance( vWPos, uNearFade.xyz ); if ( nd < uNearFade.w ) { float k = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ); if ( k > nd / uNearFade.w ) discard; } }`,
    fNormal: (round ? 'normal *= faceDirection;' : '') + /* glsl */`
      if ( uSnowy > 0.0 ) { vec3 nW = normalize( transformNormalByInverseViewMatrix( normal, viewMatrix ) ); float s = uSnowy * smoothstep( 0.1, 0.55, abs( nW.y ) ); diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.80, 0.84, 0.9 ), s ); }`,
    fEnd: /* glsl */`
      outgoingLight -= reflectedLight.directSpecular * ${round ? '0.88' : '0.55'} + reflectedLight.indirectSpecular * ${round ? '0.6' : '0.3'}; // a leaf seen edge-on is no mirror
      #if NUM_DIR_LIGHTS > 0
      { float back = max( 0.0, - dot( normal, directionalLights[ 0 ].direction ) ); float to = pow( max( 0.0, dot( normalize( - vViewPosition ) , directionalLights[ 0 ].direction ) ), 3.0 );
        outgoingLight += diffuseColor.rgb * vec3( 1.15, 1.1, 0.38 ) * directionalLights[ 0 ].color * ( back * 0.16 + to * ${round ? '0.09' : '0.22'} ) * uThrough * ( 1.0 - 0.8 * vLeaf.x ) * sunSeen; }
      #endif`,
    edit: cut && p.map ? (s) => { s.fragmentShader = s.fragmentShader.replace('#include <alphatest_fragment>', /* glsl */`{ // edges as soft as the picture is sharp there; far away, where leaves and gaps melt into one, as thin as they are on average
      vec2 tz = vec2( textureSize( map, 0 ) ), gx = dFdx( vMapUv ) * tz, gy = dFdy( vMapUv ) * tz; float lod = 0.5 * log2( max( 1e-6, max( dot( gx, gx ), dot( gy, gy ) ) ) ), a = diffuseColor.a;
      float crisp = clamp( ( a - alphaTest ) / max( fwidth( a ), 1e-3 ) + 0.5, 0.0, 1.0 ); diffuseColor.a = mix( crisp, clamp( a * 1.45 - 0.08, 0.0, 1.0 ), smoothstep( 1.5, 4.0, lod ) ); if ( diffuseColor.a < 0.04 ) discard; }`); } : null,
  });
  // the shadow has to be cut out and blown about the same way
  const d = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide, map: p.map || null, alphaMap: p.alphaMap || null, alphaTest: 0.4 });
  d.onBeforeCompile = (s) => { s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec4 uWind;\n' + vHead).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vMain); };
  d.customProgramCacheKey = () => 'leafyDepth';
  m.userData.depth = d;
  return m;
}
