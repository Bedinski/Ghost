// Bullets as they fly: G7 drag, gravity, wind, time of flight; what they lose in what they pass through.
import * as THREE from 'three';
import { MATTER } from '../world/surfaces.js';
import { DEG } from '../core/util.js';

const G7 = [[0, 0.1198], [0.5, 0.1194], [0.7, 0.1202], [0.8, 0.1242], [0.875, 0.1368], [0.925, 0.166], [0.95, 0.2054], [0.975, 0.2993], [1, 0.3803], [1.025, 0.4015], [1.05, 0.4043], [1.1, 0.4014], [1.2, 0.3884], [1.3, 0.3732], [1.4, 0.358], [1.5, 0.344], [1.6, 0.3315], [1.8, 0.3121], [2, 0.298], [2.2, 0.2864], [2.5, 0.2697], [3, 0.2424], [3.5, 0.2196], [4, 0.2006]];
const cd = (m) => { for (let i = 1; i < G7.length; i++) if (m < G7[i][0]) { const [a, x] = G7[i - 1], [b, y] = G7[i]; return x + (y - x) * (m - a) / (b - a); } return 0.2; };
export const GRAV = 9.80665;

/* zoom: smallest to largest; kick: how hard it throws you; bolt/cycle: seconds between shots; noise: metres at which it is heard and placed (suppressed uses quiet) */
export const GUNS = {
  vesper: { name: 'TR-21 Vesper', kind: 'Bolt action', cal: '.308 Win', d: 7.82, mass: 11.3, bc: 0.243, v0: 792, mag: 10, spare: 4, action: 'bolt', cycle: 1.25, reload: 3.0, zoom: [5, 20], kick: 1, noise: 620, quiet: 150, can: true, moa: 0.45, weight: 6.6, model: 'rifle_308', len: 1.16, note: 'Light, steady and forgiving. The one to learn wind with.' },
  longbow: { name: 'MK-9 Longbow', kind: 'Bolt action', cal: '.338 Lapua', d: 8.6, mass: 19.4, bc: 0.381, v0: 830, mag: 5, spare: 5, action: 'bolt', cycle: 1.45, reload: 3.4, zoom: [6, 27], kick: 1.55, noise: 760, quiet: 210, can: true, moa: 0.35, weight: 8.2, model: 'rifle_338', len: 1.3, note: 'Shoots flat past a kilometre and takes limbs with it.' },
  anvil: { name: 'A50 Anvil', kind: 'Semi-automatic', cal: '.50 BMG', d: 12.95, mass: 42.8, bc: 0.435, v0: 870, mag: 10, spare: 3, action: 'semi', cycle: 0.7, reload: 4.2, zoom: [5, 25], kick: 2.6, noise: 1200, quiet: 1200, can: false, moa: 1.0, weight: 14.0, model: 'rifle_50', len: 1.45, note: 'Stops engines, walls and anyone behind them. Everybody will hear it.' },
  marshal: { name: 'SR-76 Marshal', kind: 'Semi-automatic', cal: '7.62 x 51', d: 7.82, mass: 11.3, bc: 0.243, v0: 770, mag: 20, spare: 4, action: 'semi', cycle: 0.22, reload: 2.4, zoom: [3, 15], kick: 0.85, noise: 600, quiet: 160, can: true, moa: 0.9, weight: 5.4, model: 'rifle_dmr', len: 1.12, note: 'Fast follow-up shots when there are more of them than you hoped.' },
  whisper: { name: 'VK-9 Whisper', kind: 'Semi-automatic', cal: '9 x 39', d: 9.25, mass: 16.8, bc: 0.275, v0: 295, mag: 10, spare: 5, action: 'semi', cycle: 0.2, reload: 2.2, zoom: [3, 12], kick: 0.5, noise: 55, quiet: 55, can: 'fixed', moa: 1.1, weight: 3.4, model: 'rifle_quiet', len: 0.9, note: 'Subsonic and nearly silent, but it drops like a thrown stone.' },
};
export const AMMO = {
  match: { name: 'Match', short: 'MAT', hard: 1, soft: 1, exit: 1, note: 'The most accurate. Clean holes, honest flight.' },
  ap: { name: 'Armour piercing', short: 'AP', hard: 0.5, soft: 0.8, exit: 0.6, spread: 1.35, note: 'Tungsten core for plates, engine blocks and walls.' },
  hp: { name: 'Expanding', short: 'EXP', hard: 1.9, soft: 1.9, exit: 1.7, spread: 1.1, note: 'Opens up in flesh. Terrible wounds, poor against cover.' },
  api: { name: 'Incendiary', short: 'API', hard: 0.6, soft: 0.95, exit: 1, fire: true, spread: 1.4, note: 'Lights fuel and ammunition. Leaves a visible flash.' },
};

export class Air { constructor() { this.rho = 1.2; this.sound = 340; this.wind = new THREE.Vector3(); } }

export function drag(v, bc, air) { return Math.PI / 8 * air.rho * v * v * cd(v / air.sound) / (bc * 703.07); }

export class Bullet {
  constructor(gun, ammo, pos, dir, o = {}) { this.gun = gun; this.ammo = ammo; this.d = gun.d; this.mass = gun.mass / 1000; this.bc = gun.bc; this.pos = pos.clone(); this.vel = dir.clone().multiplyScalar(o.v0 || gun.v0); this.start = pos.clone(); this.prev = pos.clone(); this.time = 0; this.travel = 0; this.alive = true; this.mine = !!o.mine; this.owner = o.owner || null; this.through = []; this.tumble = 0; this.tracer = o.tracer; this.id = Bullet.n = (Bullet.n || 0) + 1; }
  get energy() { return 0.5 * this.mass * this.vel.lengthSq(); }
  /** Velocity change over dt; position is advanced by whoever checks what lies in the way. */
  accelerate(dt, air) {
    const r = Bullet.r, v = this.vel; r.copy(v).sub(air.wind); const s = r.length(), a = drag(s, this.bc / (1 + this.tumble * 6), air); v.addScaledVector(r, -a / s * dt); v.y -= GRAV * dt; this.time += dt;
  }
  slow(energyLost) { const e = Math.max(0, this.energy - energyLost), s = Math.sqrt(2 * e / this.mass), l = this.vel.length(); this.vel.multiplyScalar(l > 0 ? s / l : 0); return e; }
}
Bullet.r = new THREE.Vector3();

/** Joules lost per millimetre of a matter by this bullet. */
export function resist(matter, b) { const m = MATTER[matter] || MATTER.dirt, hard = m.stop > 20 && matter !== 'flesh'; return m.stop * (b.d / 7.82) ** 2 * (hard ? b.ammo.hard : b.ammo.soft) * (1 + b.tumble * 0.8); }

/** Where a level shot is after it has crossed each distance: [{ x, drop, drift (for 1 m/s of crosswind), t, v }] */
export function table(gun, air, max = 1200, step = 10) {
  const out = []; let x = 0, y = 0, z = 0, vx = gun.v0, vy = 0, vz = 0, t = 0, next = 0; const h = 0.002; while (x < max && t < 8) { if (x >= next) { out.push({ x, drop: -y, drift: z, t, v: Math.hypot(vx, vy, vz) }); next += step; } const rz = vz - 1, s = Math.hypot(vx, vy, rz), a = drag(s, gun.bc, air) / s; vx -= vx * a * h; vy -= (vy * a + GRAV) * h; vz -= rz * a * h; x += vx * h; y += vy * h; z += vz * h; t += h; } return out;
}
const at = (T, x) => { let i = 0; while (i < T.length - 2 && T[i + 1].x < x) i++; const a = T[i], b = T[i + 1], k = (x - a.x) / (b.x - a.x || 1), f = (p) => a[p] + (b[p] - a[p]) * k; return { drop: f('drop'), drift: f('drift'), t: f('t'), v: f('v') }; };
/** Mils to hold up at a distance when the scope is set for zero metres; scope sits h above the bore. slope: up or down angle. */
export function holdover(T, dist, zero, slope = 0, h = 0.055) { const flat = Math.max(1, dist * Math.cos(slope)), a = at(T, flat), z = at(T, zero), up = (z.drop + h) / zero; return { mil: ((a.drop + h) / dist - up) * 1000, drift: a.drift / dist * 1000, t: at(T, dist).t, v: at(T, dist).v }; }
export function zeroAngle(T, zero, h = 0.055) { return (at(T, zero).drop + h) / zero; }

/** What happens where a bullet meets something: skips off, gets through, or stays. */
export function meet(b, matter, n, thickMm, rng) {
  const M = MATTER[matter] || MATTER.dirt, v = b.vel.length(), d = Bullet.d.copy(b.vel).multiplyScalar(1 / v), c = Math.min(1, Math.abs(d.dot(n))), graze = Math.asin(c) / DEG, e = b.energy;
  if (graze < M.ric && rng.chance(0.85 - 0.5 * graze / Math.max(1, M.ric)) && !(b.ammo.hard < 0.7 && graze > M.ric * 0.6)) { // off along the surface, a little scattered
    const out = d.clone().addScaledVector(n, -2 * d.dot(n)); out.addScaledVector(n, -out.dot(n) * rng.range(0.2, 0.6)); out.x += rng.range(-0.05, 0.05); out.y += rng.range(-0.02, 0.05); out.z += rng.range(-0.05, 0.05); out.normalize(); const keep = rng.range(0.45, 0.8) * (1 - c); b.vel.copy(out).multiplyScalar(v * keep); b.tumble = 1; return { kind: 'skip', lost: e - b.energy, graze };
  }
  const path = M.thick ? thickMm / Math.max(0.15, c) : thickMm, need = path * resist(matter, b);
  if (need >= e) { const deep = path * e / need; b.vel.multiplyScalar(0); b.alive = false; return { kind: 'stop', lost: e, deep, graze }; }
  const part = need / e, bend = M.turn * part * 10 * 0.12; b.slow(need); const l = b.vel.length(); b.vel.multiplyScalar(1 / l); b.vel.x += rng.gauss() * bend; b.vel.y += rng.gauss() * bend; b.vel.z += rng.gauss() * bend; b.vel.normalize().multiplyScalar(l); b.tumble = Math.min(1, b.tumble + part * 0.8); return { kind: 'through', lost: need, graze, part };
}
Bullet.d = new THREE.Vector3();
