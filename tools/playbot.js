// Test only: plays a mission the way a patient player would, one aimed shot every few seconds. Load it from the page: import("/tools/playbot.js").
export async function play(T, nest, { gap = 3, max = 200, wall = 34000 } = {}) {
  (await import('/src/core/settings.js')).settings.slowmo = 'off'; const g = T.g, V = T.P.pos.constructor, out = [], w0 = performance.now(); let shots = 0, next = 0, low = 100; T.nest(nest); T.run(1);
  const sees = (p) => g.world.sees(T.P.eye(new V()), p);
  while (!g.over && g.time < max && performance.now() - w0 < wall) {
    if (g.time >= next) {
      const L = g.targets.filter((t) => t.alive); let did = null;
      const s = L.filter((t) => !t.driver && sees(t.chest(new V()))).sort((a, b) => a.vel - b.vel)[0];
      if (s && (s.vel < 0.2 || g.raisedAt || shots)) { T.shoot(s, 'chest'); did = 'target ' + g.targets.indexOf(s) + ' v ' + s.vel.toFixed(1); }
      else { const c = g.cars.find((c) => !c.wreck && c.engine > 0 && c.crew.some((m) => m.target && m.alive) && sees(c.pos.clone().add(new V(0, 1.2, 0)))); if (c) { const b = c.boxes.find((o) => o.part === 'engine') || c.boxes[0], at = new V(...b.c).applyMatrix4(c.M), v = new V(Math.sin(c.yaw), 0, Math.cos(c.yaw)).multiplyScalar(c.speed), t0 = at.clone(); T.at(at); at.copy(t0).addScaledVector(v, T.miss[3]); T.fire(at); did = 'car ' + c.S.kind + ' v ' + c.speed.toFixed(1) + ' engine ' + Math.round(c.engine); } }
      if (did) { shots++; next = g.time + gap; const d0 = L.length; T.run(1.4); out.push(`${Math.round(g.time)}s ${did} left ${g.targets.filter((t) => t.alive).length}${d0 !== g.targets.filter((t) => t.alive).length ? ' KILL' : ''}`); }
    }
    T.run(0.25); low = Math.min(low, T.P.hp);
  }
  return out.slice(0, 26).join('\n') + `\nend ${Math.round(g.time)}s shots ${shots} lowest hp ${low.toFixed(0)} over ${JSON.stringify(g.over)} targets ${g.targets.map((t) => (t.alive ? t.state : 'dead')).join()}`;
}
