// What the player has chosen, kept between visits.
const KEY = 'ghost.settings.v1';
export const DEFAULT_KEYS = {
  forward: ['KeyW', 'ArrowUp'], back: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], sprint: ['ShiftLeft'], breath: ['ShiftLeft', 'Space'], crouch: ['KeyC'], prone: ['KeyZ', 'ControlLeft'], fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], use: ['KeyF'], tag: ['KeyT', 'Mouse1'],
  gadget: ['KeyG'], nextGadget: ['KeyQ'], ammo: ['KeyX'], vision: ['KeyN'], zeroUp: ['PageUp', 'BracketRight'], zeroDown: ['PageDown', 'BracketLeft'], solve: ['KeyB'], map: ['KeyM', 'Tab'], can: ['KeyV'], pause: ['Escape', 'KeyP'],
};
export const KEY_NAMES = { forward: 'Move forward', back: 'Move back', left: 'Move left', right: 'Move right', sprint: 'Run', breath: 'Hold breath (scoped)', crouch: 'Crouch', prone: 'Lie down', fire: 'Fire', aim: 'Scope', reload: 'Reload', use: 'Use', tag: 'Mark and range', gadget: 'Use equipment', nextGadget: 'Next equipment', ammo: 'Change ammunition', vision: 'Thermal sight', zeroUp: 'Zero further', zeroDown: 'Zero nearer', solve: 'Set zero to range', map: 'Map', can: 'Suppressor on or off', pause: 'Pause' };
const touch = matchMedia('(pointer: coarse)').matches && !matchMedia('(pointer: fine)').matches;
const base = { sens: 1, scopeSens: 1, invert: false, aimToggle: !touch ? false : true, smooth: 0, quality: 'auto', res: 'auto', fov: 62, volume: 0.8, gore: 'full', slowmo: 'all', help: 'normal', bob: 1, uiScale: 1, touchSens: 1, touchFire: 'release', gyro: false, assist: true, haptics: true, leftHanded: false, keys: {} };
export const settings = { ...base }; try { Object.assign(settings, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch { /* private window */ }
export function save() { try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch { /* private window */ } for (const f of watchers) f(settings); }
const watchers = new Set(); export const onSettings = (f) => { watchers.add(f); f(settings); };
export const keysFor = (a) => settings.keys[a] || DEFAULT_KEYS[a];
export function keyLabel(c) { return ({ Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', ShiftLeft: 'Shift', ControlLeft: 'Ctrl', Space: 'Space', Escape: 'Esc', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', BracketRight: ']', BracketLeft: '[', PageUp: 'Page up', PageDown: 'Page down', Tab: 'Tab' })[c] || c.replace(/^Key|^Digit/, '').replace(/^Mouse/, 'Mouse '); }
export const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('ghost.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('ghost.' + k, JSON.stringify(v)); } catch { /* private window */ } } };
