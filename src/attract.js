// The aircraft flying behind the start menu. It follows a set loop over the field and banks into the turns, so it can never crash.
import * as THREE from 'three';
const LOOP = [[-125, 17, -52], [-55, 8, -12], [40, 8, -10], [118, 17, -42], [112, 30, -112], [10, 24, -138], [-95, 26, -118]];
const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), mx = new THREE.Matrix4(), roll = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), a = V(), b = V(), right = V(), up = V(), back = V();

export class Attract {
  constructor() { this.curve = new THREE.CatmullRomCurve3(LOOP.map(p => new THREE.Vector3(...p)), true, 'centripetal'); this.curve.arcLengthDivisions = 600; this.len = this.curve.getLength(); this.on = false; this.u = 0.1; }
  // looks like an aircraft to the model and the sound: surfaces, motor, airspeed
  start(spec) { this.on = true; this.bank = 0; this.t = 0; Object.assign(this, { spec, pos: this.pos || V(), vel: V(), air: V(), q: this.q || new THREE.Quaternion(), surf: { ail: 0, elev: 0, rud: 0, flap: 0 }, rpm: 0.6, onGround: false, crashed: false, held: false, speed: spec.cruise * 0.72 }); this.step(0); }
  step(dt) {
    this.t += dt; this.u = (this.u + this.speed * dt / this.len) % 1; const c = this.curve, h = 5 / this.len;
    c.getPointAt(this.u, this.pos); c.getTangentAt((this.u - h + 1) % 1, a); c.getTangentAt((this.u + h) % 1, b);
    let turn = Math.atan2(b.x, -b.z) - Math.atan2(a.x, -a.z); turn = Math.atan2(Math.sin(turn), Math.cos(turn)) / 10 * this.speed; // rad/s
    const want = THREE.MathUtils.clamp(Math.atan(turn * this.speed / 9.81), -1.1, 1.1), was = this.bank; this.bank += (want - this.bank) * (dt ? 1 - Math.exp(-dt * 2.2) : 1);
    back.addVectors(a, b).normalize(); this.vel.copy(back).multiplyScalar(this.speed); back.negate(); right.crossVectors(UP, back).normalize(); up.crossVectors(back, right);
    this.q.setFromRotationMatrix(mx.makeBasis(right, up, back)).multiply(roll.setFromAxisAngle(Z, -this.bank)); this.air.set(0, 0, -this.speed);
    this.surf.ail = dt ? THREE.MathUtils.clamp((this.bank - was) / dt * 0.25, -0.3, 0.3) : 0; this.surf.elev = -0.12 * Math.abs(this.bank);
  }
  // swings slowly round the aircraft, always from slightly above
  camera(cam, height) {
    const s = this.spec.wing.span, r = s * 1.5 + 2.2, d = Math.atan2(this.vel.x, -this.vel.z), k = d + Math.PI * 0.8 + Math.sin(this.t * 0.11) * 1.25;
    cam.position.set(this.pos.x + Math.sin(k) * r, this.pos.y + 0.7 + Math.sin(this.t * 0.17) * 0.5, this.pos.z - Math.cos(k) * r); cam.position.y = Math.max(cam.position.y, height(cam.position.x, cam.position.z) + 1);
    cam.lookAt(this.pos.x, this.pos.y + 0.1, this.pos.z);
  }
}
