// Who stands in for each part in the cast lists: several different people, so that no two next to each other look alike.
/** part: [figure, wears a helmet, wears a plate] …  Those with a helmet come first in line where the part asks for one. */
export const PARTS = {
  desert_militia: [['desert_a'], ['desert_b'], ['desert_c', 0, 1], ['desert_d']], desert_merc: [['desert_merc', 1, 1], ['desert_merc2', 0, 1], ['desert_merc', 1, 1]],
  jungle_guerrilla: [['jungle_a'], ['jungle_b'], ['jungle_c']], jungle_soldier: [['jungle_soldier', 0, 1], ['jungle_soldier2', 1, 1]],
  urban_guard: [['urban_a', 1, 1], ['urban_b', 0, 1], ['urban_c', 0, 1]], urban_suit: [['urban_suit'], ['urban_suit2']],
  arctic_soldier: [['arctic_a', 1], ['arctic_b'], ['arctic_c', 0, 1]], arctic_worker: [['arctic_worker'], ['arctic_worker2']],
};
/** Gives everybody in the list a figure of their own. */
export function dress(people) {
  const n = {};
  for (const p of people) {
    const P = PARTS[p.who]; if (!P || p.target) continue; const part = p.who; let i = n[part] = (n[part] ?? -1) + 1; i = (i * 7 + (i / P.length | 0) * 3) % P.length; // not simply in turn: rows of guards would show it
    if (p.helmet && !P[i][1]) { const k = P.findIndex((q) => q[1]); if (k >= 0 && i % 2 === 0) i = k; }
    const [who, helmet, plate] = P[i]; p.part = part; p.who = who; p.helmet = !!helmet; p.plate = !!plate || (p.plate && !!helmet);
  }
  return people;
}
