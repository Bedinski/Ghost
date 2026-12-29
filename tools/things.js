// All finished objects close up on a clean floor above the camp: await things(G, T, 'name', ids?)
import { loadThing, Thing } from '/src/world/things.js';
export async function things(G, T, name, ids = ['lab_table', 'gas_bottles', 'generator', 'radio', 'searchlight', 'mortar', 'desk_console', 'campfire', 'ac_unit', 'water_tower', 'jeep', 'truck', 'pickup', 'apc', 'suv', 'snowcat', 'snowmobile', 'riverboat', 'helicopter'], w = 640, h = 440, cols = 5) {
  const g = T.g, E = g.E, C = E.camera, R = E.renderer, V3 = g.people[0].pos.constructor, S = E.scene; const at = new V3(0, g.land.height(0, 0) + 60, 0);
  const cv = document.createElement('canvas'), x = cv.getContext('2d'); cv.width = w * cols; cv.height = h * Math.ceil(ids.length / cols); T.eye = null; let n = 0;
  for (const id of ids) { const L = await loadThing(id); const m = new Thing(L, L.lods[0].groups.length ? L.make() : undefined); m.position.copy(at); m.frustumCulled = false; S.add(m);
    const d = L.hi.map((q, i) => q - L.lo[i]), r = Math.hypot(...d) / 2, c = new V3(at.x + (L.hi[0] + L.lo[0]) / 2, at.y + (L.hi[1] + L.lo[1]) / 2, at.z + (L.hi[2] + L.lo[2]) / 2); R.setSize(w, h, false); E.post.setSize(w, h); C.aspect = w / h; C.fov = 34; C.near = 0.05; C.position.set(c.x + r * 2.1, c.y + r * 1.1, c.z + r * 2.4); C.lookAt(c); C.updateProjectionMatrix(); C.updateMatrixWorld(); E.post.u.uScope.value.x = 0; E.post.u.uFade.value = 0;
    for (let j = 0; j < 4; j++) { g.frame(0, true); E.shadowAt(0, c.x, c.y, c.z); E.fresh = 3; E.render(0.001); } x.drawImage(R.domElement, (n % cols) * w, Math.floor(n / cols) * h); x.fillStyle = '#fff'; x.font = '20px sans-serif'; x.fillText(id, (n % cols) * w + 10, Math.floor(n / cols) * h + 24); n++; S.remove(m); }
  await fetch('/__shot/' + name, { method: 'POST', body: await new Promise((o) => cv.toBlob(o, 'image/jpeg', 0.92)) }); E.resize(); return n;
}
