// Where should the sun stand so that the firing positions are lit and the camp is modelled from the side? One line per direction.
export function sun(g, el) {
  const H = (x, z) => g.land.height(x, z), lit = (x, z, y, d) => { for (let s = 3; s < 1500; s += 3 + s * 0.02) { if (y + d[1] * s > 900) return 1; if (H(x + d[0] * s, z + d[2] * s) > y + d[1] * s) return 0; } return 1; }, c = g.m.center || [0, 0], S = g.m.start, out = [], P = [S, ...g.nests], camp = []; for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.sqrt(i / 40) * 90; camp.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); }
  for (let a = 0; a < 360; a += 15) { const t = a * Math.PI / 180, d = [Math.cos(t) * Math.cos(el), Math.sin(el), Math.sin(t) * Math.cos(el)], n = P.map((p) => lit(p.x, p.z, (p.y ?? H(p.x, p.z)) + 0.8, d)), k = camp.reduce((q, [x, z]) => q + lit(x, z, H(x, z) + 1, d), 0) / camp.length, v = g.nests.map((p) => { const x = c[0] - p.x, z = c[1] - p.z, l = Math.hypot(x, z); return Math.round(Math.acos((x * Math.cos(t) + z * Math.sin(t)) / l) * 57.3); }); out.push([a, n.join(''), k.toFixed(2), v.join(' ')].join(' | ')); }
  return out.join('\n');
}
