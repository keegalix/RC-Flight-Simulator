// Racing rules: the grid, laps, timing, positions, computer drivers, contact and the four race types. No graphics, so it can be tested headless.
import { Vector3 } from 'three';
import { Car } from './drive.js';
import { CARS, DRIVERS } from './cars.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = () => new Vector3(), a = V(), b = V(), c = V(), P = {}, near = (x, y) => Math.atan2(Math.sin(x - y), Math.cos(x - y)), HZ = 300;

export const KINDS = {
  race: { name: 'Race', short: 'First across the line after the last lap wins.', field: true, laps: true },
  knockout: { name: 'Knockout', short: 'Last across the line on every lap is out. The last car running wins.', field: true },
  trial: { name: 'Time trial', short: 'Just you, the clock and a ghost of your best lap. Drive as many laps as you like.' },
  drift: { name: 'Drift score', short: 'Points for angle and speed. Link slides to raise the multiplier. Hit something and the slide is lost.', laps: true },
};
// pace: corner speed against the best the car can do. miss: how far they wander off line. gap: how long they wait before going for a pass
export const LEVELS = { easy: { pace: 0.77, miss: 0.5, thr: 0.86, go: 0.42 }, club: { pace: 0.88, miss: 0.35, thr: 0.95, go: 0.32 }, pro: { pace: 0.95, miss: 0.2, thr: 1, go: 0.24 }, ace: { pace: 0.985, miss: 0.1, thr: 1, go: 0.18 } };
export const DRIFT_GOALS = [['Bronze', 1500], ['Silver', 4000], ['Gold', 8000]]; // points for each lap

export class Race {
  constructor({ emit = () => {}, random = Math.random } = {}) { Object.assign(this, { emit, random, cars: [], phase: 'off' }); }

  // drivers counts you. rivals: 'same' car as yours, or 'mixed'. best: { lap, marks } of your best lap here, for the live comparison
  setup({ track, kind = 'race', laps = 3, drivers = 6, car, level = 'club', assist = 'sport', rivals = 'same', best = null, solo = false }) {
    const K = KINDS[kind], n = K.field ? drivers : 1; Object.assign(this, { track, kind, level: LEVELS[level], best, laps: kind === 'knockout' ? Math.max(1, n - 1) : kind === 'trial' ? Infinity : laps, phase: 'grid', t: 0, count: 3.6, lit: 0, finished: 0, order: [], over: false, home: false, flag: false, acc: 0 });
    const env = { height: (x, z) => track.height(x, z), grip: (x, z) => { const p = track.project(x, z, -1, 0, P); return Math.hypot(x - track.x[p.i], z - track.z[p.i]) > track.hw + 6 ? 'grass' : track.surface(p.lat); } };
    const names = [...DRIVERS].sort(() => this.random() - 0.5), slot = K.field ? n - 1 : 0; this.cars = Array.from({ length: n }, (_, i) => {
      const me = i === slot, spec = me || rivals === 'same' ? car : CARS[Math.floor(this.random() * CARS.length)], q = new Car(spec, env); // you start at the back and work forward
      const row = i, s = track.length - 2.2 - row * 1.9, lat = K.field ? (row % 2 ? 1 : -1) * Math.min(1.5, track.hw * 0.42) : 0;
      Object.assign(q, { n: i, me, name: me ? 'You' : names[i % names.length], assist: me ? assist : 'beginner', cpu: !me, ai: !me || solo, i: 0, s, lat, prog: s - track.length, lap: 0, lapT: 0, laps: [], best: null, marks: new Float32Array(track.marks), cum: [], out: false, done: false, place: i + 1, lost: 0, stuck: 0, ghost: 0, draft: 0, touch: 0, off: 0, aim: 0, wob: this.random() * 9, skill: 1 - (i + this.random()) * 0.0035, side: lat, passT: 0 });
      this.put(q, s, lat); q.sp = track.speeds(spec, me ? 1 : this.level.pace * q.skill); return q;
    });
    this.player = this.cars[slot]; this.order = [...this.cars]; this.score = { total: 0, run: 0, mult: 1, chain: 0, hold: 0, best: 0, lap: 0, laps: [] }; this.sectors = [0, 1, 2].map(i => Math.round(track.marks * (i + 1) / 3) - 1); this.split = null;
    for (let i = 0; i < 90; i++) for (const q of this.cars) q.step(1 / HZ); // settle on the springs
    for (const q of this.cars) { q.vel.set(0, 0, 0); q.w.set(0, 0, 0); this.follow(q, 0); } this.rank();
  }
  put(q, s, lat) { const t = this.track; t.point(s, lat, a); t.point(s + 0.3, lat, b); t.point(s - 0.3, lat, c); q.putAt(a, t.heading(s), Math.atan2(b.y - c.y, b.distanceTo(c))); q.i = ((Math.round(s / t.step) % t.n) + t.n) % t.n; }
  start() { if (this.phase === 'grid') this.phase = 'count'; }

  step(dt, cmd) {
    if (this.phase === 'off' || this.phase === 'grid') return; this.acc = Math.min(this.acc + dt, 0.06); const h = 1 / HZ;
    while (this.acc >= h) { this.acc -= h; this.tick(h, cmd); }
    this.rank();
  }
  tick(h, cmd) {
    if (this.phase === 'count') { const was = Math.ceil(this.count); this.count -= h; const now = Math.ceil(this.count); if (now !== was && now > 0 && now <= 3) { this.lit = 4 - now; this.emit('light', { n: this.lit }); } if (this.count <= 0) { this.phase = 'run'; this.lit = 0; this.emit('go'); } }
    const run = this.phase !== 'count'; if (run) this.t += h;
    for (const q of this.cars) {
      if (q.gone) continue; if (q.ai || q.done || q.out) this.drive(q, h); else Object.assign(q.cmd, cmd);
      if (!run) { q.cmd.revs = q.cmd.thr; Object.assign(q.cmd, { thr: 0, brake: 0, hand: 0 }); } q.touch = Math.max(0, q.touch - h); q.scrape = 0; q.ghost = Math.max(0, q.ghost - h);
      if (!run) { q.rpm += ((q.ai ? 0.35 + 0.2 * Math.sin(this.count * 9 + q.n * 2) : 0.15 + q.cmd.revs * 0.8) - q.rpm) * h * 8; const r = q.rpm; q.step(h); q.rpm = r; q.vel.x *= 0.9; q.vel.z *= 0.9; } else { if (q.draft > 0 && !q.done && q.cmd.thr > 0) q.vel.addScaledVector(a.copy(q.vel).normalize(), q.draft * 1.7 * h * q.cmd.thr); q.step(h); }
      this.edges(q); this.follow(q, run ? h : 0);
    }
    this.contact(); if (run && this.kind === 'drift') this.scoring(h);
  }

  // ---- where everyone is, laps and times
  follow(q, h) {
    const t = this.track, L = t.length, was = q.prog, p = t.project(q.pos.x, q.pos.z, q.i, 30, P), ds = (() => { const d = p.s - q.s; return d > L / 2 ? d - L : d < -L / 2 ? d + L : d; })(), wide = Math.hypot(q.pos.x - t.x[p.i], q.pos.z - t.z[p.i]);
    if (Math.abs(ds) < 12) { q.i = p.i; q.s = p.s; q.prog += ds; q.lat = p.lat; } q.wide = wide; if (!h || q.gone) return; q.lapT += h;
    const off = wide > t.hw + 7 || (t.wallAt == null && wide > t.hw + 0.6); q.off = off ? q.off + h : 0; // too far from the road to count: marshals put the car back
    q.lost = wide > t.hw + 11 ? q.lost + h : 0; q.wrong = !q.ai && q.vel.lengthSq() > 4 && Math.abs(near(q.heading, t.heading(q.s))) > 2 ? (q.wrong || 0) + h : 0;
    if (q.lost > 2 || q.over > 1.4 || q.pos.y < -30 || !Number.isFinite(q.pos.x)) return this.rescue(q, q.over > 1.4 ? 'over' : 'lost');
    const M = t.marks, step = L / M, m0 = Math.floor(was / step), m1 = Math.floor(q.prog / step); if (q.top == null || q.prog > q.top) { // timing points only count going forward for the first time
      const from = Math.max(m0, q.top == null ? m0 : Math.floor(q.top / step)); for (let m = from + 1; m <= m1; m++) { const back = h * (q.prog - m * step) / Math.max(1e-6, q.prog - was); if (m >= 0) this.mark(q, m, this.t - Math.min(h, Math.max(0, back)), back); } q.top = q.prog; }
  }
  mark(q, m, at, back) {
    const M = this.track.marks; if (m === 0) { q.begun = true; if (!KINDS[this.kind].field) q.lapT = back; q.lap = 1; q.cum[0] = at; q.from = KINDS[this.kind].field ? 0 : at; q.marks[0] = q.lapT; return; } if (!q.begun) return;
    const k = m % M; q.cum[m] = at; if (k) { q.marks[k] = q.lapT - back; if (q.me && this.sectors.includes(k)) this.sector(q, k); return; }
    const time = q.lapT - back; q.laps.push(time); if (q.me && this.kind === 'drift' && q.laps.length >= this.laps) this.bank(); if (q.me) this.sector(q, 0, time); const fresh = q.best == null || time < q.best; if (fresh) q.best = time; const rec = q.me && !q.done && (!this.best || time < this.best.lap); if (rec) this.best = { lap: time, marks: Array.from(q.marks), fresh: true };
    if (!q.done && !q.out) this.emit('lap', { car: q, time, n: q.laps.length, fresh, rec }); q.lapT = back; q.marks = new Float32Array(M); q.marks[0] = back; q.lap++; if (q.me && this.kind === 'drift') { this.score.laps.push(this.score.lap); this.score.lap = 0; }
    if (q.done || q.out) return;
    if (this.kind === 'knockout') { const left = this.cars.filter(o => !o.out && !o.done), n = q.laps.length, still = left.filter(o => o.laps.length < n); if (still.length === 1) { const x = still[0]; x.out = true; x.outAt = left.length; x.ghost = 9; this.emit('out', { car: x, left: left.length - 1 }); if (x.me) this.finish(x); if (left.length === 2) this.finish(q, at); } return; }
    if (q.laps.length >= this.laps || this.flag) { this.flag = true; this.finish(q, at); } // once the winner is home, everyone else stops at the line
  }
  sector(q, k, lap) { const i = k ? this.sectors.indexOf(k) : 2, B = this.best?.marks; if (!k || i < 2) { const k0 = i ? this.sectors[i - 1] : 0, now = k ? q.marks[k] : lap, ref = k ? B?.[k] : this.best?.lap, own = now - (i ? q.marks[k0] : 0), was = ref == null ? null : ref - (i ? B[k0] : 0); this.split = { i, time: own, diff: was == null ? null : own - was, total: ref == null ? null : now - ref, at: this.t }; this.emit('split', this.split); } }
  finish(q, at = this.t) {
    if (q.done) return; q.done = true; q.time = at; q.rankLaps = q.laps.length; this.finished++; this.rank(); q.finish = this.order.indexOf(q) + 1; this.home = this.cars.every(o => o.done || o.out);
    if (q.me) { this.over = true; this.emit('done', { car: q, place: q.finish }); } else this.emit('home', { car: q, place: q.finish });
  }
  far(q) { return q.done ? q.rankLaps * this.track.length : Math.min(q.prog, this.laps * this.track.length - 0.01); } // distance that counts: the lap back to the pits does not
  rank() {
    // more laps beats fewer, then whoever crossed the line first. A lapped car can take the flag right behind the winner without being second
    this.order.sort((x, y) => (x.out - y.out) || (x.out && y.out ? x.outAt - y.outAt : this.far(y) - this.far(x) || (x.time ?? 1e9) - (y.time ?? 1e9))); const p = this.player, was = p.place; this.order.forEach((q, i) => { q.place = i + 1; });
    if (this.phase === 'run' && !p.done && was !== p.place && this.t > 3) this.emit('place', { from: was, to: p.place });
  }
  // seconds between two cars at the last timing point the second one passed. Whole laps apart comes back as { laps }
  gap(front, back) {
    if (front === back) return { t: 0 }; if (front.done && back.done) return front.rankLaps !== back.rankLaps ? { laps: front.rankLaps - back.rankLaps } : { t: back.time - front.time };
    const M = this.track.marks, m = back.cum.length - 1, at = front.cum[m], laps = Math.floor(((front.done ? Math.min(front.cum.length - 1, front.rankLaps * M) : front.cum.length - 1) - m) / M); if (laps >= 1) return { laps }; const wait = back.done || back.out || front.cum[m + 1] == null ? 0 : this.t - front.cum[m + 1]; // it is at least as long as you have already kept the next point waiting
    if (m < 0 || at == null) return { t: Math.max(wait, 0, m < 0 && front.cum.length ? 0 : (front.prog - back.prog) / Math.max(5, Math.abs(back.speed))) };
    return { t: Math.max(0, wait, back.cum[m] - at) };
  }
  get watch() { const p = this.player; return p?.gone ? this.order.find(q => !q.gone) || p : p; } // whose car the cameras follow: yours, or the leader's once yours has been carried off
  // how far ahead (-) or behind (+) your best lap you are right now
  get delta() { const q = this.player, B = this.best?.marks; if (!B || !q.begun || q.done) return null; const M = this.track.marks, k = ((Math.floor(q.prog / (this.track.length / M)) % M) + M) % M; return k && q.marks[k] ? q.marks[k] - B[k] : null; }

  rescue(q, why = 'asked') {
    let s = q.s; for (let k = 0; k < 12 && this.cars.some(o => o !== q && !o.gone && Math.abs(near((o.s - s) / this.track.length * 6.2832, 0)) * this.track.length / 6.2832 < 1.4); k++) s -= 1.6; const lat = this.track.wallAt == null && q.ai ? clamp(this.track.line[q.i], -1.5, 1.5) : 0;
    const L = this.track.length; q.prog += s - q.s; q.s = (s % L + L) % L; this.put(q, s, lat); q.lat = lat; q.lost = q.stuck = q.over = q.off = 0; q.ghost = 1.6; if (q.me) { this.drop(); this.emit('rescue', { why }); }
  }

  // ---- computer drivers
  drive(q, h) {
    if (q.think > 0) { q.think -= h; return; } q.think = 1 / 60; const T = this.track, n = T.n, C = q.cmd, v = Math.max(0, q.speed), lv = this.level, at = m => (q.i + Math.round(m / T.step) + n) % n; if (q.out) { C.thr = 0; C.brake = v > 3 ? 0.5 : 0; if (q.ghost < 5) { q.gone = true; q.rpm = q.skid = q.scrape = 0; } } // rolls to a stop, then the marshals carry it off
    q.wob += 1 / 60; const lim = T.hw - 0.55; let side = 0, slow = 1e9, busy = false; q.draft = 0;
    for (const o of this.cars) { // look for someone in the way, or someone to follow for a tow
      if (o === q || o.gone || o.ghost > 0) continue; let gap = o.s - q.s; if (gap > T.length / 2) gap -= T.length; if (gap < -T.length / 2) gap += T.length; if (gap > 0.8 && gap < 9 && v > 12 && Math.abs(o.lat - q.lat) < 0.8) q.draft = Math.max(q.draft, 1 - gap / 9); const len = q.spec.size[2] + o.spec.size[2], dl = o.lat - q.lat, close = v - o.speed;
      if (gap > 0 && gap < len + 1.2 + v * 0.55 && Math.abs(dl) < 1.5) { if (Math.abs(dl) < 0.72 && gap < len + 0.35 + Math.max(0, close) * lv.go * 1.6) slow = Math.min(slow, o.speed - 0.2 + gap * 0.4); if (close > -0.6 && !busy) { busy = true; const L = o.lat - 1.05, R = o.lat + 1.05, w = T.line[at(v * 0.6)]; side = R > lim ? L : L < -lim ? R : Math.abs(L - w) + (q.passT > 0 && q.side > 0 ? 1.5 : 0) < Math.abs(R - w) + (q.passT > 0 && q.side < 0 ? 1.5 : 0) ? L : R; if (q.passT <= 0) q.side = side > o.lat ? 1 : -1; q.passT = 0.8; } }
      else if (Math.abs(gap) <= len + 0.1 && Math.abs(dl) < 1.0) { busy = true; side = q.lat + (dl > 0 ? -0.55 : 0.55); q.passT = 0.4; } // someone alongside: leave room
    }
    q.passT -= 1 / 60; const look = 1.3 + v * (q.spec.drifts ? 0.3 : 0.25), j = at(look), wander = Math.sin(q.wob * 0.7) * Math.sin(q.wob * 0.23 + q.n) * lv.miss, goal = clamp(busy ? side : q.done ? (T.line[j] > 0 ? -lim : lim) : T.line[j] + wander, -lim, lim); // once home, keep out of the way of those still racing
    q.aim += clamp(goal - q.aim, -0.055, 0.055) * (this.t < 2 && q.prog < 6 ? 0.4 : 1); if (!q.set) { q.aim = q.lat; q.set = true; }
    T.point(q.s + look, q.aim, a); const dx = a.x - q.pos.x, dz = a.z - q.pos.z, eta = near(Math.atan2(dx, -dz), q.heading), ask = Math.atan(2 * q.L * Math.sin(eta) / Math.hypot(dx, dz)) * (1 + v * v * 0.0011); // point the wheels at a spot up the road
    const max = Math.min(q.spec.steer, Math.atan(q.L * q.spec.grip[T.def.surface] * 10.3 / Math.max(v * v, 1)) + q.spec.peak * 0.75); C.steer = clamp(ask / max, -1, 1); C.hand = 0; if (q.out) return; if (this.home && q.done && q.lapT > 6) { C.thr = 0; C.brake = v > 1 ? 0.4 : 0; return; }
    const want = Math.min(q.sp[at(v * 0.1)] * (busy ? 0.985 : 1), q.sp[at(v * 0.22)] + 1.2, slow) * (q.done ? 0.55 : 1) * (q.off > 0.3 ? 0.75 : 1), e = want - v; C.thr = e > 0 ? clamp(e * 0.7 + 0.12, 0, lv.thr) : 0; C.brake = e < -0.5 ? clamp(-e * 0.4, 0, 1) : 0; if (q.airT > 0.05) { C.thr = 0.35; C.brake = 0; } if (Math.abs(q.slide) > 0.5) C.thr *= 0.4;
    q.stuck = v < 0.8 && this.phase === 'run' ? q.stuck + 1 / 60 : 0; if (q.stuck > 2.2) this.rescue(q, 'stuck');
  }
  // for drivers who ask for full help: brakes in time for the corner ahead
  coach(cmd) { const q = this.player, T = this.track, v = q.speed, w = q.sp[(q.i + Math.round(v * 0.16 / T.step)) % T.n] * 0.94; if (v > w && q.lat < T.hw + 1) { cmd.thr = 0; cmd.brake = Math.max(cmd.brake, clamp((v - w) * 0.35, 0, 0.9)); return true; } return false; }

  // ---- contact with walls, trackside things and each other
  bump(q, nx, nz, deep, at, soft = 0.25) { // push the car along (nx, nz), out of what it hit
    q.pos.x += nx * deep; q.pos.z += nz * deep; const rx = at.x - q.pos.x, rz = at.z - q.pos.z, wy = q.w.y, vx = q.vel.x + wy * rz, vz = q.vel.z - wy * rx, vn = vx * nx + vz * nz; if (vn >= 0) return 0; const m = q.spec.mass, I = q.I[1], ln = rz * nx - rx * nz, j = -(1 + soft) * vn / (1 / m + ln * ln / I * 0.55);
    q.vel.x += nx * j / m; q.vel.z += nz * j / m; q.w.y += ln * j / I * 0.45; const tx = -nz, tz = nx, vt = vx * tx + vz * tz, fr = clamp(-vt * m * 0.35, -0.22 * j, 0.22 * j); q.vel.x += tx * fr / m; q.vel.z += tz * fr / m; return -vn;
  }
  hit(q, power, x, z, what) { if (power > 0.8 && q.touch <= 0) { q.touch = 0.18; this.emit('hit', { car: q, power, x, z, what }); if (q.me && power > 1.6) this.drop(); } else if (power > 0) q.scrape = 1; }
  edges(q) {
    const T = this.track, [hx, , hz] = q.spec.size;
    if (T.wallAt != null && Math.abs(q.lat) > T.wallAt - 0.8) for (const [x, z] of [[-hx, -hz], [hx, -hz], [-hx, hz], [hx, hz]]) { a.set(x, 0, z).applyQuaternion(q.q).add(q.pos); const p = T.project(a.x, a.z, q.i, 10, P), d = Math.abs(p.lat) - T.wallAt; if (d > 0) { const g = -Math.sign(p.lat); this.hit(q, this.bump(q, -T.tz[p.i] * g, T.tx[p.i] * g, Math.min(d, 0.5), a), a.x, a.z, 'wall'); } }
    if (T.solids.length && (q.wide > T.hw - 1 || q.wide == null)) T.near(q.pos.x, q.pos.z, o => { if (Math.hypot(o.x - q.pos.x, o.z - q.pos.z) > o.r + 0.8 || q.pos.y > o.y + o.h) return; for (const k of [-0.6, 0, 0.6]) { a.set(0, 0, k * hz).applyQuaternion(q.q).add(q.pos); const dx = a.x - o.x, dz = a.z - o.z, d = Math.hypot(dx, dz), over = o.r + hx - d; if (over > 0 && d > 1e-4) { const soft = o.kind === 'bale' || o.kind === 'tyres'; this.hit(q, this.bump(q, dx / d, dz / d, over, a, soft ? 0.05 : 0.3), a.x, a.z, o.kind); if (soft) { q.vel.x *= 0.985; q.vel.z *= 0.985; } } } });
  }
  contact() {
    const C = this.cars; for (let i = 0; i < C.length; i++) for (let j = i + 1; j < C.length; j++) {
      const A = C[i], B = C[j]; if (A.gone || B.gone || A.ghost > 0 || B.ghost > 0 || (A.pos.x - B.pos.x) ** 2 + (A.pos.z - B.pos.z) ** 2 > 1.5 || Math.abs(A.pos.y - B.pos.y) > 0.32) continue; const ha = A.spec.size[2], hb = B.spec.size[2], rad = (A.spec.size[0] + B.spec.size[0]) * 0.98; let deep = 0, best = null;
      for (const u of [-0.55, 0, 0.55]) { a.set(0, 0, u * ha * 1).applyQuaternion(A.q).add(A.pos); for (const v of [-0.55, 0, 0.55]) { b.set(0, 0, v * hb).applyQuaternion(B.q).add(B.pos); const dx = a.x - b.x, dz = a.z - b.z, d = Math.hypot(dx, dz); if (rad - d > deep && d > 1e-4) { deep = rad - d; best = [dx / d, dz / d, (a.x + b.x) / 2, (a.z + b.z) / 2]; } } } if (!best) continue;
      const [nx, nz, x, z] = best, M = A.spec.mass + B.spec.mass, wa = B.spec.mass / M; A.pos.x += nx * deep * wa; A.pos.z += nz * deep * wa; B.pos.x -= nx * deep * (1 - wa); B.pos.z -= nz * deep * (1 - wa);
      const vn = (A.vel.x - B.vel.x) * nx + (A.vel.z - B.vel.z) * nz; if (vn >= 0) continue; const J = -1.25 * vn * A.spec.mass * wa; for (const [q, g] of [[A, 1], [B, -1]]) { q.vel.x += nx * g * J / q.spec.mass; q.vel.z += nz * g * J / q.spec.mass; const rx = x - q.pos.x, rz = z - q.pos.z; q.w.y += clamp((rz * nx - rx * nz) * g * J / q.I[1] * 0.3, -1.4, 1.4); }
      if (A.me || B.me) this.hit(A.me ? A : B, -vn, x, z, 'car');
    }
    const p = this.player; if (C.length > 1 && !p.done) { p.draft = 0; for (const o of C) { if (o === p || o.gone) continue; let g = o.s - p.s; if (g < 0) g += this.track.length; if (g > 0.8 && g < 9 && Math.abs(o.lat - p.lat) < 0.8 && p.speed > 12) p.draft = Math.max(p.draft, 1 - g / 9); } }
  }

  // ---- drift score
  scoring(h) {
    const q = this.player, S = this.score; if (q.done || !q.begun) return; const ang = Math.abs(q.slide) * 57.3, v = q.vel.length(), good = q.onGround && v > 5 && ang > 14 && ang < 100 && q.speed > 0 && Math.abs(q.lat) < this.track.hw + 0.6;
    if (good) { S.run += Math.min(ang, 70) * v * 0.32 * h * S.mult; S.chain += h; S.hold = 1.1; S.mult = Math.min(5, 1 + Math.floor(S.chain / 1.6)); S.angle = ang; } else if (S.run > 0 && (S.hold -= h) <= 0) this.bank(); if (!good) S.angle = 0; if (S.run && (ang > 115 || Math.abs(q.lat) > this.track.hw + 1.5)) this.drop();
  }
  bank() { const S = this.score, r = Math.round(S.run); if (r > 0) { S.total += r; S.lap += r; S.best = Math.max(S.best, r); if (r > 60) this.emit('bank', { points: r, mult: S.mult }); } S.run = S.chain = 0; S.mult = 1; }
  drop() { const S = this.score; if (this.kind === 'drift' && S?.run > 40) this.emit('drop', { points: Math.round(S.run) }); if (S) { S.run = S.chain = 0; S.mult = 1; } }
}
