// The player as the player sees him: standing, crouched, walking, running, prone, aiming. me(G, T, 'name')
export async function me(G, T, tag) {
  await (await import('./look.js')).ready(); G.E.setQuality('high', 1); const P = T.P, E = G.E, cv = document.createElement('canvas'), c = cv.getContext('2d'), w = 960, h = 540; cv.width = w * 3; cv.height = h * 3; let n = 0; const y0 = P.yaw;
  const snap = () => { for (let i = 0; i < 3; i++) { E.fresh = 3; E.render(0.016); } c.drawImage(E.renderer.domElement, (n % 3) * w, Math.floor(n / 3) * h, w, h); n++; };
  const I = G.input || T.g.input, go = (x, y, run) => { I.move.x = x; I.move.y = y; }; void go;
  T.run(1.5); snap(); P.rest = 1; P.restT = 99; T.run(1.5); snap(); P.rest = 2; T.run(1.5); snap(); P.yaw = y0 + 1.2; T.run(1.2); snap(); P.yaw = y0 - 1.2; T.run(1.2); snap(); P.yaw = y0; P.setStance('crouch'); T.run(1.2); snap(); P.setStance('prone'); T.run(1.5); snap(); P.setStance('stand'); T.run(1.2);
  const K = (t, code) => window.dispatchEvent(new KeyboardEvent(t, { code, key: code, bubbles: true })); K('keydown', 'KeyW'); T.run(1.1); snap(); K('keydown', 'ShiftLeft'); T.run(1.1); snap(); K('keyup', 'ShiftLeft'); K('keyup', 'KeyW');
  const b = await new Promise((k) => cv.toBlob(k, 'image/jpeg', 0.9)); await fetch('/__shot/' + tag, { method: 'POST', body: b }); return JSON.stringify([n, G.err]);
}
