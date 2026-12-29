// Pictures for the title screen, taken in the game: the shooter at a firing position, from in front and to one side.
import * as THREE from 'three';
/** shots: [[side, up, ahead], [side, up, ahead] looked at, angle of view] in metres from the shooter's head, seen the way the rifle points; one picture each */
export async function menu(G, T, tag, nest, shots, w = 960, h = 540, o = {}) {
  const E = G.E, P = T.P, c = E.camera, u = E.post.u, B = 5, out = []; T.nest(nest); P.wantScope = false; P.setStance(o.stance || 'prone'); if (o.turn) P.yaw += o.turn; T.run(o.wait || 2.5); E.setQuality('high', 1);
  const j = P.body.jp, H = new THREE.Vector3(j[B * 3], j[B * 3 + 1], j[B * 3 + 2]), y = P.yaw, F = new THREE.Vector3(Math.sin(y), 0, Math.cos(y)), S = new THREE.Vector3(-F.z, 0, F.x), at = ([s, up, f]) => H.clone().addScaledVector(S, s).addScaledVector(F, f).add(new THREE.Vector3(0, up, 0)), R = E.renderer, old = R.getSize(new THREE.Vector2()), pr = R.getPixelRatio();
  R.setPixelRatio(1); R.setSize(w, h, false); E.post.setSize(w, h);
  for (const [i, [a, b, fov]] of shots.entries()) { u.uScope.value.x = 0; u.uFade.value = 0; const e = at(a), g = T.g.land.height(e.x, e.z) + 0.12; if (e.y < g) e.y = g; c.position.copy(e); c.lookAt(at(b)); c.fov = fov; c.aspect = w / h; c.near = 0.05; c.updateProjectionMatrix(); c.updateMatrixWorld(); for (let k = 0; k < 6; k++) { T.g.frame(0, true); E.fresh = 3; E.render(0.001); } const q = await new Promise((ok) => R.domElement.toBlob(ok, 'image/png')); await fetch(`/__shot/${tag}_${i}`, { method: 'POST', body: q }); out.push(q.size); }
  R.setPixelRatio(pr); R.setSize(old.x, old.y, false); E.resize(); return JSON.stringify([out, H.toArray().map((v) => +v.toFixed(2)), +y.toFixed(2), G.err]);
}
