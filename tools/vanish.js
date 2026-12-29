// What does the game leave out or simplify away at a distance? The frozen world is drawn twice, once as in play and once with everything in full, and the largest differences are listed with their place on screen; a picture shows them side by side (left: in play, right: in full).
export async function vanish(G, T, nest, tag, zooms = [-1, 0, 0.5, 1]) {
  const E = G.E, P = T.P, g = G.game, S = g.scatter, out = []; E.setQuality('high', 1); const cv = E.renderer.domElement, W = cv.width, H = cv.height, sheet = document.createElement('canvas'); sheet.width = 1560; sheet.height = zooms.length * 260; const X = sheet.getContext('2d'); X.fillStyle = '#000'; X.fillRect(0, 0, 9999, 9999);
  const grab = (fine) => { S.fine = fine; g.frame(0, true); for (let i = 0; i < 4; i++) { E.fresh = 3; E.render(0); } const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(cv, 0, 0); return [c, x.getImageData(0, 0, W, H).data]; };
  let row = 0; for (const z of zooms) {
    T.nest(nest); P.setStance(z < 0 ? 'stand' : 'prone'); P.wantScope = z >= 0; P.zoomK = Math.max(0, z); T.run(2.5); const [ca, a] = grab(false), [cb, b] = grab(true); S.fine = false; const n = 24, w = Math.ceil(W / n), h = Math.ceil(H / n), M = new Float32Array(w * h); let all = 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const o = (y * W + x) * 4, d = Math.abs(a[o] - b[o]) + Math.abs(a[o + 1] - b[o + 1]) + Math.abs(a[o + 2] - b[o + 2]); if (d > 75) { all++; M[(y / n | 0) * w + (x / n | 0)] += d / 75; } }
    const top = [...M.keys()].sort((p, q) => M[q] - M[p]), pick = []; for (const k of top) { if (M[k] < 12 || pick.length > 2) break; const x = (k % w + 0.5) * n, y = ((k / w | 0) + 0.5) * n; if (pick.some((p) => Math.hypot(p[0] - x, p[1] - y) < 110)) continue; pick.push([x, y, M[k]]); }
    pick.forEach(([x, y], i) => { for (const [c, k] of [[ca, 0], [cb, 1]]) X.drawImage(c, x - 48, y - 48, 96, 96, i * 520 + k * 256, row * 260, 254, 254); }); out.push(`zoom ${z}: ${(all / (W * H) * 100).toFixed(2)} % differs, worst ${pick.map((p) => p.map((q) => q | 0).join(',')).join(' | ')}`); row++;
  }
  const f = await new Promise((k) => sheet.toBlob(k, 'image/png')); await fetch('/__shot/' + tag, { method: 'POST', body: f }); g.frame(0, true); return out.join('\n') + JSON.stringify(G.err);
}
