// What you see in a race besides the track: the cars, skid marks, dust and smoke, the ghost of your best lap, and the cameras.
import * as THREE from 'three';
import { buildCar } from './carmodels.js';
import { PAINTS } from './cars.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), t1 = V(), t2 = V(), t3 = V(), nrm = V(), UP = V(0, 1, 0), dq = new THREE.Quaternion(), rnd = k => (Math.random() - 0.5) * k;
const DUST = { tarmac: [0.93, 0.9, 0.86], concrete: [0.93, 0.91, 0.88], dirt: [0.8, 0.62, 0.4], gravel: [0.76, 0.69, 0.57], grass: [0.6, 0.6, 0.36] }, INK = { tarmac: [0.1, 0.09, 0.1, 0.42], concrete: [0.12, 0.11, 0.11, 0.4], dirt: [0.4, 0.26, 0.13, 0.4], gravel: [0.4, 0.33, 0.24, 0.42], grass: [0.36, 0.33, 0.16, 0.45] };
const MAXS = 7000, HEAD = [1, 0.93, 0.76], TAIL = [1, 0.1, 0.05];

export class RaceView {
  constructor(scene, puff, glow) {
    this.scene = scene; this.puff = puff; this.glow = glow; this.used = []; this.root = new THREE.Group(); this.at = V(); this.look = V(); this.eyeAt = V(); this.cam = { p: V(), init: false }; this.shake = 0;
    const g = this.skids = new THREE.BufferGeometry(); this.sp = new Float32Array(MAXS * 18); this.sc = new Float32Array(MAXS * 24); g.setAttribute('position', new THREE.BufferAttribute(this.sp, 3)); g.setAttribute('color', new THREE.BufferAttribute(this.sc, 4)); this.si = 0;
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3.7, polygonOffsetUnits: -6 })); m.frustumCulled = false; m.renderOrder = 2; this.root.add(m);
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 6, 32, 32, 32); r.addColorStop(0, 'rgba(38,32,40,.8)'); r.addColorStop(0.55, 'rgba(38,32,40,.6)'); r.addColorStop(1, 'rgba(38,32,40,0)'); x.fillStyle = r; x.fillRect(0, 0, 64, 64);
    this.shade = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3.8, polygonOffsetUnits: -7 }); this.plane = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); this.glass = new THREE.MeshBasicMaterial({ color: '#f6ecd2', transparent: true, opacity: 0.3, depthWrite: false });
  }
  // after dark: head and tail lamps on every car, a patch of light ahead of the others, and real headlights for you
  lamps(c, far, nrm, g) {
    const G = this.glow, m = c.model; if (!G.on) { if (m.pool) m.pool.visible = false; return; } const [w, h, l] = c.spec.size, stop = c.cmd?.brake > 0.1 ? 1 : 0.4; t3.set(0, 0, -1).applyQuaternion(c.q); const face = t2.copy(this.eyeAt).sub(c.pos).normalize().dot(t3), a = clamp(face * 1.5 + 0.1, 0, 1), b = clamp(-face * 1.5 + 0.25, 0, 1);
    for (const s of [-1, 1]) { if (a > 0) G.at(t1.set(s * w * 0.62, h * 0.55, -l - 0.02).applyQuaternion(c.q).add(c.pos), HEAD, 0.42, a); if (b > 0) G.at(t1.set(s * w * 0.66, h * 0.62, l + 0.02).applyQuaternion(c.q).add(c.pos), TAIL, 0.2 + 0.14 * stop, b * stop); }
    if (c.me) { G.spot(t1.set(0, h * 0.7, -l * 0.8).applyQuaternion(c.q).add(c.pos), t2.copy(t3).addScaledVector(UP, -0.07), 1.7, 30, 0.86); if (m.pool) m.pool.visible = false; return; }
    if (far > 70) { if (m.pool) m.pool.visible = false; return; } if (!m.pool) { m.pool = new THREE.Mesh(BEAM, this.beam ??= beamMat()); m.pool.renderOrder = 3; this.root.add(m.pool); } this.beam.opacity = G.k * 0.5; m.pool.visible = m.root.visible; m.pool.position.set(c.pos.x, g + 0.035, c.pos.z); m.pool.quaternion.setFromUnitVectors(UP, nrm).multiply(dq.setFromAxisAngle(UP, -c.heading));
  }
  setup(race, paint, ghost) {
    this.clear(); this.race = race; this.scene.add(this.root); const others = PAINTS.filter(p => p[0] !== paint).sort(() => Math.random() - 0.5), mine = PAINTS.find(p => p[0] === paint) || PAINTS[0], acc = p => ['cream', 'mustard', 'lime', 'sky', 'pink'].includes(p[0]) ? '#34466b' : ['orange', 'red', 'green', 'plum'].includes(p[0]) ? '#efe3c8' : '#e0a531';
    race.cars.forEach((c, i) => { const p = c.me ? mine : others[i % others.length], m = buildCar(c.spec, p[2], acc(p), c.me ? 1 : 2 + ((i * 7 + 5) % 97)); c.color = p[2]; c.model = m; m.shade = new THREE.Mesh(this.plane, this.shade); this.root.add(m.root, m.shade); this.used.push(m); c.last = [null, null, null, null]; });
    if (ghost?.length && race.kind === 'trial') this.setGhost();
    this.tape = ghost; this.rec = []; this.recT = 0; this.sp.fill(0); this.si = 0; this.skids.attributes.position.needsUpdate = true; this.cam.init = false; this.spot = null; this.update(0, V(0, 1, 0));
  }
  setGhost() { const m = this.ghost = buildCar(this.race.player.spec, '#efe3c8', '#e0a531', 0); m.root.traverse(o => { if (o.isMesh) { o.material = this.glass; o.castShadow = o.receiveShadow = false; } }); m.root.visible = false; this.root.add(m.root); this.used.push(m); }
  clear() { for (const m of this.used) { this.root.remove(m.root); if (m.shade) this.root.remove(m.shade); if (m.pool) this.root.remove(m.pool); } this.used = []; this.ghost = null; this.scene.remove(this.root); this.race = null; }

  update(dt, eye) {
    const R = this.race; if (!R) return; let wrote = false; this.eyeAt.copy(eye);
    for (const c of R.cars) {
      const m = c.model, far = c.pos.distanceTo(eye); m.root.visible = m.shade.visible = !c.gone && !(c.ghost > 0 && Math.floor(c.ghost * 9) % 2 && c.ghost < 5); if (c.gone) { if (m.pool) m.pool.visible = false; continue; } m.root.position.copy(c.pos); m.root.quaternion.copy(c.q); m.update(c, dt, far > 30);
      const g = R.track.height(c.pos.x, c.pos.z), up = c.pos.y - g - c.spec.cg; nrm.set(R.track.height(c.pos.x - 0.3, c.pos.z) - R.track.height(c.pos.x + 0.3, c.pos.z), 0.6, R.track.height(c.pos.x, c.pos.z - 0.3) - R.track.height(c.pos.x, c.pos.z + 0.3)).normalize(); m.shade.position.set(c.pos.x, g + 0.02, c.pos.z); m.shade.quaternion.setFromUnitVectors(UP, nrm).multiply(dq.setFromAxisAngle(UP, -c.heading)); const k = 1 + Math.max(0, up) * 0.7; m.shade.scale.set(c.spec.size[0] * 3.3 * k, 1, c.spec.size[2] * 2.8 * k); if (up > 1.4) m.shade.visible = false; this.lamps(c, far, nrm, g);
      if (!dt) continue; const fast = c.vel.length();
      c.wheels.forEach((h, i) => {
        const loose = h.surf !== 'tarmac' && h.surf !== 'concrete', lay = h.on && (h.slip > 0.3 || (loose && fast > 2 && c.me)), L = c.last[i];
        if (!lay) c.last[i] = null; else if (far < 90) { const w = c.spec.wheel * 0.42, sx = Math.cos(c.heading) * w, sz = Math.sin(c.heading) * w, n = [h.at.x - sx, h.at.y + 0.012, h.at.z - sz, h.at.x + sx, h.at.y + 0.012, h.at.z + sz]; if (!L) c.last[i] = n; else if ((n[0] - L[0]) ** 2 + (n[2] - L[2]) ** 2 > 0.03) { if ((n[0] - L[0]) ** 2 + (n[2] - L[2]) ** 2 < 2) { const j = this.si++ % MAXS; this.sp.set([L[0], L[1], L[2], L[3], L[4], L[5], n[0], n[1], n[2], L[3], L[4], L[5], n[3], n[4], n[5], n[0], n[1], n[2]], j * 18); const k = INK[h.surf], a = k[3] * (loose ? 0.35 + h.slip * 0.5 : clamp(h.slip, 0.3, 1)); for (let q = 0; q < 6; q++) this.sc.set([k[0], k[1], k[2], a], j * 24 + q * 4); wrote = true; } c.last[i] = n; } }
        if (far < 70 && h.on && !h.front) { const smoky = loose ? (h.slip * 0.8 + fast / 45) * (fast > 2.5 ? 1 : 0) : h.slip > 0.35 ? h.slip : 0; if (Math.random() < smoky * dt * (loose ? 34 : 46)) { const d = DUST[h.surf]; t1.copy(h.at); t1.y += 0.05; t2.copy(c.vel).multiplyScalar(loose ? 0.25 : 0.32).add(t3.set(rnd(1.2), 0.5 + Math.random() * 0.9, rnd(1.2))); this.puff(t1, t2, 0.13 + Math.random() * 0.1, 0.75, 0.7 + Math.random() * 0.8, d[0], d[1], d[2], loose ? 0.34 : 0.3 + h.slip * 0.15); } }
      });
      if (c.scrape && Math.random() < dt * 40 && far < 40) this.sparks(t1.copy(c.pos), 2);
    }
    if (wrote) { this.skids.attributes.position.needsUpdate = true; this.skids.attributes.color.needsUpdate = true; } this.shake = Math.max(0, this.shake - dt * 2.4);
    if (dt) this.playback(dt);
  }
  sparks(p, n) { for (let i = 0; i < n; i++) this.puff(p, t2.set(rnd(5), 1 + Math.random() * 2.5, rnd(5)), 0.045, 0, 0.3 + Math.random() * 0.25, 1, 0.78, 0.36, 1, 1); }
  hit(x) { const y = x.car.pos.y; t1.set(x.x, y, x.z); if (x.what === 'wall' || x.what === 'car') this.sparks(t1, clamp(x.power * 2, 3, 22)); else for (let i = 0; i < clamp(x.power * 3, 4, 26); i++) this.puff(t1, t2.set(rnd(4), Math.random() * 3, rnd(4)), 0.12, 0.3, 0.6 + Math.random() * 0.5, ...(x.what === 'bale' ? [0.86, 0.72, 0.38] : x.what === 'tyres' ? [0.3, 0.29, 0.3] : [0.66, 0.6, 0.45]), 0.7); if (x.car.me) this.shake = Math.min(1, this.shake + x.power * 0.09); }

  // your best lap is kept as positions ten times a second, and driven again beside you
  playback(dt) {
    const p = this.race.player; if (p.begun) { this.recT -= dt; if (this.recT <= 0) { this.recT += 0.1; this.rec.push([p.lapT, p.pos.x, p.pos.y, p.pos.z, p.q.x, p.q.y, p.q.z, p.q.w].map((v, i) => Math.round(v * (i > 3 ? 1e4 : 1e3)))); } }
    const T = this.tape, m = this.ghost; if (!m) return; const t = p.lapT * 1000; m.root.visible = false; if (!T || !p.begun || T.length < 3) return; let i = this.gi || 0; if (i >= T.length || T[i][0] > t) i = 0; while (i < T.length - 1 && T[i + 1][0] < t) i++; this.gi = i; if (i >= T.length - 1) return;
    const a = T[i], b = T[i + 1], f = clamp((t - a[0]) / (b[0] - a[0]), 0, 1); m.root.visible = true; m.root.position.set(a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f, a[3] + (b[3] - a[3]) * f).multiplyScalar(0.001); m.root.quaternion.set(a[4], a[5], a[6], a[7]).normalize().slerp(dq.set(b[4], b[5], b[6], b[7]).normalize(), f); if (m.root.position.distanceTo(p.pos) < 1.1) m.root.visible = false;
  }
  lap(rec) { const t = this.rec; this.rec = []; this.recT = 0; if (rec && t.length > 3) { this.tape = t; return t; } return null; }

  // ---- cameras
  camera(cam, dt, view, { back = false, menu = false, clock = 0, results = false } = {}) {
    const p = this.race.watch, T = this.race.track, S = p.spec, C = this.cam; if (this.watched !== p) { this.watched = p; C.init = false; } cam.up.set(0, 1, 0); cam.near = 0.12; let fov = 60; const g = q => T.height(q.x, q.z);
    if (menu) { const a = clock * 0.16 + 0.6, r = 2.15; cam.position.set(p.pos.x + Math.sin(a) * r, 0, p.pos.z + Math.cos(a) * r); cam.position.y = Math.max(g(cam.position) + 0.28, p.pos.y + 0.62 + Math.sin(a * 0.6) * 0.22); cam.lookAt(p.pos.x, p.pos.y + 0.05, p.pos.z); return 38; }
    if (results) { const a = clock * 0.2; t1.set(p.pos.x + Math.sin(a) * 4.2, 0, p.pos.z + Math.cos(a) * 4.2); t1.y = Math.max(g(t1) + 0.5, p.pos.y + 1.3); if (!C.init) { C.p.copy(t1); C.init = true; } C.p.addScaledVector(p.vel, dt); C.p.lerp(t1, 1 - Math.exp(-dt * 4)); C.p.y = Math.max(C.p.y, g(C.p) + 0.3); cam.position.copy(C.p); cam.lookAt(p.pos); return 46; }
    const v = Math.max(0, p.speed), sh = this.shake * 0.05;
    if (view === 'board') { cam.near = 0.03; t1.fromArray(S.eye).applyQuaternion(p.q); cam.position.copy(p.pos).add(t1); this.tilt ??= new THREE.Quaternion().copy(p.q); this.tilt.slerp(p.q, 1 - Math.exp(-dt * 22)); cam.quaternion.copy(this.tilt); if (back) cam.quaternion.multiply(dq.setFromAxisAngle(UP, Math.PI)); else cam.quaternion.multiply(dq.setFromAxisAngle(t2.set(1, 0, 0), -0.06)); fov = 76 + v * 0.35; }
    else if (view === 'pilot') { { const [x, y, z] = T.def.stand; cam.position.set(x, T.height(x, z) + y, z); } if (!C.init) { this.look.copy(p.pos); C.init = true; } this.look.lerp(p.pos, 1 - Math.exp(-dt * 12)); cam.lookAt(this.look); fov = clamp(2 * Math.atan(6.5 / cam.position.distanceTo(p.pos)) * 57.3, 7, 50); }
    else if (view === 'flyby') { // trackside: the next camera post takes over as you go past
      const gap = this.spot == null ? 99 : ((p.s - this.spot + T.length * 1.5) % T.length) - T.length / 2; if (this.spot == null || gap > 15 || gap < -48) { this.spot = p.s + 24; const k = T.k[Math.round(((this.spot % T.length) / T.step)) % T.n], side = Math.abs(k) > 0.01 ? -Math.sign(k) : Math.random() < 0.5 ? -1 : 1; T.point(this.spot, side * (T.wallAt ? T.wallAt + 1.2 : T.hw + 2.2), this.at); this.at.y += 1.5; } cam.position.copy(this.at); this.look.lerp(p.pos, C.init ? 1 - Math.exp(-dt * 16) : 1); C.init = true; cam.lookAt(this.look); fov = clamp(2 * Math.atan(2.5 / this.at.distanceTo(p.pos)) * 57.3, 12, 62); }
    else {
      t1.set(Math.sin(p.heading), 0, -Math.cos(p.heading)); if (v > 2.5) { t2.set(p.vel.x, 0, p.vel.z).normalize(); t1.lerp(t2, clamp((v - 2.5) / 5, 0, 1) * 0.5).normalize(); } if (!C.init) this.dir = Math.atan2(t1.x, -t1.z); let d = Math.atan2(t1.x, -t1.z) - this.dir; d = Math.atan2(Math.sin(d), Math.cos(d)); this.dir += d * (1 - Math.exp(-dt * 7)); const a = this.dir + (back ? Math.PI : 0), L = 2.15 + S.size[2] + v * 0.022, H = 0.86 + S.size[1] * 0.9;
      const hy = p.pos.y; if (!C.init) { this.hy = hy; C.init = true; } this.hy += (hy - this.hy) * (1 - Math.exp(-dt * 9)); cam.position.set(p.pos.x - Math.sin(a) * L, this.hy + H, p.pos.z + Math.cos(a) * L); cam.position.y = Math.max(cam.position.y, g(cam.position) + 0.42); cam.lookAt(p.pos.x + Math.sin(a) * 1.7, this.hy + 0.26, p.pos.z - Math.cos(a) * 1.7); fov = 58 + v * 0.62;
    }
    if (sh) { cam.position.x += rnd(sh); cam.position.y += rnd(sh); } if (this.race.kind && p.scrape && view !== 'pilot') cam.position.y += rnd(0.008); return fov;
  }
}
// the patch of light a car throws on the road: two soft lobes, brightest close to the bumper
const BEAM = new THREE.PlaneGeometry(3, 6.4).rotateX(-Math.PI / 2).translate(0, 0, -3.6);
function beamMat() { const w = 64, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), I = x.createImageData(w, h); for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const y = 1 - (j + 0.5) / h, u = (i + 0.5) / w - 0.5, r = 0.05 + y * 0.17, a = [-1, 1].reduce((n, s) => n + Math.exp(-(((u - s * (0.07 + y * 0.09)) / r) ** 2)), 0) * Math.min(1, y * 9) * (1 - y) ** 1.5 * Math.min(1, (0.5 - Math.abs(u)) * 9), k = (j * w + i) * 4; I.data[k] = 255; I.data[k + 1] = 236; I.data[k + 2] = 196; I.data[k + 3] = Math.min(255, a * 190); } x.putImageData(I, 0, 0); return new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, fog: false }); }
