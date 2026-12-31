// What you see in a dogfight: opponents, paintballs, missiles, flares, paint splats and the targeting display.
import * as THREE from 'three';
import { far } from './carrierview.js';
import { buildPlane } from './models.js';
import { toon, facet, PAL } from './style.js';
import { craftGlow } from './craftglow.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), rnd = k => (Math.random() - 0.5) * k;
const MINE = '#e0562a', THEIRS = '#2b8fb5', rgb = c => { const n = parseInt(c.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => v / 255); };
const RGB = { mine: rgb(MINE), theirs: rgb(THEIRS) }, team = c => c.foe ? RGB.theirs : RGB.mine, MAXB = 500, FONT = '"Barlow Condensed","Avenir Next Condensed","Arial Narrow",sans-serif';
const p1 = V(), p2 = V(), o = new THREE.Object3D(), look = V();
// heat, as seen after dark: [red, green, blue], above 1 for the really hot parts
const HOT = { mine: [1.1, 0.5, 0.2], theirs: [0.35, 0.8, 1.2], gun: [1.3, 0.85, 0.45], motor: [1.7, 1.05, 0.55], plume: [1, 0.46, 0.16], flare: [1.7, 1.35, 0.8], bomb: [0.75, 0.3, 0.12], boom: [1.7, 0.95, 0.42], hit: [1.3, 0.75, 0.35], engine: [0.42, 0.18, 0.07] };

export class FightView {
  constructor(scene, puff, glow) {
    this.scene = scene; this.puff = puff; this.glow = glow; this.t = 0; this.pool = new Map(); this.used = []; this.splats = []; this.screen = [];
    this.balls = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.11, 1), new THREE.MeshBasicMaterial(), MAXB); this.balls.frustumCulled = false; this.balls.count = 0; this.balls.setColorAt(0, new THREE.Color()); scene.add(this.balls);
    this.col = { mine: new THREE.Color(MINE), theirs: new THREE.Color(THEIRS) };
    this.missiles = Array.from({ length: 14 }, () => this.rocket()); this.flares = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 1), new THREE.MeshBasicMaterial({ color: '#fff3c4' }), 120); this.flares.frustumCulled = false; this.flares.count = 0; scene.add(this.flares);
  }
  rocket() {
    const g = new THREE.Group(), body = new THREE.Mesh(facet(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 8)).rotateX(Math.PI / 2), toon({ color: PAL.cream })), tip = new THREE.Mesh(facet(new THREE.ConeGeometry(0.05, 0.16, 8)).rotateX(-Math.PI / 2).translate(0, 0, -0.39), toon({ color: MINE }));
    g.add(body, tip); for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.012, 0.12).translate(0, 0, 0.25), tip.material); f.rotation.z = i * Math.PI / 4; if (i % 2 === 0) g.add(f); }
    g.tip = tip.material; g.visible = false; this.scene.add(g); return g;
  }
  setup(fight, model) {
    this.clear(); this.me = fight.player; this.player = model;
    for (const f of fight.foes) {
      let l = this.pool.get(f.spec.id); if (!l) this.pool.set(f.spec.id, l = []); let m = l.pop();
      if (!m) { m = buildPlane(f.spec); m.root.traverse(q => { q.castShadow = false; }); }
      m.id = f.spec.id; f.model = m; m.root.visible = true; this.scene.add(m.root); this.used.push(m);
    }
  }
  clear() {
    for (const s of this.splats) s.parent?.remove(s); this.splats = []; this.screen = [];
    for (const m of this.used) { this.scene.remove(m.root); this.pool.get(m.id).push(m); } this.used = [];
    this.balls.count = this.flares.count = 0; this.missiles.forEach(m => { m.visible = false; });
  }
  splat(model, spec, color, n) { // stick paint to the wing, top and bottom
    const w = spec.wing;
    for (let i = 0; i < n && this.splats.length < 160; i++) {
      const s = 0.05 + Math.random() * 0.85, side = Math.random() < 0.5 ? -1 : 1, x = s * w.span / 2, c = w.root + (w.tip - w.root) * s, r = 0.02 + Math.random() * 0.045, up = Math.random() < 0.65 ? 1 : -1;
      const g = new THREE.Mesh(SPLAT, this[color] ??= new THREE.MeshBasicMaterial({ color })); g.position.set(side * x, w.y + x * Math.tan(w.dihedral) + up * c * w.t * 0.42, w.z0 + w.sweep * s + c * (0.2 + Math.random() * 0.5)); g.scale.set(r, 0.008, r * (0.8 + Math.random() * 0.7)); g.rotation.y = Math.random() * 6; model.root.add(g); this.splats.push(g);
    }
  }
  burst(pos, c, n, size, speed, heat = 0) { for (let i = 0; i < n; i++) this.puff(pos, p1.set(rnd(speed), rnd(speed), rnd(speed)), size * (0.6 + Math.random() * 0.8), size * 1.6, 0.5 + Math.random() * 0.6, ...c, 0.85, heat); }
  boom(pos, size, life, reach) { this.glow.flash(pos, HOT.boom, size, life, reach); this.glow.flash(pos, HOT.plume, size * 1.8, life * 1.7); }
  event(e, x) {
    if (e === 'shot') { const b = this.fight?.balls.at(-1); if (b) this.glow.flash(b.pos, HOT.gun, 0.9, 0.06, x.by.foe ? 0 : 6); }
    else if (e === 'blast') { this.boom(p2.copy(x.pos).setY(x.pos.y + 1), 9, 0.5, 34); if (this.glow.on) this.burst(p2, [1, 0.55, 0.22], 26, 0.7, 17, 1); }
    if (e === 'hit') { const c = team(x.by), big = x.how === 'missile'; this.burst(x.pos, c, big ? 40 : 6, big ? 0.8 : 0.3, big ? 18 : 7, big ? 0.9 : 0.6); big ? this.boom(x.pos, 7, 0.45, 26) : this.glow.flash(x.pos, HOT.hit, 1.3, 0.14, 5); const m = x.craft.foe ? x.craft.model : this.player; if (x.craft.ground) return; this.splat(m, x.craft.spec, x.by.foe ? THEIRS : MINE, x.how === 'missile' ? 14 : 2); if (!x.craft.foe) this.blot(x.how === 'missile' ? 7 : 1); }
    else if (e === 'burst' && !x.craft) { this.burst(x.pos, team(x.m.by), 22, 0.6, 12, 0.9); this.boom(x.pos, 5.5, 0.4, 20); }
    else if (e === 'splat') { this.burst(x.pos, team(x.by), 2, 0.25, 2, 0.6); this.glow.flash(x.pos, HOT[x.by.foe ? 'theirs' : 'mine'], 0.7, 0.12); }
    else if (e === 'out' && x.craft.foe && !x.craft.ground) { this.burst(x.craft.pos, RGB.mine, 30, 0.9, 14, 0.8); this.boom(x.craft.pos, 6, 0.5, 24); }
    else if (e === 'down') { this.burst(p2.copy(x.craft.pos), [0.6, 0.55, 0.42], 26, 0.8, 9, 0.35); this.boom(p2, 6, 0.5, 26); x.craft.model.root.visible = false; }
  }
  blot(n) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.283, r = 0.62 + Math.random() * 0.34; this.screen.push({ x: 0.5 + Math.cos(a) * r * 0.5, y: 0.42 + Math.sin(a) * r * 0.4, s: 0.022 + Math.random() * 0.035, t: 3.2, d: Array.from({ length: 6 }, () => [rnd(2.6), rnd(2.6), 0.15 + Math.random() * 0.35]) }); } if (this.screen.length > 24) this.screen.splice(0, this.screen.length - 24); }

  update(fight, dt, eye) {
    const G = this.glow, k = G.k; this.fight = fight; this.t += dt; this.balls.material.color.setScalar(1 + k * (G.nv ? 2.4 : 0.8)); this.flares.material.color.set('#fff3c4').multiplyScalar(1 + k * (G.nv ? 2.4 : 0.6)); for (const c of [MINE, THEIRS]) if (this[c]) this[c].color.set(c).multiply(G.amb);
    if (G.on) this.heat(fight, eye);
    // far-off models are drawn up to 2.2 times larger, so you can still tell what they are and which way they are turning
    for (const f of fight.foes) { if (f.gone) continue; f.model.root.visible = !f.asleep; if (f.asleep) continue; f.model.root.scale.setScalar(clamp(f.pos.distanceTo(eye) / 22, 1, 2.2)); f.model.root.position.copy(f.pos); f.model.root.quaternion.copy(f.q); f.model.update(f, dt); craftGlow(G, f.model, f, f.spec, { t: this.t, scale: f.model.root.scale.x }); if (f.out && dt) this.puff(f.pos, p1.set(rnd(1), 1, rnd(1)), 0.5, 1.1, 1.8, ...RGB.mine, 0.6, 0.7); }
    let n = 0; for (const b of fight.balls) { if (n >= MAXB) break; o.position.copy(b.pos); o.scale.setScalar(1); if (k > 0.01) { o.lookAt(look.copy(b.pos).add(b.vel)); o.scale.z = 1 + k * 5; } o.updateMatrix(); this.balls.setMatrixAt(n, o.matrix); this.balls.setColorAt(n++, b.by.foe ? this.col.theirs : this.col.mine); } this.balls.count = n; this.balls.instanceMatrix.needsUpdate = true; this.balls.instanceColor.needsUpdate = true;
    this.missiles.forEach((g, i) => { const m = fight.missiles[i]; g.visible = !!m; if (!m) return; g.position.copy(m.pos); g.lookAt(look.copy(m.pos).sub(m.dir)); g.tip.color.copy(m.by.foe ? this.col.theirs : this.col.mine);
      if (dt) { const c = team(m.by), k = Math.min(6, Math.ceil(m.speed * dt / 0.35)); for (let j = 0; j < k; j++) this.puff(p2.copy(m.pos).addScaledVector(m.dir, -0.4 - j * m.speed * dt / k), p1.copy(m.dir).multiplyScalar(-2), 0.22, 0.5, 1.5, 0.45 + c[0] * 0.55, 0.45 + c[1] * 0.55, 0.45 + c[2] * 0.55, 0.5, 0.95); } }); o.rotation.set(0, 0, 0);
    n = 0; for (const f of fight.flares) { if (n >= 120) break; o.position.copy(f.pos); o.scale.setScalar(clamp(f.life, 0.2, 1) * (0.8 + Math.random() * 0.5)); o.updateMatrix(); this.flares.setMatrixAt(n++, o.matrix); if (dt) { this.puff(f.pos, p1.set(0, 0.3, 0), 0.5, 0.1, 0.14, 1, 0.8, 0.35, 0.8, 1); if (Math.random() < 0.6) this.puff(f.pos, p1.set(0, 0.5, 0), 0.22, 0.6, 1.4, 1, 0.97, 0.9, 0.4, 0.7); } } this.flares.count = n; this.flares.instanceMatrix.needsUpdate = true;
    for (const s of this.screen) s.t -= dt; this.screen = this.screen.filter(s => s.t > 0);
  }

  // everything warm: tracers, motors, flares, bombs on their way down and the engines on the ground
  heat(fight, eye) {
    const G = this.glow; let lit = 0;
    for (const b of fight.balls) { const c = b.by.foe ? HOT.theirs : HOT.mine; G.at(b.pos, c, 0.62); G.at(p1.copy(b.pos).addScaledVector(b.vel, -0.008), c, 0.42, 0.55); }
    for (const m of fight.missiles) { G.at(p1.copy(m.pos).addScaledVector(m.dir, -0.36), HOT.motor, 1.5 + Math.random() * 0.5); for (let i = 1; i < 4; i++) G.at(p1.addScaledVector(m.dir, -0.42), HOT.plume, 1.25 - i * 0.2, 0.95 - i * 0.2); if (lit < 3 && m.pos.distanceTo(eye) < 140) { lit++; G.put(m.pos.x, m.pos.y, m.pos.z, 11, 1.1, 0.62, 0.28); } }
    for (const f of fight.flares) { const a = clamp(f.life, 0.15, 1) * (0.85 + Math.random() * 0.3); G.at(f.pos, HOT.flare, 3 * a, a); if (lit < 5 && f.life > 0.4) { lit++; G.put(f.pos.x, f.pos.y, f.pos.z, 15, 0.8 * a, 0.62 * a, 0.34 * a); } }
    for (const b of fight.bombs || []) G.at(b.pos, HOT.bomb, 1.1, G.nv ? 1.6 : 1);
    for (const c of fight.ground || []) if (!c.out) { p1.copy(c.pos); if (c.yaw != null) { p1.x -= Math.sin(c.yaw) * 1.5; p1.z += Math.cos(c.yaw) * 1.5; } G.at(p1, HOT.engine, 1.3, G.nv ? 3 : 1); }
  }

  // ---- targeting display, drawn over the 3D view
  hud(x, fight, cam, W, H, { units, radar, sim, aiming, lens, blast = 8 }) {
    x.clearRect(0, 0, W, H); if (!fight.player) return; cam.updateMatrixWorld();
    if (lens) for (const s of this.screen) { x.globalAlpha = Math.min(1, s.t / 1.4) * 0.85; x.fillStyle = THEIRS; const r = s.s * Math.min(W, H); x.beginPath(); x.arc(s.x * W, s.y * H, r, 0, 7); for (const [a, b, c] of s.d) { x.moveTo(s.x * W + a * r, s.y * H + b * r); x.arc(s.x * W + a * r, s.y * H + b * r, r * c, 0, 7); } x.fill(); } x.globalAlpha = 1;
    const at = p => { p1.copy(p).applyMatrix4(cam.matrixWorldInverse); const back = p1.z > -0.1, d = -p1.z; p1.applyMatrix4(cam.projectionMatrix); return { x: (p1.x + 1) / 2 * W, y: (1 - p1.y) / 2 * H, on: !back && Math.abs(p1.x) < 1 && Math.abs(p1.y) < 1, back, px: H / (2 * Math.tan(cam.fov * Math.PI / 360) * Math.max(d, 0.1)) }; };
    const dist = d => far(d, units), line = (c, w) => { x.strokeStyle = 'rgba(30,38,40,.55)'; x.lineWidth = w + 2.5; x.stroke(); x.strokeStyle = c; x.lineWidth = w; x.stroke(); };
    const text = (t, a, b, size, c = '#fff', al = 'center') => { x.font = `700 ${size}px ${FONT}`; x.textAlign = al; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(30,38,40,.75)'; x.lineWidth = 3.5; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); };
    const me = fight.player, T = fight.target, RED = '#ff6a3a', live = !fight.over && !me.out;
    let fx = 0, fy = 1e9, fn = 0; for (const f of fight.friends) { // what you are protecting: how clean each one still is
      if (f.out) continue; const s = at(look.copy(f.pos).setY(f.pos.y + 1.6)); if (!s.on) continue; const y = s.y - clamp(1.2 * s.px, 6, 40), w = clamp(3.4 * s.px, 12, 40); fx += s.x; fy = Math.min(fy, y); fn++;
      x.fillStyle = 'rgba(30,38,40,.6)'; x.fillRect(s.x - w / 2 - 1, y - 4, w + 2, 6); x.fillStyle = f.hp < 40 ? RED : '#f6e3a8'; x.fillRect(s.x - w / 2, y - 3, w * f.hp / 100, 4);
    }
    if (fn) text(`Your ${fight.friends[0].spec.name.toLowerCase()}s`, fx / fn, fy - 15, 16, '#f6e3a8');
    for (const f of fight.targets) {
      const s = at(f.pos); if (!s.on) continue; const h = clamp(f.spec.wing.span * 0.75 * s.px, 13, 90), d = f.pos.distanceTo(me.pos);
      if (f !== T) { x.beginPath(); x.moveTo(s.x - 6, s.y - h - 9); x.lineTo(s.x, s.y - h - 3); x.lineTo(s.x + 6, s.y - h - 9); line('#fff', 2); text(dist(d), s.x, s.y - h - 19, 14); continue; }
      x.beginPath(); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const l = Math.max(6, h * 0.35); x.moveTo(s.x + a * h, s.y + b * (h - l)); x.lineTo(s.x + a * h, s.y + b * h); x.lineTo(s.x + a * (h - l), s.y + b * h); } line(me.lock.done ? RED : '#fff', 2.5);
      const ring = live && fight.weapon === 'missile' && me.lock.t > 0 ? h * 1.5 + (1 - me.lock.t) * 46 + 6 : 0; text(`${f.n}  ${f.spec.name}`, s.x, s.y - Math.max(h, ring) - 14, 19); text(f.jam > 0 ? 'Flares: lock blocked' : dist(d), s.x, s.y + h + 23, 16, f.jam > 0 ? '#ffd98a' : '#fff');
      const w = Math.max(44, h * 1.4); x.fillStyle = 'rgba(30,38,40,.6)'; x.fillRect(s.x - w / 2 - 1, s.y + h + 6, w + 2, 6); x.fillStyle = '#fff'; x.fillRect(s.x - w / 2, s.y + h + 7, w * f.hp / 100, 4);
      if (ring) { const r = ring; x.beginPath(); x.arc(s.x, s.y, r, -Math.PI / 2, -Math.PI / 2 + me.lock.t * Math.PI * 2); line(me.lock.done ? RED : '#ffd98a', 3.5); if (me.lock.done) text('Locked', s.x + r + 8, s.y, 20, RED, 'left'); }
    }
    if (live && aiming) {
      fight.nose(me, p2); const b = at(look.copy(me.pos).addScaledVector(p2, 130));
      if (!b.back) {
        if (fight.weapon === 'gun') { x.beginPath(); for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { x.moveTo(b.x + a * 6, b.y + c * 6); x.lineTo(b.x + a * 15, b.y + c * 15); } line('#fff', 2.5); }
        else if (fight.weapon === 'missile') { x.beginPath(); x.arc(b.x, b.y, Math.tan(0.4) * 130 * b.px * 0.98, 0, 7); x.setLineDash([10, 9]); x.strokeStyle = 'rgba(255,255,255,.6)'; x.lineWidth = 2; x.stroke(); x.setLineDash([]); }
      }
      if (fight.weapon === 'bomb' && fight.impact(me, p2)) { // where a bomb let go now would land, as a ring lying on the ground
        const hot = fight.targets.some(t => t.pos.distanceTo(p2) < blast * 0.55), c = me.bombs ? hot ? RED : '#ffd98a' : 'rgba(255,255,255,.55)', m = at(p2);
        x.beginPath(); let pen = false; for (let i = 0; i <= 28; i++) { const a = i / 28 * 6.2832, q = at(look.set(p2.x + Math.cos(a) * blast * 0.55, p2.y + 0.1, p2.z + Math.sin(a) * blast * 0.55)); if (q.back) { pen = false; continue; } pen ? x.lineTo(q.x, q.y) : x.moveTo(q.x, q.y); pen = true; } line(c, hot ? 4 : 2.5);
        if (!m.back) { x.beginPath(); x.arc(m.x, m.y, 2.5, 0, 7); x.fillStyle = c; x.fill(); if (hot && me.bombs) text('Drop', m.x, m.y + 30, 20, RED); }
      }
      if (fight.weapon === 'gun' && T) { // put the cross on this ring to hit
        const l = fight.lead(me.pos, me.vel, T, 95, p2), near = fight.leadT < 2, good = near && l.angleTo(fight.nose(me, look)) < fight.aim, q = at(look.copy(me.pos).addScaledVector(l, 130)); if (near && !q.back) { x.beginPath(); x.arc(q.x, q.y, 11, 0, 7); line(good ? RED : '#ffd98a', good ? 4 : 2.5); }
      }
    }
    for (const m of fight.incoming) { // where the missile is, or which way to look for it
      const s = at(m.pos), d = dist(m.pos.distanceTo(me.pos)); let { x: a, y: b } = s;
      if (!s.on) { let u = a - W / 2, v = b - H / 2; if (s.back) { u = -u; v = -v; } const k = 0.8 / Math.max(Math.abs(u) / (W / 2), Math.abs(v) / (H / 2), 1e-3); a = W / 2 + u * k; b = H / 2 + v * k; const t = Math.atan2(v, u); x.save(); x.translate(a, b); x.rotate(t); x.beginPath(); x.moveTo(20, 0); x.lineTo(-10, -13); x.lineTo(-10, 13); x.closePath(); x.restore(); x.fillStyle = RED; x.fill(); line('#fff', 2); }
      else { x.beginPath(); x.moveTo(a, b - 15); x.lineTo(a + 14, b + 10); x.lineTo(a - 14, b + 10); x.closePath(); line(RED, 3.5); }
      text(d, a, b + 28, 17, RED);
    }
    if (radar) { // nose-up radar, 400 m across the radius
      const R = 66, cx = 16 + R, cy = H - 16 - R, k = R / 400, c = Math.cos(sim.heading), s = Math.sin(sim.heading), put = p => { const dx = p.x - me.pos.x, dz = p.z - me.pos.z; let u = (dx * c + dz * s) * k, v = (dz * c - dx * s) * k; const l = Math.hypot(u, v), q = l > R - 6 ? (R - 6) / l : 1; return [cx + u * q, cy + v * q]; };
      x.fillStyle = 'rgba(16,28,38,.55)'; x.beginPath(); x.arc(cx, cy, R, 0, 7); x.fill(); x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1.5; x.beginPath(); x.arc(cx, cy, R / 2, 0, 7); x.moveTo(cx + R, cy); x.arc(cx, cy, R, 0, 7); x.stroke();
      x.fillStyle = '#fff'; x.beginPath(); x.moveTo(cx, cy - 7); x.lineTo(cx + 5, cy + 6); x.lineTo(cx - 5, cy + 6); x.fill();
      for (const f of fight.friends) { const [a, b] = put(f.pos); x.fillStyle = f.out ? 'rgba(255,255,255,.3)' : '#f6e3a8'; x.fillRect(a - 3.5, b - 3.5, 7, 7); }
      for (const f of fight.targets) { const [a, b] = put(f.pos); x.fillStyle = f === T ? RED : '#8fd0ea'; x.beginPath(); x.arc(a, b, f === T ? 5 : 4, 0, 7); x.fill(); if (f === T) { x.strokeStyle = '#fff'; x.lineWidth = 2; x.stroke(); } }
      for (const m of fight.incoming) { const [a, b] = put(m.pos); x.fillStyle = '#ffd98a'; x.fillRect(a - 3, b - 3, 6, 6); }
    }
  }
}
const SPLAT = new THREE.CylinderGeometry(1, 1, 1, 7);
