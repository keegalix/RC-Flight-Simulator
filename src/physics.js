// Six-degree-of-freedom flight model. Each surface is split into panels that see their own local airflow
// (motion + rotation + wind + propwash), so stalls, spins, adverse yaw, hovering and knife-edge emerge naturally.
import { Vector3, Quaternion } from 'three';

const RHO = 1.225, G = 9.81;
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const v1 = new Vector3(), v2 = new Vector3(), v3 = new Vector3();

export class Sim {
  constructor(spec, env) {
    this.spec = spec; this.env = env;
    this.pos = new Vector3(); this.vel = new Vector3(); this.q = new Quaternion(); this.w = new Vector3();
    this.F = new Vector3(); this.M = new Vector3(); this.air = new Vector3(); this.wind = new Vector3(); this.qi = new Quaternion();
    this.surf = { ail: 0, elev: 0, rud: 0, flap: 0, brake: 0 }; this.gear = 1; this.gearAuto = true; // gear: 1 is down and locked, 0 is folded away
    this.cmd = { roll: 0, pitch: 0, yaw: 0, thr: 0, flap: 0, brake: 0, trimP: 0, trimR: 0, assist: 'expert', panic: false, agile: false, dive: false, gear: 1 };
    this.t = 0; this.rpm = 0; this.clWing = 0; this.trim = 0; this.onEvent = () => {};
    this.buildPanels();
    this.solveTrim();
    this.reset(0, 0, 0);
  }

  buildPanels() {
    const s = this.spec, P = [];
    const lifting = (w, n, kind) => {
      const S = w.span * (w.root + w.tip) / 2, AR = w.span ** 2 / S, cla = 2 * Math.PI * AR / (AR + 2.4);
      for (const side of [-1, 1]) for (let i = 0; i < n; i++) {
        const a = i / n, b = (i + 1) / n, m = (a + b) / 2, x = m * w.span / 2, c = w.root + (w.tip - w.root) * m;
        const inc = w.inc - w.washout * m;
        const e = new Vector3(Math.cos(w.dihedral), side * Math.sin(w.dihedral), 0);
        const f = new Vector3(0, Math.sin(inc), -Math.cos(inc));
        const cover = r => r ? clamp((Math.min(b, r[1]) - Math.max(a, r[0])) / (b - a), 0, 1) * 0.9 * Math.sqrt(r[2]) : 0;
        const wash = s.propR ? (kind === 'tail' ? 1 : clamp((s.propR * 1.25 - a * w.span / 2) / ((b - a) * w.span / 2), 0, 1)) : 0;
        P.push({
          kind, side, r: new Vector3(side * x, w.y + x * Math.tan(w.dihedral), w.z0 + w.sweep * m + c * 0.25),
          f, n: new Vector3().crossVectors(e, f).normalize(), S: c * w.span / 2 / n, AR, cla,
          a0: 2 * w.camber, stall: w.stall + side * 0.004, ail: kind === 'wing' ? cover(w.ail) : 0, flap: kind === 'wing' ? cover(w.flap) : 0,
          elev: kind === 'tail' ? 0.9 * Math.sqrt(w.ctl) : 0, rud: 0, wash,
        });
      }
    };
    lifting(s.wing, 5, 'wing');
    lifting(s.tail, 1, 'tail');
    const f = s.fin, AR = 1.6 * f.span / ((f.root + f.tip) / 2), up = x => new Vector3(...x);
    for (let i = 0; i < 2; i++) {
      const m = (i + 0.5) / 2, c = f.root + (f.tip - f.root) * m;
      P.push({ kind: 'fin', side: 0, r: up([0, f.y + m * f.span, f.z0 + f.sweep * m + c * 0.25]), f: up([0, 0, -1]), n: up([1, 0, 0]), S: c * f.span / 2, AR, cla: 2 * Math.PI * AR / (AR + 2.4), a0: 0, stall: f.stall, ail: 0, flap: 0, elev: 0, rud: 0.9 * Math.sqrt(f.ctl), wash: s.propR ? 0.9 : 0 });
    }
    P.push({ kind: 'side', side: 0, r: up([0, 0.02, s.side.z]), f: up([0, 0, -1]), n: up([1, 0, 0]), S: s.side.area, AR: 0.6, cla: 1.2, a0: 0, stall: 0.6, ail: 0, flap: 0, elev: 0, rud: 0, wash: s.propR ? 0.5 : 0 });
    this.panels = P;
    this.wingS = s.wing.span * (s.wing.root + s.wing.tip) / 2;
    this.wingAR = s.wing.span ** 2 / this.wingS;
    this.vStall = Math.sqrt(2 * s.mass * G / (RHO * this.wingS * 1.15));
    this.reach = Math.hypot(s.wing.span / 2, 0.9);
  }

  // Fill F and M (body frame) from air-relative body velocity `air`.
  aero(agl = 99) {
    const { spec: s, F, M, w, air, surf } = this;
    F.set(0, 0, 0); M.set(0, 0, 0);
    const vAx = -air.z, n = this.rpm;
    let T = s.thrust * (n * n - n * Math.max(vAx, -5) / s.vPitch);
    if (T < 0) T = Math.max(T, -0.05 * s.thrust);
    this.thrust = T;
    let washV = 0;
    if (s.propR) {
      const A = Math.PI * s.propR ** 2, va = Math.max(vAx, 0);
      washV = T > 0 ? (Math.sqrt(va * va + 2 * T / (RHO * A)) - va) * 0.8 : 0;
      M.z += T * s.propR * 0.045;                       // torque reaction
    }
    this.washV = washV;
    F.z -= T;
    const eps = clamp(2 * this.clWing / (Math.PI * this.wingAR), -0.15, 0.15);
    const ge = clamp(agl / (s.wing.span * 0.6), 0.45, 1); // less induced drag close to the ground
    let clSum = 0, stSum = 0, wn = 0;
    for (const p of this.panels) {
      const vr = v1.crossVectors(w, p.r).add(air);
      if (p.wash) vr.z -= washV * p.wash;
      const u = vr.dot(p.f), h = vr.dot(p.n), V2 = u * u + h * h;
      if (V2 < 0.01) continue;
      const V = Math.sqrt(V2);
      let a = Math.atan2(-h, u);
      if (p.kind === 'tail') a -= eps;
      const d = p.elev ? surf.elev : p.rud ? surf.rud : 0;
      let dl = p.elev * d + p.rud * d - p.side * p.ail * surf.ail + p.flap * surf.flap;
      const lin = a + p.a0 + dl;
      const st = 1 / (1 + Math.exp(-clamp((Math.abs(a + 0.35 * dl) - p.stall) / 0.035, -30, 30)));
      const plate = a + 0.6 * dl;
      const cl = (1 - st) * p.cla * lin + st * 1.15 * Math.sin(2 * plate);
      const cdA = 0.012 + cl * cl / (Math.PI * 0.85 * p.AR) * ge + 0.25 * dl * dl;
      const cd = (1 - st) * cdA + st * (0.03 + 1.7 * Math.sin(plate) ** 2);
      const Q = 0.5 * RHO * V * p.S;
      // lift is perpendicular to the local flow, drag opposes it
      const kf = Q * (-cl * h - cd * u), kn = Q * (cl * u - cd * h);
      v2.copy(p.f).multiplyScalar(kf).addScaledVector(p.n, kn);
      F.add(v2); M.add(v3.crossVectors(p.r, v2));
      if (p.kind === 'wing') { clSum += (1 - st) * cl; stSum += st; wn++; }
    }
    this.clWing = wn ? clSum / wn : 0; this.stalled = wn ? stSum / wn : 0;
    F.addScaledVector(air, -0.5 * RHO * (s.cda * (1 + (s.retract ? 0.35 * this.gear : 0)) + (s.airbrake || 0) * surf.brake) * air.length());
  }

  // Find elevator offset that flies hands-off at cruise speed.
  solveTrim() {
    const s = this.spec, x = [0.04, 0, 0.55];
    const res = y => {
      this.air.set(0, -s.cruise * Math.sin(y[0]), -s.cruise * Math.cos(y[0]));
      this.w.set(0, 0, 0); Object.assign(this.surf, { ail: 0, elev: y[1], rud: 0, flap: 0, brake: 0 }); this.gear = 0; this.rpm = y[2];
      for (let i = 0; i < 6; i++) this.aero();
      const W = s.mass * G;
      return [(this.F.y - W * Math.cos(y[0])) / W, this.M.x / W * 5, (this.F.z + W * Math.sin(y[0])) / W];
    };
    for (let k = 0; k < 30; k++) {
      const r = res(x), J = [0, 1, 2].map(i => { const y = [...x]; y[i] += 1e-4; const q = res(y); return q.map((v, j) => (v - r[j]) / 1e-4); });
      const det3 = (a, b, c) => a[0] * (b[1] * c[2] - b[2] * c[1]) - b[0] * (a[1] * c[2] - a[2] * c[1]) + c[0] * (a[1] * b[2] - a[2] * b[1]);
      const D = det3(J[0], J[1], J[2]); if (Math.abs(D) < 1e-12) break;
      const dx = [det3(r, J[1], J[2]) / D, det3(J[0], r, J[2]) / D, det3(J[0], J[1], r) / D];
      for (let i = 0; i < 3; i++) x[i] -= clamp(dx[i], -0.1, 0.1);
    }
    this.trimAlpha = x[0]; this.trim = clamp(x[1], -0.3, 0.3); this.cruiseRpm = clamp(x[2], 0.2, 1);
  }

  reset(x, z, heading, air = null) {
    const s = this.spec;
    this.w.set(0, 0, 0); this.vel.set(0, 0, 0); this.crashed = false; this.airTime = 0; this.held = false; this.maxAgl = 0; this.rpm = 0;
    Object.assign(this.surf, { ail: 0, elev: this.trim, rud: 0, flap: 0, brake: 0 }); this.gear = this.cmd.gear = air && s.retract ? 0 : 1; this.gearAuto = true;
    this.q.setFromAxisAngle(v1.set(0, 1, 0), heading);
    const g = this.env.height(x, z);
    if (air) {
      this.pos.set(x, g + air, z); this.rpm = this.cruiseRpm;
      this.vel.set(0, 0, -s.cruise * 1.1).applyQuaternion(this.q);
      this.q.multiply(new Quaternion().setFromAxisAngle(v1.set(1, 0, 0), this.trimAlpha));
    } else if (s.handLaunch) {
      this.pos.set(x, g + 1.95, z); this.held = true;
      this.q.multiply(new Quaternion().setFromAxisAngle(v1.set(1, 0, 0), 0.14));
    } else {
      const [a, , c] = s.gear, ang = Math.atan2(a.p[1] - c.p[1], a.p[2] - c.p[2]);
      this.q.multiply(new Quaternion().setFromAxisAngle(v1.set(1, 0, 0), c.p[2] > 0 ? -Math.atan((c.p[1] - a.p[1]) / (a.p[2] - c.p[2])) : 0 * ang));
      let low = 1e9; for (const w of s.gear) low = Math.min(low, v1.fromArray(w.p).applyQuaternion(this.q).y);
      this.pos.set(x, g - low + 0.005, z);
    }
    this.measure();
  }

  throwIt() {
    if (!this.held) return;
    this.held = false; this.vel.set(0, 1.6, -this.vStall * 1.45).applyQuaternion(this.q);
  }

  measure() {
    const f = v1.set(0, 0, -1).applyQuaternion(this.q); this.pitch = Math.asin(clamp(f.y, -1, 1)); this.heading = Math.atan2(f.x, -f.z);
    const ry = v1.set(1, 0, 0).applyQuaternion(this.q).y, uy = v1.set(0, 1, 0).applyQuaternion(this.q).y;
    this.bank = Math.atan2(-ry, uy); this.upY = uy;
    this.agl = this.pos.y - this.env.height(this.pos.x, this.pos.z, this.pos.y);
  }

  // Turns stick commands into surface deflections, adding whatever stabilisation the skill level asks for.
  controls(dt) {
    const c = this.cmd, m = this.spec.max, w = this.w;
    let roll = c.roll + c.trimR, pitch = c.pitch + c.trimP, yaw = c.yaw;
    const p = -w.z, qr = w.x, r = -w.y, V = this.air.length(), slow = clamp(this.spec.cruise / Math.max(V, 4), 0.35, 1.6);
    if (c.panic || c.assist === 'beginner') {
      const hard = c.agile && !c.panic, tr = c.panic ? 0 : c.roll * (hard ? 1.22 : 0.9); // dogfights allow a steeper bank, with the elevator pulled to match
      let tp = c.panic ? 0.16 : c.pitch * 0.55 + 0.03;
      if (c.dive && !c.panic && c.pitch < 0) tp = Math.max(c.pitch * 0.95 + 0.03, -clamp((this.agl - 6) / 24, 0.08, 0.85)); // ground attack: dive steeply up high, flatten out near the ground
      if (this.airTime > 0.5) tp = Math.min(tp, (V / this.vStall - 1.12) * 1.1);
      const inv = this.upY < 0;
      roll = clamp(((tr - this.bank) * 1.5 - p * 0.16) * slow, -1, 1) + c.trimR;
      pitch = inv ? 0 : clamp(((tp - this.pitch) * 2.2 - qr * 0.22 + (1 - this.upY) * (hard ? 1.5 : 0.9)) * slow, -1, 1) + c.trimP;
      if (this.airTime < 0.3) pitch = c.pitch + c.trimP;
      yaw = clamp(c.yaw + (c.panic ? 0 : c.roll * 0.35) - r * 0.06, -1, 1);
    } else if (c.assist === 'sport') {
      roll -= p * 0.045 * slow; pitch -= qr * 0.05 * slow; yaw -= (r - Math.sin(this.bank) * 0.5) * 0.05 * slow;
    }
    const go = (k, target, rate) => { const s = this.surf; s[k] += clamp(target - s[k], -rate * dt, rate * dt); };
    go('ail', clamp(roll, -1, 1) * m.ail, 9);
    go('elev', this.trim - clamp(pitch, -1, 1) * m.elev, 9);
    go('rud', -clamp(yaw, -1, 1) * m.rud, 9);
    go('flap', c.flap * m.flap, 0.7); go('brake', this.onGround && !this.spec.retract ? 0 : c.brake, 3.5);
    if (this.spec.retract) this.legs(dt, V);
    this.rpm += (clamp(c.thr, 0, 1) - this.rpm) * Math.min(1, dt * this.spec.spool);
  }

  // Landing gear works itself until you use the switch: up once you are climbing away, down when you come in low and slow
  legs(dt, V) {
    const c = this.cmd, sink = this.vel.y; if (this.gearAuto && this.airTime > 0.8) { if (this.approach) c.gear = 1; else if (this.agl > 8 || (this.agl > 2.5 && sink > 1)) c.gear = 0; else if (this.agl < 7 && sink < 0.4 && V < this.vStall * (c.agile ? 1.4 : 2.2)) c.gear = 1; }
    if (this.onGround && this.gear > 0.9) c.gear = 1; this.gear += clamp(c.gear - this.gear, -1.3 * dt, 1.3 * dt); // cannot be folded while standing on it
  }

  step(dt) {
    if (this.crashed) return;
    this.t += dt;
    const { spec: s, pos, vel, q, w, F, M, env } = this;
    this.env.wind(pos, this.t, this.agl, this.wind);
    this.qi.copy(q).conjugate();
    this.air.copy(vel).sub(this.wind).applyQuaternion(this.qi);
    this.controls(dt);
    if (this.held) { this.measure(); return; }
    this.aero(this.agl);
    this.contacts(dt);
    if (this.crashed) return;
    // rotate
    const [Ix, Iy, Iz] = s.I;
    w.x += (M.x - (Iz - Iy) * w.y * w.z) / Ix * dt;
    w.y += (M.y - (Ix - Iz) * w.z * w.x) / Iy * dt;
    w.z += (M.z - (Iy - Ix) * w.x * w.y) / Iz * dt;
    w.clampLength(0, 30);
    const a = w.length() * dt;
    if (a > 1e-9) q.multiply(Q1.setFromAxisAngle(v1.copy(w).normalize(), a)).normalize();
    // translate
    F.applyQuaternion(q);
    vel.addScaledVector(F, dt / s.mass); vel.y -= G * dt;
    pos.addScaledVector(vel, dt);
    this.gForce = F.dot(v1.set(0, 1, 0).applyQuaternion(q)) / (s.mass * G);
    this.measure();
    if (this.onGround) { if (this.groundT > 0.4) { this.airTime = 0; this.maxAgl = 0; } }
    else { this.airTime += dt; this.maxAgl = Math.max(this.maxAgl, this.agl); }
  }

  contacts(dt) {
    const { spec: s, pos, vel, q, w, F, M, env } = this;
    const was = this.onGround; this.onGround = false;
    if (this.agl < this.reach + 0.3) {
      const rough = env.surface(pos.x, pos.z), k = s.mass * G / 0.02, c = 2 * Math.sqrt(k * s.mass) * 0.28;
      const hit = (r, wheel) => {
        const wr = C1.copy(r).applyQuaternion(q), gx = pos.x + wr.x, gz = pos.z + wr.z, d = env.height(gx, gz, pos.y + wr.y) - (pos.y + wr.y); // the third number tells a ship's deck from the water beside it
        if (d <= 0) return;
        const vp = C2.crossVectors(w, r).applyQuaternion(q).add(vel), sink = -vp.y;
        const limit = wheel ? s.tough : s.tough * 0.62, slide = Math.hypot(vp.x, vp.z);
        if (sink > limit || (!wheel && r.z < -0.3 && slide > 7 && this.pitch < -0.25) || d > 0.35) return this.crash(wheel ? 'Too hard on the wheels' : 'Hit the ground', vel.length());
        if (!was && wheel && this.airTime > 0.6) this.onEvent('touch', { sink: Math.max(0, -vel.y), speed: vel.length(), airTime: this.airTime, maxAgl: this.maxAgl });
        this.onGround = true;
        const N = clamp(k * d + c * sink, 0, s.mass * 160);
        const f = C3.set(0, 0, -1).applyQuaternion(q); f.y = 0; f.normalize();
        if (wheel?.steer) f.applyAxisAngle(UP, this.surf.rud / s.max.rud * 0.38 * clamp(1.4 - slide / 14, 0.25, 1));
        const vf = vp.x * f.x + vp.z * f.z, sx = -f.z, sz = f.x, vs = vp.x * sx + vp.z * sz;
        const rolling = wheel && wheel.r !== 0;
        const muF = rolling ? rough + (wheel.brake ? this.cmd.brake * 0.45 : 0) : 0.4, muS = rolling ? 0.75 : 0.4;
        const ff = -muF * N * vf / (Math.abs(vf) + 0.15), fs = -muS * N * vs / (Math.abs(vs) + 0.4);
        const f2 = C1.set(f.x * ff + sx * fs, N, f.z * ff + sz * fs).applyQuaternion(this.qi);
        F.add(f2); M.add(C2.crossVectors(r, f2));
      };
      if (this.gear > 0.85) for (const g of s.gear) { hit(C0.fromArray(g.p), g); if (this.crashed) return; }
      for (const h of s.hull) { hit(C0.fromArray(h), null); if (this.crashed) return; }
    }
    const why = env.obstacle?.(pos, s.wing.span * 0.32);
    if (why) return this.crash(why, vel.length());
    this.groundT = this.onGround ? (this.groundT || 0) + dt : 0;
  }

  crash(reason, speed) { this.crashed = true; reason = this.env.why?.(this.pos, reason) || reason; this.onEvent('crash', { reason, speed }); }
}
const Q1 = new Quaternion(), UP = new Vector3(0, 1, 0), C0 = new Vector3(), C1 = new Vector3(), C2 = new Vector3(), C3 = new Vector3();
