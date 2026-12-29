// What a player really sees: third person at the start, lying in the nest, and the glass on a few people. Names <tag>_1 …
export async function critic(G, T, tag, nest = 0) {
  await (await import('./look.js')).ready(); (await import('/src/core/settings.js')).settings.slowmo = 'off'; G.E.setQuality('high', 1); const P = T.P, E = G.E, out = [];
  const snap = async (n) => { for (let i = 0; i < 4; i++) { E.fresh = 3; E.render(0.016); } const cv = E.renderer.domElement, b = await new Promise((k) => cv.toBlob(k, 'image/jpeg', 0.92)); await fetch('/__shot/' + tag + '_' + n, { method: 'POST', body: b }); out.push(n); };
  T.run(1.5); await snap('1'); T.nest(nest); P.wantScope = false; T.run(1.5); await snap('2'); P.setStance('stand'); T.run(1.5); await snap('3'); P.setStance('prone'); T.run(1);
  const e = P.eye(P.pos.clone()), L = T.g.people.filter((s) => s.alive && T.g.world.sees(e, s.body.at(3, P.pos.clone()))).sort((a, b) => e.distanceTo(a.body.at(3, P.pos.clone())) - e.distanceTo(b.body.at(3, P.pos.clone())));
  let k = 4; for (const s of [L[0], L[Math.floor(L.length / 3)], L[Math.floor(L.length * 0.7)]]) { if (!s) continue; P.wantScope = true; P.zoomK = k === 4 ? 0.35 : 1; T.run(0.6); T.at(s.body.at(3, P.pos.clone())); T.run(0.05); T.at(s.body.at(3, P.pos.clone())); await snap(String(k++)); }
  return JSON.stringify([out, L.length, G.err, innerWidth, innerHeight]);
}
