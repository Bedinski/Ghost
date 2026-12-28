// Kharat Pass: a militia base in a dry mountain valley.
import * as THREE from 'three';
import { fbm, ridged, smooth, lerp, clamp, noise2 } from '../core/util.js';
import { hesco, bags, row, tent, tower, container, house, shed, flag, clutter, net, PART } from '../world/build.js';

const BASE = 20; // height of the base
export const nests = [
  { id: 'ledge', name: 'Goat Ledge', x: -70, z: 335, h: 74, note: 'Close, high and well hidden. Sun over your shoulder.' },
  { id: 'saddle', name: 'Broken Saddle', x: 330, z: 215, h: 88, note: 'Looks straight down the motor pool and the east gate.' },
  { id: 'shelf', name: 'The Far Shelf', x: -470, z: 270, h: 122, note: 'Half a kilometre out. They will not know where to look.' },
];
export const road = [[-600, 40], [-420, 20], [-300, -14], [-200, 2], [-120, 8], [-80, 6], [-40, 6], [0, 8], [40, 4], [80, -8], [130, -16], [210, -40], [320, -30], [450, -70], [600, -60]];
const roadDist = (x, z) => { let m = 1e9; for (let i = 1; i < road.length; i++) { const [ax, az] = road[i - 1], [bx, bz] = road[i], dx = bx - ax, dz = bz - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - ax - dx * t, z - az - dz * t); if (d < m) m = d; } return m; };
const wadi = (x) => 95 + Math.sin(x * 0.011) * 34 + Math.sin(x * 0.027 + 1) * 13;
function height(x, z) {
  const r = Math.hypot(x * 0.82, z), up = smooth(105, 470, r + noise2(x * 0.006, z * 0.006) * 70), rd = roadDist(x, z);
  let h = BASE + fbm(x * 0.012, z * 0.012, 4) * 5 + fbm(x * 0.06, z * 0.06, 3) * 0.7; const m = ridged(x * 0.0031 + 3, z * 0.0031 - 7, 6, 0.5);
  const gul = ridged(x * 0.021 + 1.7, z * 0.021 + 4, 4, 0.55); h += up * (m * 165 + 12) + smooth(60, 260, r) * (fbm(x * 0.017 + 9, z * 0.017, 5) * 16 + (gul - 0.5) * 9 + fbm(x * 0.14, z * 0.14, 3) * 1.3); const pass = smooth(120, 20, rd); h = lerp(h, lerp(BASE + Math.max(0, r - 400) * 0.03, h, 0.10), pass);
  h -= smooth(20, 4, Math.abs(z - wadi(x))) * 3.2 * smooth(420, 200, Math.abs(x)) * (1 - smooth(16, 6, rd));
  for (const n of nests) { // what lies between a nest and the base stays under the line of sight
    const L = Math.hypot(n.x, n.z), ux = n.x / L, uz = n.z / L, a = x * ux + z * uz, b = Math.abs(-x * uz + z * ux), front = L - a, line = lerp(BASE, n.h, clamp(a / L)) - 7 - 12 * Math.sin(clamp(a / L) * Math.PI) + fbm(x * 0.03, z * 0.03, 3) * 4 + (ridged(x * 0.05, z * 0.05, 3) - 0.5) * 5, shelf = n.h + fbm(x * 0.12, z * 0.12, 2) * 0.4 + Math.max(0, -front) * 0.4 - Math.max(0, front - 1.6) * 0.95;
    if (a > 60 && front > 0) { const cap = Math.max(line, shelf); if (h > cap) h = lerp(h, cap, smooth(150, 60, b - 40)); } const d = Math.hypot(x - n.x, z - n.z); if (d < 34) h = lerp(h, Math.max(shelf, line), smooth(34, 12, d));
  }
  const flat = smooth(118, 84, Math.max(Math.abs(x) * 0.98, Math.abs(z) * 1.25)); h = lerp(h, BASE + fbm(x * 0.05, z * 0.05, 2) * 0.12, flat);
  const rr = smooth(5.5, 2.6, rd); h -= rr * 0.12 * (1 - 0.5 * smooth(0.35, 0, Math.abs(rd - 1.0))); return h;
}
export const desert = {
  id: 'desert', name: 'Dust Crown', place: 'Kharat Pass', nests, clothes: 'sniper_desert', seed: 11,
  look: { sky: 'qwantani_late_afternoon_puresky', turn: -2.0, sunColor: '#ffd9a6', sunPower: 4.6, ambient: 0.85, fog: { color: '#b9a88c', power: 0.75, sun: '#ffcf96', sunPower: 0.7, density: 0.00055, falloff: 0.011, base: 20, max: 0.94 }, exposure: 0.92, sat: 1.04, contrast: 1.08, lift: [0.004, 0.002, -0.002], gain: [1.02, 1.0, 0.97], heat: 1, bloom: 0.05 },
  air: { rho: 1.05, sound: 347, wind: [2.6, 0.6], gust: 1.1 }, sound: 'desert',
  terrain: {
    size: 1240, far: 7000, height, farHeight: (x, z) => { const r = Math.hypot(x, z); return height(x, z) + smooth(560, 2600, r) * (ridged(x * 0.0011, z * 0.0011, 5) * 520 - 40); },
    layers: ['sand_02', 'red_sand', 'gravel_floor_02', 'aerial_rocks_02', 'rock_face_03'], tiles: [3.2, 4, 2.6, 5, 11], tint: ['#c4a57c', '#b89368', '#ad946f', '#a98d6b', '#a98760'], matter: ['sand', 'sand', 'dirt', 'rock', 'rock'], cliff: 0.80, bump: 1.1,
    paint(x, z, h, ny) { const rd = roadDist(x, z), track = smooth(5, 2.5, rd + noise2(x * 0.3, z * 0.3) * 1.2), n = noise2(x * 0.03, z * 0.03) * 0.6 + noise2(x * 0.11, z * 0.11) * 0.4, stone = clamp(smooth(0.97, 0.88, ny) + smooth(0.15, 0.5, n) * 0.5), bed = smooth(12, 5, Math.abs(z - wadi(x))), yard = smooth(110, 80, Math.max(Math.abs(x), Math.abs(z) * 1.3)); let a = clamp(1 - stone), b = clamp(smooth(-0.1, -0.5, n) * 0.7), c = clamp(Math.max(track, bed * 0.8, yard * (0.45 + n))), d = stone; a *= 1 - b; a *= 1 - c; b *= 1 - c; d *= 1 - c; const s = a + b + c + d || 1; return [a / s, b / s, c / s, d / s]; },
  },
  async build(c) {
    const { kit: K, terrain: T, scatter: S, world: W } = c, g = (x, z) => T.height(x, z);
    // the wall
    await Promise.all([hesco(K, g, -84, -62, 84, -62, 2), hesco(K, g, 84, -62, 84, -14, 2), hesco(K, g, 84, 1, 84, 62, 2), hesco(K, g, 84, 62, -84, 62, 2), hesco(K, g, -84, 62, -84, 13, 2), hesco(K, g, -84, -2, -84, -62, 2)]);
    for (const [a, b, d, e] of [[-84, -62.0, 84, -62.0], [84, -62, 84, -14], [84, 1, 84, 62], [-84, 62, 84, 62], [-84, 62, -84, 13], [-84, -2, -84, -62]]) await row(K, g, PART.razor(), a, b, d, e, 2.35, { y: 2.85, solid: false });
    // gates
    for (const [x, z, s] of [[-84, 5.5, -1], [84, -6.5, 1]]) { await bags(K, g, x + s * 3, z - 6.5, x + s * 7, z - 6.5, 7); await bags(K, g, x + s * 7, z - 6.5, x + s * 7, z - 4, 7); await row(K, g, PART.jersey(), x + s * 10, z + 5, x + s * 22, z + 6, 2.6, { turn: Math.PI / 2, matter: 'concrete' }); await row(K, g, PART.jersey(), x + s * 14, z - 5.5, x + s * 26, z - 6, 2.6, { turn: Math.PI / 2, matter: 'concrete' }); K.at(x, g(x, z), z + 5.2, s > 0 ? Math.PI / 2 : -Math.PI / 2, () => { K.box('concrete', 0, 0, 0, 0.5, 1.1, 0.5); K.box('paintwhite', -3.6, 1.0, 0, 7.4, 0.12, 0.09, { nav: false }); for (let i = 0; i < 5; i++) K.box('redplaster', -0.8 - i * 1.4, 0.99, 0, 0.7, 0.14, 0.11, { solid: false }); K.box('steel', 0.7, 0.8, 0, 0.7, 0.5, 0.4, { solid: false }); }); }
    // towers
    c.posts.towers = [tower(K, -80, g(-80, -58), -58, Math.PI / 4, 6.4), tower(K, 80, g(80, -58), -58, -Math.PI / 4, 6.4), tower(K, 80, g(80, 58), 58, Math.PI * 1.25, 6.4), tower(K, -80, g(-80, 58), 58, Math.PI * 0.75, 6.4)];
    // headquarters: two floors of mud brick with a terrace, and its yard wall
    house(K, 12, g(12, -38), -38, 0, { w: 14, l: 10, h: 3.1, floors: 2, beams: true, stair: true, roofStair: true, parapet: 0.85, doors: [[0, 0.5, 0, 1.4], [3, 0.7, 0]], windows: [[0, 0.18], [0, 0.82], [1, 0.3], [1, 0.72], [0, 0.18, 1], [0, 0.5, 1, 2.2, 0.35, 1.9], [0, 0.82, 1], [1, 0.5, 1, 1.8], [2, 0.3, 1], [2, 0.7, 1], [3, 0.7, 1]] });
    K.wall('mudwall', -2, -26, 26, -26, g(12, -26) - 0.2, 1.7, 0.35, [{ at: 14, w: 3, y: 0, h: 1.7 }]); K.wall('mudwall', 26, -26, 26, -46, g(26, -36) - 0.2, 1.7, 0.35); K.wall('mudwall', -2, -46, -2, -26, g(-2, -36) - 0.2, 1.7, 0.35, [{ at: 12, w: 1.6, y: 0, h: 1.7 }]);
    flag(K, 0.5, g(0.5, -24), -24, 9, '#4d1c18'); c.posts.hq = { x: 12, z: -38, roof: g(12, -38) + 0.05 + 2 * 3.32 };
    // tents
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) tent(K, -66 + i * 9.5, g(-66 + i * 9.5, -46 + j * 17), -46 + j * 17, j ? Math.PI : 0, 5, 10, { mat: i === 3 ? 'canvasgreen' : 'canvas' });
    // motor pool
    shed(K, 56, g(56, 34), 34, 0, 9, 26, 3.6, 'rust', 'steel'); container(K, 44, g(44, 52), 52, 0.05, 'greenmetal', { open: true }); container(K, 52, g(52, 52.5), 52.5, 0, 'rust'); container(K, 44.4, g(44, 52) + 2.6, 52, 0.1, 'rust');
    // fuel
    for (const [x, z] of [[72, 22], [72, 28.5], [72, 35]]) { K.tube('paintwhite', x, g(x, z) + 1.6, z, 1.25, 5, { roll: Math.PI / 2, yaw: 0, matter: 'sheet', thick: 5, seg: 22 }); K.box('concrete', x - 1.2, g(x, z) - 0.2, z, 0.4, 0.9, 2.2); K.box('concrete', x - 3.8, g(x, z) - 0.2, z, 0.4, 0.9, 2.2); c.tanks.push({ x: x - 2.5, y: g(x, z) + 1.6, z, r: 1.25, l: 5 }); }
    await bags(K, g, 66.5, 18, 66.5, 39, 6); await bags(K, g, 66.5, 39, 77, 39, 6);
    // ammunition under nets
    container(K, -22, g(-22, 46), 46, 0.02, 'greenmetal', { open: true }); container(K, -31, g(-31, 46), 46, 0, 'greenmetal'); await K.put(net(16, 11, 0.5, ['#8a7748', '#a48f61', '#6d5f3c', '#b7a270']), [[-24, g(-24, 45) + 4.1, 45, 0]]); for (const [x, z] of [[-31.5, 40], [-24, 40], [-16.5, 40], [-31.5, 50], [-16.5, 50]]) K.tube('roughwood', x, g(x, z), z, 0.05, 3.95, { seg: 6 });
    await bags(K, g, -35, 38, -28, 38, 6); await bags(K, g, -20, 38, -13, 38, 6);
    // masts and dishes
    for (let k = 0; k < 7; k++) await K.put(PART.mast(), [[32, g(32, -52) + k * 3, -52]], { solid: k < 1, matter: 'steel' }); K.box('redlamp', 32, g(32, -52) + 21, -52, 0.18, 0.18, 0.18, { solid: false }); for (let k = 0; k < 4; k++) K.box('wire', 32 + Math.cos(k * 1.571 + 0.78) * 5, g(32, -52) + 9, -52 + Math.sin(k * 1.571 + 0.78) * 5, 0.02, 21, 0.02, { solid: false, roll: Math.cos(k * 1.571 + 0.78) * 0.5, pitch: -Math.sin(k * 1.571 + 0.78) * 0.5 });
    await K.put(PART.dish(), [[8, c.posts.hq.roof + 0.7, -42, 0.6, 1.1], [17, c.posts.hq.roof + 0.5, -42, -0.4, 0.8]]); container(K, 40, g(40, -46), -46, Math.PI / 2, 'painttan');
    // landing pad
    K.at(-54, g(-54, 38), 38, 0, () => { K.box('concrete', 0, -0.4, 0, 17, 0.46, 17, { nav: false }); K.box('paintwhite', -1.7, 0.055, 0, 0.6, 0.02, 5.4, { solid: false }); K.box('paintwhite', 1.7, 0.055, 0, 0.6, 0.02, 5.4, { solid: false }); K.box('paintwhite', 0, 0.055, 0, 3.4, 0.02, 0.6, { solid: false }); for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; K.box('paintwhite', Math.cos(a) * 6.6, 0.055, Math.sin(a) * 6.6, 1.25, 0.02, 0.35, { yaw: -a + Math.PI / 2, solid: false }); } });
    // the mess corner and odds and ends
    shed(K, -20, g(-20, -42), -42, Math.PI / 2, 5, 8, 2.6, 'canvas', 'roughwood'); K.box('planks', -20, g(-20, -42) + 0.72, -42, 5, 0.05, 0.9); K.box('planks', -20, g(-20, -42) + 0.42, -40.9, 5, 0.05, 0.3); K.box('planks', -20, g(-20, -42) + 0.42, -43.1, 5, 0.05, 0.3);
    const r = c.rng, odd = []; const drum = (x, z, n, col = '3f5a3a') => { for (let i = 0; i < n; i++) odd.push(['drum#' + col, x + r.range(-1.1, 1.1), z + r.range(-1.1, 1.1), r.next() * 6]); }; odd.push(['drum#3f5a3a', 62, 41], ['drum#3f5a3a', 62.7, 41.2], ['drum#7a2a1c', 62.3, 41.9], ['drum#7a2a1c', 70, 41], ['drum#3f5a3a', 70.7, 41.3]);
    for (const [x, z] of [[-27, 41.5], [-25, 41.8], [-18, 42], [-19, 43.4], [-37, 45], [38, 49], [39, 47.6], [6, -28], [20, -29], [36, -43], [-12, -40], [-78, 0], [78, 6]]) for (let i = 0; i < 3; i++) odd.push([r.pick(['wooden_military_crate', 'wooden_military_crate', 'wooden_crate_02', 'old_military_crate#0']), x + r.range(-0.7, 0.7), z + r.range(-0.7, 0.7), r.range(-0.4, 0.4)]);
    for (const [x, z] of [[49, 24], [50, 23.2], [49.4, 24], [61.5, 24]]) odd.push(['tyre', x, z, 0, 0.14], ['tyre', x + 0.1, z, 0, 0.42]); odd.push(['metal_tool_chest', 51.5, 30, 1.6], ['metal_jerrycan_green', 60, 23, 0.4], ['metal_jerrycan_green', 60.5, 23.2, 0.9], ['metal_jerrycan_green', 71, 17.5, 0.2], ['hand_truck', 40, 50, 1], ['plastic_monobloc_chair_01', -16.5, -39.5, 2.2], ['plastic_monobloc_chair_01', 6, -29.5, 0.3], ['utility_box_01', 36.6, -49, 0], ['pallet', -27, 43.5, 0.1], ['pallet', -19, 41.6, 0.2], ['pallet', 38, 50.5, 0.4]); await clutter(K, g, odd);
    await bags(K, g, -5, 14, 1, 14, 5); await bags(K, g, 30, -16, 36, -16, 5); await bags(K, g, 36, -16, 36, -20, 5); for (const [x, z] of [[-8, -12], [34, 14], [-44, 16], [60, 8]]) { K.tube('steel', x, g(x, z), z, 0.07, 6.5, { seg: 8 }); K.box('black', x, g(x, z) + 6.3, z, 1.2, 0.3, 0.2, { solid: false }); K.box('lamp', x, g(x, z) + 6.34, z + 0.11, 1.1, 0.2, 0.02, { solid: false }); }
    // village in ruins by the east road
    house(K, 150, g(150, 14), 14, 0.4, { w: 8, l: 6, h: 2.8, parapet: 0.3, beams: true, doors: [[0, 0.5]], windows: [[1, 0.5, 0, 0.9, 1, 1, false]] }); house(K, 166, g(166, 2), 2, -0.2, { w: 6, l: 7, h: 2.7, parapet: 0.5, doors: [[3, 0.5]], windows: [[0, 0.5, 0, 0.9, 1, 1, false]] }); house(K, -150, g(-150, 26), 26, 0.9, { w: 7, l: 6, h: 2.7, parapet: 0.4, beams: true, doors: [[0, 0.4]], windows: [[0, 0.8, 0, 0.8, 1, 0.9, false]] });

    // the land's own things
    const inBase = (x, z) => Math.abs(x) < 90 && Math.abs(z) < 68, R = (x, z) => roadDist(x, z);
    const big = await Promise.all([S.kindFrom('namaqualand_cliff_01', 0, { solid: 'mesh', min: 0.006, opt: { tint: '#ecd2b0', detail: 9 } }), S.kindFrom('namaqualand_cliff_02', 0, { solid: 'mesh', min: 0.006, opt: { tint: '#ecd2b0', detail: 9 } })]), mid = await Promise.all([S.kindFrom('namaqualand_boulder_02', 0, { solid: 'mesh', min: 0.006, opt: { tint: '#f4dcbc', detail: 4 } }), S.kindFrom('namaqualand_boulder_03', 0, { solid: 'mesh', min: 0.006, opt: { tint: '#f4dcbc', detail: 4 } }), S.kindFrom('namaqualand_boulder_05', 0, { min: 0.008, opt: { tint: '#f4dcbc', detail: 4 } }), S.kindFrom('boulder_01', 0, { min: 0.008, opt: { tint: '#ead0ac', detail: 3 } })]);
    const small = await Promise.all([0, 1, 2, 3].map((i) => S.kindFrom('namaqualand_rocks_01', i, { cast: false, min: 0.0028, opt: { tint: '#c9a884' } }))), bush = await Promise.all([S.kindFrom('searsia_lucida', 0, { opt: { tint: '#c9c08e' } }), S.kindFrom('searsia_lucida', 1, { opt: { tint: '#c9c08e' } }), S.kindFrom('shrub_02', 0, { opt: { tint: '#cbb98a' } }), S.kindFrom('shrub_02', 2, { opt: { tint: '#cbb98a' } })]), tuftk = await Promise.all([0, 1, 2].map((i) => S.kindFrom('wild_rooibos_bush', i, { opt: { tint: '#d8c48c' }, min: 0.01 }))), dead = await S.kindFrom('quiver_tree_02', 0, {}), grass = await Promise.all([3, 4].map((i) => S.kindFrom('grass_medium_02', i - 0, { opt: { tint: '#e8cf8a' }, min: 0.012, cast: false })));
    const slope = (x, z) => T.normal(x, z, c.v).y, nearNest = (x, z, d) => nests.some((n) => Math.hypot(x - n.x, z - n.z) < d);
    S.fill(big, 260, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 16 || nearNest(x, z, 26) || Math.hypot(x, z) < 150 || slope(x, z) > 0.93 ? null : { s: r.range(0.7, 2.0), sink: 1.2, tilt: 0.2 }), 3);
    S.fill(mid, 3200, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 6 || nearNest(x, z, 9) || (slope(x, z) > 0.95 && r.chance(0.8)) ? null : { s: r.range(0.5, 1.9), sink: 0.15, tilt: 0.25 }), 4);
    S.fill(small, 46000, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 3 || (slope(x, z) > 0.96 && r.chance(0.6)) ? null : { s: r.range(0.7, 4.5), sink: 0.04, tilt: 0.5 }), 5);
    const veg = (x, z) => fbm(x * 0.02 + 5, z * 0.02, 3) + smooth(26, 8, Math.abs(z - wadi(x))) * 0.7; S.fill(bush, 2600, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 5 || nearNest(x, z, 3.5) || slope(x, z) < 0.8 || veg(x, z) < r.range(0, 0.7) ? null : { s: r.range(0.6, 1.5), tilt: 0.1 }), 6);
    S.fill(tuftk, 9000, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 3 || slope(x, z) < 0.75 || veg(x, z) < r.range(-0.4, 0.6) ? null : { s: r.range(0.6, 1.6), tilt: 0.15 }), 7); S.fill(grass, 26000, [-520, -420, 520, 520], (x, z, r) => ((inBase(x, z) && r.chance(0.96)) || R(x, z) < 2.6 || slope(x, z) < 0.8 || veg(x, z) < r.range(-0.1, 0.5) ? null : { s: r.range(0.7, 1.6), tilt: 0.2 }), 8);
    S.fill(dead, 160, [-600, -600, 600, 600], (x, z, r) => (inBase(x, z) || R(x, z) < 8 || slope(x, z) < 0.85 || nearNest(x, z, 8) ? null : { s: r.range(1.2, 2.6) }), 9);
    for (const n of nests) { const L = Math.hypot(n.x, n.z), ux = -n.x / L, uz = -n.z / L; for (const [f, s, k, q] of [[2.6, -1.9, 1, 0.55], [2.4, 2.1, 0, 0.6], [3.4, 0.3, 2, 0.9], [0.4, -3.4, 0, 0.9], [-1.5, 3.8, 1, 0.8]]) { const x = n.x + ux * f - uz * s, z = n.z + uz * f + ux * s; S.add(mid[k], x, g(x, z) - 0.12, z, s * 2 + f, q); } for (const [f, s] of [[3.2, -0.9], [3.1, 1.2], [1.2, 3.0], [-0.5, -3]]) { const x = n.x + ux * f - uz * s, z = n.z + uz * f + ux * s; S.add(tuftk[0], x, g(x, z), z, s, 0.9); } }
  },
};
export { roadDist };
