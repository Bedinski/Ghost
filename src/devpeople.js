// ?dev=people : figures on a plain floor. D.show(clip), D.shoot(...)
import * as THREE from 'three';
import { Engine } from './render/engine.js'; import { loadFigure, Person, Piece } from './people/figure.js'; import { Moves } from './people/rig.js'; import { U, std } from './render/shared.js'; import { V } from './core/util.js';
export async function people() {
  const q = new URLSearchParams(location.search), E = new Engine(document.getElementById('view')), D = window.D = { E, THREE, U, V, Moves, Piece }, ids = (q.get('who') || 'desert_militia,sniper_desert').split(',');
  await E.setLook({ sky: 'qwantani_late_afternoon_puresky', turn: +(q.get('turn') || -0.6), sunColor: '#ffd9a6', sunPower: 4.2, ambient: 0.9, fog: { color: '#b9a88c', density: 0.0002, base: 0 }, exposure: 0.95 });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), std({ color: '#8a7a62', roughness: 1 })); f.rotation.x = -Math.PI / 2; f.receiveShadow = true; E.scene.add(f); const P = D.P = []; D.pieces = []; const clips = (q.get('clips') || 'idle,walk_guard,aim_stand,run').split(','); let n = 0;
  for (const c of clips) { const F = await loadFigure(ids[n % ids.length]), p = new Person(F); p.body.pos.set((n % 6) * 1.4 - (Math.min(6, clips.length) - 1) * 0.7, 0, -Math.floor(n / 6) * 2.2); p.body.play(c, { fade: 0 }); P.push(p); E.scene.add(p.mesh); n++; }
  const cam = E.camera; D.look = (x, y, z, a, b, c, fov = 40) => { cam.position.set(x, y, z); cam.lookAt(a, b, c); cam.fov = fov; cam.updateProjectionMatrix(); }; D.look(0.6, 1.5, 6.2, 0, 0.9, 0); D.speed = 1; let last = performance.now(); D.ground = () => 0;
  D.step = (dt) => { for (const p of P) { p.body.update(dt); p.body.remember(dt); p.bleed(dt); p.caps(); } for (const k of D.pieces) k.update(dt, D.ground); };
  D.sever = (i, limb, a, kind = 2, v = [0, 1, -2]) => { const p = P[i], to = p.cut(limb, a, kind), k = new Piece(p, limb, a, to, kind, V(...v)); E.scene.add(k.mesh); D.pieces.push(k); return k; }; D.drop = (i, v = [0, 0, -1]) => P[i].body.drop(() => 0, null, v);
  const go = (t) => { requestAnimationFrame(go); const dt = Math.min(0.05, (t - last) / 1000); last = t; if (D.speed) D.step(dt * D.speed); cam.updateMatrixWorld(); E.shadowAt(0, 0, 0, 0, 8); E.shadowAt(1, 0, 0, 0, 30); E.shadowAt(2, 0, 0, 0, 60); E.render(dt); }; requestAnimationFrame(go); D.ready = true;
}
