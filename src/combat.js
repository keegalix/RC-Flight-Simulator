// Combat rules: opponents, ground targets, paintballs, paint missiles, paint bombs, lock-on and flares. No graphics here, so it can be tested headless.
// The player is flown by the full flight model. Opponents use a lighter one: a point that turns, climbs and slows within set limits.
import { Vector3, Quaternion, Matrix4 } from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z);
const UP = V(0, 1, 0), a1 = V(), a2 = V(), a3 = V(), a4 = V(), mx = new Matrix4();

// turn: rad/s. pace: share of the player's cruise speed. gang: how many go for the player at once, the rest patrol.
// lock: seconds to lock on. rest: seconds between missiles. dodge: chance of flaring a missile. mturn: missile agility. dmg: paint per hit
export const LEVELS = {
  rookie: { turn: 0.5, pace: 0.8, gang: 1, spread: 0.06, burst: 0.4, lock: 4.6, rest: 20, dodge: 0.2, spook: 0, mturn: 0.8, dmg: 0.5 },
  pilot: { turn: 0.68, pace: 0.88, gang: 2, spread: 0.042, burst: 0.5, lock: 3.6, rest: 15, dodge: 0.4, spook: 0.08, mturn: 0.95, dmg: 0.6 },
  veteran: { turn: 0.86, pace: 0.95, gang: 2, spread: 0.03, burst: 0.65, lock: 2.8, rest: 11, dodge: 0.6, spook: 0.18, mturn: 1.15, dmg: 0.75 },
  ace: { turn: 1.15, pace: 1.03, gang: 3, spread: 0.02, burst: 0.85, lock: 2.1, rest: 8, dodge: 0.8, spook: 0.32, mturn: 1.4, dmg: 0.9 },
};
// rate: balls a second. dmg: paint per ball, out of 100. lock: seconds. stealth: how many times longer it takes to lock on to this aircraft
export const ARMS = { rate: 14, dmg: 7, hopper: 160, missiles: 4, flares: 4, bombs: 4, lock: 1.6, range: 300, stealth: 1 };
export const armsOf = spec => ({ ...ARMS, ...spec.arms });
const AIM = { beginner: 0.12, sport: 0.075, expert: 0.035 }; // how far off the lead point the gun still corrects for you, in radians
const BALL = 95, DROP = 3, BALL_LIFE = 2.1, MISSILE_DMG = 60, CONE = 0.4, JAM = 2.6, ARENA = 430, FLOOR = 24, CEIL = 170, G = 9.81, BOMB_DMG = 130;
export const BLAST = 8; // metres

export class Dogfight {
  constructor({ height = () => 0, random = Math.random, emit = () => {} } = {}) { Object.assign(this, { height, random, emit }); this.clear(); }
  clear() { this.foes = []; this.ground = []; this.friends = []; this.bombs = []; this.loadout = ['gun', 'missile']; this.balls = []; this.missiles = []; this.flares = []; this.player = null; this.target = null; this.weapon = 'gun'; this.t = 0; this.over = null; this.id = 0; this.hub = V(); this.hold = false; }

  craft(spec, pos, vel, q, foe) {
    const arms = armsOf(spec);
    return { id: this.id++, spec, arms, foe, pos, vel, q, r: 0.55 + spec.wing.span * 0.42, hp: 100, out: false, gone: false, missiles: arms.missiles, flares: arms.flares, bombs: arms.bombs, ammo: arms.hopper, dry: false, cool: 0, idle: 0, moreM: 0, moreF: 0, moreB: 0, jam: 0, lock: { on: null, t: 0, done: false } };
  }

  // something that sits or drives on the ground. armor divides the paint it takes
  addGround(spec, x, z, { foe = true, r = 2.2, armor = 1, n = 0, tall = 1.1 } = {}) {
    const c = { ...this.craft(spec, V(x, this.height(x, z) + tall, z), V(), new Quaternion(), foe), ground: true, r, armor, n, tall }; (foe ? this.ground : this.friends).push(c); if (foe && !this.target) this.target = c; return c;
  }

  // specs: one aircraft per opponent
  start(sim, specs, level, assist, loadout = ['gun', 'missile']) {
    this.clear(); this.loadout = loadout; this.weapon = loadout[0]; this.level = LEVELS[level]; this.aim = AIM[assist];
    this.player = this.craft(sim.spec, sim.pos, sim.vel, sim.q, false); this.sim = sim;
    const n = specs.length, turn = this.random() * 0.5 - 0.25;
    specs.forEach((spec, i) => {
      // everyone starts in the air at their own point on a wide circle round the field, at their own height
      const a = (i + 0.5) / n * Math.PI * 2 + turn, r = 215 + (i % 3) * 45; let x = Math.cos(a) * r, z = Math.sin(a) * r;
      const dx = x - sim.pos.x, dz = z - sim.pos.z, gap = Math.hypot(dx, dz) || 1; if (gap < 170) { x += dx / gap * (170 - gap); z += dz / gap * (170 - gap); } // but never right on top of the player
      const pos = V(x, this.height(x, z) + 52 + (i * 17) % 60, z), dir = V(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(i % 2 ? 1 : -1);
      this.addFoe(spec, pos, dir, i + 1);
    });
    this.target = this.nearestAhead();
  }
  // asleep: not in the air yet. dark: flying, but nobody has seen it, so it cannot be targeted. A mission sets and clears these
  addFoe(spec, pos, dir, n, { asleep = false, dark = false } = {}) {
      const base = this.player.spec.cruise * 1.12 * this.level.pace, f = this.craft(spec, pos, dir.clone().multiplyScalar(base), new Quaternion(), true);
      Object.assign(f, { n, dir, base, asleep, dark, turnNow: 0, bank: 0, mode: 'patrol', modeT: 0, way: V(), wayT: 0, burst: 0, gunT: 1 + this.random() * 2, missT: 5 + this.level.rest * (0.3 + this.random() * 0.7), seen: new Set(), off: V(), breakDir: V() });
      // what the aircraft model needs in order to move its surfaces and wheels
      f.air = V(); f.surf = { ail: 0, elev: 0, rud: 0, flap: 0 }; f.rpm = 0.7; f.onGround = false; this.pose(f, 1); this.foes.push(f); return f;
  }

  get living() { return this.foes.filter(f => !f.out && !f.asleep); }
  get targets() { return [...this.living.filter(f => !f.dark), ...this.ground.filter(g => !g.out)]; }
  get incoming() { return this.missiles.filter(m => m.target === this.player); }
  get lockedBy() { let k = 0; for (const f of this.foes) if (!f.out && f.lock.on === this.player) k = Math.max(k, f.lock.t); return k; }
  nose(c, out) { return out.set(0, 0, -1).applyQuaternion(c.q); }
  nearestAhead() { // closest to the nose, with distance as the tie-break
    let best = null, b = 1e9; const n = this.nose(this.player, a1);
    for (const f of this.targets) { const d = a2.copy(f.pos).sub(this.player.pos), k = d.angleTo(n) * 160 + d.length(); if (k < b) { b = k; best = f; } } return best;
  }
  cycle(step = 1) {
    const l = this.targets; if (!l.length) return this.target = null;
    const i = l.indexOf(this.target); this.target = l[((i < 0 ? 0 : i + step) + l.length) % l.length]; this.unlock(this.player); this.emit('target', { craft: this.target }); return this.target;
  }
  swap() { this.weapon = this.loadout[(this.loadout.indexOf(this.weapon) + 1) % this.loadout.length]; this.unlock(this.player); this.emit('swap', {}); return this.weapon; }
  unlock(c) { c.lock.on = null; c.lock.t = 0; c.lock.done = false; }

  // ---- weapons
  lead(from, vel, to, speed, out) { // where to point so a ball fired now meets the target
    const rx = to.pos.x - from.x, ry = to.pos.y - from.y, rz = to.pos.z - from.z, vx = to.vel.x - vel.x, vy = to.vel.y - vel.y, vz = to.vel.z - vel.z;
    let t = Math.hypot(rx, ry, rz) / speed; for (let i = 0; i < 4; i++) t = Math.hypot(rx + vx * t, ry + vy * t + DROP / 2 * t * t, rz + vz * t) / speed;
    this.leadT = t; return out.set(rx + vx * t, ry + vy * t + DROP / 2 * t * t, rz + vz * t).normalize();
  }
  shoot(c, dir, spread) {
    const d = a4.copy(dir); d.x += (this.random() - 0.5) * 2 * spread; d.y += (this.random() - 0.5) * 2 * spread; d.z += (this.random() - 0.5) * 2 * spread; d.normalize();
    this.balls.push({ pos: c.pos.clone().addScaledVector(d, 0.9), vel: d.clone().multiplyScalar(BALL).add(c.vel), life: BALL_LIFE, by: c }); this.emit('shot', { by: c });
  }
  fireGun(dt) { // held trigger
    const p = this.player; p.idle = 0; if (p.out || p.dry || p.cool > 0) return;
    const nose = this.nose(p, a1); let dir = nose, bestA = this.aim;
    for (const f of this.targets) { const l = this.lead(p.pos, p.vel, f, BALL, a2), a = l.angleTo(nose); if (this.leadT < BALL_LIFE && a < bestA) { bestA = a; dir = a3.copy(l); } }
    this.shoot(p, dir, 0.006); p.cool = 1 / p.arms.rate; if (--p.ammo <= 0) { p.dry = true; this.emit('dry', {}); }
  }
  launch(c, target) {
    if (c.out || !c.missiles) { if (!c.foe) this.emit('nomissile', {}); return null; }
    if (!c.lock.done || c.lock.on !== target) { if (!c.foe) this.emit('nolock', {}); return null; }
    c.missiles--; const d = this.nose(c, V()), v = c.vel.length();
    const m = { pos: c.pos.clone().addScaledVector(d, 0.6).add(V(0, -0.25, 0)), dir: d, speed: v + 6, top: clamp(v + 26, 46, 88), turn: c.foe ? this.level.mturn : 1.75, target, mark: target, by: c, life: 7 };
    this.missiles.push(m); this.unlock(c); this.emit('launch', { by: c, target, m }); return m;
  }
  // ---- bombs fall freely with the speed they were let go at
  drop(c) {
    if (c.out || !c.bombs) { this.emit('nobomb', {}); return null; }
    c.bombs--; const b = { pos: c.pos.clone().add(V(0, -0.3, 0)), vel: c.vel.clone(), by: c }; this.bombs.push(b); this.emit('drop', { by: c, b }); return b;
  }
  impact(c, out = V()) { // where a bomb let go now would land
    out.copy(c.pos); out.y -= 0.3; const v = a1.copy(c.vel), h = 0.04; for (let t = 0; t < 9; t += h) { out.addScaledVector(v, h); out.y -= G / 2 * h * h; v.y -= G * h; const g = this.height(out.x, out.z); if (out.y <= g) { out.y = g; return out; } } return null;
  }
  moveBombs(dt) {
    for (const b of this.bombs) {
      b.pos.addScaledVector(b.vel, dt); b.pos.y -= G / 2 * dt * dt; b.vel.y -= G * dt; const g = this.height(b.pos.x, b.pos.z); if (b.pos.y > g) continue;
      b.done = true; b.pos.y = g; this.emit('blast', { pos: b.pos, by: b.by });
      for (const c of this.targets) { const d = Math.max(0, c.pos.distanceTo(b.pos) - c.r * 0.5); if (d < BLAST) this.paint(c, BOMB_DMG * (1 - 0.75 * d / BLAST), b.by, c.pos.clone(), 'bomb'); }
    }
    this.bombs = this.bombs.filter(b => !b.done);
  }
  // One press drops a burst. It breaks every lock on this aircraft, blocks new ones for a moment and usually fools missiles that are close.
  flare(c) {
    if (c.out || !c.flares) { if (!c.foe) this.emit('noflare', {}); return false; }
    c.flares--; c.jam = JAM; const mine = [];
    for (let i = 0; i < 6; i++) { const f = { pos: c.pos.clone(), vel: c.vel.clone().multiplyScalar(0.95).add(V((this.random() - 0.5) * 22, 2 - this.random() * 8, (this.random() - 0.5) * 22)), life: 2.4 + this.random() * 0.8, by: c }; mine.push(f); this.flares.push(f); }
    let broke = false, fooled = 0;
    for (const o of [this.player, ...this.foes]) if (o !== c && o.lock.on === c) { broke ||= o.lock.t > 0; this.unlock(o); }
    for (const m of this.missiles) if (m.target === c) { const d = m.pos.distanceTo(c.pos); if (d < 150 && this.random() < (d < 7 ? 0.35 : 0.88)) { m.target = mine[Math.floor(this.random() * mine.length)]; fooled++; } }
    this.emit('flare', { by: c, broke, fooled }); return true;
  }
  seek(c, target, dt, time, range, cone) {
    const l = c.lock; if (l.on !== target) { this.unlock(c); l.on = target; }
    if (!target || target.out) return this.unlock(c);
    if (target.jam > 0) { l.t = 0; l.done = false; return; }
    const to = a2.copy(target.pos).sub(c.pos), d = to.length(), ok = d < range * (l.done ? 1.15 : 1) && to.angleTo(this.nose(c, a1)) < cone * (l.done ? 1.3 : 1);
    if (ok) l.t = Math.min(1, l.t + dt / (time * target.arms.stealth)); else l.t = Math.max(0, l.t - dt * 1.4);
    if (l.t >= 1 && !l.done) { l.done = true; this.emit('lock', { by: c, target }); } else if (!ok) l.done = false;
  }
  paint(c, dmg, by, pos, how) {
    if (c.out || this.over && !c.foe) return;
    c.hp = Math.max(0, c.hp - dmg / (c.armor || 1)); this.emit('hit', { craft: c, by, pos, how });
    if (c.hp > 0) { if (c.foe && how === 'ball' && c.mode === 'patrol') this.evade(c, by.pos); return; }
    this.retire(c, by, how);
  }
  retire(c, by, how) {
    c.out = true; c.hp = 0; this.unlock(c); this.emit('out', { craft: c, by, how });
    for (const m of this.missiles) if (m.target === c) m.target = null;
    if (c.ground) { if (this.target === c) { this.target = this.nearestAhead(); this.unlock(this.player); } } // the mission decides what that means
    else if (!c.foe) this.finish('lost'); else { if (this.target === c) { this.target = this.nearestAhead(); this.unlock(this.player); } if (!this.ground.length && !this.living.length) this.finish('won'); } // with a target on the ground there is more to do
  }
  finish(r) { if (this.over) return; this.over = r; this.emit(r, {}); }

  // ---- one frame. ctl: { fire: held, press: just pressed }
  step(dt, ctl = {}) {
    if (!this.player) return; const p = this.player; this.t += dt;
    for (const c of [p, ...this.foes]) { c.cool -= dt; c.jam = Math.max(0, c.jam - dt); if (c.out) continue; this.restock(c, dt); }
    if (this.sim.crashed && !p.out && !this.over) { p.out = true; this.finish('lost'); }
    p.idle += dt;
    if (!p.out && !this.over) {
      if (this.weapon === 'missile') { this.seek(p, this.target, dt, p.arms.lock, p.arms.range, CONE); if (ctl.press && this.target) this.launch(p, this.target); }
      else if (this.weapon === 'bomb') { if (ctl.press) this.drop(p); }
      else if (ctl.fire) this.fireGun(dt);
    }
    this.assign(dt); for (const f of this.foes) if (!f.gone && !f.asleep) f.out ? this.fall(f, dt) : this.fly(f, dt);
    this.moveBalls(dt); this.moveMissiles(dt); this.moveBombs(dt);
    for (const f of this.flares) { f.vel.multiplyScalar(Math.exp(-dt * 0.9)); f.vel.y -= 5 * dt; f.pos.addScaledVector(f.vel, dt); f.life -= dt; }
    this.flares = this.flares.filter(f => f.life > 0);
    if (!p.out) for (const f of this.living) if (f.pos.distanceTo(p.pos) < (f.spec.wing.span + p.spec.wing.span) * 0.28) { p.out = true; this.finish('lost'); this.emit('ram', { craft: f }); this.retire(f, p, 'ram'); break; }
  }
  restock(c, dt) {
    const a = c.arms;
    if (c.idle > 1.2 || c.dry) { c.ammo = Math.min(a.hopper, c.ammo + dt * 45); if (c.ammo > a.hopper * 0.4) c.dry = false; }
    if (c.missiles < a.missiles && (c.moreM += dt) > 11) { c.moreM = 0; c.missiles++; } if (c.flares < a.flares && (c.moreF += dt) > 10) { c.moreF = 0; c.flares++; } if (c.bombs < a.bombs && (c.moreB += dt) > 12) { c.moreB = 0; c.bombs++; }
  }

  // ---- opponents
  assign(dt) { // hand out the attacker places to whoever is closest
    if ((this.assignT = (this.assignT || 0) - dt) > 0) return; this.assignT = 2.5; const p = this.player, l = this.living;
    l.sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos)).forEach((f, i) => { f.attacker = i < this.level.gang && !this.over && !this.hold; }); // hold: everyone keeps away and circles round the hub
  }
  evade(f, from, t = 1.8) { // break hard across the line to the threat
    const d = a1.copy(from).sub(f.pos).setY(0).normalize(); f.breakDir.set(-d.z, 0.15 + (this.random() - 0.5) * 0.7, d.x); if (f.breakDir.dot(f.dir) < 0 && this.random() < 0.6) f.breakDir.x *= -1, f.breakDir.z *= -1; f.breakDir.normalize(); f.mode = 'evade'; f.modeT = t;
  }
  fly(f, dt) {
    const L = this.level, p = this.player, to = a3.copy(p.pos).sub(f.pos), dist = to.length(), want = f.want ??= V(); f.modeT -= dt;
    // missiles coming in: break, and maybe flare once it is close
    for (const m of this.missiles) if (m.target === f) {
      if (f.mode !== 'evade') this.evade(f, m.pos, 1.2);
      if (!f.seen.has(m) && m.pos.distanceTo(f.pos) < 55) { f.seen.add(m); if (this.random() < L.dodge) this.flare(f); }
    }
    // nervous pilots also flare to shake off a lock before the missile is even fired
    if (p.lock.on === f && p.lock.t > 0.65 && !f.jam && f.flares > 1 && this.random() < L.spook * dt) this.flare(f);
    // never hold a pass until it becomes a collision: break off by closing speed, whatever else is going on
    const closing = -a2.copy(p.vel).sub(f.vel).dot(to) / Math.max(dist, 1), clash = !p.out && dist < 14 + Math.max(0, closing) * 1.15 && this.passes(f.pos, f.vel, p, 1.6) < 9;
    if (clash) { if (f.mode !== 'evade' || !f.clash) { this.evade(f, p.pos, 1.6); f.breakDir.y = f.pos.y >= p.pos.y ? 0.6 : -0.45; f.breakDir.normalize(); f.clash = true; } want.copy(f.breakDir); } else if (f.modeT <= 0) f.clash = false;
    if (f.mode === 'evade' && f.modeT > 0) want.copy(f.breakDir);
    else if (f.attacker && !p.out) {
      if (f.mode !== 'attack') { f.mode = 'attack'; f.modeT = 0; f.off.set(0, 0, 0); }
      if (dist < 20) { this.evade(f, p.pos, 2.2); want.copy(f.breakDir); }
      else { if (f.modeT <= 0) { f.modeT = 1.1; const k = dist * L.spread * 1.4; f.off.set((this.random() - 0.5) * k, (this.random() - 0.5) * k, (this.random() - 0.5) * k); } want.copy(this.lead(f.pos, f.vel, p, BALL, a1)).multiplyScalar(dist).add(f.off).normalize(); }
      this.attack(f, dist, dt);
    } else { // patrol between random points round the hub, which is the field unless a mission moves it
      f.mode = 'patrol'; this.unlock(f); if ((f.wayT -= dt) < 0 || f.pos.distanceTo(f.way) < 35) { const a = this.random() * 6.283, r = 70 + this.random() * 230, x = this.hub.x + Math.cos(a) * r, z = this.hub.z + Math.sin(a) * r - 30; f.way.set(x, this.height(x, z) + 45 + this.random() * 70, z); f.wayT = 14; } want.copy(f.way).sub(f.pos).normalize();
    }
    this.steer(f, want, dt);
  }
  attack(f, dist, dt) {
    const L = this.level, p = this.player, off = a1.copy(p.pos).sub(f.pos).angleTo(f.dir);
    f.gunT -= dt; f.missT -= dt;
    if (f.burst > 0) { f.burst -= dt; if (f.cool <= 0) { this.shoot(f, this.lead(f.pos, f.vel, p, BALL, a2).angleTo(f.dir) < 0.16 ? a2 : f.dir, L.spread); f.cool = 1 / 9; } }
    else if (f.gunT < 0 && dist < 105 && off < 0.2) { f.burst = L.burst; f.gunT = 1.6 + this.random() * 2; }
    const busy = this.missiles.filter(m => m.by.foe).length >= Math.ceil(L.gang / 2); // never a whole salvo at once
    if (f.missT < 3 && dist > 45 && f.missiles && !busy) { this.seek(f, p, dt, L.lock, 260, CONE); if (f.lock.done && f.missT < 0 && this.launch(f, p)) f.missT = L.rest * (0.8 + this.random() * 0.5); } else if (f.lock.on) this.unlock(f);
  }
  steer(f, want, dt) {
    const L = this.level, P = f.pos;
    // spread out, stay inside the arena, off the hills and below the ceiling
    for (const o of this.foes) if (o !== f && !o.gone && !o.asleep) { const d = a1.copy(P).sub(o.pos), l = d.length(); if (l < 22 && l > 0.01) want.addScaledVector(d, 1.6 / l * (1 - l / 22)); }
    const hx = P.x - this.hub.x, hz = P.z - this.hub.z, r = Math.hypot(hx, hz), haste = r > ARENA * 1.2 ? 1.5 : 1; /* a long way to go: hurry */ if (r > ARENA) { const k = clamp((r - ARENA) / 70, 0, 2.5); want.x -= hx / r * k; want.z -= hz / r * k; }
    let ground = -1e9; for (const s of [0, 1, 2, 3]) ground = Math.max(ground, this.height(P.x + f.vel.x * s, P.z + f.vel.z * s));
    const low = ground + FLOOR + 14 - P.y - Math.min(0, f.vel.y) * Math.max(1.9, 1.35 / L.turn), high = P.y - ground - CEIL;
    if (low > 0) want.y = Math.max(want.y, clamp(low / 18, 0.15, 1.3)); if (high > 0) want.y = Math.min(want.y, -clamp(high / 30, 0.1, 0.8));
    want.normalize(); want.y = clamp(want.y, -Math.min(0.75, 0.25 + L.turn * 0.5), 0.8); // slower turners dive less steeply, so they can always pull out want.normalize();
    const ang = f.dir.angleTo(want), max = L.turn * (f.mode === 'evade' ? 1.15 : 1) * (low > 8 ? 1.5 : 1), rate = Math.min(max, ang * 2.6); f.turnNow += (rate - f.turnNow) * Math.min(1, dt * 3.5);
    const head = Math.atan2(f.dir.x, -f.dir.z);
    if (ang > 1e-4) { let ax = a1.crossVectors(f.dir, want); if (ax.lengthSq() < 1e-6) ax.copy(UP); f.dir.applyAxisAngle(ax.normalize(), Math.min(ang, f.turnNow * dt)).normalize(); }
    let dh = Math.atan2(f.dir.x, -f.dir.z) - head; dh = Math.atan2(Math.sin(dh), Math.cos(dh)) / Math.max(dt, 1e-4);
    const v = f.vel.length(), goal = f.base * haste * (1 - 0.3 * f.dir.y - 0.14 * f.turnNow / max * L.turn), nv = v + (goal - v) * Math.min(1, dt * 0.8);
    f.vel.copy(f.dir).multiplyScalar(nv); P.addScaledVector(f.vel, dt);
    const floor = this.height(P.x, P.z) + 9; if (P.y < floor) { P.y = floor; f.dir.y = Math.max(f.dir.y, 0.12); f.dir.normalize(); } // last resort over a sharp ridge
    const bank = clamp(Math.atan(dh * nv / 9.81), -1.35, 1.35), was = f.bank; f.bank += (bank - f.bank) * Math.min(1, dt * 4); this.pose(f, dt);
    f.surf.ail = clamp((f.bank - was) / Math.max(dt, 1e-4) * 0.12, -0.3, 0.3); f.surf.elev = -0.16 * f.turnNow / max;
  }
  pose(f, dt) { // point the airframe along its path, banked into the turn
    const back = a1.copy(f.dir).negate(), right = a2.crossVectors(UP, back); if (right.lengthSq() < 1e-6) right.set(1, 0, 0); right.normalize(); const up = a4.crossVectors(back, right);
    f.q.setFromRotationMatrix(mx.makeBasis(right, up, back)).multiply(Q.setFromAxisAngle(a3.set(0, 0, 1), -f.bank)); f.air.set(0, 0, -f.vel.length());
  }
  fall(f, dt) { // painted out: motor off, spiral down trailing paint
    f.rpm = Math.max(0, f.rpm - dt); f.bank += dt * 2.6 * (f.n % 2 ? 1 : -1); f.dir.applyAxisAngle(UP, dt * 0.7 * (f.n % 2 ? -1 : 1)); f.dir.y = Math.max(-0.9, f.dir.y - dt * 0.55); f.dir.normalize();
    f.vel.copy(f.dir).multiplyScalar(Math.max(14, f.vel.length() - dt * 2)); f.pos.addScaledVector(f.vel, dt); this.pose(f, dt);
    if (f.pos.y < this.height(f.pos.x, f.pos.z) + 0.2) { f.gone = true; this.emit('down', { craft: f }); }
  }

  // ---- things in flight. Hits are checked along the whole path of the frame, so nothing fast can skip through
  passes(pos, vel, c, dt) { const r = a1.copy(pos).sub(c.pos), v = a2.copy(vel).sub(c.vel), t = clamp(-r.dot(v) / Math.max(v.lengthSq(), 1e-6), 0, dt); return r.addScaledVector(v, t).length(); }
  moveBalls(dt) {
    const theirs = [this.player, ...this.friends], ours = [...this.foes, ...this.ground];
    for (const b of this.balls) {
      const list = b.by.foe ? theirs : ours;
      for (const c of list) if (!c.out && this.passes(b.pos, b.vel, c, dt) < c.r) { b.life = 0; this.paint(c, b.by.foe ? 6 * this.level.dmg : b.by.arms.dmg, b.by, b.pos.clone().lerp(c.pos, 0.6), 'ball'); break; }
      if (b.life <= 0) continue; b.vel.y -= DROP * dt; b.pos.addScaledVector(b.vel, dt); b.life -= dt;
      if (b.pos.y < this.height(b.pos.x, b.pos.z)) { b.life = 0; this.emit('splat', { pos: b.pos, by: b.by }); }
    }
    this.balls = this.balls.filter(b => b.life > 0);
  }
  moveMissiles(dt) {
    const vel = V();
    for (const m of this.missiles) {
      m.life -= dt; m.speed = Math.min(m.top, m.speed + 34 * dt); const T = m.target;
      if (T && (T.out || T.life <= 0)) m.target = null;
      if (m.target) {
        const d = m.pos.distanceTo(T.pos), aim = a1.copy(T.pos).addScaledVector(T.vel, Math.min(2, d / m.speed) * 0.85).sub(m.pos).normalize(), ang = m.dir.angleTo(aim);
        if (ang > 1.35) { m.target = null; this.emit('shake', { m }); } // turned inside it: the seeker can no longer see its target
        else if (ang > 1e-4) m.dir.applyAxisAngle(a2.crossVectors(m.dir, aim).normalize(), Math.min(ang, m.turn * dt)).normalize();
      }
      vel.copy(m.dir).multiplyScalar(m.speed);
      if (m.target && this.passes(m.pos, vel, T, dt) < (T.r ? T.r + 0.9 : 1.6)) { m.life = 0; const real = T === m.mark; this.emit('burst', { m, pos: T.pos.clone(), craft: real ? T : null }); if (real) this.paint(T, MISSILE_DMG * (m.by.foe ? this.level.dmg : 1), m.by, T.pos.clone(), 'missile'); continue; }
      m.pos.addScaledVector(vel, dt);
      if (m.life <= 0 || m.pos.y < this.height(m.pos.x, m.pos.z)) { m.life = 0; this.emit('burst', { m, pos: m.pos.clone(), craft: null }); }
    }
    this.missiles = this.missiles.filter(m => m.life > 0);
  }
}
const Q = new Quaternion();
