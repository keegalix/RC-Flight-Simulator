// The aircraft carrier: where the deck is, the catapult, the arrestor wires and how good a landing was. No graphics here, so it can be tested headless.
// Ship axes: x to the right, z towards the stern, y up from the water, middle of the ship at 0. The ship holds its place in the bay while the tide runs past it, so nothing on deck has to be moved along.
import { Vector3, Quaternion } from 'three';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), D = Math.PI / 180, wrap = a => Math.atan2(Math.sin(a), Math.cos(a)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };

export const SHIP = { x: 760, z: -40, h: 84 * D, sea: -1.2, deck: 6.8, half: 50, angle: 9 * D, slope: 5 * D }; // h: heading of the bow. angle: how far the landing strip points to the left of it. slope: how steeply to come down
export const BAY = { x: SHIP.x, z: SHIP.z }, moor = ({ x, z } = BAY) => { const moved = x !== SHIP.x || z !== SHIP.z; SHIP.x = x; SHIP.z = z; return moved; }; // where the ship normally lies, and how a mission puts it somewhere else. It always points the same way
export const DECK = SHIP.sea + SHIP.deck; // height of the deck in the world
// edges of the deck, stern to bow: [z, x]
export const PORT = [[50, -7.5], [34, -9.2], [-2, -14.8], [-13, -14.8], [-22, -7.4], [-40, -6.6], [-50, -4.6]], STAR = [[50, 8], [46, 10], [28, 10], [24, 13.4], [-4, 13.4], [-8, 9.6], [-22, 9], [-38, 8], [-50, 5]];
export const edge = (l, z) => { let i = 0; while (i < l.length - 2 && z < l[i + 1][0]) i++; return l[i][1] + (l[i + 1][1] - l[i][1]) * clamp((l[i][0] - z) / (l[i][0] - l[i + 1][0]), 0, 1); };
export const onDeck = (x, z) => Math.abs(z) < SHIP.half && x > edge(PORT, z) && x < edge(STAR, z);
export const WIRES = [15, 20.5, 26, 31.5], STRIP = { x: 1, z: 50, w: 6.2, len: 68 }, CATS = [[3.8, -12], [-2.4, -12]], BOW = [0, -43]; // wires: metres along the landing strip, which starts at x, z
export const PARKED = [[7.7, 31, 1.9], [7.6, 35.6, 1.9], [7.4, 40.2, 1.9], [11.2, 0.2, -2.1], [7.6, -18.5, -2.4], [7.2, -22.6, -2.4]]; // x, z, which way they point
// solid things on deck: [x0, x1, z0, z1, top, what you hit]
export const SOLID = [[10.2, 13.2, 5, 20, 5.2, 'Hit the tower'], [10.4, 13, 6.5, 14.5, 9, 'Hit the tower'], [11.2, 12.4, 9, 12, 15.5, 'Hit the mast'], ...PARKED.map(([x, z]) => [x - 0.95, x + 0.95, z - 0.95, z + 0.95, 0.85, 'Hit a parked plane'])];
const AIM = 28, STOP = 21, CATCH = { beginner: 0.6, sport: 0.45, expert: 0.24 }, ch = Math.cos(SHIP.h), sh = Math.sin(SHIP.h), sa = Math.sin(SHIP.angle), ca = Math.cos(SHIP.angle); // the hook reaches lower with more help
export const COURSE = SHIP.h - SHIP.angle, toWorld = (x, z, out = new Vector3(), y = 0) => out.set(SHIP.x + ch * x - sh * z, DECK + y, SHIP.z + sh * x + ch * z), toShip = (p, out) => { const a = p.x - SHIP.x, b = p.z - SHIP.z; out.x = ch * a + sh * b; out.z = ch * b - sh * a; return out; };
const strip = (l, out) => { const a = l.x - STRIP.x, b = l.z - STRIP.z; out.u = -a * sa - b * ca; out.v = a * ca - b * sa; return out; }; // u: metres along the landing strip, v: right of its middle
const ahead = new Vector3(Math.sin(SHIP.h), 0, -Math.cos(SHIP.h)), down = new Vector3(Math.sin(COURSE), 0, -Math.cos(COURSE)), right = new Vector3(Math.cos(COURSE), 0, Math.sin(COURSE)), X = new Vector3(1, 0, 0), q1 = new Quaternion(), l1 = { x: 0, z: 0 }, l2 = { x: 0, z: 0 };

export class Carrier {
  // ground: height of the world without the ship
  constructor({ ground = () => SHIP.sea, emit = () => {} } = {}) {
    Object.assign(this, { ground, emit, p0: new Vector3(), q0: new Quaternion(), app: { on: false, dist: 0, high: 0, side: 0 }, at: { u: 0, v: 0 } }); this.clear();
  }
  // mode: null, 'hold' on the catapult, 'shot', 'wire' being stopped by a wire, 'stopped'
  clear() { this.mode = null; this.live = false; this.want = false; this.wire = 0; this.s = 0; this.v = 0; this.deckT = 99; this.fall = 0; this.touched = null; this.missed = false; this.still = 0; this.app.on = false; }

  // ---- what the flight model needs to know
  height(x, z, y) { if (Math.abs(x - SHIP.x) < 60 && Math.abs(z - SHIP.z) < 60) { l2.x = ch * (x - SHIP.x) + sh * (z - SHIP.z); l2.z = ch * (z - SHIP.z) - sh * (x - SHIP.x); if ((y === undefined || y > DECK - 0.34) && onDeck(l2.x, l2.z)) return DECK; } return this.ground(x, z); }
  over(p, y = 0.34) { if (Math.abs(p.x - SHIP.x) > 60 || Math.abs(p.z - SHIP.z) > 60) return false; toShip(p, l2); return p.y > DECK - y && onDeck(l2.x, l2.z); }
  obstacle(p, r) {
    if (Math.abs(p.x - SHIP.x) > 60 || Math.abs(p.z - SHIP.z) > 60 || p.y > DECK + 17) return null; const { x, z } = toShip(p, l2), y = p.y - DECK;
    if (y < -0.34) return !onDeck(x, z) ? null : this.deckT < 1.5 ? 'Rolled off the deck' : z > 46 ? 'Too low: hit the back of the ship' : 'Hit the side of the ship';
    for (const s of SOLID) if (y < s[4] && x > s[0] - r * 0.5 && x < s[1] + r * 0.5 && z > s[2] - r * 0.5 && z < s[3] + r * 0.5) return s[5]; return null;
  }
  why(p, reason) { // says what the ground really was
    if (!/ground|wheels/.test(reason)) return reason; if (this.over(p, 1)) return /wheels/.test(reason) ? 'Too hard on the deck' : 'Crashed on the deck'; return p.x > 250 && this.ground(p.x, p.z) <= SHIP.sea ? 'Down in the sea' : reason;
  }

  // ---- getting going
  toCat(sim) { // on the catapult, or in the hands of someone at the bow for a sailplane
    this.clear(); const hand = sim.spec.handLaunch, p = toWorld(...(hand ? BOW : CATS[0])); sim.reset(p.x, p.z, -SHIP.h); sim.approach = false; if (hand) return; // reset turns the other way round from a compass
    Object.assign(sim.cmd, { thr: 0, roll: 0, pitch: 0, yaw: 0, brake: 1, panic: false }); for (let k = 0; k < 400; k++) { sim.step(1 / 480); sim.vel.x = sim.vel.z = 0; sim.w.y = 0; }
    sim.vel.set(0, 0, 0); sim.w.set(0, 0, 0); this.p0.copy(sim.pos).setX(p.x).setZ(p.z); this.q0.copy(sim.q); this.tilt = sim.trimAlpha + 5 * D - sim.pitch; this.mode = 'hold'; this.end = Math.max(sim.spec.cruise, sim.vStall * 1.55); this.acc = clamp(this.end ** 2 / 40, 8, 20);
  }
  toFinal(sim, back = 360) { this.clear(); const u = AIM - back, x = STRIP.x - sa * u, z = STRIP.z - ca * u, p = toWorld(x, z); sim.reset(p.x, p.z, -COURSE, DECK + 0.25 + back * Math.tan(SHIP.slope) - this.ground(p.x, p.z)); this.live = true; } // in the air, lined up to land
  launch(sim) { if (this.mode !== 'hold') return false; if (sim.cmd.thr < 0.9) return false; this.want = true; return true; }
  get busy() { return this.mode === 'hold' || this.mode === 'shot' || this.mode === 'wire'; }
  aboard(sim) { return !sim.crashed && !sim.held && !this.busy && sim.onGround && sim.vel.length() < 1.5 && this.over(sim.pos); }

  // ---- call after every step of the flight model
  step(sim, dt) {
    const a = this.app, S = this.at; sim.approach = false; a.on = false; if (sim.crashed || sim.held) { this.mode = null; return; }
    if (this.mode === 'hold') { if (this.want && sim.rpm > 0.8) { this.mode = 'shot'; this.s = this.v = 0; this.emit('shot', {}); } this.pin(sim, this.p0, this.q0); this.deckT = 0; return; }
    if (this.mode === 'shot') return this.shoot(sim, dt);
    const was = S.u, l = toShip(sim.pos, l1); strip(l, S); const up = sim.pos.y - DECK, on = up < 1.5 && this.over(sim.pos); this.deckT = on && sim.onGround ? 0 : this.deckT + dt;
    if (sim.airTime > 1.5 && !this.live) { this.live = true; this.missed = false; }
    if (this.mode === 'wire') return this.pull(sim, dt);
    if (this.mode === 'stopped') { if ((sim.cmd.thr < 0.08 && sim.rpm < 0.15) || !on) this.mode = null; else { sim.vel.x = sim.vel.z = 0; sim.w.y = 0; } return; }
    if (!this.live) return;
    const e = wrap(sim.heading - COURSE), dist = AIM - S.u, V = sim.vel.length(); if (sim.onGround) { if (on && !this.touched) this.touched = { sink: this.fall, v: S.v }; } else { this.fall = Math.max(0, -sim.vel.y); if (up > 2.5 || !on) this.touched = null; }
    a.dist = dist; a.side = S.v; a.high = Math.atan2(up - 0.25, Math.max(dist, 1)) / D - SHIP.slope / D; a.on = dist > 6 && dist < 430 && Math.abs(S.v) < dist * 0.6 + 14 && Math.abs(e) < 0.9 && up > -7 && up < 80;
    sim.approach = dist > -12 && dist < 190 && up < 28 && Math.abs(S.v) < 45 && Math.abs(e) < 0.6 && V < sim.vStall * 2.7; // the wheels come down by themselves for this
    const mid = Math.abs(S.v) < STRIP.w + 0.8, low = up - this.reach(sim) < CATCH[sim.cmd.assist], along = sim.vel.dot(down);
    // past the last wire without one, rolling or still a little above the deck
    if (!this.missed && mid && up > -0.5 && up < 4 && sim.gear > 0.85 && was < WIRES[3] + 4 && S.u >= WIRES[3] + 4 && along > 7) { this.missed = true; this.emit('bolter', {}); }
    if (!on) { if (dist > 40) this.missed = false; return; }
    if (mid && low && sim.gear > 0.85 && along > 5 && Math.abs(e) < 0.7) for (let i = 0; i < 4; i++) if (was < WIRES[i] && S.u >= WIRES[i]) {
      this.mode = 'wire'; this.wire = i + 1; this.s = 0; this.v = along; this.grade = { wire: i + 1, side: S.v, sink: this.touched ? this.touched.sink : this.fall }; this.emit('wire', { wire: i + 1, speed: along }); return; }
    this.still = sim.onGround && V < 0.5 ? this.still + dt : 0; if (this.still > 0.5) { this.grade = { wire: 0, side: S.v, sink: this.touched?.sink || 0 }; this.done(sim); }
  }
  reach(sim) { let r = 9; for (const g of sim.spec.gear) r = Math.min(r, g.p[1]); return -r; } // how far the wheels hang below the middle of the aircraft
  pin(sim, p, q) { sim.pos.copy(p); sim.q.copy(q); sim.vel.set(0, 0, 0); sim.w.set(0, 0, 0); sim.airTime = 0; sim.maxAgl = 0; }
  shoot(sim, dt) { // the shuttle sets speed and place, the pilot takes over when it lets go
    this.v += this.acc * dt; this.s += this.v * dt; const k = sm(0.55, 1, this.v / this.end); this.pin(sim, this.p0, this.q0); sim.pos.addScaledVector(ahead, this.s); sim.pos.y += 0.02 * k; sim.q.multiply(q1.setFromAxisAngle(X, this.tilt * k)); sim.vel.copy(ahead).multiplyScalar(this.v); this.deckT = 0; sim.measure();
    if (this.v >= this.end) { sim.vel.y = 0.9; this.mode = null; this.want = false; this.emit('away', {}); }
  }
  pull(sim, dt) { // constant braking over a set length, whatever the engine does
    const go = Math.max(0, sim.vel.dot(down)); this.s += go * dt; const left = 1 - this.s / STOP, v = Math.min(go, this.v * Math.sqrt(Math.max(0, left))), k = Math.exp(-5 * dt), side = sim.vel.dot(right) * k; const y = Math.min(sim.vel.y, sim.onGround ? 0.2 : -0.6); sim.vel.copy(down).multiplyScalar(v).addScaledVector(right, side).setY(y); sim.w.multiplyScalar(k);
    if (v < 0.4) { sim.vel.x = sim.vel.z = 0; if (sim.onGround) this.done(sim); }
  }
  done(sim) {
    const g = this.grade, off = Math.abs(g.side), lost = g.wire ? [16, 6, 0, 8][g.wire - 1] : 30; g.score = Math.round(clamp(100 - lost - Math.max(0, g.sink - 1.8) * 9 - Math.max(0, off - 0.5) * 7, 0, 100)); g.word = g.score >= 90 ? 'Perfect landing' : g.score >= 75 ? 'Good landing' : g.score >= 55 ? 'Safe landing' : 'Rough landing';
    this.mode = 'stopped'; this.live = false; this.touched = null; this.still = 0; this.emit('trap', g);
  }
}
