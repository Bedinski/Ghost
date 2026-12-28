// The finished models that stand about in each place, and where. y: metres above the ground there.
import { shed } from '../world/build.js';
export const PROPLIST = {
  desert: ['searchlight', 'lmg', 'desk_console', 'generator', 'mortar', 'campfire', 'gas_bottles', 'radio'],
  jungle: ['searchlight', 'lmg', 'lab_table', 'generator', 'mortar', 'campfire', 'gas_bottles', 'radio'],
  urban: ['water_tower', 'ac_unit', 'gas_bottles'],
  snow: ['searchlight', 'lmg', 'desk_console', 'lab_table', 'generator', 'snowmobile', 'gas_bottles', 'radio'],
};
const SPOTS = {
  desert: [['generator', 44.8, -50.4, 0.4], ['generator', -72.5, -37.5, 1.6], ['generator', 29.6, -34, 1.57], ['mortar', -3.7, 10.7, 0.1], ['mortar', -0.4, 10.4, -0.15], ['campfire', -13.6, -37.2, 0.4], ['gas_bottles', -25.2, -44.6, 0.2], ['gas_bottles', 61.4, 29.5, 1.57], ['gas_bottles', 4.0, -31.0, 0], ['radio', -19.2, -42, 0.6, 0.77]],
  jungle: [['lab_table', 2.4, 22.6, 1.57], ['mortar', 3, -8.6, 3.1], ['mortar', 18.6, -9.2, 3.3], ['gas_bottles', -39.4, 30, 0.4], ['gas_bottles', -17.8, 18, 0.1], ['radio', -36, 27.2, 1.5, 0.79]],
  snow: [['generator', -4.8, -27.4, 0.1], ['generator', 47.6, -4, 1.7], ['snowmobile', 33.2, 21.4, 0.5], ['snowmobile', 35.8, 20.8, 0.7], ['snowmobile', -23.6, 18.4, -1.2], ['gas_bottles', 31.2, 23.2, 0.2], ['gas_bottles', -38, 22.2, 0], ['gas_bottles', 20.2, -25, 1.5]],
};
export function dress(id, K, g) {
  for (const [what, x, z, yaw, up = 0] of SPOTS[id] || []) K.prop(what, x, g(x, z) + up - (up ? 0 : 0.02), z, yaw, what === 'radio' ? { solid: false } : what === 'mortar' ? { solid: 'mesh', matter: 'steel' } : what === 'campfire' ? { solid: [[0, 0, 0, 0.9, 0.7, 0.9, 'iron', 6]] } : what === 'gas_bottles' ? { matter: 'steel', thick: 4 } : what === 'lab_table' ? { solid: [[0, 0.68, 0, 1.7, 0.08, 0.8, 'wood', 40], [0, 0, 0, 1.2, 0.6, 0.5, 'sheet', 1.5]] } : {});
  if (id === 'desert') { const x = 36.8, z = -49.2; shed(K, x - 0.5, g(x, z), z + 0.3, 0, 3.6, 3.4, 2.5, 'canvas', 'roughwood'); K.prop('desk_console', x, g(x, z), z, -1.0); }
  if (id === 'snow') { const y = g(35, -6.5) + 0.1; K.prop('desk_console', 40.7, y, -6.5, -Math.PI / 2); K.prop('lab_table', 30.4, y, -6.5, 0, { solid: [[0, 0.68, 0, 1.7, 0.08, 0.8, 'wood', 40]] }); K.prop('radio', 28.8, g(29, 31) + 0.87, 30.2, -1.5, { solid: false }); }
}
