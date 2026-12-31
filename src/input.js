// Xbox controller (W3C Gamepad API, "standard" layout) with keyboard fallback. What each button does comes from the active profile in controls.js.
import { ACTIONS, PRESETS } from './controls.js';
const CODE = Object.fromEntries(Object.entries(ACTIONS).map(([k, l]) => [k, Object.fromEntries(l.map(a => [a[0], a[2]]))]));
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const BTN = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, VIEW: 8, MENU: 9, LS: 10, RS: 11, UP: 12, DOWN: 13, LEFT: 14, RIGHT: 15 };
// which physical stick axis carries which function, per transmitter mode
export const MODES = { 1: { pitch: 'ly', yaw: 'lx', thr: 'ry', roll: 'rx' }, 2: { thr: 'ly', yaw: 'lx', pitch: 'ry', roll: 'rx' }, 3: { pitch: 'ly', roll: 'lx', thr: 'ry', yaw: 'rx' }, 4: { thr: 'ly', roll: 'lx', pitch: 'ry', yaw: 'rx' } };

export class Input {
  constructor(cfg) {
    this.cfg = cfg; this.keys = new Set(); this.pressed = new Set(); this.was = []; this.kb = { roll: 0, pitch: 0, yaw: 0 }; this.thr = 0; this.armed = true; this.blocked = false; this.usedPad = false;
    this.map = PRESETS[0].map; this.set = 'free'; this.down = new Set();
    this.raw = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, b: [] }; this.sticks = { roll: 0, pitch: 0, yaw: 0, thr: 0, brake: 0 };
    addEventListener('keydown', e => { if (e.target?.tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return; if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', e => this.keys.delete(e.code)); addEventListener('blur', () => this.keys.clear());
  }
  find() {
    let l = []; try { l = [...navigator.getGamepads()].filter(p => p && p.connected); this.blocked = false; } catch { this.blocked = true; }
    return l.find(p => p.index === this.index) || l.find(p => p.mapping === 'standard') || l.find(p => p.axes.length >= 4) || null;
  }
  poll(dt) {
    const p = this.pad = this.find(), r = this.raw, dz = this.cfg.deadzone / 100;
    const ax = v => { v = v || 0; const a = Math.abs(v); return a < dz ? 0 : Math.sign(v) * Math.min(1, (a - dz) / (0.97 - dz)); };
    this.down = new Set();
    if (p) {
      this.index = p.index; [r.lx, r.ly, r.rx, r.ry] = [0, 1, 2, 3].map(i => ax(p.axes[i]));
      r.b = p.buttons.map(b => b.pressed || b.value > 0.5); r.lt = p.buttons[6]?.value || 0; r.rt = p.buttons[7]?.value || 0;
      r.b.forEach((v, i) => { if (v && !this.was[i]) this.down.add(i); }); this.was = r.b;
      if (this.down.size || Math.abs(r.lx) + Math.abs(r.ly) + Math.abs(r.rx) + Math.abs(r.ry) > 0.4) this.usedPad = true;
    } else { Object.assign(r, { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, b: [] }); this.was = []; }
    const K = c => this.keys.has(c) ? 1 : 0, ease = (k, t) => { this.kb[k] += clamp(t - this.kb[k], -dt * 4.5, dt * 4.5); return this.kb[k]; };
    const m = MODES[this.cfg.mode], e = this.cfg.expo / 100, cur = x => e * x ** 3 + (1 - e) * x, rate = this.low ? 0.55 : 1;
    const s = this.sticks, inv = this.cfg.invert ? -1 : 1;
    s.roll = clamp(cur(r[m.roll]) * rate + ease('roll', K('ArrowRight') - K('ArrowLeft')) * 0.7, -1, 1);
    s.pitch = clamp(cur(r[m.pitch]) * rate * inv + ease('pitch', K('ArrowDown') - K('ArrowUp')) * 0.6, -1, 1);
    s.yaw = clamp(cur(r[m.yaw]) * rate + ease('yaw', K('KeyD') - K('KeyA')) * 0.8, -1, 1);
    s.brake = this.set === 'free' ? Math.max(p?.buttons[this.map.free.brake]?.value || 0, K('KeyB')) : 0;
    const ty = -r[m.thr], kt = K('KeyW') - K('KeyS'), type = this.cfg.throttle;
    if (type === 'hold' || !p) this.thr = clamp(this.thr + ((p ? Math.sign(ty) * ty * ty * 1.5 : 0) + kt * 0.8) * dt, 0, 1);
    else { const want = type === 'trigger' ? r.rt : (ty + 1) / 2; if (!this.armed && want < 0.06) this.armed = true; this.thr = this.armed ? want : 0; }
    s.thr = this.thr;
  }
  // at the wheel: triggers and the left stick, or W S A D and the arrows
  // speed (m/s) slows the keys down a little, because a key is all or nothing and a full flick of the wheel at speed spins the car
  drive(dt, speed = 0) {
    const r = this.raw, K = (...c) => c.some(k => this.keys.has(k)) ? 1 : 0, e = this.cfg.expo / 100, k = K('KeyD', 'ArrowRight') - K('KeyA', 'ArrowLeft'), w = this.wheel ??= { steer: 0, thr: 0, brake: 0, hand: 0, key: 0 }, rate = dt * (k * w.key < 0 || !k ? 9 : 4.2 / (1 + Math.max(0, speed) * 0.06));
    w.key += clamp(k - w.key, -rate, rate); w.steer = clamp(e * r.lx ** 3 + (1 - e) * r.lx + w.key, -1, 1); w.thr = Math.max(r.rt, K('KeyW', 'ArrowUp')); w.brake = Math.max(r.lt, K('KeyS', 'ArrowDown')); w.hand = this.held('hand') ? 1 : 0; return w;
  }
  // sticks that rest above zero must be pulled down once before the motor will start, like a real transmitter
  cut() { this.thr = 0; this.armed = !(this.pad && this.cfg.throttle !== 'hold'); }
  // in flight: ask for an action, whichever button or key it is on
  hit(a) { const b = this.map[this.set][a], c = CODE[this.set][a]; return (b != null && this.down.has(b)) || (!!c && this.pressed.has(c)); }
  held(a) { const b = this.map[this.set][a], c = CODE[this.set][a]; return (b != null && !!this.raw.b[b]) || (!!c && this.keys.has(c)); }
  // in menus: fixed buttons, so a profile can never lock you out
  btn(name, code) { return this.down.has(BTN[name]) || (!!code && this.pressed.has(code)); }
  end() { this.pressed.clear(); }
  rumble(strong, weak, ms) { if (!this.cfg.rumble || !this.usedPad) return; try { this.pad?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: clamp(strong, 0, 1), weakMagnitude: clamp(weak, 0, 1) })?.catch?.(() => {}); } catch {} }
}
