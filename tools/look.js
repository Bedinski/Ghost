// Pictures from a firing position, standing and through the scope, at full sharpness. Names: <tag>_a, <tag>_b
export async function look(G, T, nest, tag, turn = 0) {
  G.E.setQuality('high', 1); const P = T.P, out = []; const snap = async (n) => { for (let i = 0; i < 4; i++) { G.E.fresh = 3; G.E.render(0.016); } const cv = G.E.renderer.domElement, b = await new Promise((k) => cv.toBlob(k, 'image/png')); await fetch('/__shot/' + n, { method: 'POST', body: b }); out.push(n, cv.width); };
  T.nest(nest); P.wantScope = false; P.setStance('stand'); P.yaw += turn; T.run(1.6); await snap(tag + '_a'); P.setStance('prone'); P.wantScope = true; P.zoomK = 0.4; T.run(2.5); await snap(tag + '_b'); return JSON.stringify([out, G.err]);
}
export const ready = async () => { let n = 0; while (n++ < 300 && !(window.G && G.game && G.state !== 'load' && window.T) && !/did not load/.test(document.body.innerText.slice(0, 400))) await new Promise((k) => setTimeout(k, 100)); };
