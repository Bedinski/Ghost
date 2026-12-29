// What earns extra points at the end of a mission: the same for all, plus one that only this place offers.
/** A long shot for this mission: a little beyond its middle firing position. */
export const farOf = (m) => { const c = m.center || [0, 0], L = m.nests.map((n) => Math.hypot(n.x - c[0], n.z - c[1])).sort((a, b) => a - b); return Math.round(L[L.length >> 1] * 1.04 / 10) * 10; };
/** [text, did they do it, points] */
export const marksOf = (m) => [
  ['Never seen', (g) => g.stats.spotted === 0, 750], ['The alarm never raised', (g) => g.stats.alarms === 0, 500], ['Nobody dead but the targets', (g) => g.stats.kills <= g.targets.length, 750],
  ['Four of five shots on the mark', (g) => g.stats.shots > 0 && g.stats.hits / g.stats.shots >= 0.8, 500], [`A hit beyond ${farOf(m)} m`, (g) => g.stats.far >= farOf(m), 500], ...(m.extra ? [m.extra] : []),
];
