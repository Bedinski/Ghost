// Measures how far the point of aim wanders at rest, and with the real Shift key held down, in millimetres on a target 340 m away and in pixels on this screen.
export async function steady(G, T, nest = 0) {
  const g = T.g, P = T.P, I = G.input, V = P.pos.constructor, out = [], key = (t) => document.body.dispatchEvent(new KeyboardEvent(t, { code: 'ShiftLeft', key: 'Shift', bubbles: true }));
  const run = (sec) => { const X = [], Y = []; for (let i = 0; i < sec * 60; i++) { I.glass = true; I.poll(1 / 60); g.update(1 / 60); I.flush(); const d = P.dir(new V()); X.push(Math.atan2(d.x, d.z)); Y.push(Math.asin(d.y)); } const m = (a) => a.reduce((s, v) => s + v, 0) / a.length, x = m(X), y = m(Y); return Math.sqrt(m(X.map((v, i) => (v - x) ** 2 + (Y[i] - y) ** 2))) * 2; };
  for (const st of ['stand', 'crouch', 'prone']) { T.nest(nest); P.setStance(st); P.wantScope = true; P.breath = 1; P.gasp = false; P.heart = 66; run(5); const px = () => innerHeight / 2 / Math.tan(P.fov * Math.PI / 360), a = run(5), pa = a * px(); key('keydown'); run(0.7); const b = run(4), pb = b * px(), on = P.holding; key('keyup'); run(0.5); out.push(`${st}: free ${(a * 340000).toFixed(0)} mm (${pa.toFixed(1)} px), Shift ${(b * 340000).toFixed(0)} mm (${pb.toFixed(1)} px), ${(a / b).toFixed(1)} times steadier, held ${on}, breath left ${P.breath.toFixed(2)}`); }
  return out.join('\n');
}
