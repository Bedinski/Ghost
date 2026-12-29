// Milliseconds for one picture with the graphics card made to finish it, standing and scoped.
export async function speed(G, T, nest) {
  const E = G.E, gl = E.renderer.getContext(), px = new Uint8Array(4), out = []; E.setQuality('high', 1); const g = G.game;
  for (const z of [-1, 0, 0.6]) { T.nest(nest); T.P.setStance(z < 0 ? 'stand' : 'prone'); T.P.wantScope = z >= 0; T.P.zoomK = Math.max(0, z); T.run(1.5); const ts = []; for (let i = 0; i < 45; i++) { const t = performance.now(); g.frame(0.016, true); E.render(0.016); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); ts.push(performance.now() - t); } ts.sort((a, b) => a - b); out.push(`${z < 0 ? 'standing' : 'zoom ' + z}: ${ts[22].toFixed(1)} ms, ${(E.renderer.info.render.triangles / 1e6).toFixed(2)}M`); }
  return `${E.renderer.domElement.width} px wide  ` + out.join('  ');
}
