// Scanned surfaces and what each is made of: how it looks, how it answers a bullet, how it sounds.
import * as THREE from 'three';
import { std, patch, WEATHER } from '../render/shared.js';

const BASE = import.meta.env.BASE_URL;
const loader = new THREE.TextureLoader(), cache = new Map();
export function texture(url, srgb, repeat = true) {
  const k = url + srgb; if (cache.has(k)) return cache.get(k);
  const t = loader.load(BASE + url); t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = 8; cache.set(k, t); return t;
}
export const loadImage = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('missing ' + url)); i.src = BASE + url; });

/* Bullets and matter.
 *  stop: energy (joules) a 7.62 mm bullet loses per millimetre at right angles; other calibres scale with their cross-section
 *  ric:  steepest angle from the surface (degrees) at which bullets may skip off      turn: how far the path bends coming out (radians per 10% energy lost)
 *  dust: particle colour     fx: kind of puff     thick: skin thickness in mm for hollow things (cars), otherwise the real path through is used */
export const MATTER = {
  sand: { stop: 9.5, ric: 5, turn: 0.10, dust: '#b79a72', fx: 'dirt', snd: 'dirt' },
  dirt: { stop: 8.5, ric: 5, turn: 0.10, dust: '#6b5138', fx: 'dirt', snd: 'dirt' },
  mud: { stop: 7.5, ric: 4, turn: 0.10, dust: '#4a3828', fx: 'mud', snd: 'dirt' },
  snow: { stop: 1.6, ric: 2, turn: 0.04, dust: '#eef4fb', fx: 'snow', snd: 'snow' },
  water: { stop: 5.5, ric: 7, turn: 0.06, dust: '#cfe0e4', fx: 'splash', snd: 'water' },
  rock: { stop: 85, ric: 22, turn: 0.30, dust: '#a89a86', fx: 'stone', snd: 'stone' },
  concrete: { stop: 52, ric: 18, turn: 0.22, dust: '#b9b5ab', fx: 'stone', snd: 'stone' },
  brick: { stop: 30, ric: 14, turn: 0.18, dust: '#a4553a', fx: 'stone', snd: 'stone' },
  plaster: { stop: 9, ric: 8, turn: 0.08, dust: '#d8d0c0', fx: 'stone', snd: 'stone' },
  asphalt: { stop: 45, ric: 16, turn: 0.2, dust: '#55524d', fx: 'stone', snd: 'stone' },
  sandbag: { stop: 11, ric: 4, turn: 0.12, dust: '#b79a72', fx: 'dirt', snd: 'dirt' },
  wood: { stop: 6.2, ric: 8, turn: 0.07, dust: '#a9835a', fx: 'wood', snd: 'wood' },
  bark: { stop: 7.5, ric: 8, turn: 0.09, dust: '#6d5238', fx: 'wood', snd: 'wood' },
  leaves: { stop: 0.15, ric: 0, turn: 0.004, dust: '#55713a', fx: 'leaf', snd: 'leaf' },
  canvas: { stop: 2, ric: 0, turn: 0.005, dust: '#a59572', fx: 'cloth', snd: 'cloth', thick: 2 },
  sheet: { stop: 95, ric: 12, turn: 0.10, dust: '#c9c4b8', fx: 'spark', snd: 'metal', thick: 1.2 }, // car body, corrugated iron
  steel: { stop: 270, ric: 24, turn: 0.35, dust: '#d9d2c0', fx: 'spark', snd: 'metal' }, // structural and armour plate
  iron: { stop: 46, ric: 16, turn: 0.35, dust: '#d9d2c0', fx: 'spark', snd: 'metal' }, // an engine: castings with hollows
  glass: { stop: 22, ric: 10, turn: 0.05, dust: '#dfeef0', fx: 'glass', snd: 'glass', thick: 6 },
  armglass: { stop: 90, ric: 14, turn: 0.008, dust: '#dfeef0', fx: 'glass', snd: 'glass', thick: 40 },
  rubber: { stop: 7, ric: 2, turn: 0.06, dust: '#3a3a38', fx: 'rubber', snd: 'cloth', thick: 25 },
  plastic: { stop: 10, ric: 6, turn: 0.05, dust: '#cfcfca', fx: 'cloth', snd: 'wood' },
  fuel: { stop: 5.5, ric: 0, turn: 0.05, dust: '#c0a060', fx: 'splash', snd: 'water' },
  flesh: { stop: 3.1, ric: 0, turn: 0.04, dust: '#7a0a0a', fx: 'blood', snd: 'flesh' },
  bone: { stop: 21, ric: 0, turn: 0.16, dust: '#e8dcc8', fx: 'blood', snd: 'bone' },
  soft_armour: { stop: 60, ric: 0, turn: 0.06, dust: '#444', fx: 'cloth', snd: 'cloth' },
  plate: { stop: 330, ric: 14, turn: 0.3, dust: '#c8c8c8', fx: 'stone', snd: 'metal' },
};

// average colour of each scan, so that a colour asked for is the colour you get
const MEAN = { aerial_rocks_02: '#705f3d', asphalt_02: '#5a5a54', brown_mud_02: '#4d4537', brown_mud_leaves_01: '#655433', brushed_concrete: '#6a6358', caban: '#cd6504', dark_rock: '#201c17', denim_fabric_05: '#666564', forest_leaves_03: '#463721', forrest_ground_01: '#91875d', gravel_floor_02: '#aaa69b', gravel_road: '#78583f', gravel_stones: '#4f4e4c', green_metal_rust: '#3f4c33', japanese_zelkova_bark: '#9a846e', lichen_rock: '#453b30', mossy_rock: '#6d6b57', painted_plaster_wall: '#aba39f', palm_bark: '#584d44', park_dirt: '#79643c', plastered_stone_wall: '#444037', precast_stone_paving: '#736651', preconcrete_wall_001: '#b69d83', red_brick: '#8e6751', red_plaster_weathered: '#946751', red_sand: '#805945', rock_face_03: '#836950', rock_face_04: '#554839', rocky_terrain_02: '#504e1c', rough_linen: '#91abcd', rough_plasterbrick_05: '#8e8374', rough_wood: '#6b6258', rusty_metal_sheet: '#776e55', sand_02: '#605647', stone_wall: '#a3937b', thatch_roof_angled: '#545049', weathered_brown_planks: '#604c3a', wood_planks_grey: '#46443f', worn_asphalt: '#46382e' };
export function toned(scan, colour) { const t = new THREE.Color(colour), m = new THREE.Color(MEAN[scan]); t.r /= m.r; t.g /= m.g; t.b /= m.b; return t; }

// name: [scan, tile in metres, matter, extra]
const S = {
  concrete: ['brushed_concrete', 3, 'concrete'], precast: ['preconcrete_wall_001', 3, 'concrete'], plaster: ['painted_plaster_wall', 2.5, 'brick'], mudwall: ['plastered_stone_wall', 3, 'brick', { color: '#a98c64' }],
  parquet: ['weathered_brown_planks', 1.3, 'wood', { color: '#5d3d25', envMapIntensity: 0.12 }], ashlar: ['painted_plaster_wall', 2.5, 'brick', { color: '#aaa08e' }], lime: ['painted_plaster_wall', 3.1, 'brick', { color: '#c4b9a3' }], redplaster: ['red_plaster_weathered', 3, 'brick'], brick: ['red_brick', 2.2, 'brick'], brickrough: ['rough_plasterbrick_05', 2.6, 'brick'], stonewall: ['stone_wall', 2.5, 'rock'],
  rust: ['rusty_metal_sheet', 2, 'sheet'], greenmetal: ['green_metal_rust', 2, 'sheet'], planks: ['wood_planks_grey', 2, 'wood'], brownplanks: ['weathered_brown_planks', 2, 'wood'], roughwood: ['rough_wood', 1.6, 'wood'],
  thatchold: ['thatch_roof_angled', 1.7, 'leaves', { color: '#54483a', normalScale: new THREE.Vector2(0.4, 0.4), envMapIntensity: 0.25 }], thatch: ['thatch_roof_angled', 2.4, 'leaves', { color: '#76623f', normalScale: new THREE.Vector2(0.55, 0.55), envMapIntensity: 0.25 }], paving: ['precast_stone_paving', 3, 'concrete'], asphalt: ['asphalt_02', 4, 'asphalt'], road: ['worn_asphalt', 5, 'asphalt'], canvas: ['rough_linen', 1.2, 'canvas', { color: '#a08a62' }],
  canvasgreen: ['rough_linen', 1.2, 'canvas', { color: '#5e6146' }], canvasred: ['rough_linen', 1.2, 'canvas', { color: '#b9ad92' }], canvasblue: ['rough_linen', 1.2, 'canvas', { color: '#b9ad92' }], canvasmoss: ['rough_linen', 1.2, 'canvas', { color: '#b9ad92' }], rock: ['dark_rock', 5, 'rock'], gravel: ['gravel_floor_02', 2.5, 'dirt'], bark: ['japanese_zelkova_bark', 1.4, 'bark'],
};
const made = new Map();
// Cut stone in courses, lit from the street
const ASHLAR = { ...WEATHER, key: 'ashlar', fHead: 'float gJ;', fMap: /* glsl */`{ vec2 m = vMapUv * 2.5; float w = fwidth( m.x ) + fwidth( m.y ) + 1e-4, row = floor( m.y / 0.46 ), c = m.x / 1.15 + 0.5 * mod( row, 2.0 ), jy = abs( fract( m.y / 0.46 + 0.5 ) - 0.5 ) * 0.46, jx = abs( fract( c + 0.5 ) - 0.5 ) * 1.15, j = max( smoothstep( 0.028 + w, 0.008, jy ), smoothstep( 0.022 + w, 0.006, jx ) ) * smoothstep( 0.30, 0.08, w ), k = fract( sin( dot( vec2( floor( c ), row ), vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); diffuseColor.rgb *= ( 0.88 + 0.22 * k ) * ( 1.0 - 0.45 * j ); gJ = -0.024 * j; }`,
  fNormal: 'vec3 qx = dFdx( - vViewPosition ), qy = dFdy( - vViewPosition ); { float hx = dFdx( gJ ), hy = dFdy( gJ ); vec3 r1 = cross( qy, normal ), r2 = cross( normal, qx ); float det = dot( qx, r1 ); vec3 g = sign( det ) * ( hx * r1 + hy * r2 ); float l = length( g ), mx = 1.5 * abs( det ); if ( l > mx ) g *= mx / l; normal = normalize( abs( det ) * normal - g ); }', fEmis: 'totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.64, 0.33 ) * 0.26 * exp( - vWPos.y / 7.0 );' };
const LIME = { ...WEATHER, key: 'lime', fRough: 'diffuseColor.rgb *= 1.0 - 0.18 * uWet; roughnessFactor = max( roughnessFactor * 0.85, 0.4 );', fEmis: 'totalEmissiveRadiance += diffuseColor.rgb * vec3( 1.0, 0.66, 0.36 ) * 0.34 * exp( - vWPos.y / 9.0 );' };
// Every flat thing we build knows how far each point is from the edge of its face: edges are rounded, rubbed and catch the light, feet are dirty
export const EDGE = (o, wide = 0.012, rub = 0.16, dirt = 0) => ({ ...o, key: (o.key || 'x') + '-edge', uniforms: { ...(o.uniforms || {}), uBevel: { value: wide }, uRub: { value: rub }, uFoot: { value: dirt }, tWorn: { value: texture('surfaces/worn.webp', false) } }, vHead: 'attribute vec4 aEdge; varying vec4 vEdge; ' + (o.vHead || ''), vMain: 'vEdge = aEdge; ' + (o.vMain || ''),
  fHead: 'varying vec4 vEdge; uniform float uBevel, uRub, uFoot; uniform sampler2D tWorn; float gEd, gBv;\n' + (o.fHead || ''),
  fMap: /* glsl */`gEd = vEdge.z > 0.0 ? min( vEdge.z - abs( vEdge.x ), vEdge.w - abs( vEdge.y ) ) : 9.0; { float px = length( fwidth( vEdge.xy ) ), w = min( uBevel, 0.35 * min( vEdge.z, vEdge.w ) ); gBv = vEdge.z > 0.0 ? ( 1.0 - smoothstep( 0.0, max( w, px * 1.4 ), gEd ) ) * min( 1.0, w * 1.5 / max( px, 1e-5 ) ) : 0.0;
      vec4 far = texture2D( tWorn, vWPos.xz * 0.043 + vWPos.y * vec2( 0.031, 0.057 ) ), near = texture2D( tWorn, vWPos.xz * 0.31 + vWPos.y * vec2( 0.27, 0.36 ) );
      if ( uRub > 0.0 ) { diffuseColor.rgb *= 0.80 + 0.40 * far.g; float e = vEdge.z > 0.0 ? exp( - max( gEd, 0.0 ) / 0.02 ) * smoothstep( 0.02, 0.006, px ) : 0.0; diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 1.5 + 0.02, e * uRub * 4.0 * smoothstep( 0.45, 0.8, near.g ) ); }
      if ( uFoot > 0.0 && vEdge.w > 0.8 && vEdge.w < 900.0 ) { float h = vEdge.y + vEdge.w, t = vEdge.w - vEdge.y; diffuseColor.rgb *= 1.0 - uFoot * 0.55 * smoothstep( 0.9, 0.0, h + near.g * 0.5 ) - uFoot * 0.35 * near.b * smoothstep( 1.6, 0.0, t ); } }\n` + (o.fMap || ''),
  fNormal: /* glsl */`if ( gBv > 0.003 ) { vec3 qx = dFdx( - vViewPosition ), qy = dFdy( - vViewPosition ), r1 = cross( qy, normal ), r2 = cross( normal, qx ); float det = dot( qx, r1 ); vec2 a = vEdge.zw - abs( vEdge.xy ); float hx = a.x < a.y ? dFdx( vEdge.x ) * sign( vEdge.x ) : dFdx( vEdge.y ) * sign( vEdge.y ), hy = a.x < a.y ? dFdy( vEdge.x ) * sign( vEdge.x ) : dFdy( vEdge.y ) * sign( vEdge.y ); vec3 g = ( hx * r1 + hy * r2 ) / ( abs( det ) < 1e-12 ? 1e-12 : det ); float l = length( g ); if ( l > 1e-4 ) normal = normalize( normal + g / l * gBv * 0.85 ); }\n` + (o.fNormal || '') });
// Painted or zinc-coated metal that has stood outside for years. The way the paint goes is taken from scans (art/worn.py): bare and rusty along the edges, runs of rust below.
// ribs: [height, repeat in metres, squareness] for corrugated sheets
export const PAINTED = (rust, dust, zinc = 0, ribs = null) => EDGE({ ...WEATHER, key: ribs ? 'paintedribs' : 'painted', uniforms: { uRust: { value: rust }, uZinc: { value: zinc }, uDust: { value: new THREE.Color(dust) }, uRib: { value: new THREE.Vector3(...(ribs || [0, 1, 1])) } }, fHead: 'uniform float uRust, uZinc; uniform vec3 uDust, uRib; float gR, gJ, gW;',
  fMap: /* glsl */`{ vec2 m = vNormalMapUv * 2.0; vec3 N = normalize( cross( dFdx( vWPos ), dFdy( vWPos ) ) + 1e-9 ); float up = abs( N.y ), sheetK = 0.0; gJ = 0.0; vec2 q = m;
      ${ribs ? /* glsl */`{ float x = up > 0.5 ? m.y : m.x, y = up > 0.5 ? m.x : m.y, f = fwidth( x ) / uRib.y, sid = floor( x / ( uRib.y * 11.0 ) ), w = clamp( sin( x / uRib.y * 6.2832 ) * uRib.z, -1.0, 1.0 ); sheetK = fract( sin( sid * 91.7 + floor( y / 2.4 ) * 37.1 ) * 4375.85 ) - 0.5; gJ = uRib.x * 0.5 * w * smoothstep( 0.45, 0.15, f ); diffuseColor.rgb *= mix( 0.86, 0.80 + 0.20 * smoothstep( -1.0, 0.2, w ), smoothstep( 0.45, 0.15, f ) ) * ( 1.0 + sheetK * 0.22 ); q += sheetK * 3.7;
        float lap = abs( fract( y / 2.4 ) - 0.5 ) * 2.4; diffuseColor.rgb *= 1.0 - 0.35 * smoothstep( 0.03, 0.0, 1.2 - lap ); }` : ''}
      vec4 a = texture2D( tWorn, q * 0.5 ), b = texture2D( tWorn, q * 0.13 + 0.37 ); float px = length( fwidth( m ) ), e = vEdge.z > 0.0 ? exp( - max( gEd, 0.0 ) / 0.022 ) : 0.0, side = 1.0 - smoothstep( 0.4, 0.8, up );
      float want = a.g + e * 0.42 + ( b.g - 0.5 ) * 0.55 + sheetK * 0.25 - ( 1.52 - 0.62 * uRust ), k = max( 0.05, px * 4.0 ), chip = smoothstep( - k, k, want ), halo = smoothstep( -0.16, 0.0, want ) * ( 1.0 - chip ), run = a.b * smoothstep( 0.35, 0.8, b.g ) * uRust * side;
      gW = a.r + b.r - 1.0; diffuseColor.rgb *= ( 1.0 + gW * 1.6 ) * ( 0.90 + 0.20 * b.g ); vec3 rc = mix( vec3( 0.050, 0.021, 0.013 ), vec3( 0.150, 0.060, 0.026 ), clamp( a.r * 1.5 - 0.25 + ( a.g - 0.6 ) * 0.5, 0.0, 1.0 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * 0.72 + vec3( 0.035, 0.02, 0.01 ), halo * 0.7 ); diffuseColor.rgb = mix( diffuseColor.rgb, rc, min( 0.6, run * 0.75 ) ); diffuseColor.rgb = mix( diffuseColor.rgb, rc, chip * ( 1.0 - uZinc * 0.35 ) );
      diffuseColor.rgb = mix( diffuseColor.rgb, uDust, smoothstep( 0.5, 0.95, up ) * step( 0.0, N.y * ( gl_FrontFacing ? 1.0 : 1.0 ) ) * ( 0.16 + 0.26 * b.g ) ); gR = max( chip, run * 0.6 ); }`,
  fRough: 'roughnessFactor = clamp( mix( roughnessFactor * ( 1.0 + gW * 1.5 ), 0.93, gR ), 0.12, 1.0 ); metalnessFactor *= 1.0 - gR;' + WEATHER.fRough,
  fNormal: ribs ? 'vec3 qx = dFdx( - vViewPosition ), qy = dFdy( - vViewPosition ); { float hx = dFdx( gJ ), hy = dFdy( gJ ); vec3 r1 = cross( qy, normal ), r2 = cross( normal, qx ); float det = dot( qx, r1 ); vec3 g = sign( det ) * ( hx * r1 + hy * r2 ); float l = length( g ), mx = 1.4 * abs( det ); if ( l > mx ) g *= mx / l; normal = normalize( abs( det ) * normal - g ); }' : '' });
/** Heavy cloth outdoors: folds, a weave you can see from close by, stains, and dust where it faces up. */
export const FABRIC = (fold = 1, each = 0, stripe = null) => ({ ...WEATHER, key: 'fabric', fRough: WEATHER.fRough + ' roughnessFactor = max( roughnessFactor, 0.62 );', uniforms: { uFold: { value: fold }, uEach: { value: each }, uStripe: { value: new THREE.Vector4(...(stripe ? new THREE.Color(stripe).toArray() : [0, 0, 0]), stripe ? 1 : 0) } }, vHead: 'varying float vOwn;', vMain: `vOwn = 0.5;
    #ifdef USE_INSTANCING
      vOwn = fract( sin( dot( floor( instanceMatrix[ 3 ].xyz * 20.0 ), vec3( 12.9898, 78.233, 37.719 ) ) ) * 43758.5453 );
    #endif`, fHead: /* glsl */`uniform float uFold, uEach; uniform vec4 uStripe; varying float vOwn; float gJ;
  float p1( vec3 p ) { return fract( sin( dot( p, vec3( 127.1, 311.7, 74.7 ) ) ) * 43758.5453 ); }
  float pn( vec3 p ) { vec3 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( mix( p1( i ), p1( i + vec3( 1, 0, 0 ) ), f.x ), mix( p1( i + vec3( 0, 1, 0 ) ), p1( i + vec3( 1, 1, 0 ) ), f.x ), f.y ), mix( mix( p1( i + vec3( 0, 0, 1 ) ), p1( i + vec3( 1, 0, 1 ) ), f.x ), mix( p1( i + vec3( 0, 1, 1 ) ), p1( i + 1.0 ), f.x ), f.y ), f.z ); }`,
  fMap: /* glsl */`{ vec3 q = vWPos + vOwn * uEach * 3.0, N = normalize( cross( dFdx( vWPos ), dFdy( vWPos ) ) + 1e-9 ); float px = length( fwidth( vWPos ) ), n = smoothstep( 0.03, 0.006, px ), c1 = smoothstep( 0.26, 0.10, px ), c2 = smoothstep( 0.12, 0.05, px ), c3 = smoothstep( 0.045, 0.018, px ), big = pn( q * 0.8 ) * 0.6 + mix( 0.5, pn( q * 2.6 ), c1 ) * 0.4, run = mix( 0.45, pn( vec3( q.x * 5.0, q.y * 0.5, q.z * 5.0 ) ), c2 ) * ( 1.0 - abs( N.y ) );
    float fold = mix( 0.5, pn( q * vec3( 6.0, 2.2, 6.0 ) ), c2 ) + 0.5 * mix( 0.5, pn( q * 15.0 ), c3 ), w = 6.2832 / 0.0044, weave = sin( ( q.x + q.z ) * w ) * sin( q.y * w ) * smoothstep( 0.0016, 0.0005, px );
    diffuseColor.rgb *= ( 0.74 + 0.42 * big ) * ( 1.0 - 0.22 * smoothstep( 0.55, 0.9, run ) ) * mix( 1.0, 0.82 + 0.30 * fract( vOwn * 7.3 ), uEach ) * ( 1.0 + weave * 0.16 ); diffuseColor.rgb *= mix( vec3( 1.0 ), mix( vec3( 1.06, 1.0, 0.92 ), vec3( 0.93, 1.0, 1.02 ), vOwn ), uEach ); if ( uStripe.w > 0.5 ) { float sx = vMapUv.x * 3.0, sf = fwidth( sx ); diffuseColor.rgb = mix( diffuseColor.rgb, uStripe.rgb * ( 0.6 + 0.5 * big ), mix( smoothstep( - sf, sf, abs( fract( sx ) - 0.5 ) - 0.25 ), 0.5, smoothstep( 0.4, 1.0, sf ) ) ); } gJ = ( fold * 0.022 * c2 + pn( q * 38.0 ) * 0.0022 * n ) * uFold; }`,
  fNormal: 'vec3 qx = dFdx( - vViewPosition ), qy = dFdy( - vViewPosition ); { float hx = dFdx( gJ ), hy = dFdy( gJ ); vec3 r1 = cross( qy, normal ), r2 = cross( normal, qx ); float det = dot( qx, r1 ); vec3 g = sign( det ) * ( hx * r1 + hy * r2 ); float l = length( g ), mx = 0.8 * abs( det ); if ( l > mx ) g *= mx / l; normal = normalize( abs( det ) * normal - g ); }' });
// [how rusty, how much zinc, ribs]
const RUSTY = { steel: [0.55, 0.6], darksteel: [0.5, 0.2], paintgreen: [0.62], painttan: [0.62], paintgrey: [0.5], paintwhite: [0.5], paintorange: [0.7], zincpipe: [0.35, 1],
  tin: [0.95, 0.7, [0.02, 0.076, 1]], tingreen: [0.7, 0, [0.02, 0.076, 1]], tinwhite: [0.5, 0, [0.02, 0.076, 1]], boxred: [0.85, 0, [0.036, 0.278, 2.2]], boxgreen: [0.7, 0, [0.036, 0.278, 2.2]], boxtan: [0.7, 0, [0.036, 0.278, 2.2]], boxblue: [0.75, 0, [0.036, 0.278, 2.2]], boxgrey: [0.6, 0, [0.036, 0.278, 2.2]], framered: [0.85], framegreen: [0.72], frametan: [0.72], frameblue: [0.75], framegrey: [0.6] };
/** A building surface by name, its texture laid in metres. */
export function surface(name) {
  if (made.has(name)) return made.get(name);
  let m, tile = 1, matter;
  if (S[name]) {
    const [scan, t, mt, extra] = S[name]; tile = t; matter = mt; const arm = texture(`surfaces/${scan}_arm.webp`, false);
    m = std({ map: texture(`surfaces/${scan}_c.webp`, true), normalMap: texture(`surfaces/${scan}_n.webp`, false), roughnessMap: arm, metalnessMap: arm, aoMap: arm, metalness: mt === 'sheet' ? 1 : 0, roughness: 1, ...extra, ...(extra && extra.color ? { color: toned(scan, extra.color) } : {}) }, name === 'ashlar' ? EDGE(ASHLAR, 0.012, 0.1, 0.5) : name === 'lime' ? EDGE(LIME, 0.012, 0.1, 0.5) : name === 'parquet' ? { key: 'dry' } : /^canvas/.test(name) ? FABRIC(1, 0, { canvasred: '#6e201b', canvasblue: '#1f3550', canvasmoss: '#26402c' }[name]) : EDGE(WEATHER, ...(mt === 'wood' ? [0.007, 0.12, 0.3] : mt === 'sheet' ? [0.004, 0.1, 0.3] : mt === 'leaves' || mt === 'bark' ? [0.01, 0, 0] : [0.016, 0.2, 1])));
  } else {
    const plain = {
      steel: [{ color: '#6a6e6f', metalness: 0.7, roughness: 0.5 }, 'steel'], darksteel: [{ color: '#24282b', metalness: 0.25, roughness: 0.55 }, 'steel'], paintgreen: [{ color: '#474d38', metalness: 0, roughness: 0.6 }, 'sheet'], painttan: [{ color: '#a58f68', metalness: 0, roughness: 0.65 }, 'sheet'],
      paintgrey: [{ color: '#7c8286', metalness: 0, roughness: 0.55 }, 'sheet'], paintwhite: [{ color: '#c9cbc8', metalness: 0, roughness: 0.6 }, 'sheet'], paintorange: [{ color: '#b2521c', metalness: 0, roughness: 0.55 }, 'sheet'], black: [{ color: '#121314', roughness: 0.55 }, 'plastic'], dimlamp: [{ color: '#8a7a5c', emissive: '#ffc27a', emissiveIntensity: 0.7, roughness: 0.2 }, 'glass'], marble: [{ color: '#3a332b', roughness: 0.7, envMapIntensity: 0.08 }, 'concrete'], runner: [{ color: '#4a1a18', roughness: 0.95, envMapIntensity: 0.12 }, 'wood'], zincpipe: [{ color: '#59636a', metalness: 0.6, roughness: 0.5 }, 'sheet'], pool: [{ color: '#06222a', roughness: 0.16, envMapIntensity: 0.14, emissive: '#0c5f70', emissiveIntensity: 0.55 }, 'water'], white: [{ color: '#d6d6d0', roughness: 0.7 }, 'plaster'],
      tin: [{ color: '#84888a', metalness: 0.55, roughness: 0.52 }, 'sheet'], tingreen: [{ color: '#3f4a38', roughness: 0.6 }, 'sheet'], tinwhite: [{ color: '#b9bbb6', roughness: 0.6 }, 'sheet'], boxred: [{ color: '#6d2c1f', roughness: 0.62 }, 'sheet'], boxgreen: [{ color: '#39452f', roughness: 0.62 }, 'sheet'], boxtan: [{ color: '#94815f', roughness: 0.66 }, 'sheet'], boxblue: [{ color: '#24415a', roughness: 0.6 }, 'sheet'], boxgrey: [{ color: '#75797a', roughness: 0.6 }, 'sheet'], framered: [{ color: '#6d2c1f', roughness: 0.6 }, 'sheet'], framegreen: [{ color: '#39452f', roughness: 0.6 }, 'sheet'], frametan: [{ color: '#94815f', roughness: 0.64 }, 'sheet'], frameblue: [{ color: '#24415a', roughness: 0.58 }, 'sheet'], framegrey: [{ color: '#75797a', roughness: 0.58 }, 'sheet'],
      wire: [{ color: '#6c6f6e', metalness: 0.6, roughness: 0.5 }, 'leaves'], carpet: [{ color: '#4c1013', roughness: 0.95, envMapIntensity: 0.3 }, 'wood'], cloth: [{ color: '#8f8a78', roughness: 0.95 }, 'canvas'], lamp: [{ color: '#fff', emissive: '#ffe2b0', emissiveIntensity: 9 }, 'glass'], redlamp: [{ color: '#300', emissive: '#ff2010', emissiveIntensity: 14 }, 'glass'], pinklamp: [{ color: '#300', emissive: '#ff2f86', emissiveIntensity: 9 }, 'glass'], cyanlamp: [{ color: '#033', emissive: '#1fc8ff', emissiveIntensity: 8 }, 'glass'], greenlamp: [{ color: '#030', emissive: '#4dff8a', emissiveIntensity: 6 }, 'glass'], bluelamp: [{ color: '#fff', emissive: '#bcd8ff', emissiveIntensity: 9 }, 'glass'],
    }[name]; if (!plain) throw new Error('no surface ' + name); m = /^(carpet|cloth|marble|runner)$/.test(name) ? std(plain[0], { key: 'dry' }) : RUSTY[name] ? std({ ...plain[0], normalMap: texture('surfaces/green_metal_rust_n.webp', false) }, PAINTED(RUSTY[name][0], '#7d6d55', RUSTY[name][1], RUSTY[name][2])) : std(plain[0], EDGE(WEATHER, 0.006, 0)); matter = plain[1]; if (RUSTY[name]) tile = 2;
  }
  const s = { name, mat: m, tile, matter }; made.set(name, s); return s;
}
export const glassMaterial = () => patch(new THREE.MeshStandardMaterial({ color: '#0c1416', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.42, envMapIntensity: 1.6 }), WEATHER);

/** Five ground scans packed as texture arrays: colour + height, normal xy + roughness + shade; and the average colour of each. */
export async function groundArrays(names, size = 1024) {
  const n = names.length, A = new Uint8Array(size * size * 4 * n), B = new Uint8Array(size * size * 4 * n), cv = document.createElement('canvas'); cv.width = cv.height = size; const g = cv.getContext('2d', { willReadFrequently: true });
  const means = []; const read = (img) => { g.drawImage(img, 0, 0, size, size); return g.getImageData(0, 0, size, size).data; };
  await Promise.all(names.map(async (name, k) => {
    const [c, nn, arm, h] = await Promise.all(['c', 'n', 'arm', 'h'].map((p) => loadImage(`surfaces/${name}_${p}.webp`))), o = size * size * 4 * k;
    let d = read(c); const sum = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) { A[o + i] = d[i]; A[o + i + 1] = d[i + 1]; A[o + i + 2] = d[i + 2]; if (i % 148 === 0) for (let q = 0; q < 3; q++) sum[q] += (d[i + q] / 255) ** 2.2; } means[k] = sum.map((q) => q / Math.ceil(d.length / 148));
    d = read(h); for (let i = 0; i < d.length; i += 4) A[o + i + 3] = d[i];
    d = read(nn); for (let i = 0; i < d.length; i += 4) { B[o + i] = d[i]; B[o + i + 1] = d[i + 1]; }
    d = read(arm); for (let i = 0; i < d.length; i += 4) { B[o + i + 2] = d[i + 1]; B[o + i + 3] = d[i]; }
  }));
  const mk = (data, srgb) => { const t = new THREE.DataArrayTexture(data, size, size, n); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.needsUpdate = true; return t; };
  return [mk(A, true), mk(B, false), means];
}
