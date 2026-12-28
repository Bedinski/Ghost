// Mouse and keyboard, gamepad and touch, all turned into the same few answers: where to move, how far to turn, which actions are held or were just pressed.
import { settings, keysFor } from './settings.js';
import { clamp } from './util.js';

export const isTouch = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
/* In the scope the cross changes the magnification (with LB held: the zero), and R3 is the thermal sight. */
const PAD = { fire: 7, aim: 6, breath: 10, sprint: 10, reload: 2, crouch: 1, prone: 11, use: 0, gadget: 5, nextGadget: 15, ammo: 14, tag: 3, solve: 4, zeroUp: 12, zeroDown: 13, map: 8, pause: 9 };

export class Input {
  constructor(el) {
    this.el = el; this.held = new Set(); this.hit = new Set(); this.up = new Set(); this.codes = new Set(); this.move = { x: 0, y: 0 }; this.lx = 0; this.ly = 0; this.wheel = 0; this.mode = isTouch ? 'touch' : 'mouse'; this.locked = false; this.on = false; this.virtual = new Set(); this.stick = { x: 0, y: 0 }; this.pad = null; this.padWas = new Set(); this.listeners = new Set(); this.zoomTo = null;
    addEventListener('keydown', (e) => { if (this.capture) { e.preventDefault(); this.capture(e.code); return; } if (!this.on) return; if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'PageUp', 'PageDown'].includes(e.code) || e.ctrlKey) e.preventDefault(); if (!e.repeat) this.press(e.code); });
    addEventListener('keyup', (e) => this.release(e.code)); addEventListener('blur', () => this.clear());
    el.addEventListener('mousedown', (e) => { if (this.capture) { e.preventDefault(); this.capture('Mouse' + e.button); return; } if (!this.on || this.mode === 'touch') return; if (!this.locked) { this.lock(); return; } e.preventDefault(); this.press('Mouse' + e.button); });
    addEventListener('mouseup', (e) => this.release('Mouse' + e.button)); addEventListener('contextmenu', (e) => { if (this.on) e.preventDefault(); }); el.addEventListener('auxclick', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (!this.locked || !this.on) return; const x = e.movementX || 0, y = e.movementY || 0; if (Math.abs(x) > 700 || Math.abs(y) > 700) return; this.lx += x; this.ly += y; this.say('mouse'); }); // some browsers report one wild jump after locking
    addEventListener('wheel', (e) => { if (this.on) { if (e.cancelable) e.preventDefault(); this.wheel += clamp(-e.deltaY / (e.deltaMode ? 3 : 100), -3, 3); } }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; this.clear(); if (!this.locked && this.on && this.mode !== 'touch' && this.onUnlock) this.onUnlock(); });
    addEventListener('gamepadconnected', (e) => { this.pad = e.gamepad.index; }); addEventListener('gamepaddisconnected', () => { this.pad = null; });
  }
  say(mode) { if (this.mode !== mode) { this.mode = mode; for (const f of this.listeners) f(mode); } }
  async lock() { if (this.mode === 'touch' || this.locked) return; try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); if (p) await p; } catch { try { const p = this.el.requestPointerLock(); if (p) await p; } catch { /* the browser wants a click first */ } } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  start() { this.on = true; this.clear(); } stop() { this.on = false; this.clear(); }
  clear() { this.held.clear(); this.codes.clear(); this.virtual.clear(); this.stick.x = this.stick.y = 0; this.lx = this.ly = this.wheel = 0; }
  press(code) { this.codes.add(code); this.say('mouse'); for (const a of ACTIONS) if (keysFor(a).includes(code)) { this.held.add(a); this.hit.add(a); } }
  release(code) { this.codes.delete(code); for (const a of ACTIONS) if (keysFor(a).includes(code) && !keysFor(a).some((c) => this.codes.has(c))) { if (this.held.delete(a)) this.up.add(a); } }
  /** From the on-screen buttons. */
  touch(a, down) { this.say('touch'); if (down) { this.virtual.add(a); this.held.add(a); this.hit.add(a); } else { this.virtual.delete(a); if (this.held.delete(a)) this.up.add(a); } }
  tap(a) { this.hit.add(a); }
  down(a) { return this.held.has(a); } pressed(a) { return this.hit.has(a); } released(a) { return this.up.has(a); }
  poll(dt) {
    const k = (a) => (this.held.has(a) ? 1 : 0); let x = k('right') - k('left'), y = k('forward') - k('back'); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } this.move.x = x + this.stick.x; this.move.y = y + this.stick.y; this.lookX = this.lx * 0.0022 * settings.sens; this.lookY = this.ly * 0.0022 * settings.sens * (settings.invert ? -1 : 1); this.lx = this.ly = 0; this.zoom = this.wheel; this.wheel = 0;
    const g = this.pad !== null && navigator.getGamepads ? navigator.getGamepads()[this.pad] : null; if (g) {
      const dz = (v) => { const a = Math.abs(v); return a < 0.12 ? 0 : Math.sign(v) * ((a - 0.12) / 0.88) ** 1.7; }, a = g.axes, px = dz(a[0]), py = -dz(a[1]), rx = dz(a[2]), ry = dz(a[3]); if (px || py || rx || ry) this.say('pad'); this.move.x += px; this.move.y += py; this.lookX += rx * 2.7 * dt * settings.sens; this.lookY += ry * 2.0 * dt * settings.sens * (settings.invert ? -1 : 1);
      const on = (b) => !!(g.buttons[b] && g.buttons[b].value > 0.4), glass = this.glass, lb = on(PAD.solve); for (const [a0, b] of Object.entries(PAD)) { const act = a0 === 'prone' && (glass || this.padWas.has('vision')) ? 'vision' : a0; const d = on(b) && !((act === 'zeroUp' || act === 'zeroDown') && !lb) && !(act === 'vision' && this.padWas.has('prone')); if (d && !this.padWas.has(act)) { this.padWas.add(act); this.held.add(act); this.hit.add(act); this.say('pad'); } else if (!d && this.padWas.delete(act)) { if (this.held.delete(act)) this.up.add(act); } }
      if (glass && !lb) this.zoom += ((on(PAD.zeroUp) ? 1 : 0) - (on(PAD.zeroDown) ? 1 : 0)) * dt * 9;
    }
    const m = Math.hypot(this.move.x, this.move.y); if (m > 1) { this.move.x /= m; this.move.y /= m; }
  }
  /** Call at the end of a frame. */
  flush() { this.hit.clear(); this.up.clear(); }
  buzz(ms) { if (this.mode === 'touch' && settings.haptics && navigator.vibrate) navigator.vibrate(ms); const g = this.mode === 'pad' && this.pad !== null && navigator.getGamepads()[this.pad]; if (g && g.vibrationActuator && settings.haptics) g.vibrationActuator.playEffect('dual-rumble', { duration: Math.min(400, [].concat(ms)[0] * 4), strongMagnitude: 0.8, weakMagnitude: 0.5 }).catch(() => {}); }
}
const ACTIONS = ['forward', 'back', 'left', 'right', 'sprint', 'breath', 'crouch', 'prone', 'fire', 'aim', 'reload', 'use', 'tag', 'gadget', 'nextGadget', 'ammo', 'vision', 'zeroUp', 'zeroDown', 'solve', 'map', 'can', 'pause'];

/** On-screen controls. Left half: a stick that appears under the thumb. Right half: drag to look. Few, large buttons; the trigger steadies while held and fires on release. */
export class Touch {
  constructor(input, root) {
    this.input = input; const r = this.el = document.createElement('div'); r.className = 'touch'; root.append(r); this.stickId = null; this.lookId = null; this.scoped = false; this.fingers = new Map();
    r.innerHTML = `<div class="t-zone" data-z="look"></div><div class="t-zone t-left" data-z="move"></div><div class="t-stick"><i></i></div>
      <button class="t-btn t-fire" data-a="fire" aria-label="Fire">${ICON.fire}</button><button class="t-btn t-aim" data-t="aim" aria-label="Scope">${ICON.scope}</button>
      <button class="t-btn t-s t-stance" data-t="stance" aria-label="Stance">${ICON.crouch}</button><button class="t-btn t-s t-reload" data-t="reload" aria-label="Reload">${ICON.reload}</button><button class="t-btn t-s t-gadget" data-t="gadget" aria-label="Equipment">${ICON.gadget}</button><button class="t-btn t-s t-tag" data-t="tag" aria-label="Mark">${ICON.tag}</button><button class="t-btn t-s t-use" data-t="use" hidden>Use</button>
      <button class="t-btn t-s t-pause" data-t="pause" aria-label="Pause">${ICON.pause}</button><button class="t-btn t-s t-vision" data-t="vision" aria-label="Thermal sight" hidden>${ICON.heat}</button><div class="t-row"><button class="t-btn t-pill t-ammo" data-t="ammo"></button><button class="t-btn t-pill t-next" data-t="nextGadget"></button></div><div class="t-zoom" aria-label="Zoom"><i></i></div><button class="t-btn t-s t-zero" data-t="solve" aria-label="Set zero to range">${ICON.zero}</button>`;
    this.stick = r.querySelector('.t-stick'); this.knob = this.stick.firstElementChild; this.zoomBar = r.querySelector('.t-zoom'); this.zoomKnob = this.zoomBar.firstElementChild; this.useBtn = r.querySelector('.t-use'); this.ammoBtn = r.querySelector('.t-ammo'); this.nextBtn = r.querySelector('.t-next'); this.heatBtn = r.querySelector('.t-vision'); this.stanceBtn = r.querySelector('.t-stance');
    const opt = { passive: false }; r.addEventListener('touchstart', (e) => this.start(e), opt); r.addEventListener('touchmove', (e) => this.moved(e), opt); r.addEventListener('touchend', (e) => this.end(e), opt); r.addEventListener('touchcancel', (e) => this.end(e), opt);
    if (typeof DeviceOrientationEvent !== 'undefined') addEventListener('devicemotion', (e) => { if (!settings.gyro || !this.scoped || !input.on) return; const g = e.rotationRate; if (!g) return; const flip = (screen.orientation?.angle || 0) === 270 ? -1 : 1, k = e.interval > 1 ? e.interval / 1000 : e.interval || 0.016; input.lx += -(g.alpha || 0) * flip * k * 7; input.ly += -(g.beta || 0) * flip * k * -7; });
  }
  start(e) {
    e.preventDefault(); for (const t of e.changedTouches) { const b = t.target.closest('.t-btn, .t-zoom, .t-zone'); if (!b) continue; const f = { kind: 'look', x: t.clientX, y: t.clientY, x0: t.clientX, y0: t.clientY, at: performance.now(), el: b }; this.fingers.set(t.identifier, f); this.input.say('touch');
      if (b.classList.contains('t-zoom')) { f.kind = 'zoom'; this.setZoom(t.clientY); } else if (b.dataset.a === 'fire') { f.kind = 'fire'; b.classList.add('on'); if (settings.touchFire === 'release' && this.scoped) { this.input.touch('breath', true); f.steady = true; } else this.input.touch('fire', true); } // the thumb on the trigger may go on aiming
      else if (b.dataset.t) { f.kind = 'button'; b.classList.add('on'); const a = b.dataset.t; if (a === 'stance') this.input.tap('stance'); else if (a === 'aim') this.input.tap('aimToggle'); else if (a === 'use') this.input.touch('use', true); else { this.input.tap(a); } if (a !== 'aim') this.input.buzz(8); }
      else if (b.dataset.z === 'move') { if (this.scoped) f.kind = 'look'; else { f.kind = 'move'; const s = this.stick.style; s.left = t.clientX + 'px'; s.top = t.clientY + 'px'; this.stick.classList.add('on'); } } }
  }
  moved(e) {
    e.preventDefault(); for (const t of e.changedTouches) { const f = this.fingers.get(t.identifier); if (!f) continue; const dx = t.clientX - f.x, dy = t.clientY - f.y; f.x = t.clientX; f.y = t.clientY;
      if (f.kind === 'move') { const R = 56; let x = t.clientX - f.x0, y = t.clientY - f.y0; const l = Math.hypot(x, y), k = Math.min(1, l / R); if (l > R * 1.6) { f.x0 += x / l * (l - R * 1.6); f.y0 += y / l * (l - R * 1.6); } x = l ? x / l * k : 0; y = l ? y / l * k : 0; this.knob.style.transform = `translate(${x * R}px,${y * R}px)`; const d = k < 0.14 ? 0 : 1; this.input.stick.x = x * d; this.input.stick.y = -y * d; const run = k > 0.96 && y < -0.7 && l > R * 1.35; if (run !== f.run) { f.run = run; this.input.touch('sprint', run); this.stick.classList.toggle('run', run); } }
      else if (f.kind === 'look' || f.kind === 'fire') { const dt = Math.max(8, performance.now() - (f.last || 0)); f.last = performance.now(); const v = Math.hypot(dx, dy) / dt, a = (0.75 + Math.min(1.2, v * 0.55)) * settings.touchSens * 2.3; this.input.lx += dx * a; this.input.ly += dy * a; }
      else if (f.kind === 'zoom') this.setZoom(t.clientY); }
  }
  end(e) {
    e.preventDefault(); for (const t of e.changedTouches) { const f = this.fingers.get(t.identifier); if (!f) continue; this.fingers.delete(t.identifier); f.el.classList.remove('on');
      if (f.kind === 'move') { this.input.stick.x = this.input.stick.y = 0; this.stick.classList.remove('on', 'run'); this.knob.style.transform = ''; if (f.run) this.input.touch('sprint', false); }
      else if (f.kind === 'fire') { if (f.steady) { const off = Math.hypot(t.clientX - f.x0, t.clientY - f.y0); const away = document.elementFromPoint(t.clientX, t.clientY)?.closest('.t-aim'); if (!away) this.input.tap('fire'); void off; this.input.touch('breath', false); } else this.input.touch('fire', false); }
      else if (f.kind === 'button' && f.el.dataset.t === 'use') this.input.touch('use', false); }
  }
  setZoom(y) { const r = this.zoomBar.getBoundingClientRect(); this.input.zoomTo = clamp(1 - (y - r.top) / r.height); }
  /** s: { scoped, zoom 0..1, stance, use (text or null), gadget } */
  show(s) { if (s.scoped !== this.scoped) { this.scoped = s.scoped; this.el.classList.toggle('scoped', s.scoped); } if (s.scoped) this.zoomKnob.style.bottom = `calc(${s.zoom * 100}% - 14px)`; if (s.stance !== this.stance) { this.stance = s.stance; this.stanceBtn.innerHTML = ICON[s.stance === 'stand' ? 'crouch' : s.stance === 'crouch' ? 'prone' : 'stand']; } if (s.use !== this.useText) { this.useText = s.use; this.useBtn.hidden = !s.use; this.useBtn.textContent = s.use || ''; } if (s.ammo !== this.ammoText) this.ammoBtn.textContent = this.ammoText = s.ammo; if (s.gear !== this.gearText) { this.nextBtn.textContent = this.gearText = s.gear; this.nextBtn.hidden = !s.gear; } if (s.thermal !== this.heat) { this.heat = s.thermal; this.heatBtn.hidden = !s.thermal; } }
  visible(on) { this.el.style.display = on ? '' : 'none'; if (!on) { this.fingers.clear(); this.input.clear(); this.stick.classList.remove('on'); } }
}
const svg = (p) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${p}</svg>`;
export const ICON = {
  heat: svg('<path d="M12 3c1 3.500 5 5.500 5 10.500a5 5 0 0 1-10 0c0-2 1-3 2-4 .3 1.500 1 2 1.500 2C10.500 8.500 10.500 6 12 3z"/>'), fire: svg('<circle cx="12" cy="12" r="3.2" fill="currentColor"/><path d="M12 2.5v4M12 17.5v4M2.5 12h4M17.5 12h4"/>'), scope: svg('<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v6M12 14.5v6M3.5 12h6M14.5 12h6"/>'), stand: svg('<circle cx="12" cy="4.5" r="2"/><path d="M12 7v7M12 14l-3 7M12 14l3 7M8 10.5h8"/>'), crouch: svg('<circle cx="10" cy="6" r="2"/><path d="M10 8.5l1 5.5h5v6M11 14l-4 2v4M10.5 10.5l5 1"/>'), prone: svg('<circle cx="5" cy="13" r="2"/><path d="M7.5 14.5l6 1 8 .5M8 14.5l2 3.5h-4M2 19.5h20"/>'),
  reload: svg('<path d="M19.5 12a7.5 7.5 0 1 1-2.4-5.5M19.5 3.5v4h-4"/>'), gadget: svg('<path d="M9 8h6l1.2 3v7.5a1.5 1.5 0 0 1-1.5 1.5H9.3a1.5 1.5 0 0 1-1.5-1.5V11L9 8zM10 8V4.5h4V8M7.8 14h8.4"/>'), tag: svg('<path d="M12 21s-6.5-6.3-6.5-11a6.5 6.5 0 0 1 13 0c0 4.700-6.500 11-6.500 11z"/><circle cx="12" cy="10" r="2.2"/>'), pause: svg('<path d="M8.500 5v14M15.500 5v14"/>'), zero: svg('<path d="M4 20V4M4 20h16M7.500 16.500C11 7 15 6.500 20 10"/><circle cx="20" cy="10" r="1.200"/>'),
};
