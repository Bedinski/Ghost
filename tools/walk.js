// Walks from where the mission starts to the chosen firing position the way a player would: straight at the marker, stepping aside when stuck.
export async function walk(G, nest, { max = 75, trace = false } = {}) {
  let n = 0; while (n++ < 400 && !(G.game && G.state !== 'load')) await new Promise((k) => setTimeout(k, 100));
  const g = G.game, P = g.player, I = G.input, q = g.nests[nest], d = () => Math.hypot(P.pos.x - q.x, P.pos.z - q.z), d0 = d(), path = []; let best = d0, t = 0, stuck = 0, side = 0, k = 0;
  while (t < max && d() > 2.5) {
    I.poll(1 / 30); P.yaw = Math.atan2(q.x - P.pos.x, q.z - P.pos.z) + side; I.move.x = 0; I.move.y = 1; g.update(1 / 30); I.flush(); t += 1 / 30;
    if (d() < best - 0.15) { best = d(); stuck = 0; side = 0; } else if (++stuck > 45) side = (Math.floor(stuck / 45) % 2 ? 1 : -1) * Math.min(1.9, 0.5 * Math.ceil(stuck / 90));
    if (trace && k++ % 60 === 0) path.push([t.toFixed(0), P.pos.x.toFixed(0), P.pos.y.toFixed(1), P.pos.z.toFixed(0), 'ny ' + g.land.normal(P.pos.x, P.pos.z, P.pos.clone()).y.toFixed(2), d().toFixed(0)].join(' '));
  }
  return JSON.stringify([d() <= 2.5 ? 'REACHED' : 'FAILED', q.name, `start ${d0.toFixed(0)} m, closest ${best.toFixed(1)} m, ${t.toFixed(0)} s`, 'nest ' + [q.x, q.y, q.z].map((v) => (+v).toFixed(0)), P.hp, G.err, g.m.start.way ? `direct ${g.m.start.direct}, seen ${g.m.start.seen}, tight ${g.m.start.tight.toFixed(1)}, way ${g.m.start.walk.toFixed(0)} m` : 'no proven way', ...path]);
}
