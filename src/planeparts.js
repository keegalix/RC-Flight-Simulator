// Fine detail and working parts for the aircraft: panel lines, cockpits, folding landing gear, exhausts, air brakes, weapon doors and lights.
// Everything here only follows the state of the aircraft. Nothing in this file changes how it flies.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, PAL } from './style.js';
import { loft, Kit, tint, shade } from './kit.js';

export const skin = toon({ vertexColors: true, side: THREE.DoubleSide });
const inkMat = toon({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1.5, polygonOffsetUnits: -3 }), lampMat = new THREE.MeshBasicMaterial({ vertexColors: true }), white = new THREE.MeshBasicMaterial({ color: '#fffbe8' });
const add = (o, c, blend = THREE.AdditiveBlending) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: blend, depthWrite: false, side: THREE.DoubleSide }), flameA = add(0.5, '#ff8a3c'), flameB = add(0.75, '#ffd9a0');
const K = '#2e2b2b', TUB = '#26292b', STEEL = '#b3aca0', CHROME = '#d8d3c8', clamp = (x, a, b) => Math.min(b, Math.max(a, x)), I = new THREE.Quaternion(), V = (x, y, z) => new THREE.Vector3(x, y, z), ease = x => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };
const glasses = new Map(), glass = (c, o) => { const k = c + o; if (!glasses.has(k)) glasses.set(k, toon({ color: c, transparent: true, opacity: o, depthWrite: false })); return glasses.get(k); };
const mesh = (g, m = skin, live) => { const o = new THREE.Mesh(g, m); if (live) o.userData.live = true; return o; };
const group = (x, y, z) => { const g = new THREE.Group(); g.position.set(x, y, z); g.userData.live = true; return g; };

// ---- marks that follow the curve of a wing or fin. `at(s, c, up)` gives the point on its surface
export function ribbon(at, pts, colour, up = 1, wide = 0.0018) {
  const P = []; for (let i = 0; i < pts.length - 1; i++) { const [s0, c0] = pts[i], ds = pts[i + 1][0] - s0, dc = pts[i + 1][1] - c0, T = [0, 0.2, 0.4, 0.6, 0.8, 1]; if (dc) for (const k of at.knots || []) { const t = (k - c0) / dc; if (t > 0.001 && t < 0.999) T.push(t); } T.sort((a, b) => a - b).forEach((t, k) => { if (k || !i) P.push([s0 + ds * t, c0 + dc * t]); }); } // a point at every fold in the surface, so the line never dips under it
  const Q = P.map(p => at(p[0], p[1], up)), pos = [], col = [], c = new THREE.Color();
  for (let i = 0; i < Q.length - 1; i++) {
    const a = Q[i], b = Q[i + 1], t = V(b.x - a.x, 0, b.z - a.z).normalize(), w = V(t.z, 0, -t.x).multiplyScalar(wide / 2), q = [a.clone().add(w), a.clone().sub(w), b.clone().add(w), b.clone().sub(w)]; c.set(typeof colour === 'function' ? colour((P[i][0] + P[i + 1][0]) / 2, (P[i][1] + P[i + 1][1]) / 2) : colour);
    for (const k of up > 0 ? [0, 2, 1, 1, 2, 3] : [0, 1, 2, 1, 3, 2]) { pos.push(q[k].x, q[k].y, q[k].z); col.push(c.r, c.g, c.b); }
  }
  return flat(pos, col, up);
}
// round marking: rings from the outside in, [radius, colour]
export function roundel(at, s, c, rings, up = 1) {
  const pos = [], col = [], o = at(s, c, up), e = 0.01, ds = at(s + e, c, up).x - o.x, dc = at(s, c + e, up).z - o.z, q = new THREE.Color(), n = 20, pt = (r, i) => { const a = i / n * 6.2832; return at(s + r * Math.cos(a) / ds * e, c + (r * Math.sin(a)) / dc * e, up); };
  rings.forEach(([r, k], j) => { q.set(k); const lift = up * j * 0.0004, In = rings[j + 1]?.[0] || 0; for (let i = 0; i < n; i++) { const a = pt(r, i), b = pt(r, i + 1), d = pt(In, i), f = pt(In, i + 1); for (const v of up > 0 ? [a, d, b, b, d, f] : [a, b, d, b, f, d]) { pos.push(v.x, v.y + lift, v.z); col.push(q.r, q.g, q.b); } } });
  return flat(pos, col, up);
}
function flat(pos, col, up) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); const n = new Float32Array(pos.length); for (let i = 1; i < n.length; i += 3) n[i] = up; g.setAttribute('normal', new THREE.BufferAttribute(n, 3)); return g; }
export const inked = list => mesh(mergeGeometries(list), inkMat);

// ---- cockpit: a see-through canopy with frames, a tub, seats and pilots who look where they are turning
export function canopy(B, { z0, z1, hw, y0, y1 = y0, h, peak = 0.42, glass: gc = '#8fb9bd', opacity = 0.42, hoops = [0.3], seats = [0.45], helmet = PAL.cream, visor = PAL.ink, suit = '#5b6350', frame = K, sill = frame }) {
  const k = B.k.fuse, f = t => Math.sin(Math.PI * (t < peak ? t / peak * 0.5 : 0.5 + (t - peak) / (1 - peak) * 0.5)), at = (t, a, kx = 1, ky = 1) => { const q = Math.max(0.0001, f(t)); return [hw * kx * q ** 0.55 * Math.sin(a), y0 + (y1 - y0) * t + h * ky * q ** 0.8 * Math.cos(a), z0 + (z1 - z0) * t]; };
  const shell = (kx, ky, c, n = 14, m = 10) => loft(Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => at(i / n, (j / m - 0.5) * Math.PI, kx, ky))), () => c, { caps: false });
  k.add(shell(0.93, 0.26, TUB)); const g = mesh(shell(1, 1, '#fff'), glass(gc, opacity)); g.renderOrder = 2; B.fuse.add(g);
  const line = (p, r, c) => { for (let i = 0; i < p.length - 1; i++) k.rod(p[i], p[i + 1], r, c, 5); };
  for (const t of hoops) line(Array.from({ length: 11 }, (_, j) => at(t, (j / 10 - 0.5) * Math.PI, 1.005, 1.005)), 0.0021, frame); for (const s of [-1, 1]) line(Array.from({ length: 13 }, (_, i) => at(0.02 + i / 12 * 0.96, s * Math.PI / 2, 1.004)), 0.0023, sill);
  const L = z1 - z0; seats.forEach((t, i) => {
    const [, by, z] = at(t, 0, 1, 0), top = at(t, 0)[1], R = Math.min((top - by) * 0.3, hw * 0.42), y = top - R * 1.35; k.box(hw * 0.95, (top - by) * 0.72, 0.012, 0, by + (top - by) * 0.4, z + R * 1.5, '#3a3f3c', -0.2).box(R * 1.3, R * 0.9, 0.01, 0, y + R * 0.1, z + R * 1.35, '#6b3a2c', -0.2); // seat and headrest
    k.ball(hw * 0.6, R * 1.1, R * 0.95, 0, by + (top - by) * 0.3, z + R * 0.2, suit, 8); k.box(hw * 1.15, (top - by) * 0.34, 0.014, 0, by + (top - by) * 0.24, z - L * (seats.length > 1 ? 0.14 : 0.18), '#33383a', 0.3).box(hw * 0.6, 0.006, 0.004, 0, by + (top - by) * 0.4, z - L * (seats.length > 1 ? 0.14 : 0.18) + 0.007, '#9cc7a4', 0.3); // shoulders, instruments
    const head = group(0, y, z), hk = new Kit().ball(R, R * 1.02, R * 1.05, 0, 0, 0, i ? shade(helmet, 0.82) : helmet, 9).ball(R * 0.82, R * 0.5, R * 0.6, 0, R * 0.02, -R * 0.56, visor, 8).box(R * 0.7, R * 0.5, R * 0.5, 0, -R * 0.62, -R * 0.55, '#4b5150').box(R * 0.24, R * 0.12, R * 1.9, 0, R * 0.98, 0.1 * R, PAL.orange); head.add(mesh(hk.done(0))); B.fuse.add(head);
    let yaw = 0, tip = 0; B.on((sim, dt) => { const s = sim.surf, e = dt ? Math.min(1, dt * 5) : 1; yaw += (clamp(-s.ail * 2.2 - s.rud * 1.1, -0.9, 0.9) - yaw) * e; tip += (clamp(-s.elev * 1.3, -0.35, 0.45) - tip) * e; head.rotation.set(tip, yaw, -yaw * 0.25); });
  });
}

// ---- wheels and legs. A leg folds from `at` towards `fold` and its doors shut behind it
const wheels = new Map();
function wheelGeo(r, w, hub) {
  const key = r + ',' + w + hub; if (wheels.has(key)) return wheels.get(key); const k = new Kit(), h = w / 2, ri = r * 0.6, lathe = (p, c) => k.add(tint(new THREE.LatheGeometry(p.map(q => new THREE.Vector2(...q)), 18).rotateZ(-Math.PI / 2), c));
  lathe([[ri, -h * 0.8], [r * 0.88, -h], [r, -h * 0.5], [r, h * 0.5], [r * 0.88, h], [ri, h * 0.8]], K); for (const s of [-0.28, 0.28]) lathe([[r * 1.002, s * w - 0.001], [r * 1.012, s * w], [r * 1.002, s * w + 0.001]], '#4a4646');
  k.drum(ri, w * 0.7, 0, 0, 0, hub, 'x', 12).drum(ri * 0.34, w * 0.96, 0, 0, 0, STEEL, 'x', 8); for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { const a = i / 5 * 6.2832; k.drum(ri * 0.15, w * 0.05, s * w * 0.35, Math.cos(a) * ri * 0.66, Math.sin(a) * ri * 0.66, K, 'x', 6); }
  const g = k.done(0); wheels.set(key, g); return g;
}
export function wheel(B, p, r, w, hub = PAL.cream, steer = false) { const s = group(...p), spin = new THREE.Group(); spin.add(mesh(wheelGeo(r, w, hub))); s.add(spin); let a = 0; B.on((sim, dt) => { if (sim.onGround) a -= sim.vel.length() * dt / r; spin.rotation.x = a % 6.2832; if (steer) s.rotation.y = -(sim.surf.rud || 0) * 0.8; }); return s; }
export function leg(B, { at, foot, r, w = 0.02, twin = 0, hub, steer = false, fold = [0, 0, -1], belly, half = 0.028, colour = '#8d989b', lamp = false, bay = true }) {
  const axle = [foot[0], foot[1] + r, foot[2]], d = V(axle[0] - at[0], axle[1] - at[1], axle[2] - at[2]), len = d.length(), g = group(...at), k = new Kit(), p = t => [d.x * t, d.y * t, d.z * t], back = steer ? 1 : -1;
  k.rod([0, 0, 0], p(0.62), 0.0068, '#c9c3b6', 8).rod(p(0.55), p(1), 0.0042, CHROME, 8).drum(0.0085, 0.01, ...p(0.6), STEEL, 'y', 8); const a = p(0.6), b = p(0.93), m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + back * 0.017]; k.rod(a, m, 0.0022, STEEL, 5).rod(m, b, 0.0022, STEEL, 5).rod([0, 0, -back * 0.055], p(0.5), 0.0028, STEEL, 5).rod([a[0] + 0.006, a[1] + 0.03, a[2]], [b[0] + 0.006, b[1], b[2]], 0.0011, K, 4); // oleo, scissor link, drag brace, brake hose
  const side = twin ? 0 : Math.sign(foot[0]) * (w / 2 + 0.005), off = twin ? [-twin, twin] : [side]; k.rod([d.x - (twin || 0), d.y, d.z], [d.x + (twin || side), d.y, d.z], 0.0034, STEEL, 6); if (!steer && !twin) k.drum(r * 0.45, 0.004, d.x + side * 0.3, d.y, d.z, '#8a8178', 'x', 10); g.add(mesh(k.done(0)));
  const turn = group(d.x, d.y, d.z); for (const x of off) turn.add(wheel(B, [x, 0, 0], r, w, hub)); g.add(turn); let eye; if (lamp) { g.add(mesh(new Kit().drum(0.0095, 0.012, 0, d.y * 0.42, -0.012, STEEL, 'z', 10).done(0))); eye = mesh(new THREE.CircleGeometry(0.0082, 12).rotateY(Math.PI).translate(0, d.y * 0.42, -0.0187), white, true); g.add(eye); } B.fuse.add(g);
  const F = V(...fold).normalize(), q = new THREE.Quaternion().setFromUnitVectors(d.clone().normalize(), F), doors = []; if (bay) for (const s of [-1, 1]) { const L = len + r * 1.7, c = group(at[0] + s * half, belly, at[2] + F.z * L * 0.42); c.add(mesh(new Kit().box(half * 0.98, 0.0028, L, -s * half / 2, 0, 0, colour).box(half * 0.7, 0.003, L * 0.9, -s * half / 2, 0.0016, 0, PAL.cream).done(0))); B.fuse.add(c); doors.push([c, s]); }
  B.on(sim => { const u = B.spec.retract ? sim.gear ?? 0 : 1; g.visible = u > 0.03; g.quaternion.slerpQuaternions(q, I, ease((u - 0.2) / 0.8)); const o = ease(u / 0.3) * 1.45; for (const [c, s] of doors) c.rotation.z = s * o; if (steer) turn.rotation.y = u > 0.95 ? -(sim.surf.rud || 0) * 0.8 : 0; if (eye) eye.visible = u > 0.9; });
}

// ---- jet pipes: petals that open with power, a glowing core and the afterburner flame
const FL = [new THREE.ConeGeometry(1, 1, 12, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.ConeGeometry(0.55, 0.62, 10, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.31)];
export function flame(B, parent, x, y, z, r, len, sq = 1) { const g = group(x, y, z); g.add(mesh(FL[0], flameA), mesh(FL[1], flameB)); parent.add(g); B.on((sim, dt, t) => { const k = sim.crashed ? 0 : clamp((sim.rpm - 0.86) / 0.12, 0, 1); g.visible = k > 0.02; const j = 0.9 + 0.1 * Math.sin(t * 71 + x * 90) + 0.06 * Math.sin(t * 113); g.scale.set(r * (0.75 + 0.25 * k), r * sq * (0.75 + 0.25 * k), len * k * j); }); }
export function core(B, parent, x, y, z, rx, ry = rx) { const m = new THREE.MeshBasicMaterial({ color: '#1d1a1a' }), o = mesh(new THREE.CircleGeometry(1, 18), m, true), a = new THREE.Color('#1d1a1a'), b = new THREE.Color('#e2672e'), c = new THREE.Color('#ffd08a'); o.scale.set(rx, ry, 1); o.position.set(x, y, z); parent.add(o); B.on(sim => { const h = sim.crashed ? 0 : sim.rpm; m.color.copy(a).lerp(b, clamp((h - 0.35) * 0.9, 0, 0.6)).lerp(c, clamp((h - 0.86) * 5, 0, 0.7)); }); }
export function petals(B, parent, x, y, z, r, len, { n = 14, colour = '#5d5650', shut = 0.66, wide = 0.95 } = {}) {
  const P = new Float32Array(n * 18), C = new Float32Array(n * 18), g = new THREE.BufferGeometry(), a = new THREE.Color(colour), b = new THREE.Color(shade(colour, 0.76)); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('color', new THREE.BufferAttribute(C, 3)); for (let i = 0; i < n * 6; i++) (Math.floor(i / 6) % 2 ? a : b).toArray(C, i * 3);
  let was = -1; const o = mesh(g, skin, true), set = k => { if (Math.abs(k - was) < 0.01) return; was = k; const e = r * (shut + (wide - shut) * k); for (let i = 0; i < n; i++) { const p = [[r, i, 0], [r, i + 1, 0], [e, i + 0.06, len], [e, i + 0.94, len]].map(([q, j, d]) => [Math.cos(j / n * 6.2832) * q, Math.sin(j / n * 6.2832) * q, d]); [0, 1, 2, 1, 3, 2].forEach((v, j) => P.set(p[v], (i * 6 + j) * 3)); } g.attributes.position.needsUpdate = true; g.computeVertexNormals(); };
  o.position.set(x, y, z); o.frustumCulled = false; set(0.3); parent.add(o); B.on(sim => set(sim.rpm > 0.86 ? clamp(0.3 + (sim.rpm - 0.86) * 5, 0, 1) : clamp(0.55 - sim.rpm * 0.4, 0.12, 1)));
}

// ---- hinged panel. `box` is its size, `edge` where the hinge sits, `turn` how far it opens
export function panel(B, { at, size, axis = 'x', turn, colour, inside = '#b93c22', by, hang = [0, 0, 0.5], to = B.fuse, rz = 0 }) {
  const g = group(...at), k = new Kit(), [w, h, d] = size, c = hang.map((v, i) => v * size[i]); k.box(w, h, d, ...c, colour).box(w * 0.9, h, d * 0.92, c[0], c[1] + h * 0.3 * Math.sign(turn || 1), c[2], inside); g.add(mesh(k.done(0))); const base = new THREE.Group(); base.userData.live = true; base.rotation.z = rz; base.position.copy(g.position); g.position.set(0, 0, 0); base.add(g); to.add(base);
  let v = 0; B.on((sim, dt) => { const w = by(sim); v += clamp(w - v, -dt * 4 - (dt ? 0 : 1), dt * 4 + (dt ? 0 : 1)); g.rotation[axis] = turn * v; }); return g;
}
export const braking = sim => sim.onGround || !sim.surf.brake ? sim.surf.brake || 0 : sim.surf.brake;
// two weapon doors along the belly with a rack that swings into view
export function bay(B, { y, z, half, len, colour, store = PAL.cream, rack = true }) {
  const g = group(0, y + 0.012, z), k = new Kit().box(half * 1.8, 0.002, len * 0.94, 0, 0, 0, TUB); if (rack) for (const s of [-1, 1]) k.drum(0.009, len * 0.62, s * half * 0.5, -0.008, 0, store, 'z', 8).drum(0.0092, 0.02, s * half * 0.5, -0.008, -len * 0.27, PAL.orange, 'z', 8, 0.003).box(0.03, 0.0015, 0.02, s * half * 0.5, -0.008, len * 0.27, store).box(0.0015, 0.03, 0.02, s * half * 0.5, -0.008, len * 0.27, store); g.add(mesh(k.done(0))); B.fuse.add(g); let v = 0; const D = [-1, 1].map(s => { const c = group(s * half, y, z); c.add(mesh(new Kit().box(half, 0.0026, len, -s * half / 2, 0, 0, colour).box(half * 0.8, 0.0026, len * 0.92, -s * half / 2, 0.0016, 0, PAL.cream).done(0))); B.fuse.add(c); return [c, s]; });
  B.on((sim, dt) => { v += clamp((sim.bay > 0 ? 1 : 0) - v, -dt * 3, dt * 6); g.visible = v > 0.05; g.position.y = y + 0.012 - 0.02 * ease(v); for (const [c, s] of D) c.rotation.z = s * ease(v) * 1.5; });
}
// brake parachute, streamed on the ground
export function chute(B, z, y = 0) { const g = group(0, y, z), k = new Kit(), n = 12; const dome = loft([[0.03, 0.62], [0.12, 0.6], [0.17, 0.5], [0.17, 0.42]].map(([r, d]) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 6.2832) * r, Math.sin(i / n * 6.2832) * r, d])), (i, j) => j % 2 ? PAL.orange : PAL.cream, { wrap: true, caps: false }); k.add(dome); for (let i = 0; i < n; i += 2) k.rod([0, 0, 0], [Math.cos(i / n * 6.2832) * 0.17, Math.sin(i / n * 6.2832) * 0.17, 0.42], 0.0012, PAL.cream, 3); g.add(mesh(k.done(0))); B.fuse.add(g); let v = 0; B.on((sim, dt, t) => { const on = sim.onGround && sim.surf.brake > 0.3 && sim.vel.length() > 5; v += clamp((on ? 1 : 0) - v, -dt * 2, dt * 2.5); g.visible = v > 0.03; g.scale.set(v, v, 0.3 + 0.7 * v); g.rotation.set(Math.sin(t * 7) * 0.04, Math.sin(t * 5.3) * 0.05, t * 0.4); }); }

// ---- lights: red on the left, green on the right, white behind, and a strobe
export function lamps(B, list) { const by = new Map(); for (const [part, x, y, z, c, r = 0.0045] of list) { if (!by.has(part)) by.set(part, new Kit()); by.get(part).ball(r, r, r * 1.7, x, y, z, c, 6); } for (const [p, k] of by) p.add(mesh(k.done(0), lampMat, true)); }
export function strobe(B, x, y, z, beat = 0, to = B.fuse) { const o = mesh(new THREE.OctahedronGeometry(1, 1), white, true); o.position.set(x, y, z); o.scale.setScalar(0.007); to.add(o); B.on((sim, dt, t) => { const k = (t + beat) % 1.15; o.visible = !sim.crashed && (k < 0.06 || (k > 0.14 && k < 0.2)); }); }
export function spinner(B, x, y, z, geo, rate) { const g = group(x, y, z); g.add(mesh(geo)); B.fuse.add(g); let a = 0, v = 0; B.on((sim, dt) => { v += (rate(sim) - v) * Math.min(1, dt * 4); a = (a + v * dt) % 6.2832; g.rotation.z = a; }); }
export const fan = (r, n = 18, c = '#8a8178') => { const k = new Kit(); for (let i = 0; i < n; i++) k.add(tint(new THREE.BoxGeometry(r * 0.16, r * 0.78, 0.002).rotateY(0.7).translate(0, r * 0.58, 0).rotateZ(i / n * 6.2832), i % 2 ? c : shade(c, 0.8))); k.drum(r * 0.3, 0.02, 0, 0, -0.006, STEEL, 'z', 10, 0.0001); return k.done(0); };

// joins everything in a part that never moves into one mesh, so the extra detail costs very little to draw
export function bake(part) {
  const out = [], inv = new THREE.Matrix4(), walk = (o, top) => { if (!top && o.userData.live) return; for (const c of [...o.children]) walk(c); if (o.isMesh && !o.material.map && !o.material.transparent && o.material.isMeshToonMaterial && o.material !== inkMat) out.push(o); }; part.updateMatrixWorld(true); inv.copy(part.matrixWorld).invert(); walk(part, true); if (out.length < 2) return;
  const list = out.map(o => { let g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); if (!o.material.vertexColors) g = tint(g, '#' + o.material.color.getHexString()); for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'color'].includes(k)) g.deleteAttribute(k); return g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld)); }); for (const o of out) o.removeFromParent(); part.add(mesh(mergeGeometries(list)));
}
