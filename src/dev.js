// A look at one place without the game: ?dev=desert  Keys: none; window.D holds everything.
import * as THREE from 'three';
import { Engine } from './render/engine.js';
import { Terrain } from './world/terrain.js';
import { World } from './world/world.js';
import { Kit } from './world/kit.js';
import { Scatter } from './world/scatter.js';
import { Rng, V } from './core/util.js';
import { U } from './render/shared.js';

export async function dev(id) {
  const E = new Engine(document.getElementById('view')), D = window.D = { E, THREE, U, log: [], V }; const m = (await import(`./missions/${id}.js`))[id], t0 = performance.now(), mark = (s) => D.log.push(`${s} ${Math.round(performance.now() - t0)}`);
  await E.setLook(m.look); mark('look'); const T = D.T = new Terrain(m.terrain); await T.build(U.uSunDir.value); mark('terrain'); E.scene.add(T.group);
  const W = D.W = new World(T), S = D.S = new Scatter(W), K = D.K = new Kit(W, S); K.engine = E; const c = D.c = { kit: K, terrain: T, world: W, scatter: S, engine: E, rng: new Rng(m.seed), v: V(), posts: {}, tanks: [], lights: [] };
  await m.build(c); mark('build'); E.scene.add(K.finish(), S.finish()); if (m.wet) U.uWet.value = m.wet; if (m.snow) U.uSnow.value = m.snow; mark('finish');
  const cam = E.camera, q = new URLSearchParams(location.search); D.look = (x, y, z, tx, ty, tz, fov = 55) => { cam.position.set(x, y, z); cam.lookAt(tx, ty, tz); cam.fov = fov; cam.updateProjectionMatrix(); D.near = V(x, y, z); D.at = V(tx, ty, tz); }; const n = m.nests[+(q.get('nest') || 0)]; D.nest = (i, fov = 55, tx = 0, tz = 0) => { const n = m.nests[i]; D.look(n.x, T.height(n.x, n.z) + 1.5, n.z, tx, T.height(tx, tz) + 1, tz, fov); }; D.nest(m.nests.indexOf(n));
  let last = performance.now(), acc = 0, k = 0; D.frame = (dt) => { cam.updateMatrixWorld(); E.shadowAt(0, D.near.x, D.near.y, D.near.z); E.shadowAt(1, D.at.x, D.at.y, D.at.z); E.shadowAt(2, 0, 20, 0); T.update(cam, D.near); S.update(cam, D.near, D.force); E.render(dt); };
  const go = (t) => { requestAnimationFrame(go); const dt = Math.min(0.05, (t - last) / 1000); acc += t - last; last = t; if (++k === 30) { D.fps = Math.round(30000 / acc); acc = 0; k = 0; } D.frame(dt); D.info = { ...E.renderer.info.render }; }; requestAnimationFrame(go); mark('ready'); D.ready = true;
}
