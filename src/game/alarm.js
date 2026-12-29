// Who notices what, who tells whom, and how a camp comes to know. Everything here belongs to Game.
// A shot that nobody hears, at someone nobody is looking at, changes nothing. Something odd makes people look, then walk over. A body found makes them shout.
// The first report puts the camp on its guard; the next, or a loud shot, or the sight of the player, wakes all of it. Whoever makes that call can be stopped.
import { rnd, V, wrapPi } from '../core/util.js';
const v = V(), w = V();
/** Seconds: a call for help from behind cover, and how long a camp searches for somebody who gives no more sign. */
const CALL = 8, SEARCH = 80;
const easy = (s) => s.state === 'calm' || s.state === 'curious', able = (s) => s.alive && !s.hurt && !s.down;

export const Alarm = {
  // ---- the player shoots ---------------------------------------------------------------------------------------------------
  shotFired(gun, quiet, p) {
    this.stats.shots++; const reach = quiet ? gun.quiet : gun.noise; let near = 1e9; for (const s of this.people) if (s.alive) near = Math.min(near, s.pos.distanceTo(p)); if (!quiet && near < reach) this.loud = true;
    const S = this.suspect, moved = S ? Math.hypot(S.px - p.x, S.pz - p.z) : 1e9, place = (err) => { const a = rnd.next() * 6.28, r = Math.sqrt(rnd.next()) * err; this.suspect = { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y: p.y, err, t: this.time, px: p.x, pz: p.z }; };
    if (near < reach * 1.1) { if (!quiet || this.alarm) { const e0 = Math.min(260, near * (quiet ? 0.9 : 0.5)); place(S && moved < 25 ? Math.max(quiet ? 20 : 7, S.err * (quiet ? 0.9 : 0.68)) : S ? Math.max(40, Math.min(e0, S.err + moved * 0.5)) : e0); } }
    else if (gun.v0 > 340 && near < 1000 && this.alarm >= 1 && (this.cracks = (this.cracks || 0) + 1) > 3) place(S && moved < 25 ? Math.max(38, S.err * 0.93) : S ? Math.max(S.err, 110) : Math.min(230, near * 0.7)); // too far to hear the rifle, but a camp that is searching listens to every bullet that cracks past
    for (const s of this.people) if (s.alive) { const D = s.pos.distanceTo(p), k = quiet ? (D < reach * 0.4 ? 0.5 : D < reach ? 0.25 : 0) : D < reach * 0.55 ? 0.55 : D < reach ? 0.3 : D < reach * 1.35 ? 0.12 : 0; if (k) this.later(D / (this.m.air.sound || 340) + rnd.range(0.1, 0.3), () => s.hear('shot', k, k > 0.2 ? this.guess(s.pos) : null, null)); } // the bullet is there before its sound
  },

  // ---- what people see of it --------------------------------------------------------------------------------------------------
  /** Is he turned that way, with nothing in between? */
  facing(o, p, wide, up = 0.6) { const a = Math.atan2(p.x - o.pos.x, p.z - o.pos.z); return Math.abs(wrapPi(a - o.body.yaw - o.body.look.yaw)) < wide && this.world.sees(o.head(v), w.set(p.x, p.y + up, p.z)); },
  /** Somebody is hit: those looking at him see it happen. */
  struck(s) {
    if (this.time - (s.struckAt ?? -9) < 3) return; s.struckAt = this.time;
    for (const o of this.people) { if (o === s || !able(o)) continue; const D = o.pos.distanceTo(s.pos); if (D > 34) continue; if (!easy(o)) { if (!this.alarm && !this.again && D < 22 && this.facing(o, s.pos, 0.87, 1)) { this.again = true; this.later(rnd.range(1, 2), () => { this.again = false; if (able(o) && !this.alarm) this.raised(o, o.state, null); }); } continue; } if (D < 22 && this.facing(o, s.pos, 0.87, 1)) { o.wary = 1; o.rouse ??= { t: rnd.range(0.8, 1.8) + D * 0.03, by: s }; } else if (D > 22 && this.facing(o, s.pos, 0.22, 1)) o.hear('body', 0.3, null, s, false, s.pos); }
  },
  /** A wounded man is heard: near ones come to see. */
  cry(s, R) { if (s.cried) return; s.cried = true; for (const o of this.people) if (o !== s && able(o) && easy(o) && !o.rouse && o.pos.distanceTo(s.pos) < R) o.hear('shout', 0.3, null, s, false, s.pos); },
  /** People come across those who lie there. A glance from afar takes longer to sink in than a body at one's feet. */
  bodies(dt) {
    this.bodyT = (this.bodyT || 0) - dt; if (this.bodyT > 0) return; this.bodyT = 0.5;
    for (const b of this.people) { if (!b.down || b.known) continue; const F = b.finder; if (F && able(F) && (F.rouse || (F.ask && F.ask.body === b))) continue; b.odd = Math.max(0, (b.odd || 0) - 0.05);
      for (const o of this.people) { if (o === b || !able(o) || !easy(o) || o.rouse || (o.ask && o.ask.body)) continue; const D = o.pos.distanceTo(b.pos); if (D > 18 || !this.facing(o, b.pos, 1, 0.4)) continue; b.odd += 0.5 * (D < 6 ? 1.1 : 0.85 - D / 28) * (this.guard ? 1.4 : 1); if (b.odd > 0.8) { b.odd = 0; b.finder = o; this.fuss = this.time; o.found(b, D); break; } } }
  },

  // ---- how it spreads ---------------------------------------------------------------------------------------------------------
  /** Someone has understood. Those who see or hear him take cover too; it goes no further than that until the call is made. */
  raised(s, was, by) {
    this.bark(s, s.target ? 'fear' : 'alarm'); if (this.alarm >= 1) { this.fuss = this.time; return; } if (by === 'old' || (by && by.alive && !by.down)) { if (!this.alarm) this.ease(s); return; } // he was only told, or it is known already
    this.fuss = this.time; const first = !this.alarm; this.alarm = 0.4; if (first) { this.callIn = 1.2; this.called = 0; this.hud.alert(1); }
    for (const o of this.people) { if (o === s || !able(o) || !easy(o)) continue; const D = o.pos.distanceTo(s.pos); if (D < 7 || (D < 17 && this.world.sees(o.head(v), s.head(w)))) { o.wary = Math.max(o.wary, 0.6); o.threat ??= s.threat; o.rouse ??= { t: rnd.range(0.8, 2) + D * 0.04, by: s }; } else if (D < 38) o.hear('shout', 0.3, null, s, false, s.pos); } void was;
  },
  /** One of them calls it in. If he falls, another has to begin again. */
  call(dt) {
    if (!this.alarm || this.alarm >= 1) { this.caller = null; return; } const fit = (s) => able(s) && !easy(s), C = this.caller;
    if (C && !fit(C)) { this.caller = null; this.called = 0; this.callIn = 4; if (!able(C)) { this.hud.say('The call was cut off.', true); this.points(100, 'Call cut off'); } }
    if (!this.caller) {
      this.callIn -= dt; if (this.callIn > 0) return; let best = null, low = 9; for (const s of this.people) if (fit(s)) { const k = (s.state === 'panic' ? 2 : s.state === 'flee' ? 3 : s.driver ? 1 : 0) + (s === this.lastCaller ? 0.5 : 0) + rnd.next() * 0.4; if (k < low) { low = k; best = s; } }
      if (!best) { if (!this.people.some((s) => s.alive && s.rouse)) { this.alarm = 0; this.hud.level = 0; this.hud.say('Nobody is left to raise the alarm.'); } return; } this.caller = this.lastCaller = best; this.called = 0;
    }
    const s = this.caller; this.called += dt * (s.path ? 0.3 : 1) / (s.state === 'alert' ? CALL : CALL * 1.6); if (this.called >= 1) { if (this.guard || this.loud) this.wholeCamp(s); else this.onGuard(); }
  },
  /** One report: those near by search for a while, everyone keeps their eyes open, and work goes on. */
  onGuard() { this.guard = true; this.alarm = 0; this.called = 0; this.caller = null; this.hud.level = 0; this.hud.say('The camp is on its guard. One more report and everyone comes looking.', true); for (const s of this.people) if (able(s) && !easy(s)) this.ease(s); },
  /** He looks about from cover for a while, and if nothing more happens he goes back to work. */
  ease(s) { this.later(rnd.range(18, 34), () => { if (able(s) && !easy(s) && !this.alarm && !s.hits && !(s.target && s.fleeing === 'go')) s.settle(); }); },
  wholeCamp(s) { this.alarm = 1; this.guard = true; this.stats.alarms++; this.caller = null; this.fuss = this.time; this.hud.alert(2); this.sound.siren(this.m.siren || this.targets[0]?.pos || s.pos); for (const o of this.people) if (o.alive && easy(o)) { if (this.suspect) o.threat = { ...this.suspect }; o.rouse ??= { t: rnd.range(0.4, 4), by: null }; } },
  /** Nothing more happens and nobody is found: they go back to work. */
  standDown() {
    if (this.alarm < 1 || this.time - this.fuss < SEARCH) return; this.alarm = 0; this.suspect = this.hunted = null; this.cracks = 0; this.loud = false; this.hud.level = 0; this.hud.say('They have called off the search.');
    for (const s of this.people) if (able(s) && !easy(s) && !s.hits && !(s.target && s.fleeing === 'go')) this.later(rnd.range(0.5, 7), () => { if (able(s) && !easy(s) && !this.alarm) s.settle(); });
  },
  /** For the display: how many are looking about, and which of them the player can see. */
  tally(E) { let n = 0; for (const s of this.people) { if (!able(s) || s.state === 'calm') { s.shown = false; continue; } if (s.state === 'curious') n++; s.shown = this.alarm < 1 && this.world.sees(E, s.head(v)); } this.odd = n; },
};
