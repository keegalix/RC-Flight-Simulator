// Driving physics: a rigid body on four sprung wheels. Each tyre has a limited amount of grip to share between turning, driving and braking,
// so power slides, lift-off oversteer, handbrake turns and jumps all follow from that.
import { Vector3, Quaternion } from 'three';
const G = 9.81, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = () => new Vector3();
const up = V(), fw = V(), rt = V(), r = V(), v = V(), n = V(), f = V(), s = V(), F = V(), M = V(), t = V(), a = V(), dq = new Quaternion(), qi = new Quaternion(), UP = new Vector3(0, 1, 0);

// env: height(x, z) of the ground and grip(x, z), which names the surface there
export class Car {
  constructor(spec, env) {
    Object.assign(this, { spec, env, pos: V(), vel: V(), q: new Quaternion(), w: V(), air: V(), rpm: 0, gear: 1, crashed: false, held: false, assist: 'sport', cmd: { steer: 0, thr: 0, brake: 0, hand: 0 } });
    const { size: [hx, hy, hz], mass: m } = spec; this.I = [m * (hy * hy + hz * hz) / 3 * 1.25, m * (hx * hx + hz * hz) / 3 * 1.1, m * (hx * hx + hy * hy) / 3 * 1.6];
    this.L = spec.axle[1] - spec.axle[0]; this.k = m * G / 4 / spec.spring; this.c = 2 * Math.sqrt(this.k * m / 4) * 0.42; this.rest = spec.cg - spec.wheel + spec.spring; // spring length with the wheel hanging free
    this.wheels = [0, 1, 2, 3].map(i => ({ x: (i % 2 ? 1 : -1) * spec.track, z: spec.axle[i >> 1], front: i < 2, len: this.rest, comp: 0, spin: 0, slip: 0, load: 0, on: false, wet: 0, at: V(), surf: 'grass' }));
    const h = spec.cg; this.hull = [[-hx, h * 0.15, -hz], [hx, h * 0.15, -hz], [-hx, h * 0.15, hz], [hx, h * 0.15, hz], [0, -h * 0.45, 0], [-hx * 0.8, hy, -hz * 0.3], [hx * 0.8, hy, -hz * 0.3], [-hx * 0.8, hy, hz * 0.5], [hx * 0.8, hy, hz * 0.5]];
  }
  putAt(p, heading, pitch = 0) { this.pos.copy(p).y += this.spec.cg + 0.01; this.vel.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(UP, -heading); if (pitch) this.q.multiply(dq.setFromAxisAngle(a.set(1, 0, 0), pitch)); this.steer = 0; this.over = 0; this.rpm = 0; this.gear = 1; for (const w of this.wheels) { w.comp = this.spec.spring; w.slip = w.wet = 0; } this.measure(); }
  measure() { fw.set(0, 0, -1).applyQuaternion(this.q); up.set(0, 1, 0).applyQuaternion(this.q); rt.set(1, 0, 0).applyQuaternion(this.q); this.upY = up.y; this.heading = Math.atan2(fw.x, -fw.z); this.speed = this.vel.dot(fw); const l = this.vel.dot(rt); this.slide = Math.hypot(this.speed, l) > 1.5 ? Math.atan2(l, Math.abs(this.speed)) : 0; } // slide: angle between where it points and where it goes
  get grounded() { return this.wheels.some(w => w.on); }

  step(dt) {
    const { spec: S, pos, vel, q, w, cmd: c, env } = this; this.measure(); const sp = this.speed, av = Math.abs(sp), help = this.assist === 'beginner' ? 2 : this.assist === 'sport' ? 1 : 0, mu0 = S.grip[this.wheels[0].surf];
    // steering: the wheels turn at a real speed, and never much further than the tyres can use
    const useful = Math.atan(this.L * mu0 * G * 1.05 / Math.max(sp * sp, 1)) + S.peak * (help === 2 ? 0.75 : help ? 1.15 : 1.9), lim = Math.min(S.steer, S.drifts ? Math.max(useful, S.steer * (help === 2 ? 0.4 : 0.62)) : useful);
    let want = clamp(c.steer, -1, 1) * lim; if (sp > 2.5) { const catching = S.drifts ? (help === 2 ? 0.8 : help ? 0.72 : 0.45) : help === 2 ? 0.75 : help ? 0.45 : 0.1; want = clamp(want + this.slide * catching, -S.steer, S.steer); } // steer into a slide
    this.steer += clamp(want - this.steer, -7.5 * dt, 7.5 * dt);
    // engine: full push from a standstill, then limited by power. Brake at a standstill to reverse
    const thr = clamp(c.thr, 0, 1), brk = clamp(c.brake, 0, 1), back = brk > 0.05 && thr < 0.05 && sp < 0.6; let push = thr * Math.min(S.push, S.power / Math.max(av, 1)) * clamp((S.top - sp) * 0.8, 0, 1); if (back) push = -brk * S.push * 0.45 * clamp(6 + sp, 0, 1);
    const hold = back ? 0 : brk * S.brake * S.mass * G, idle = thr < 0.05 && brk < 0.05 ? S.mass * G * 0.035 : 0;
    F.set(0, -S.mass * G, 0); M.set(0, 0, 0); F.addScaledVector(vel, -S.drag * vel.length() * 0.6); const down = S.down * S.mass * G * (sp / 10) ** 2; F.addScaledVector(up, -down);
    let on = 0, slipMax = 0; this.skid = 0; const playful = S.drifts && (help < 2 || this.cpu || c.hand > 0.1 || Math.abs(this.slide) > 0.3); // with full help a drift car only lets go when you ask it to, with the handbrake
    for (const h of this.wheels) {
      r.set(h.x, 0, h.z).applyQuaternion(q); const px = pos.x + r.x, py = pos.y + r.y, pz = pos.z + r.z, g = env.height(px, pz); // spring top sits level with the centre of gravity
      n.set(g - env.height(px + 0.14, pz), 0.14, g - env.height(px, pz + 0.14)).normalize(); const face = Math.max(0.35, up.dot(n)), len = (py - g) * n.y / face - S.wheel, comp = this.rest - len, was = h.comp; h.on = comp > 0 && up.y > 0.1;
      if (!h.on) { h.comp = Math.max(0, comp); h.len = this.rest; h.load = 0; h.slip *= 1 - dt * 6; h.spin += dt * (sp / S.wheel + thr * 40 * (h.front ? S.drive : 1 - S.drive)); h.vf = sp; continue; }
      on++; h.comp = comp; h.len = Math.max(len, this.rest - S.travel); const N = clamp(this.k * comp + this.c * (comp > was ? 1 : 1.7) * clamp((comp - was) / dt, -4, 4) + (comp > S.travel ? this.k * 5 * (comp - S.travel) * (comp > was ? 1 : 0.2) : 0), 0, S.mass * G * 5); h.load = N;
      v.crossVectors(w, r).add(vel); h.at.set(px - up.x * (len + S.wheel), py - up.y * (len + S.wheel), pz - up.z * (len + S.wheel)); h.surf = env.grip(h.at.x, h.at.z);
      f.copy(fw); if (h.front) f.applyAxisAngle(up, -this.steer); f.addScaledVector(n, -f.dot(n)).normalize(); s.crossVectors(f, n); const vf = v.dot(f), vs = v.dot(s), cap = N * S.grip[h.surf] * (h.front ? 1 : S.tail), al = Math.atan2(vs, Math.abs(vf) + 0.7), x = Math.abs(al) / S.peak;
      let lat = x < 1 ? x * (2 - x) : 1 - (1 - S.slide) * clamp((x - 1) / 2.5, 0, 1), fx = push * (h.front ? S.drive : 1 - S.drive) / 2 - Math.sign(vf) * Math.min(1, Math.abs(vf) * 2) * (hold * (h.front ? 0.3 : 0.2) + idle / 4), spin = 0, room = 1;
      const useLat = cap * lat; if (help && !(playful && !h.front)) { const left = Math.sqrt(Math.max(0, cap * cap - useLat * useLat * (help === 2 ? 0.95 : 0.6))); fx = clamp(fx, -Math.max(left, cap * 0.35), Math.max(left, cap * 0.25)); } // traction control and anti-lock
      if (!h.front && c.hand > 0.1) { fx = -Math.sign(vf) * Math.min(1, Math.abs(vf)) * cap * 0.5 * c.hand; room = 1 - 0.52 * c.hand; spin = -c.hand; }
      else if (Math.abs(fx) > cap) { spin = Math.sign(fx) * clamp(Math.abs(fx) / Math.max(cap, 1) - 1, 0, 1.2); fx = Math.sign(fx) * cap * S.slide; room = S.drifts ? 0.62 : 0.5; } else room = Math.sqrt(Math.max(S.drifts ? 0.4 : 0.25, 1 - (fx / Math.max(cap, 1)) ** 2));
      const fy = -Math.sign(vs) * cap * lat * room; h.vf = vf; h.slip = Math.max(clamp((x - 1) / 1.6, 0, 1) * clamp(av / 5, 0, 1), Math.abs(spin) * clamp((av + 2) / 5, 0, 1)); slipMax = Math.max(slipMax, h.slip); if (h.slip > 0.25) this.skid += h.slip / 4;
      h.spin += dt * (spin < 0 ? 0 : vf / S.wheel + spin * 45);
      t.copy(n).multiplyScalar(N).addScaledVector(f, fx).addScaledVector(s, fy); F.add(t); a.copy(h.at).sub(pos).addScaledVector(up, (S.cg) * S.roll); M.add(r.crossVectors(a, t)); // acting a little above the ground keeps it from tipping over
    }
    // steadying: helps the car turn at the rate the front wheels ask for
    if (on > 1) { const ask = -clamp(sp * Math.tan(clamp(this.steer, -0.6, 0.6)) / this.L, -mu0 * G / Math.max(av, 2.5) * 1.15, mu0 * G / Math.max(av, 2.5) * 1.15), rate = w.dot(up), k = (S.drifts ? [0.6, 1.4, 2.6] : [1, 3.5, 7])[help]; M.addScaledVector(up, (ask - rate) * k * this.I[1] * clamp(av / 3, 0, 1) * (c.hand > 0.1 ? 0.2 : 1));
      const far = Math.abs(this.slide) - (help === 2 ? 0.62 : 0.85); if (help && far > 0 && sp > 2) M.addScaledVector(up, -Math.sign(this.slide) * far * 26 * this.I[1] - w.dot(up) * 2 * this.I[1]); } // help stops a slide before it becomes a spin
    else if (!on) { M.addScaledVector(rt, ((c.thr - c.brake) * [6, 4, 0][help] - w.dot(rt) * [3, 9, 13][help]) * this.I[0]); M.addScaledVector(fw, -w.dot(fw) * [2, 8, 12][help] * this.I[2]); M.addScaledVector(up, -w.dot(up) * [1.5, 4, 7][help] * this.I[1]); if (help) { t.crossVectors(up, UP); M.addScaledVector(t, (help === 2 ? 70 : 34) * this.I[0]); } } // in the air the throttle lifts the nose and the brake drops it, as in a real RC car
    // body against the ground
    for (const h of this.hull) { r.set(h[0], h[1], h[2]).applyQuaternion(q); const g = env.height(pos.x + r.x, pos.z + r.z), d = g - pos.y - r.y; if (d <= 0) continue; v.crossVectors(w, r).add(vel); const N = clamp(this.k * 2.4 * d - this.c * 1.6 * v.y, 0, S.mass * G * 6), l = Math.hypot(v.x, v.z) + 0.2; t.set(-v.x / l * N * 0.45, N, -v.z / l * N * 0.45); F.add(t); M.add(a.crossVectors(r, t)); if (d > 0.02 && l > 2) this.scrape = 1; }
    qi.copy(q).conjugate(); M.applyQuaternion(qi); w.applyQuaternion(qi); w.x += M.x / this.I[0] * dt; w.y += M.y / this.I[1] * dt; w.z += M.z / this.I[2] * dt; w.multiplyScalar(1 - dt * 0.35).clampLength(0, 16); w.applyQuaternion(q);
    const l = w.length() * dt; if (l > 1e-9) q.premultiply(dq.setFromAxisAngle(a.copy(w).normalize(), l)).normalize();
    vel.addScaledVector(F, dt / S.mass); if (on === 4 && thr < 0.03 && !back && av < 0.25) { vel.x *= 1 - dt * 12; vel.z *= 1 - dt * 12; w.multiplyScalar(1 - dt * 12); } pos.addScaledVector(vel, dt);
    const g = env.height(pos.x, pos.z) + 0.03; if (pos.y < g) { pos.y = g; if (vel.y < 0) vel.y = 0; } // never through the ground
    // revs, for the sound and the rev counter
    const band = S.top / S.gears; if (av > band * this.gear * 1.02 && this.gear < S.gears && on) this.gear++; else if (this.gear > 1 && av < band * (this.gear - 1) * 0.86) this.gear--; const lo = this.gear > 1 ? band * (this.gear - 1) * 0.62 : 0, rev = clamp(0.18 + 0.8 * (av - lo) / (band * this.gear - lo), 0.12, 1), free = slipMax > 0.3 && thr > 0.5 ? 0.3 * slipMax : 0;
    this.rpm += (clamp(on ? rev + free : 0.4 + thr * 0.6, 0.12, 1) - this.rpm) * Math.min(1, dt * 14); this.air.set(0, 0, -av); this.onGround = on > 0; this.airT = on ? 0 : (this.airT || 0) + dt; this.over = this.upY < 0.35 && vel.length() < 2.5 ? (this.over || 0) + dt : 0; this.drive = push;
  }
}
