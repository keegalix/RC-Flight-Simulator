// Missions: each is built around one aircraft. Rules only, no graphics, so they can be tested headless.
// A mission uses the weapons in combat.js and decides for itself when the round is won or lost.
import { Vector3 } from 'three';
import { PLANES } from './planes.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new Vector3(x, y, z), tmp = V(), dir = V();
const near = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const TANK = { name: 'Tank', wing: { span: 3.2 } }, TRUCK = { name: 'Truck', wing: { span: 3.2 } };

// ---- A-10: close air support
const CONVOY = [15, -28], STOP = 45; // the trucks, and how close the tanks come before they stop to shoot
// where each wave comes from. Every tank gets its own start, spread along a line at the edge of the open field
const EDGE = { west: k => [-192, -28 + k * 58], east: k => [192, -28 + k * 58], north: k => [k * 95 - 10, -174] };
const WAVES = [['west'], ['east'], ['north', 'west']], FROM = ['from the west', 'from the east', 'from the north and west'];
// n: tanks in each wave. speed: m/s. armor: divides the paint they take. rest: seconds between bursts. spread: aim at you, in radians. guns: how many may shoot at you at once. gap: seconds before the next wave comes anyway
const CAS = {
  rookie: { n: [2, 3, 4], speed: 1.8, armor: 1, rest: 3.4, spread: 0.055, guns: 1, gap: 100 },
  pilot: { n: [3, 4, 5], speed: 2.1, armor: 1.15, rest: 2.9, spread: 0.045, guns: 2, gap: 85 },
  veteran: { n: [4, 5, 6], speed: 2.4, armor: 1.35, rest: 2.4, spread: 0.038, guns: 2, gap: 72 },
  ace: { n: [5, 6, 8], speed: 2.7, armor: 1.5, rest: 2.3, spread: 0.044, guns: 2, gap: 60 },
};

// ---- F-14: strike from the carrier
const BASE = [1080, -520], SEA = { x: 3205, z: -1089 }, HOME = V(SEA.x, 7, SEA.z); // middle of the island, and the ship: 2.2 km out, lost in the haze. The way home leads straight to its landing deck
const STRIP = [BASE[0] - 150, BASE[1] - 1230], SEEN = 850, COVER = 900; // where the enemy jets come from, how near they are when you detect them, and how far out the guns of your ship keep them away
const COMPASS = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], toward = (a, b) => COMPASS[Math.round(Math.atan2(b.x - a.x, a.z - b.z) / (Math.PI / 4) + 8) % 8];
const KIND = { // r: size of what can be hit. tall: height of its middle. armor: divides the paint
  radar: { name: 'Radar', r: 3, tall: 2.6, armor: 1.2, span: 5 }, fuel: { name: 'Fuel tank', r: 3.1, tall: 1.8, armor: 1.5, span: 5 }, post: { name: 'Command post', r: 4, tall: 1.7, armor: 2.6, span: 7 },
  gun: { name: 'Gun', r: 2.1, tall: 1.2, armor: 1, span: 3.4 }, launcher: { name: 'Launcher', r: 2.4, tall: 1.3, armor: 1, span: 4 },
};
for (const k of Object.values(KIND)) k.wing = { span: k.span };
const SITE = { radar: [[-34, -48]], fuel: [[13, 9], [23, 18], [15, 22]], post: [[12, -36]], gun: [[-40, 8], [62, 44], [-78, 34], [-14, -66]], launcher: [[-12, -18], [44, 12]] }; // places on the island
// how many of each. rest: seconds between bursts. spread: aim at you. guns: how many may shoot at once. lock: seconds a launcher needs, double that once the radar is gone. again: seconds between its missiles. jets: which ones scramble once you have hit the base. ready: seconds until they are in the air. tough: divides the paint you take
const STRIKE = {
  rookie: { radar: 1, fuel: 2, post: 0, gun: 2, launcher: 0, armor: 0.9, rest: 3.4, spread: 0.05, guns: 1, lock: 9, again: 30, jets: ['jet'], ready: 14, tough: 1.5 },
  pilot: { radar: 1, fuel: 2, post: 1, gun: 2, launcher: 1, armor: 1, rest: 2.8, spread: 0.042, guns: 2, lock: 5.5, again: 22, jets: ['jet', 'jet'], ready: 11, tough: 1.6 },
  veteran: { radar: 1, fuel: 3, post: 1, gun: 3, launcher: 1, armor: 1.15, rest: 2.3, spread: 0.034, guns: 2, lock: 4.2, again: 16, jets: ['f22', 'jet'], ready: 9, tough: 2.2 },
  ace: { radar: 1, fuel: 3, post: 1, gun: 4, launcher: 2, armor: 1.25, rest: 2.5, spread: 0.04, guns: 2, lock: 4.6, again: 18, jets: ['f22', 'f22'], ready: 7, tough: 2.8 },
};

export const MISSIONS = [{
  id: 'a10-cas', rev: 2, plane: 'a10', name: 'Close air support', loadout: ['gun', 'bomb'], dive: true,
  short: 'Three waves of tanks are driving at your trucks. Stop them.',
  brief: ['Three trucks are stuck beside the runway, and tanks are coming for them in three waves.', 'Paint out every tank before all three trucks are painted. The tanks shoot back when you come close.'],
  tips: ['Gun: dive at a tank and put the cross on the ring.', 'Bombs: switch weapon, then let go when the marker is on a tank.'],
  start: [95, -28, Math.PI / 2, 50], // x, z, heading, height
  begin(m) {
    m.set = CAS[m.level]; m.wave = 0; m.waves = WAVES.length; m.next = 3; m.count = 0; m.fight.player.armor = 1.7; // the A-10 is built to take hits
    for (const [i, [x, z]] of [[-9, 3], [0, -4], [9, 3]].entries()) m.fight.addGround(TRUCK, CONVOY[0] + x, CONVOY[1] + z, { foe: false, r: 1.9, armor: 2, n: i + 1 });
  },
  spawn(m) {
    const n = m.set.n[m.wave], sides = WAVES[m.wave];
    for (let i = 0; i < n; i++) {
      const side = i % sides.length, mine = Math.ceil((n - side) / sides.length), j = Math.floor(i / sides.length), k = mine > 1 ? j / (mine - 1) * 2 - 1 : 0, [x, z] = EDGE[sides[side]](k);
      const t = m.fight.addGround(TANK, x, z, { armor: m.set.armor, n: ++m.count }), a = Math.atan2(z - CONVOY[1], x - CONVOY[0]) + k * 0.16 * (mine - 1), stop = STOP + (m.wave === 2 ? 9 : 0); // fanned out, so they never park on each other
      Object.assign(t, { goal: V(CONVOY[0] + Math.cos(a) * stop, 0, CONVOY[1] + Math.sin(a) * stop), aim: 0, burst: 0, rest: 1 + m.random() * 3, mark: null }); t.yaw = t.aim = Math.atan2(t.goal.x - x, -(t.goal.z - z));
    }
    m.wave++; m.next = m.set.gap; m.fight.emit('wave', { n: m.wave, of: m.waves, from: FROM[m.wave - 1], tanks: n });
  },
  step(m, dt) {
    const f = m.fight, p = f.player, L = m.set, left = f.ground.filter(t => !t.out), trucks = f.friends.filter(t => !t.out); m.underFire = 0; let guns = left.filter(t => t.mark === p).length;
    if (m.wave < m.waves) { if (!left.length && m.wave) m.next = Math.min(m.next, 5); if ((m.next -= dt) <= 0) { this.spawn(m); return; } } // the new tanks are counted from the next step on
    for (const t of left) {
      const dx = t.goal.x - t.pos.x, dz = t.goal.z - t.pos.z, d = Math.hypot(dx, dz), go = d > 1;
      if (go) { t.yaw += clamp(near(Math.atan2(dx, -dz), t.yaw), -dt, dt); t.vel.set(dx / d * L.speed, 0, dz / d * L.speed); t.pos.addScaledVector(t.vel, dt); t.pos.y = m.height(t.pos.x, t.pos.z) + t.tall; } else t.vel.set(0, 0, 0);
      // pick something to shoot at: a plane that comes close, otherwise the nearest truck
      const plane = !p.out && t.pos.distanceTo(p.pos) < 95 && (t.mark === p || guns < L.guns) ? p : null, truck = trucks.reduce((b, c) => !b || c.pos.distanceTo(t.pos) < b.pos.distanceTo(t.pos) ? c : b, null), reach = truck && truck.pos.distanceTo(t.pos) < STOP + 16;
      if (t.burst <= 0) { const was = t.mark; t.mark = plane && (!reach || t.n % 2) ? plane : reach ? truck : null; guns += (t.mark === p) - (was === p); } if (t.mark?.out) t.mark = null;
      const T = t.mark, want = T ? Math.atan2(T.pos.x - t.pos.x, -(T.pos.z - t.pos.z)) : t.yaw; t.aim += clamp(near(want, t.aim), -1.6 * dt, 1.6 * dt); if (reach) m.underFire++;
      t.cool -= dt; t.rest -= dt; if (!T) continue;
      if (t.burst > 0) { if (t.cool <= 0) { t.cool = 0.16; t.burst--; f.shoot(t, f.lead(t.pos, t.vel, T, 95, tmp), T === p ? L.spread : 0.02); } }
      else if (t.rest < 0 && Math.abs(near(want, t.aim)) < 0.15) { t.burst = 3; t.rest = L.rest * (0.8 + m.random() * 0.4); }
    }
    if (!trucks.length) m.end('lost', 'The trucks are painted out');
    else if (m.wave === m.waves && !left.length) m.end('won', `${trucks.length} of ${f.friends.length} trucks saved`);
  },
  status(m) { const left = m.fight.ground.filter(t => !t.out).length; return m.wave ? `Wave ${m.wave} of ${m.waves}, ${left} tank${left === 1 ? '' : 's'} left` : 'Tanks on the way'; },
  warn(m) { return m.underFire ? 'Tanks are firing on the trucks' : ''; },
}, {
  id: 'f14-strike', rev: 2, plane: 'f14', name: 'Carrier strike', loadout: ['gun', 'missile', 'bomb'], dive: true, deck: SEA,
  short: 'A long flight from the carrier to an island base. Paint it out, shake off the jets it sends up, and land back on deck.',
  brief: ['Your ship is far out at sea, out of sight of the enemy base. After the launch, turn round and follow the arrow to the island.', 'Paint out everything on it. The first hit makes enemy jets scramble: fight them or outrun them, then land on the carrier.'],
  tips: ['Paint the radar first: launchers then need twice as long to lock on.', 'You can leave the jets alone. They turn back near your ship.', 'Low on paintwork? Land on the ship to be cleaned and reloaded.', 'Going home: come in from behind the ship and keep the ball level with the green lights.', 'Landing at the club field also ends the mission, without a best time.'],
  start: [700, -260, -0.9, 60], // only used without a ship
  begin(m) {
    const L = m.set = STRIKE[m.level]; m.phase = 'launch'; m.fight.player.armor = L.tough; m.fight.player.arms.range = 280; /* as far as a missile really flies */ m.goal = null; m.locking = m.struck = m.seen = false; m.ready = L.ready; let n = 0;
    for (const k in SITE) SITE[k].slice(0, L[k]).forEach(([x, z]) => { const K = KIND[k], t = m.fight.addGround(K, BASE[0] + x, BASE[1] + z, { r: K.r, tall: K.tall, armor: K.armor * L.armor, n: ++n }); Object.assign(t, { kind: k, yaw: x * 0.7, aim: x * 0.7, burst: 0, rest: 1 + m.random() * 3, wait: 2 + m.random() * 5, missiles: 99 }); });
    m.count = n; L.jets.forEach((id, i) => { const x = STRIP[0] + i * 45, z = STRIP[1] - i * 30; m.fight.addFoe(PLANES.find(q => q.id === id), V(x, m.height(x, z) + 45 + i * 12, z), V(0, 0, 1), i + 1, { asleep: true, dark: true }); }); // they wait on the ground, far to the north
  },
  jets(m, dt) { // up after the first hit, seen when they come near, gone when your ship covers you
    const f = m.fight, p = f.player; if (!m.struck) { m.struck = f.ground.some(t => t.hp < 100); return; }
    if (m.ready > 0) { if ((m.ready -= dt) <= 0) for (const j of f.foes) j.asleep = false; return; }
    const l = f.living, safe = Math.hypot(p.pos.x - HOME.x, p.pos.z - HOME.z) < COVER + (f.hold ? 150 : 0); f.hub.set(...(safe ? [BASE[0], 0, BASE[1]] : [p.pos.x, 0, p.pos.z])); if (safe !== f.hold) { f.hold = safe; f.assignT = 0; if (safe && m.seen && l.length) f.emit('order', { title: 'Enemy jets turn back', text: 'The guns of your ship cover you from here' }); }
    const near = l.filter(j => j.pos.distanceTo(p.pos) < SEEN).sort((a, b) => a.pos.distanceToSquared(p.pos) - b.pos.distanceToSquared(p.pos)); if (m.seen || !near.length || p.out) return;
    m.seen = true; for (const j of l) j.dark = false; if (m.phase === 'home' || !f.target) f.target = near[0]; f.emit('alert', { title: 'Enemy aircraft inbound', n: l.length, from: toward(p.pos, near[0].pos), dist: near[0].pos.distanceTo(p.pos) });
  },
  step(m, dt) {
    this.jets(m, dt); const f = m.fight, p = f.player, s = m.sim, L = m.set, left = f.ground.filter(t => !t.out); m.locking = false;
    if (m.phase === 'launch' && s.airTime > 1) { m.phase = 'strike'; f.emit('order', { title: 'Turn round for the island', text: `${m.count} targets, far to the west. Follow the arrow` }); }
    if (m.phase === 'home') { if (s.onGround && s.vel.length() < 0.8 && Math.abs(s.pos.x) < 110 && Math.abs(s.pos.z) < 40) { if ((m.rest += dt) > 1) { m.part = true; m.end('won', 'Base painted out, landed at the club field'); } } else m.rest = 0; return; }
    if (!left.length) { m.phase = 'home'; m.goal = HOME; m.rest = 0; f.emit('order', { title: 'Base painted out', text: 'Now go back east and land on the carrier' }); return; }
    const radar = left.some(t => t.kind === 'radar'); let guns = left.filter(t => t.burst > 0).length;
    for (const t of left) {
      if (t.kind === 'radar') { t.aim += dt * 1.1; continue; } if (t.kind !== 'gun' && t.kind !== 'launcher') continue;
      const d = t.pos.distanceTo(p.pos), seen = !p.out && !s.onGround && d < (t.kind === 'gun' ? 135 : 330) && p.pos.y > t.pos.y + 1; t.cool -= dt; t.rest -= dt; if (seen) t.aim += clamp(near(Math.atan2(p.pos.x - t.pos.x, -(p.pos.z - t.pos.z)), t.aim), -2 * dt, 2 * dt);
      if (t.kind === 'gun') {
        if (t.burst > 0) { if (t.cool <= 0) { t.cool = 0.14; t.burst--; f.shoot(t, f.lead(t.pos, t.vel, p, 95, tmp), L.spread); } } else if (seen && t.rest < 0 && guns < L.guns) { t.burst = 4; guns++; t.rest = L.rest * (0.8 + m.random() * 0.4); }
      } else { // a launcher locks on, fires one missile, then has to reload. Flares break the lock
        t.wait -= dt; const l = t.lock; if (!seen || t.wait > 0 || p.jam > 0 || f.incoming.length) { l.t = Math.max(0, p.jam > 0 ? 0 : l.t - dt * 0.5); continue; }
        l.t += dt / (L.lock * (radar ? 1 : 2) * p.arms.stealth); m.locking = l.t > 0.15; if (l.t < 1) continue;
        l.on = p; l.done = true; t.q.setFromUnitVectors(tmp.set(0, 0, -1), dir.copy(p.pos).sub(t.pos).normalize().setY(Math.max(0.35, dir.y)).normalize()); f.launch(t, p); l.t = 0; t.wait = L.again * (0.8 + m.random() * 0.4);
      }
    }
  },
  landed(m, g) { // on the ship. Coming back early is allowed: it cleans and reloads you
    if (m.phase === 'home') { m.end('won', `Base painted out, ${g.word.toLowerCase()}${g.wire ? ` on wire ${g.wire}` : ' without a wire'}`); return ''; }
    const p = m.fight.player, a = p.arms; p.hp = 100; p.ammo = a.hopper; p.dry = false; p.missiles = a.missiles; p.bombs = a.bombs; p.flares = a.flares; m.phase = 'launch'; return 'Paint cleaned off, weapons reloaded';
  },
  status(m) { const n = m.fight.ground.filter(t => !t.out).length; const j = m.seen ? m.fight.living.length : 0; return (m.phase === 'home' ? 'Land on the carrier' : m.phase === 'launch' ? 'Launch from the carrier' : `${n} of ${m.count} targets left`) + (j ? `, ${j} enemy jet${j > 1 ? 's' : ''}` : ''); },
  warn(m) { return m.locking ? 'A launcher is locking on to you' : ''; },
}];

export class Mission {
  constructor({ height = () => 0, random = Math.random } = {}) { Object.assign(this, { height, random }); this.def = null; }
  begin(def, fight, sim, level) { Object.assign(this, { def, fight, sim, level, why: '', wave: 0, goal: null, part: false }); def.begin(this); fight.target = fight.nearestAhead(); }
  clear() { this.def = null; this.goal = null; }
  landed(g) { return this.def?.landed && !this.fight.over ? this.def.landed(this, g) : ''; } // the aircraft came to a stop on the carrier
  end(r, why) { if (this.fight.over) return; this.why = why; this.fight.finish(r); }
  // call after fight.step
  step(dt) {
    if (!this.def || this.fight.over) return; this.def.step(this, dt); const f = this.fight, p = f.player;
    for (const c of [...f.ground, ...f.friends]) if (!this.sim.crashed && c.pos.distanceTo(p.pos) < c.r * 0.8 + 0.3) this.sim.crash(`Hit a ${c.spec.name.toLowerCase()}`, this.sim.vel.length());
  }
  get status() { return this.def.status(this); }
  get warn() { return this.fight.over ? '' : this.def.warn(this); }
}
