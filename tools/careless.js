// Test only: a careless player who misses again and again from one place, then leaves. Shows that the enemy finds and hits them, and that the way out ends the mission.
export async function careless(T, nest = 0, shots = 14, found = false) {
  let n = 0; while (!T.ready && n++ < 900) await new Promise((k) => setTimeout(k, 100)); const g = T.g, V = T.P.pos.constructor, L = []; let fired = 0, low = 100; const f = g.enemyShot.bind(g); g.enemyShot = (...a) => { fired++; return f(...a); };
  T.nest(nest); T.run(1);
  if (found) { const P = T.P.pos; for (const s of g.people) if (s.alive && !s.driver) s.alert(null); for (let i = 0; i < 40 && !g.over; i++) { g.suspect = { x: P.x, y: P.y, z: P.z, err: found, t: g.time, px: P.x, pz: P.z }; for (const s of g.people) if (s.alive) s.threat = g.suspect; T.run(1); low = Math.min(low, T.P.hp); if (i % 4 === 3) L.push([i + 1, fired, Math.round(T.P.hp)].join('/')); } return L.join(' ') + ' over ' + JSON.stringify(g.over); }
  for (let i = 0; i < shots && !g.over; i++) { const s = g.people.find((q) => q.alive && q.state !== 'calm' && !q.driver) || g.people.find((q) => q.alive), p = s.body.pos; T.fire(new V(p.x + 3, p.y, p.z + 2)); T.run(4); low = Math.min(low, T.P.hp); L.push([Math.round(g.time), g.suspect ? Math.round(g.suspect.err) : null, fired, Math.round(T.P.hp)].join('/')); }
  for (let i = 0; i < 40 && !g.over; i++) { T.run(1); low = Math.min(low, T.P.hp); } L.push(`waited: enemy shots ${fired}, lowest health ${Math.round(low)}, over ${JSON.stringify(g.over)}`);
  if (!g.over) { T.P.hp = 100; for (const t of g.targets) if (t.alive) t.die(null, 'test'); T.run(1); const e = g.exfil; if (e) { T.P.pos.set(e.x, e.y, e.z); T.run(4); } L.push(`way out ${!!e}, targets left ${g.targets.filter((t) => t.alive).length}, over ${JSON.stringify(g.over)}`); }
  return L.join('\n');
}
