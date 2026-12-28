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
  redplaster: ['red_plaster_weathered', 3, 'brick'], brick: ['red_brick', 2.2, 'brick'], brickrough: ['rough_plasterbrick_05', 2.6, 'brick'], stonewall: ['stone_wall', 2.5, 'rock'],
  rust: ['rusty_metal_sheet', 2, 'sheet'], greenmetal: ['green_metal_rust', 2, 'sheet'], planks: ['wood_planks_grey', 2, 'wood'], brownplanks: ['weathered_brown_planks', 2, 'wood'], roughwood: ['rough_wood', 1.6, 'wood'],
  thatch: ['thatch_roof_angled', 2.4, 'leaves'], paving: ['precast_stone_paving', 3, 'concrete'], asphalt: ['asphalt_02', 4, 'asphalt'], road: ['worn_asphalt', 5, 'asphalt'], canvas: ['rough_linen', 1.2, 'canvas', { color: '#a08a62' }],
  canvasgreen: ['rough_linen', 1.2, 'canvas', { color: '#5e6146' }], rock: ['dark_rock', 5, 'rock'], gravel: ['gravel_floor_02', 2.5, 'dirt'], bark: ['japanese_zelkova_bark', 1.4, 'bark'],
};
const made = new Map();
// Street fronts: rows of windows with rooms behind them, some lit. cell: [width, height] of one window's share of the wall; pane: margins [side, below, above]
const FRONT = {
  front_a: { wall: '#5a5e63', cell: [3.0, 3.4], pane: [0.32, 0.8, 0.42], lit: 0.34 }, front_b: { wall: '#6a4437', cell: [2.7, 3.1], pane: [0.68, 0.85, 0.5], lit: 0.46 },
  front_c: { wall: '#1d242b', cell: [1.7, 3.6], pane: [0.05, 0.14, 0.1], lit: 0.3 }, front_d: { wall: '#8c8371', cell: [2.9, 3.2], pane: [0.62, 0.55, 0.42], lit: 0.44 },
};
const front = (o) => patch(new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.9, metalness: 0, envMapIntensity: 1.3 }), { key: 'front', uniforms: { uWall: { value: new THREE.Color(o.wall) }, uCell: { value: new THREE.Vector2(...o.cell) }, uPane: { value: new THREE.Vector4(...o.pane, o.lit) } },
  vHead: 'varying vec2 vFac;', vMain: 'vFac = uv;', fHead: /* glsl */`varying vec2 vFac; uniform vec3 uWall; uniform vec2 uCell; uniform vec4 uPane; vec3 gLit; float gPane; float fh( vec2 p ) { return fract( sin( dot( p, vec2( 127.1, 311.7 ) ) ) * 43758.5453 ); } float gPool; float fn( vec2 p ) { vec2 i = floor( p ), f = fract( p ); f = f * f * ( 3.0 - 2.0 * f ); return mix( mix( fh( i ), fh( i + vec2( 1, 0 ) ), f.x ), mix( fh( i + vec2( 0, 1 ) ), fh( i + 1.0 ), f.x ), f.y ); }`,
  fMap: /* glsl */`{ gLit = vec3( 0.0 ); gPane = 0.0; gPool = 0.0; vec3 N = normalize( transformNormalByInverseViewMatrix( normalize( vNormal ), viewMatrix ) ); { vec2 R = vWPos.xz; float px = max( fwidth( R.x ), fwidth( R.y ) ), far = smoothstep( 0.5, 0.12, px ), n = fn( R * 0.35 ) * 0.6 + fn( R * 1.3 + 7.0 ) * 0.4, strip = floor( R.x / 1.05 ), seam = smoothstep( 0.035 + px, 0.012, abs( fract( R.x / 1.05 ) - 0.5 ) * 1.05 ) + smoothstep( 0.03 + px, 0.01, abs( fract( R.y / 7.3 + fh( vec2( strip, 2.0 ) ) ) - 0.5 ) * 7.3 );
      diffuseColor.rgb = vec3( 0.105, 0.108, 0.112 ) * ( 0.72 + 0.5 * n + 0.16 * ( fh( vec2( strip, 5.0 ) ) - 0.5 ) + 0.22 * ( fh( floor( R * 38.0 ) ) - 0.5 ) * smoothstep( 0.03, 0.008, px ) ) * ( 1.0 - 0.45 * min( 1.0, seam ) * far ); gPool = N.y > 0.5 ? smoothstep( 0.60, 0.68, fn( R * 0.23 + 3.0 ) * 0.7 + fn( R * 0.9 ) * 0.3 ) : 0.0; diffuseColor.rgb *= 1.0 - 0.6 * gPool; }
    if ( abs( N.y ) < 0.5 ) { vec3 Tn = normalize( cross( vec3( 0.0, 1.0, 0.0 ), N ) ); vec2 S = uCell, q = vFac / S, id = floor( q ), f = fract( q ) * S, fw = max( fwidth( vFac ), vec2( 0.002 ) ); float pl = floor( dot( vWPos.xz, N.xz ) * 2.0 + 0.5 ), shop = step( id.y, 0.5 );
      float r0 = fh( id + pl * 0.37 ), r1 = fh( id.yx * 1.7 + pl * 0.73 + 5.0 ), r2 = fh( id + pl * 1.31 + 9.0 ); vec2 a = vec2( uPane.x, mix( uPane.y, 0.35, shop ) ), b = vec2( S.x - uPane.x, S.y - uPane.z );
      vec2 e = smoothstep( a - fw, a + fw, f ) * smoothstep( b + fw, b - fw, f ); float pane = e.x * e.y, bar = S.x > 2.0 ? smoothstep( 0.03 + fw.x, 0.03 - fw.x, abs( f.x - S.x * 0.5 ) ) : 0.0; pane *= 1.0 - bar * 0.9;
      float grime = fh( floor( vFac * vec2( 7.0, 0.7 ) ) + pl ) * 0.10 + fh( floor( vFac * 2.3 ) + pl ) * 0.06; vec3 wall = uWall * ( 0.86 + 0.24 * fh( vec2( pl, 3.0 ) ) - grime ); wall *= 1.0 - 0.45 * smoothstep( 0.14 + fw.y, 0.10, f.y ) - 0.25 * smoothstep( 0.10, 0.0, abs( f.y - a.y + 0.04 ) ) * e.x;
      vec3 V = normalize( vWPos - cameraPosition ), D = vec3( dot( V, Tn ), V.y, max( 0.02, - dot( V, N ) ) ); D.x += abs( D.x ) < 1e-4 ? 1e-4 : 0.0; D.y += abs( D.y ) < 1e-4 ? 1e-4 : 0.0; float dep = 4.6, tx = ( ( D.x > 0.0 ? S.x : 0.0 ) - f.x ) / D.x, ty = ( ( D.y > 0.0 ? S.y - 0.25 : 0.1 ) - f.y ) / D.y, tz = dep / D.z, t = min( tx, min( ty, tz ) ); vec3 H = vec3( f, 0.0 ) + D * t, L = vec3( S.x * 0.5, S.y - 0.5, dep * 0.45 );
      vec3 paint = mix( vec3( 0.62, 0.50, 0.38 ), mix( vec3( 0.42, 0.50, 0.52 ), vec3( 0.58, 0.30, 0.22 ), step( 0.5, r2 ) ), step( 0.45, r1 ) ), room = paint; if ( t == ty ) room = D.y > 0.0 ? vec3( 0.75 ) : vec3( 0.20, 0.14, 0.10 ); float k = 1.0 / ( 0.55 + dot( H - L, H - L ) * 0.32 );
      if ( t == tz ) { float s = step( H.y, 1.05 + 0.9 * r2 ) * step( 0.3 + r1 * 0.5, H.x ) * step( H.x, S.x - 0.3 ); room = mix( room, vec3( 0.11, 0.08, 0.06 ), s ); vec2 pc = abs( vec2( H.x - S.x * 0.5, H.y - 2.1 ) ); room = mix( room, vec3( 0.12, 0.2, 0.26 ), step( pc.x, 0.42 ) * step( pc.y, 0.28 ) * ( 1.0 - s ) * step( 0.5, r1 ) ); } if ( t == ty && D.y > 0.0 ) room += 7.0 * smoothstep( 0.42, 0.26, length( H.xz - L.xz ) );
      vec3 warm = mix( vec3( 1.0, 0.66, 0.34 ), vec3( 0.66, 0.84, 1.0 ), step( 0.74, r2 ) ); float on = step( r0, uPane.w + shop * 0.25 ), drape = step( r1, 0.3 ) * ( 1.0 - shop ); vec3 cloth = vec3( 0.42, 0.36, 0.28 ) * ( 0.75 + 0.25 * sin( f.x * 38.0 ) ); cloth *= step( a.y, f.y );
      gLit = pane * on * warm * mix( room * k * 1.5, cloth * 0.55, drape ) * ( 0.55 + 0.9 * fh( id + pl ) ) * 1.15; diffuseColor.rgb = mix( wall, vec3( 0.012, 0.016, 0.02 ), pane ); gPane = pane; } }`,
  fRough: 'roughnessFactor = mix( 0.88, 0.05, gPane ); metalnessFactor = 0.0;' + WEATHER.fRough + ' if ( abs( normalize( vNormal * mat3( viewMatrix ) ).y ) > 0.5 ) { roughnessFactor = mix( 0.78, 0.07, gPool ); }', fEmis: 'totalEmissiveRadiance += gLit;' });
/** A building surface by name, its texture laid in metres. */
export function surface(name) {
  if (made.has(name)) return made.get(name);
  let m, tile = 1, matter;
  if (FRONT[name]) { m = front(FRONT[name]); matter = 'concrete'; } else if (S[name]) {
    const [scan, t, mt, extra] = S[name]; tile = t; matter = mt; const arm = texture(`surfaces/${scan}_arm.webp`, false);
    m = std({ map: texture(`surfaces/${scan}_c.webp`, true), normalMap: texture(`surfaces/${scan}_n.webp`, false), roughnessMap: arm, metalnessMap: arm, aoMap: arm, metalness: mt === 'sheet' ? 1 : 0, roughness: 1, ...extra, ...(extra && extra.color ? { color: toned(scan, extra.color) } : {}) });
  } else {
    const plain = {
      steel: [{ color: '#4b4f50', metalness: 0.85, roughness: 0.45 }, 'steel'], darksteel: [{ color: '#22262a', metalness: 0.7, roughness: 0.5 }, 'steel'], paintgreen: [{ color: '#474d38', metalness: 0.2, roughness: 0.6 }, 'sheet'], painttan: [{ color: '#a58f68', metalness: 0.15, roughness: 0.65 }, 'sheet'],
      paintgrey: [{ color: '#7c8286', metalness: 0.2, roughness: 0.55 }, 'sheet'], paintwhite: [{ color: '#c9cbc8', metalness: 0.1, roughness: 0.6 }, 'sheet'], paintorange: [{ color: '#b2521c', metalness: 0.1, roughness: 0.55 }, 'sheet'], black: [{ color: '#121314', roughness: 0.55 }, 'plastic'], white: [{ color: '#d6d6d0', roughness: 0.7 }, 'plaster'],
      wire: [{ color: '#6c6f6e', metalness: 0.6, roughness: 0.5 }, 'leaves'], carpet: [{ color: '#4a2020', roughness: 0.95 }, 'wood'], cloth: [{ color: '#8f8a78', roughness: 0.95 }, 'canvas'], lamp: [{ color: '#fff', emissive: '#ffe2b0', emissiveIntensity: 9 }, 'glass'], redlamp: [{ color: '#300', emissive: '#ff2010', emissiveIntensity: 14 }, 'glass'], pinklamp: [{ color: '#300', emissive: '#ff2f86', emissiveIntensity: 9 }, 'glass'], cyanlamp: [{ color: '#033', emissive: '#1fc8ff', emissiveIntensity: 8 }, 'glass'], greenlamp: [{ color: '#030', emissive: '#4dff8a', emissiveIntensity: 6 }, 'glass'], bluelamp: [{ color: '#fff', emissive: '#bcd8ff', emissiveIntensity: 9 }, 'glass'],
    }[name]; if (!plain) throw new Error('no surface ' + name); m = name === 'carpet' || name === 'cloth' ? std(plain[0], { key: 'dry' }) : std(plain[0]); matter = plain[1];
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
