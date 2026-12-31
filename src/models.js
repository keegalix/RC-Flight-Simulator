// Procedural aircraft models: lofted airfoil wings, lofted fuselages, hinged control surfaces.
import * as THREE from 'three';
import { toon, facet, PAL } from './style.js';
import { loft, Kit, shade } from './kit.js';
import { skin, ribbon, roundel, inked, canopy, wheel, leg, flame, core, petals, panel, braking, bay, chute, lamps, strobe, spinner, fan, bake } from './planeparts.js';

const mat = c => toon({ color: c });
const M = { black: mat(PAL.ink), metal: mat('#a89f93'), white: mat(PAL.cream) };

const thick = (x, t) => 5 * t * (0.2969 * Math.sqrt(x) - 0.126 * x - 0.3516 * x * x + 0.2843 * x ** 3 - 0.1036 * x ** 4);
function section(w, s) {
  let c = w.root + (w.tip - w.root) * s, z = w.z0 + w.sweep * s, k = 1;
  if (s > 0.92) k = Math.sqrt(Math.max(0.02, 1 - ((s - 0.92) / 0.0815) ** 2));
  const x = s * w.span / 2;
  return { x, y: w.y + x * Math.tan(w.dihedral || 0), z: z + (1 - k) * c * 0.45, c: c * (0.35 + 0.65 * k), t: w.t * (0.5 + 0.5 * k) };
}
// how far back along the chord each facet starts, from the nose (0) to the hinge line (c1)
const NC = 7, knot = (u, c1) => c1 * (u * u * 0.6 + u * 0.4);
function wingPiece(w, side, s0, s1, c0, c1, paint, nS) {
  const nC = c0 === 0 ? NC : 1, rings = [], xs = [];
  nS ??= Math.max(2, Math.round((s1 - s0) * 40));
  for (let j = 0; j <= nC; j++) { const u = j / nC; xs.push(c0 === 0 ? knot(u, c1) : c0 + (c1 - c0) * u); }
  for (let i = 0; i <= nS; i++) {
    const q = section(w, s0 + (s1 - s0) * i / nS), ring = [];
    const at = (xc, up) => [side * q.x, q.y + q.c * (4 * (w.camber || 0) * xc * (1 - xc) + up * (thick(xc, q.t) + 0.002)), q.z + xc * q.c];
    for (let j = nC; j >= 0; j--) ring.push(at(xs[j], 1));
    for (let j = c0 === 0 ? 1 : 0; j <= nC; j++) ring.push(at(xs[j], -1));
    ring.push(ring[0]); rings.push(ring);
  }
  const half = nC;
  return loft(rings, (i, j) => {
    const s = s0 + (s1 - s0) * (i + 0.5) / nS, top = j < half, jj = top ? nC - 1 - j : Math.min(j - half, nC - 1);
    return paint({ s, c: (xs[Math.max(0, jj)] + xs[Math.min(nC, jj + 1)]) / 2, top, side, move: c0 > 0 });
  }, { flip: side < 0 });
}
// point on the skin of a wing: s along the span, c along the chord, up 1 for the top and -1 for the underside
function onWing(w, side, hc, V, lift = 0.0008) {
  const y = (q, c, up) => q.y + q.c * (4 * (w.camber || 0) * c * (1 - c) + up * (thick(c, q.t) + 0.002));
  const at = (s, c, up) => { const q = section(w, s); let a = hc, b = 1; if (c < hc) { let j = 0; while (j < NC - 1 && knot((j + 1) / NC, hc) < c) j++; a = knot(j / NC, hc); b = knot((j + 1) / NC, hc); } const f = (c - a) / (b - a), p = new THREE.Vector3(side * q.x, y(q, a, up) * (1 - f) + y(q, b, up) * f + up * lift, q.z + c * q.c); return V ? p.applyMatrix4(V) : p; }; at.knots = Array.from({ length: NC + 1 }, (_, j) => knot(j / NC, hc)); return at;
}
const UPZ = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
// hinged piece: pivots about its own hinge line, rotation.x > 0 = trailing edge down
function hinged(w, side, s0, s1, c0, paint, vertical) {
  const g = wingPiece(w, side, s0, s1, c0, 1, paint);
  const hinge = s => { const q = section(w, s); return new THREE.Vector3(side * q.x, q.y, q.z + c0 * q.c); };
  const a = hinge(s0), b = hinge(s1), x = b.clone().sub(a).multiplyScalar(side).normalize(), z = new THREE.Vector3(0, 0, 1).addScaledVector(x, -x.z).normalize(), y = z.clone().cross(x);
  const m = new THREE.Matrix4().makeBasis(x, y, z).setPosition(a);
  g.applyMatrix4(m.clone().invert());
  if (vertical) m.premultiply(vertical);
  const h = new THREE.Group(); m.decompose(h.position, h.quaternion, h.scale);
  const mesh = new THREE.Mesh(g, skin); mesh.userData.live = true; h.add(mesh);
  return { group: h, mesh };
}

function catmull(st, count) {
  const out = [], n = st.length - 1;
  for (let i = 0; i <= count; i++) {
    const t = i / count * n, k = Math.min(n - 1, Math.floor(t)), f = t - k, p = [st[Math.max(0, k - 1)], st[k], st[k + 1], st[Math.min(n, k + 2)]];
    out.push(p[1].map((_, j) => { const [a, b, c, d] = p.map(q => q[j]); const v = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - d) * f * f + (3 * b - a - 3 * c + d) * f ** 3); return j ? Math.min(Math.max(v, Math.min(b, c)), Math.max(b, c)) : b + (c - b) * f; }));
  }
  return out;
}
// stations: [z, half width, top y, bottom y, squareness]
function body(st, paint, count = (st.length - 1) * 2, lines = [], n = 18) {
  count = Math.round(count * 1.5);
  const S = catmull(st, count);
  const rings = S.map(([z, hw, top, bot, e]) => Array.from({ length: n }, (_, j) => {
    const a = -Math.PI / 2 + j / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), p = 2 / e;
    return [hw * Math.sign(c) * Math.abs(c) ** p, (top + bot) / 2 + (top - bot) / 2 * Math.sign(s) * Math.abs(s) ** p, z];
  }));
  const g = loft(rings, () => '#ffffff', { wrap: true, flip: true }), P = g.attributes.position, uv = new Float32Array(P.count * 2);
  // artwork is drawn as a side elevation in metres (z along, y up): right side on the top half of the canvas, left side below
  const z0 = st[0][0], z1 = st[st.length - 1][0], y0 = Math.min(...st.map(q => q[3])) - 0.005, y1 = Math.max(...st.map(q => q[2])) + 0.005, W = 1536, Hh = 256, c = document.createElement('canvas'); c.width = W; c.height = Hh * 2;
  const x = c.getContext('2d'), sx = W / (z1 - z0), sy = Hh / (y1 - y0);
  for (const side of [0, 1]) {
    x.setTransform(1, 0, 0, 1, 0, 0); x.save(); x.beginPath(); x.rect(0, side * Hh, W, Hh); x.clip(); x.setTransform(sx, 0, 0, -sy, -z0 * sx, side * Hh + y1 * sy);
    paint(x, { fill(col, pts) { x.fillStyle = col; x.beginPath(); pts.forEach(p => p.length > 2 ? x.quadraticCurveTo(...p) : x.lineTo(...p)); x.closePath(); x.fill(); },
      text(t, z, y, h, col) { x.save(); x.translate(z, y); x.scale(side ? 1 : -1, -1); x.scale(h / 100, h / 100); x.font = 'italic 700 100px "Barlow Condensed","Avenir Next Condensed","Arial Narrow",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = col; x.fillText(t, 0, 0); x.restore(); } });
    // panel lines: [z] all the way round, [z, y, z, y, ...] a line, or [z, y, width, height, 'box'] a hatch
    x.setTransform(1, 0, 0, 1, 0, 0); x.strokeStyle = 'rgba(28,32,36,.34)'; x.lineWidth = 1.8; const X = z => (z - z0) * sx, Y = y => side * Hh + (y1 - y) * sy; for (const l of lines) { x.beginPath(); if (l.length === 1) { x.moveTo(X(l[0]), side * Hh); x.lineTo(X(l[0]), (side + 1) * Hh); } else if (l[4] === 'box') x.rect(X(l[0]), Y(l[1] + l[3]), l[2] * sx, l[3] * sy); else for (let i = 0; i < l.length; i += 2) x[i ? 'lineTo' : 'moveTo'](X(l[i]), Y(l[i + 1])); x.stroke(); }
    x.restore();
  }
  for (let t = 0; t < P.count; t += 3) { const left = P.getX(t) + P.getX(t + 1) + P.getX(t + 2) < 0; for (let k = t; k < t + 3; k++) { uv[k * 2] = (P.getZ(k) - z0) / (z1 - z0); const v = Math.min(0.995, Math.max(0.005, (y1 - P.getY(k)) / (y1 - y0))); uv[k * 2 + 1] = 1 - (v + (left ? 1 : 0)) / 2; } }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const m = skin.clone(); m.map = new THREE.CanvasTexture(c); m.map.colorSpace = THREE.SRGBColorSpace; m.map.anisotropy = 8;
  return new THREE.Mesh(g, m);
}
function strut(a, b, r = 0.004, m = M.metal) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.Mesh(new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8), m);
  g.position.copy(A).lerp(B, 0.5); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.sub(A).normalize()); return g;
}
function ball(p, s, m) { const g = new THREE.Mesh(facet(new THREE.SphereGeometry(1, 9, 6)), m); g.position.set(...p); g.scale.set(...s); return g; }
function propeller(z, y, R, spin) {
  const g = new THREE.Group(); g.position.set(0, y, z); g.userData.live = true;
  const blades = new THREE.Group();
  for (const s of [0, Math.PI]) {
    const rings = []; for (let i = 0; i <= 10; i++) { const t = i / 10, c = R * 0.17 * Math.sin(Math.PI * (0.12 + 0.8 * t)) + 0.004, a = 0.95 - 0.7 * t; rings.push([[-c / 2, 0], [0, 0.003], [c / 2, 0], [0, -0.003]].map(([u, v]) => [u * Math.cos(a) - v * Math.sin(a), t * R, u * Math.sin(a) + v * Math.cos(a)])); }
    const b = new THREE.Mesh(loft(rings, i => i >= 9 ? PAL.mustard : PAL.ink, { wrap: true }), skin); b.rotation.z = s; blades.add(b);
  }
  const cone = new THREE.Mesh(new THREE.LatheGeometry([[0.0001, 0.07], [0.008, 0.066], [0.02, 0.048], [0.03, 0.022], [0.034, 0]].map(q => new THREE.Vector2(...q)), 12), toon({ color: spin, side: THREE.DoubleSide }));
  cone.rotation.x = -Math.PI / 2; g.add(cone, blades);
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'), gr = x.createRadialGradient(64, 64, 6, 64, 64, 63);
  gr.addColorStop(0, 'rgba(20,20,22,.34)'); gr.addColorStop(0.86, 'rgba(30,30,32,.17)'); gr.addColorStop(0.9, 'rgba(219,160,52,.34)'); gr.addColorStop(0.97, 'rgba(219,160,52,.26)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace;
  const disc = new THREE.Mesh(new THREE.CircleGeometry(R, 40), new THREE.MeshBasicMaterial({ map: tx, transparent: true, side: THREE.DoubleSide, depthWrite: false }));
  g.add(disc);
  return { group: g, blades, disc };
}

// faceted hull: straight panels between stations [z, half width, y of the edge, shoulder x, shoulder y, top y, belly x, belly y]
function hull(st, paint) {
  const rings = st.map(([z, hw, ey, sx, sy, ty, bx, by]) => [[0, ty], [sx, sy], [hw, ey], [bx, by], [-bx, by], [-hw, ey], [-sx, sy]].map(([x, y]) => [x, y, z]));
  return new THREE.Mesh(loft(rings, paint, { wrap: true }), skin);
}
// round or squared pod along z. stations: [z, half width, half height]
function pod(x, y, st, paint, { e = 2, n = 14, front = M.black, back = M.black } = {}) {
  const g = new THREE.Group(), p = 2 / e, ring = ([z, a, b]) => Array.from({ length: n }, (_, j) => { const t = (j + 0.5) / n * Math.PI * 2, c = Math.cos(t), s = Math.sin(t); return [x + a * Math.sign(c) * Math.abs(c) ** p, y + b * Math.sign(s) * Math.abs(s) ** p, z]; });
  g.add(new THREE.Mesh(loft(st.map(ring), (i, j) => paint(i, j), { wrap: true, caps: false }), skin));
  for (const [q, m, d] of [[st[0], front, 0.006], [st[st.length - 1], back, -0.006]]) if (m) { const r = ring([q[0] + d, q[1] * 0.96, q[2] * 0.96]); g.add(new THREE.Mesh(loft([r, r.map(v => [v[0], v[1], v[2] + 0.001])], () => '#ffffff', { wrap: true }).deleteAttribute('color'), m)); }
  return g;
}
// flat plate from a right-hand outline of [x, z] points, mirrored to the left
function plate(pts, y, t, m) {
  const g = new THREE.Group();
  for (const s of [1, -1]) g.add(new THREE.Mesh(facet(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(s * x, z))), { depth: t, bevelEnabled: false }).rotateX(Math.PI / 2).translate(0, y + t / 2, 0)), m));
  return g;
}
const cone = (x, y, z, r, l, m) => { const g = new THREE.Mesh(facet(new THREE.ConeGeometry(r, l, 10)), m); g.rotation.x = -Math.PI / 2; g.position.set(x, y, z - l / 2); return g; };

const shadeAll = (g, c) => { const q = new THREE.Color(c), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) q.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
const bars = (s, a, b, n) => Math.floor(s * n) % 2 ? a : b;
const ALL = [[-2, -1], [2, -1], [2, 1], [-2, 1]];
// panel lines and hatches drawn on each fuselage
const PANELS = {
  trainer: [[-0.24], [-0.17], [0.13], [0.3], [-0.22, -0.05, 0.05, 0.03, 'box']], aerobat: [[-0.42], [-0.3], [0.26], [0.6], [-0.27, -0.03, 0.12, 0.05, 'box']], glider: [[-0.42], [-0.13], [0.16], [0.6]],
  jet: [[-0.6], [-0.47], [-0.05], [0.12], [0.3], [0.52], [0.66], [-0.6, 0.012, 0.6, 0.02], [-0.56, -0.035, 0.07, 0.03, 'box'], [0.16, -0.05, 0.1, 0.035, 'box'], [0.36, 0.0, 0.1, 0.03, 'box']],
  f22: [[-0.78], [-0.66], [-0.26], [-0.1], [0.08], [0.24], [0.4], [0.52], [-0.6, -0.03, 0.09, 0.022, 'box'], [-0.1, 0.02, 0.4, 0.02], [0.1, -0.05, 0.1, 0.03, 'box']], sr71: [[-1.0], [-0.9], [-0.55], [-0.35], [-0.1], [0.1], [0.3], [0.48], [-1.0, 0.012, 0.5, 0.012]],
  a10: [[-0.6], [-0.53], [-0.22], [-0.1], [0.08], [0.24], [0.42], [0.6], [-0.18, -0.03, 0.2, 0.045, 'box'], [0.1, -0.05, 0.1, 0.05, 'box'], [-0.2, 0.03, 0.6, 0.03]], f14: [[-0.76], [-0.66], [-0.2], [-0.06], [0.1], [0.3], [0.48], [-0.64, -0.035, 0.08, 0.03, 'box'], [-0.2, 0.03, 0.5, 0.02]],
};
const DESIGNS = {
  trainer(B) {
    const Y = PAL.mustard, N = PAL.teal, W = PAL.cream;
    B.wing(p => p.top ? (p.s > 0.75 && p.s < 0.8 ? W : p.s >= 0.8 ? N : Y) : (p.s > 0.5 && p.s < 0.72 ? N : W));
    B.tail(p => p.s > 0.7 ? N : Y); B.fin(p => p.s > 0.62 ? N : Y);
    B.body([[-0.44, 0.044, 0.045, -0.05, 3], [-0.40, 0.052, 0.054, -0.062, 4], [-0.24, 0.058, 0.064, -0.074, 7], [-0.17, 0.058, 0.072, -0.076, 8], [-0.08, 0.058, 0.122, -0.076, 9], [0.12, 0.056, 0.122, -0.072, 9], [0.24, 0.05, 0.075, -0.06, 8], [0.5, 0.034, 0.05, -0.03, 6], [0.84, 0.014, 0.036, -0.008, 5]],
      (x, d) => { d.fill(Y, ALL); d.fill(N, [[-0.46, 0.012], [0.86, 0.022], [0.86, -0.2], [-0.46, -0.2]]); d.fill(W, [[-0.46, -0.022], [0.86, 0.008], [0.86, -0.2], [-0.46, -0.2]]); d.fill(N, [[-0.5, -0.2], [-0.395, -0.2], [-0.415, 0.2], [-0.5, 0.2]]);
        d.fill('#44666c', [[-0.158, 0.07], [-0.02, 0.07], [-0.02, 0.112], [-0.092, 0.112]]); d.fill('#44666c', [[-0.004, 0.07], [0.09, 0.07], [0.09, 0.112], [-0.004, 0.112]]); d.fill('#44666c', [[0.106, 0.07], [0.17, 0.07], [0.128, 0.112], [0.106, 0.112]]); d.text('RC-40', 0.42, 0.036, 0.034, N); });
    B.prop(-0.45, 0, 0.14, PAL.teal);
    for (const s of [-1, 1]) { B.fuse.add(strut([s * 0.05, -0.07, 0.04], [s * 0.17, -0.165, 0.05], 0.005)); B.fuse.add(strut([s * 0.056, -0.06, -0.03], [s * 0.4, 0.125, 0.0], 0.006, M.white)); }
    B.wheels(0.036); B.fuse.add(strut([0, -0.06, -0.31], [0, -0.125, -0.3], 0.0045), strut([-0.014, -0.125, -0.3], [-0.014, -0.164, -0.3], 0.003), strut([0.014, -0.125, -0.3], [0.014, -0.164, -0.3], 0.003), strut([-0.015, -0.125, -0.3], [0.015, -0.125, -0.3], 0.003));
    B.ribs(10); B.spar(0.28); B.ribs(5, 'tail'); B.ribs(4, 'fin'); const k = B.k.fuse; // covering stretched over ribs
    k.box(0.05, 0.04, 0.06, 0, 0.062, -0.4, '#77716a').drum(0.017, 0.05, 0, 0.09, -0.4, '#8f8980', 'y', 10); for (let i = 0; i < 5; i++) k.drum(0.024, 0.0035, 0, 0.074 + i * 0.009, -0.4, '#b0a99d', 'y', 12); k.drum(0.005, 0.014, 0, 0.122, -0.4, PAL.cream, 'y', 6).rod([0.02, 0.07, -0.4], [0.06, 0.03, -0.38], 0.009, '#8f8980').drum(0.018, 0.13, 0.068, 0.022, -0.31, '#a8a196', 'z', 12).drum(0.012, 0.02, 0.068, 0.022, -0.238, '#8f8980', 'z', 10, 0.007).rod([0.068, 0.022, -0.23], [0.075, 0.012, -0.2], 0.005, '#6d675f'); // engine with cooling fins, and its silencer
    k.two(q => { k.rod([q * 0.066, 0.118, -0.115], [q * 0.066, 0.118, -0.095], 0.004, '#a77b48').rod([q * 0.066, 0.118, 0.2], [q * 0.066, 0.118, 0.22], 0.004, '#a77b48'); }); for (const z of [-0.105, 0.21]) k.rod([-0.07, 0.112, z], [0.07, 0.112, z], 0.004, '#a77b48', 6); for (const [a, b] of [[-0.05, 0.05], [0.05, -0.05], [-0.03, 0.032], [0.03, -0.032]]) k.rod([a, 0.113, -0.105], [a * 0.98, 0.153, -0.03], 0.0016, '#c9a26a', 4).rod([a * 0.98, 0.153, -0.03], [b, 0.142, 0.08], 0.0016, '#c9a26a', 4).rod([b, 0.142, 0.08], [b, 0.113, 0.21], 0.0016, '#c9a26a', 4); // dowels and rubber bands hold the wing on
    k.rod([0.03, 0.02, 0.22], [0.022, 0.03, 0.8], 0.0016, PAL.ink, 4).rod([-0.03, 0.02, 0.22], [-0.012, 0.045, 0.79], 0.0016, PAL.ink, 4).box(0.003, 0.022, 0.012, 0.024, 0.032, 0.803, PAL.cream).box(0.018, 0.003, 0.012, -0.012, 0.045, 0.793, PAL.cream).rod([0, 0.075, 0.3], [0, 0.29, 0.82], 0.0007, PAL.ink, 3).box(0.012, 0.008, 0.02, 0.054, -0.01, 0.16, '#c04a1e'); B.horns(); // pushrods, aerial, switch
    B.smoke = [0.03, -0.07, -0.3]; B.pilot = null;
  },
  aerobat(B) {
    const R = PAL.orange, W = PAL.cream, K = '#3b3230';
    B.wing(p => p.top ? (p.s > 0.4 && p.s < 0.5 ? K : p.s >= 0.5 && p.s < 0.6 ? W : p.s >= 0.6 ? R : W) : bars(p.s, K, W, 6));
    B.tail(p => p.top ? (p.s > 0.5 ? R : W) : bars(p.s, K, W, 3)); B.fin(p => p.s > 0.6 ? R : p.s > 0.5 ? K : W);
    B.body([[-0.47, 0.05, 0.05, -0.055, 2.4], [-0.44, 0.075, 0.072, -0.078, 2.6], [-0.3, 0.088, 0.09, -0.092, 3], [-0.1, 0.09, 0.098, -0.1, 3], [0.15, 0.082, 0.1, -0.092, 3], [0.45, 0.052, 0.085, -0.055, 2.8], [0.75, 0.026, 0.06, -0.012, 2.6], [0.92, 0.01, 0.05, 0.004, 2.5]],
      (x, d) => { d.fill(W, ALL); d.fill(K, [[-0.5, -0.2], [-0.5, 0.03], [-0.1, 0.035, 0.2, 0.012], [0.6, -0.012, 0.95, 0.04], [0.95, -0.2]]); d.fill(R, [[-0.5, -0.2], [-0.5, 0.014], [-0.1, 0.02, 0.2, -0.002], [0.6, -0.026, 0.95, 0.03], [0.95, -0.2]]); d.fill(R, [[-0.5, 0.2], [-0.24, 0.2], [-0.33, 0.034], [-0.5, 0.034]]); d.fill(K, [[-0.47, -0.2], [-0.44, -0.2], [-0.44, 0.2], [-0.47, 0.2]]); d.text('VORTEX', 0.1, -0.045, 0.062, W); });
    B.canopy({ z0: -0.18, z1: 0.24, hw: 0.063, y0: 0.082, h: 0.088, hoops: [0.28], seats: [0.5], helmet: PAL.orange, suit: PAL.ink, frame: K });
    B.prop(-0.48, 0, 0.2, PAL.cream);
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(loft([0, 0.5, 1].map(t => [[-1, 0], [0, 0.18], [1, 0], [0, -0.18]].map(([u, v]) => [s * (0.05 + 0.125 * t + v * 0.03), -0.085 - 0.125 * t ** 1.3, -0.14 + u * (0.032 - 0.014 * t)])), () => K, { wrap: true }), skin); B.fuse.add(leg);
      B.fuse.add(ball([s * 0.18, -0.208, -0.125], [0.019, 0.032, 0.072], mat(PAL.orange)));
    }
    B.wheels(0.034); B.fuse.add(strut([0, -0.01, 0.74], [0, -0.075, 0.78], 0.004));
    B.ribs(8); B.ribs(4, 'tail'); B.ribs(4, 'fin'); B.horns(); const k = B.k.fuse;
    k.two(q => { k.ball(0.026, 0.02, 0.008, q * 0.038, 0.022, -0.466, PAL.ink, 10).ball(0.013, 0.013, 0.008, q * 0.022, -0.04, -0.468, PAL.ink, 8).rod([q * 0.04, -0.085, -0.36], [q * 0.045, -0.115, -0.31], 0.009, '#a89f93', 8).rod([0, 0.1, 0.66], [q * 0.26, 0.026, 0.7], 0.0012, '#a89f93', 4).rod([0, -0.012, 0.7], [q * 0.24, 0.018, 0.71], 0.0012, '#a89f93', 4); for (let i = 0; i < 4; i++) k.box(0.004, 0.02, 0.008, q * 0.087, -0.02, -0.33 + i * 0.016, K, 0.4); }).box(0.05, 0.004, 0.1, 0, -0.101, -0.02, K); // cowl openings, exhausts, tail wires, louvres
    B.smoke = [0.04, -0.09, -0.2];
  },
  glider(B) {
    const W = PAL.cream, O = PAL.orange, G = PAL.teal;
    B.wing(p => p.s > 0.7 ? (p.top ? O : (Math.floor(p.s * 20) % 2 ? O : G)) : W);
    B.tail(p => p.s > 0.6 ? O : W); B.fin(() => W);
    B.body([[-0.49, 0.016, 0.014, -0.018, 2], [-0.44, 0.03, 0.028, -0.034, 2], [-0.3, 0.042, 0.046, -0.052, 2.1], [-0.12, 0.043, 0.054, -0.058, 2.1], [0.05, 0.034, 0.05, -0.045, 2.1], [0.2, 0.02, 0.034, -0.014, 2], [0.5, 0.013, 0.022, -0.004, 2], [0.94, 0.008, 0.016, 0, 2]], (x, d) => { d.fill(W, ALL); d.fill(O, [[-0.5, -0.1], [-0.4, -0.1], [-0.43, 0.1], [-0.5, 0.1]]); d.fill(O, [[0.6, -0.1], [0.66, -0.1], [0.68, 0.1], [0.62, 0.1]]); d.text('AURA', -0.06, 0.0, 0.05, O); });
    B.canopy({ z0: -0.42, z1: -0.13, hw: 0.034, y0: 0.022, y1: 0.036, h: 0.036, hoops: [0.72], seats: [0.55], helmet: PAL.cream, suit: PAL.teal, opacity: 0.36 });
    B.prop(-0.5, -0.002, 0.15, PAL.orange); B.wheels(0.028, true); B.ribs(12, 'wing', 0.0014); B.spar(0.34); B.horns(); B.rib(0.46, '#8d8571'); const k = B.k.fuse;
    k.rod([0, 0.24, 0.79], [0, 0.262, 0.79], 0.0016, PAL.ink, 4).box(0.012, 0.012, 0.014, 0, -0.056, -0.2, '#a89f93').rod([0, 0.02, -0.49], [0, 0.02, -0.47], 0.001, PAL.ink, 3); // total-energy probe, tow hook, vents
    for (const q of [-1, 1]) { const g = new THREE.Group(), at = B.at(q, 'wing')(0.36, 0.42, 1); g.userData.live = true; g.position.copy(at); const b = new Kit().box(0.2, 0.034, 0.003, 0, -0.017, 0, PAL.orange).box(0.21, 0.003, 0.008, 0, 0, 0, W); g.rotation.z = q * 0.07; const m = new THREE.Mesh(b.done(0), skin); g.add(m); B.wg[q].add(g); B.on(sim => { m.position.y = 0.036 * (sim.surf.brake || 0); }); } // air brakes rise out of the wing
    B.smoke = [0, -0.05, 0.1];
  },
  jet(B) {
    const R = '#4d7f8c', W = PAL.cream, N = PAL.orange;
    B.wing(p => p.top ? (p.s > 0.8 ? W : p.s > 0.74 ? N : R) : (p.s > 0.45 && p.s < 0.7 ? W : R));
    B.tail(p => p.s > 0.68 ? W : R); B.fin(p => p.s > 0.72 ? N : p.s > 0.6 ? W : R);
    B.body([[-0.7, 0.004, 0.0, -0.01, 2], [-0.62, 0.028, 0.024, -0.034, 2], [-0.46, 0.05, 0.05, -0.058, 2.1], [-0.25, 0.066, 0.068, -0.076, 2.3], [-0.02, 0.078, 0.076, -0.084, 2.6], [0.25, 0.074, 0.074, -0.078, 2.6], [0.5, 0.056, 0.062, -0.056, 2.2], [0.72, 0.042, 0.046, -0.038, 2]],
      (x, d) => { d.fill(R, ALL); d.fill(W, [[-0.7, -0.012], [-0.4, 0.016], [0.8, 0.03], [0.8, 0.008], [-0.4, -0.012]]); d.fill(N, [[-0.72, -0.1], [-0.61, -0.1], [-0.63, 0.1], [-0.72, 0.1]]); d.text('COMET 70', -0.42, -0.03, 0.026, W); });
    B.canopy({ z0: -0.43, z1: -0.06, hw: 0.045, y0: 0.036, y1: 0.056, h: 0.07, hoops: [0.27], seats: [0.44], helmet: PAL.orange, suit: PAL.teal, frame: W });
    for (const s of [-1, 1]) {
      const duct = new THREE.Mesh(loft([[-0.12, 0.6], [-0.11, 1], [0.02, 1.05], [0.2, 0.7], [0.3, 0.25]].map(([z, k]) => Array.from({ length: 16 }, (_, j) => { const a = j / 16 * Math.PI * 2; return [s * (0.082 + 0.026 * k * Math.cos(a) - (1 - k) * 0.012), 0.0 + 0.046 * k * Math.sin(a), z]; })), (i) => i === 0 ? N : R, { wrap: true, caps: false }), skin); B.fuse.add(duct);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(1, 20), M.black); hole.scale.set(0.024, 0.043, 1); hole.position.set(s * 0.082, 0, -0.112); hole.rotation.y = Math.PI; B.fuse.add(hole);
    }
    const noz = new THREE.Mesh(new THREE.CylinderGeometry(0.037, 0.041, 0.05, 24, 1, true), toon({ color: '#5d5650', side: THREE.DoubleSide })); noz.rotation.x = Math.PI / 2; noz.position.set(0, 0.004, 0.735);
    const nb = new THREE.Mesh(new THREE.CircleGeometry(0.036, 20), M.black); nb.position.set(0, 0.004, 0.722); B.fuse.add(noz, nb);
    B.gear({ r: 0.029, x: 0.095, y: -0.028, belly: -0.036, nose: [-0.045, -0.06], half: 0.026, colour: R, fold: 1 }); B.lines([[0.18, 0.05, 0.18, 0.72], [0.5, 0.05, 0.5, 0.72], [0.18, 0.3, 0.9, 0.3]]); B.lines([[0.3, 0.1, 0.3, 0.45], [0.2, 0.3, 0.9, 0.3]], 'tail'); B.lines([[0.1, 0.35, 0.9, 0.35], [0.5, 0.08, 0.5, 0.62]], 'fin'); B.mark(0.62, 0.42, 0.044); B.lights(); core(B, B.fuse, 0, 0.004, 0.7235, 0.034);
    const k = B.k.fuse; k.rod([0, 0.0, -0.7], [0, 0.0, -0.76], 0.0016, '#d8d3c8', 5).two(q => { k.box(0.003, 0.084, 0.036, q * 0.0745, 0, -0.128, R).box(0.03, 0.002, 0.004, q * 0.066, 0.02, -0.52, PAL.ink); }).box(0.004, 0.016, 0.022, 0, 0.083, 0.1, W).box(0.003, 0.02, 0.026, 0, -0.092, -0.18, PAL.ink).box(0.012, 0.003, 0.05, 0, 0.072, 0.24, N);
    for (const q of [-1, 1]) panel(B, { at: [q * 0.071, 0.024, 0.34], size: [0.004, 0.045, 0.1], axis: 'y', turn: q * 0.95, colour: R, by: braking });
    B.smoke = [0, -0.03, 0.78];
  },
  f22(B) {
    const G = '#8d989b', D = '#6f7c82', L = '#a9b3b2', A = PAL.orange;
    B.wing(p => p.top ? (p.s > 0.93 ? D : p.c < 0.12 ? L : p.s > 0.44 && p.s < 0.72 && p.c > 0.3 ? D : G) : L);
    B.tail(p => p.c < 0.14 ? L : p.top ? G : L); B.fins(p => p.s > 0.86 ? A : p.c < 0.14 ? L : D, { span: 0.27, root: 0.34, tip: 0.13, z0: 0.24, y: 0.05, x: 0.16, sweep: 0.2, t: 0.05, ctl: 0.32, cant: 28 });
    B.body([[-0.86, 0.004, 0.002, -0.008, 1.5], [-0.72, 0.046, 0.03, -0.03, 1.5], [-0.52, 0.076, 0.056, -0.048, 1.6], [-0.34, 0.108, 0.062, -0.062, 2], [-0.1, 0.168, 0.066, -0.07, 3], [0.2, 0.18, 0.062, -0.066, 3.4], [0.44, 0.17, 0.05, -0.048, 3.4], [0.6, 0.13, 0.036, -0.032, 3.6]],
      (x, d) => { d.fill(G, ALL); d.fill(L, [[-0.9, -0.2], [-0.9, -0.006], [0.7, -0.016], [0.7, -0.2]]); d.fill(D, [[-0.9, -0.1], [-0.79, -0.1], [-0.77, 0.1], [-0.9, 0.1]]); d.fill(D, [[-0.2, 0.0], [0.7, 0.0], [0.7, 0.1], [-0.1, 0.1]]); d.fill('#59646a', [[0.52, -0.1], [0.7, -0.1], [0.7, 0.1], [0.52, 0.1]]); d.text('RAPTOR', -0.54, -0.022, 0.03, '#4c575c'); });
    B.canopy({ z0: -0.64, z1: -0.25, hw: 0.047, y0: 0.03, y1: 0.05, h: 0.066, peak: 0.46, hoops: [], glass: '#c99a3e', opacity: 0.5, seats: [0.42], helmet: '#7d8a80', suit: '#55604f', frame: '#59646a' });
    for (const s of [-1, 1]) { B.fuse.add(pod(s * 0.118, -0.008, [[-0.4, 0.034, 0.042], [-0.3, 0.04, 0.05], [-0.12, 0.044, 0.05], [0.05, 0.03, 0.03]], () => G, { e: 4, back: null }));
      const g = new THREE.Group(); g.userData.live = true; g.position.set(s * 0.062, 0.002, 0.57); const n = new Kit(); n.box(0.1, 0.004, 0.09, 0, 0.022, 0.045, '#59646a', 0.12).box(0.1, 0.004, 0.09, 0, -0.022, 0.045, '#59646a', -0.12); for (let i = 0; i < 5; i++) n.box(0.0018, 0.0052, 0.088, -0.04 + i * 0.02, 0.022, 0.045, '#3f484c', 0.12).box(0.0018, 0.0052, 0.088, -0.04 + i * 0.02, -0.022, 0.045, '#3f484c', -0.12); n.two(q => n.box(0.003, 0.036, 0.06, q * 0.05, 0, 0.03, '#4c575c')); g.add(new THREE.Mesh(n.done(0), skin)); B.fuse.add(g); core(B, g, 0, 0, 0.012, 0.042, 0.017); flame(B, g, 0, 0, 0.08, 0.034, 0.42, 0.45); B.on((sim, dt) => { const w = sim.crashed ? 0 : sim.surf.elev * 0.9 + s * sim.surf.ail * 0.35; g.rotation.x += (w - g.rotation.x) * (dt ? Math.min(1, dt * 9) : 1); }); } // nozzles tilt up and down with the stick
    B.gear({ r: 0.03, x: 0.13, y: -0.034, belly: -0.0675, nose: [-0.034, -0.055], half: 0.03, colour: L, fold: 1 }); bay(B, { y: -0.0708, z: -0.12, half: 0.05, len: 0.26, colour: L });
    B.lines([[0.34, 0.12, 0.34, 0.76], [0.6, 0.12, 0.6, 0.76], [0.3, 0.12, 0.93, 0.12], [0.36, 0.44, 0.45, 0.52, 0.52, 0.44, 0.58, 0.5], [0.72, 0.2, 0.82, 0.7]]); B.lines([[0.3, 0.14, 0.3, 0.44], [0.6, 0.14, 0.6, 0.44]], 'tail'); B.lines([[0.12, 0.15, 0.85, 0.15], [0.45, 0.15, 0.45, 0.66]], 'fin'); B.mark(0.76, 0.42, 0.036, [[1, '#59646a'], [0.78, G], [0.4, '#59646a']]); B.lights(); B.toe = 0.5; B.flapUp = 0.4;
    { const k = B.k.fuse; k.rod([0, -0.003, -0.86], [0, -0.003, -0.9], 0.0014, '#4c575c', 4).two(q => { k.box(0.002, 0.007, 0.07, q * 0.1, 0.026, -0.36, '#cfe0a8').box(0.02, 0.002, 0.03, q * 0.052, 0.0655, -0.05, '#59646a', 0, 0.5 * q).box(0.03, 0.002, 0.05, q * 0.09, 0.0665, 0.12, D).box(0.016, 0.003, 0.02, q * 0.056, 0.01, -0.63, '#59646a'); for (let i = 0; i < 5; i++) k.add(new Kit().box(0.012, 0.0025, 0.012, -0.05 + i * 0.025, 0.06, 0.24, '#59646a', 0, 0.785).l[0]); }).box(0.012, 0.002, 0.05, 0, 0.0675, -0.16, '#59646a'); } // formation strips, intake vents, sawtooth panels, refuelling door
    B.burner = true; B.smoke = [0, 0, 0.72];
  },
  f117(B) {
    const K = ['#3b3d42', '#46494f', '#33353a', '#3f4247'], A = PAL.mustard;
    B.wing(p => p.s > 0.95 ? A : p.top ? K[p.c < 0.35 ? 1 : 0] : K[2]);
    B.vtail(p => p.s > 0.88 ? A : K[p.c < 0.4 ? 1 : 3], { span: 0.32, root: 0.2, tip: 0.12, z0: 0.36, y: 0.02, x: 0.03, sweep: 0.24, t: 0.05, ctl: 0.45, cant: 42 });
    B.fuse.add(hull([[-0.72, 0.006, -0.012, 0.003, -0.008, -0.004, 0.003, -0.016], [-0.4, 0.13, -0.012, 0.062, 0.05, 0.075, 0.06, -0.05], [-0.24, 0.195, -0.012, 0.075, 0.1, 0.152, 0.1, -0.062], [0.06, 0.25, -0.01, 0.12, 0.062, 0.096, 0.13, -0.062], [0.3, 0.22, -0.008, 0.11, 0.036, 0.05, 0.12, -0.04], [0.47, 0.17, -0.006, 0.08, 0.008, 0.012, 0.08, -0.016]], (i, j) => K[(i * 3 + j) % 4]));
    B.fuse.add(plate([[0, -0.72], [0.435, 0.245], [0.3, 0.33], [0, 0.3]], -0.012, 0.012, mat(K[0]))); // one straight leading edge from nose to wingtip
    // flat cockpit panes and the gridded intakes either side of it
    B.fuse.add(hull([[-0.4, 0.012, 0.068, 0.006, 0.076, 0.078, 0.006, 0.05], [-0.262, 0.066, 0.1, 0.03, 0.142, 0.15, 0.03, 0.08], [-0.245, 0.066, 0.1, 0.03, 0.142, 0.15, 0.03, 0.08]], (i, j) => j === 1 || j === 5 || j === 0 || j === 6 ? '#8a7140' : K[2]));
    for (const s of [-1, 1]) B.fuse.add(pod(s * 0.125, 0.05, [[-0.235, 0.034, 0.02], [-0.1, 0.034, 0.022], [0.04, 0.02, 0.008]], () => K[1], { e: 6, back: null }));
    B.gear({ r: 0.028, x: 0.12, y: -0.026, belly: -0.063, nose: [-0.03, -0.0515], half: 0.028, colour: K[1], fold: 1 }); bay(B, { y: -0.0635, z: -0.1, half: 0.045, len: 0.22, colour: K[1] }); B.lights(); chute(B, 0.5, 0.012); B.toe = 0.6;
    B.lines([[0.25, 0.1, 0.25, 0.72], [0.55, 0.1, 0.55, 0.72], [0.2, 0.36, 0.94, 0.36]]); B.lines([[0.5, 0.06, 0.5, 0.54]], 'fin');
    { const k = B.k.fuse, E = '#55585f'; for (const x of [-0.05, -0.022, 0.022, 0.05]) k.rod([x, -0.012, -0.72 + Math.abs(x) * 1.6], [x, -0.012, -0.79 + Math.abs(x) * 1.6], 0.0017, '#a89f93', 5); k.two(q => { for (let i = 0; i < 5; i++) k.box(0.0018, 0.036, 0.003, q * (0.099 + i * 0.013), 0.05, -0.2385, E); for (let i = 0; i < 3; i++) k.box(0.06, 0.0018, 0.003, q * 0.125, 0.038 + i * 0.012, -0.2385, E); for (let i = 0; i < 7; i++) k.box(0.002, 0.007, 0.035, q * (0.02 + i * 0.022), 0.008, 0.452, '#7a6a58'); k.box(0.016, 0.003, 0.02, q * 0.035, 0.066, 0.02, E, 0, 0.785).box(0.012, 0.0025, 0.012, q * 0.06, 0.056, 0.16, E, 0, 0.785).rod([q * 0.012, 0.0765, -0.4], [q * 0.031, 0.145, -0.26], 0.002, E, 4).rod([q * 0.031, 0.145, -0.26], [q * 0.066, 0.1, -0.262], 0.002, E, 4).rod([q * 0.012, 0.068, -0.4], [q * 0.066, 0.1, -0.262], 0.002, E, 4); }).box(0.03, 0.022, 0.004, 0, 0.066, -0.425, '#7b4a3a', -0.6).rod([0, 0.078, -0.4], [0, 0.151, -0.262], 0.002, E, 4).box(0.34, 0.003, 0.02, 0, 0.004, 0.475, '#8a7a66'); } // probes, intake grids, exhaust slot tiles, canopy frames
    B.smoke = [0, 0, 0.55];
  },
  sr71(B) {
    const K = '#34363d', L = '#43464e', R = PAL.orange;
    B.wing(p => p.top ? (p.c < 0.1 ? L : p.s > 0.2 && p.s < 0.225 ? R : K) : '#2b2d33');
    B.fins(p => p.s > 0.45 && p.s < 0.6 ? R : p.c < 0.2 ? L : K, { span: 0.2, root: 0.25, tip: 0.14, z0: 0.27, y: 0.035, x: 0.262, sweep: 0.09, t: 0.055, ctl: 0.4, cant: -15 });
    B.body([[-1.16, 0.003, 0.002, -0.006, 1.4], [-0.95, 0.05, 0.026, -0.02, 1.35], [-0.7, 0.084, 0.048, -0.03, 1.35], [-0.4, 0.1, 0.054, -0.036, 1.45], [-0.1, 0.086, 0.054, -0.042, 1.7], [0.25, 0.07, 0.048, -0.04, 2], [0.52, 0.04, 0.03, -0.022, 2], [0.68, 0.006, 0.008, 0, 2]],
      (x, d) => { d.fill(K, ALL); d.fill(L, [[-1.2, -0.002], [0.7, -0.002], [0.7, 0.008], [-1.2, 0.008]]); d.fill(R, [[-0.36, 0.014], [0.1, 0.014], [0.1, 0.019], [-0.36, 0.019]]); }, 18);
    B.canopy({ z0: -0.88, z1: -0.7, hw: 0.03, y0: 0.028, y1: 0.041, h: 0.034, hoops: [0.3, 0.8], seats: [0.55], opacity: 0.62, glass: '#5f7f86', helmet: PAL.cream, suit: '#b5893a' }); B.canopy({ z0: -0.71, z1: -0.56, hw: 0.026, y0: 0.042, y1: 0.05, h: 0.022, hoops: [0.3, 0.75], seats: [0.45], opacity: 0.7, glass: '#5f7f86', helmet: PAL.cream, suit: '#b5893a' });
    B.fuse.add(plate([[0.07, -0.62], [0.115, -0.3], [0.2, 0.1], [0, 0.1], [0, -0.62]], 0, 0.012, mat(K)));
    for (const s of [-1, 1]) { B.fuse.add(pod(s * 0.262, 0.004, [[-0.12, 0.044, 0.044], [0.0, 0.055, 0.055], [0.28, 0.058, 0.058], [0.48, 0.05, 0.05], [0.56, 0.04, 0.04]], (i) => i === 3 ? '#5d5650' : i === 0 ? L : K));
      const g = new THREE.Group(); g.userData.live = true; g.position.set(s * 0.262, 0.004, -0.1); const q = new Kit().add(new THREE.ConeGeometry(0.031, 0.12, 14).rotateX(-Math.PI / 2).translate(0, 0, -0.06).toNonIndexed()); q.l[0] = shadeAll(q.l[0], L); q.drum(0.0315, 0.05, 0, 0, 0.022, shade(L, 0.8), 'z', 14, 0.028); g.add(new THREE.Mesh(q.done(0), skin)); B.fuse.add(g); B.on((sim, dt) => { const w = -0.1 + 0.045 * Math.min(1, Math.max(0, (sim.air.length() - 24) / 24)); g.position.z += (w - g.position.z) * (dt ? Math.min(1, dt * 2) : 1); }); // spikes slide back at speed
      petals(B, B.fuse, s * 0.262, 0.004, 0.55, 0.041, 0.045, { n: 16 }); core(B, B.fuse, s * 0.262, 0.004, 0.562, 0.034); flame(B, B.fuse, s * 0.262, 0.004, 0.575, 0.032, 0.62); const k = B.k.fuse; for (const [z, r, c] of [[-0.02, 0.0548, L], [0.1, 0.0572, '#26282e'], [0.3, 0.0585, L], [0.42, 0.054, '#26282e']]) k.drum(r, 0.004, s * 0.262, 0.004, z, c, 'z', 20); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28; k.box(0.012, 0.002, 0.03, s * 0.262 + Math.cos(a) * 0.056, 0.004 + Math.sin(a) * 0.056, 0.06, '#26282e', 0, 0, a + Math.PI / 2); } } // rings and bypass doors on the engine pods
    B.gear({ r: 0.026, x: 0.12, y: -0.012, belly: -0.034, nose: [-0.012, -0.031], half: 0.026, colour: '#2b2d33', fold: 1, hub: '#a89f93', twin: true }); B.lights(); chute(B, 0.6, 0.02); B.burner = true;
    B.lines([[0.2, 0.05, 0.2, 0.8], [0.72, 0.1, 0.72, 0.8], [0.2, 0.3, 0.9, 0.3], [0.64, 0.55, 0.92, 0.55]], 'wing', '#5a5e68'); B.lines([[0.3, 0.1, 0.3, 0.56]], 'fin', '#5a5e68'); B.mark(0.8, 0.45, 0.026, [[1, '#8a8f98'], [0.76, K], [0.4, '#8a8f98']]);
    { const k = B.k.fuse; k.rod([0, -0.002, -1.16], [0, -0.002, -1.26], 0.0017, '#a89f93', 5).rod([0, -0.002, -1.2], [0, 0.004, -1.225], 0.001, '#a89f93', 4).box(0.022, 0.002, 0.04, 0, 0.0548, -0.42, '#5a5e68').box(0.012, 0.0025, 0.16, 0, 0.055, -0.2, '#26282e').two(q => { k.rod([q * 0.05, 0.014, -0.95], [q * 0.1, 0.012, -0.4], 0.0012, '#5a5e68', 4).box(0.018, 0.002, 0.018, q * 0.05, 0.047, -0.3, '#5a5e68', 0, 0, -q * 0.5); }); } // nose probe, refuelling door, spine
    B.smoke = [0, 0, 0.72];
  },
  a10(B) {
    const G = '#7f8a7c', D = '#5e6a60', L = '#a3aa98', R = '#b93c22', W = PAL.cream;
    B.wing(p => p.top ? (p.s > 0.94 ? L : (p.s > 0.3 && p.s < 0.48) || (p.s > 0.66 && p.s < 0.8) ? D : G) : L);
    B.tail(p => p.top ? (p.s > 0.5 ? D : G) : L); B.fins(p => p.s > 0.8 ? PAL.mustard : p.s > 0.36 && p.s < 0.6 ? D : G, { span: 0.25, root: 0.21, tip: 0.13, z0: 0.59, y: -0.02, x: 0.268, sweep: 0.06, t: 0.07, ctl: 0.38, cant: 0 });
    B.body([[-0.66, 0.026, -0.004, -0.05, 2], [-0.6, 0.044, 0.018, -0.074, 2.1], [-0.46, 0.058, 0.044, -0.088, 2.3], [-0.28, 0.064, 0.056, -0.092, 2.6], [0, 0.062, 0.058, -0.088, 2.8], [0.3, 0.05, 0.054, -0.06, 2.6], [0.58, 0.032, 0.046, -0.016, 2.4], [0.83, 0.012, 0.034, 0.008, 2]],
      (x, d) => { d.fill(G, ALL); d.fill(L, [[-0.7, -0.2], [-0.7, -0.05], [-0.2, -0.06], [0.9, -0.01], [0.9, -0.2]]); d.fill(D, [[0.0, 0.1], [0.26, 0.1], [0.2, -0.02], [0.05, -0.01]]);
        // shark mouth
        d.fill(R, [[-0.67, -0.03], [-0.56, -0.032], [-0.43, -0.014], [-0.47, -0.05], [-0.56, -0.075], [-0.67, -0.07]]);
        for (let i = 0; i < 6; i++) { const z = -0.645 + i * 0.03; d.fill(W, [[z, -0.031 + i * 0.002], [z + 0.026, -0.03 + i * 0.002], [z + 0.013, -0.047 + i * 0.002]]); d.fill(W, [[z, -0.074 + i * 0.002], [z + 0.026, -0.073 + i * 0.003], [z + 0.013, -0.058 + i * 0.002]]); }
        d.fill(W, [[-0.55, 0.0], [-0.515, 0.012], [-0.49, 0.006], [-0.515, -0.007]]); d.fill(PAL.ink, [[-0.522, 0.008], [-0.507, 0.009], [-0.507, -0.003], [-0.522, -0.003]]); d.text('WARTHOG', 0.42, 0.016, 0.034, '#454f47'); }, 16);
    B.canopy({ z0: -0.52, z1: -0.23, hw: 0.047, y0: 0.03, y1: 0.05, h: 0.068, hoops: [0.27, 0.36], seats: [0.5], helmet: '#7d8a80', suit: '#55604f', frame: D });
    const gun = new Kit(); for (let i = 0; i < 7; i++) { const a = i / 7 * 6.2832; gun.drum(0.0036, 0.11, Math.cos(a) * 0.0105, Math.sin(a) * 0.0105, 0, '#77716a', 'z', 6).drum(0.0022, 0.112, Math.cos(a) * 0.0105, Math.sin(a) * 0.0105, 0, PAL.ink, 'z', 5); } gun.drum(0.0165, 0.007, 0, 0, -0.035, '#a89f93', 'z', 12).drum(0.0165, 0.007, 0, 0, 0.02, '#a89f93', 'z', 12); spinner(B, 0, -0.036, -0.69, gun.done(0), sim => sim.firing ? 42 : 0); B.k.fuse.drum(0.019, 0.02, 0, -0.036, -0.645, PAL.ink, 'z', 12); // seven barrels that spin when it fires
    for (const s of [-1, 1]) {
      B.fuse.add(pod(s * 0.135, 0.118, [[0.16, 0.06, 0.06], [0.19, 0.07, 0.07], [0.33, 0.07, 0.07], [0.45, 0.052, 0.052], [0.5, 0.044, 0.044]], (i) => i === 0 ? L : i === 3 ? '#5d5650' : G)); spinner(B, s * 0.135, 0.118, 0.165, fan(0.058), sim => sim.crashed ? 0 : 4 + sim.rpm * 60); B.k.fuse.add(shadeAll(new THREE.TorusGeometry(0.0605, 0.004, 6, 20).translate(s * 0.135, 0.118, 0.16).toNonIndexed(), L)).drum(0.0708, 0.003, s * 0.135, 0.118, 0.26, D, 'z', 20).drum(0.02, 0.05, s * 0.135, 0.118, 0.518, '#5d5650', 'z', 12, 0.006); core(B, B.fuse, s * 0.135, 0.118, 0.502, 0.038);
      B.fuse.add(strut([s * 0.03, 0.03, 0.3], [s * 0.1, 0.09, 0.3], 0.018, mat(G)));
      B.fuse.add(pod(s * 0.2, -0.056, [[-0.16, 0.008, 0.01], [-0.1, 0.024, 0.026], [0.1, 0.024, 0.026], [0.2, 0.006, 0.008]], () => G, { front: null, back: null }));
      for (const x of [0.36, 0.5]) { B.k.fuse.box(0.006, 0.03, 0.09, s * x, -0.018, 0.0, D).box(0.034, 0.0016, 0.022, s * x, -0.04, 0.1, W).box(0.0016, 0.034, 0.022, s * x, -0.04, 0.1, W); B.fuse.add(pod(s * x, -0.04, [[-0.12, 0.004, 0.004], [-0.07, 0.014, 0.014], [0.08, 0.014, 0.014], [0.12, 0.006, 0.006]], (i) => i === 0 ? PAL.orange : W, { front: null, back: null, n: 8 })); }
    }
    B.gear({ r: 0.034, x: 0.2, y: -0.06, belly: -0.081, nose: [-0.06, -0.0885], half: 0.022, colour: G, fold: 1, noseX: 0.02 }); B.lights();
    B.lines([[0.12, 0.05, 0.12, 0.7], [0.32, 0.05, 0.32, 0.7], [0.55, 0.05, 0.55, 0.7], [0.12, 0.24, 0.94, 0.24], [0.12, 0.56, 0.94, 0.56], [0.75, 0.24, 0.75, 0.7]]); B.lines([[0.3, 0.1, 0.3, 0.56], [0.65, 0.1, 0.65, 0.56]], 'tail'); B.lines([[0.1, 0.3, 0.9, 0.3], [0.5, 0.06, 0.5, 0.6]], 'fin'); B.mark(0.86, 0.4, 0.046, [[1, '#454f47'], [0.78, L], [0.42, '#454f47']]);
    { const k = B.k.fuse; k.box(0.024, 0.003, 0.05, 0, 0.03, -0.57, D, -0.3).rod([0, 0.056, 0.02], [0, 0.085, 0.035], 0.003, W, 5).box(0.003, 0.02, 0.03, 0, -0.094, -0.1, PAL.ink).rod([0.7, 0.012, -0.1], [0.7, 0.012, -0.17], 0.0018, '#d8d3c8', 5).two(q => { k.box(0.002, 0.007, 0.05, q * 0.058, 0.02, -0.46, '#cfe0a8').box(0.02, 0.002, 0.02, q * 0.03, 0.0545, 0.12, D).box(0.003, 0.012, 0.09, q * 0.064, -0.02, -0.2, D); for (let i = 0; i < 3; i++) k.rod([q * 0.066, -0.05 + i * 0.014, -0.4], [q * 0.066, -0.05 + i * 0.014, -0.388], 0.002, D, 4); }).box(0.018, 0.026, 0.05, 0.05, -0.088, -0.28, D); } // refuelling door, aerials, wingtip probe, footsteps, laser pod
    for (const q of [-1, 1]) for (const u of [1, -1]) { const w = B.spec.wing, a = B.at(q, 'wing')(0.745, 1 - w.ail[2], u); panel(B, { at: [a.x, a.y, a.z], size: [w.span / 2 * 0.36, 0.003, 0.065], turn: -u * 0.95, colour: u > 0 ? G : L, by: braking, to: B.wg[q], rz: q * w.dihedral }); } // ailerons split open as air brakes
    B.smoke = [0, 0.12, 0.56];
  },
  f14(B) {
    const G = '#b9bdb4', D = '#8b938f', L = '#dcd9ca', K = PAL.ink, Y = PAL.mustard;
    B.wing(p => p.top ? (p.s > 0.92 ? Y : p.c < 0.12 ? D : G) : L);
    B.tail(p => p.top ? (p.s > 0.82 ? Y : G) : L); B.fins(p => p.s > 0.78 && p.s < 0.88 ? Y : p.s > 0.12 ? K : G, { span: 0.27, root: 0.3, tip: 0.12, z0: 0.38, y: 0.05, x: 0.13, sweep: 0.22, t: 0.05, ctl: 0.3, cant: 4 });
    B.body([[-0.86, 0.004, 0.0, -0.01, 2], [-0.74, 0.034, 0.03, -0.04, 2], [-0.56, 0.054, 0.056, -0.06, 2.1], [-0.32, 0.062, 0.076, -0.064, 2.2], [-0.05, 0.062, 0.076, -0.05, 2.4], [0.2, 0.06, 0.06, -0.03, 2.6], [0.45, 0.05, 0.04, -0.012, 3], [0.64, 0.04, 0.018, -0.002, 4]],
      (x, d) => { d.fill(G, ALL); d.fill(L, [[-0.9, -0.2], [-0.9, -0.012], [0.7, -0.006], [0.7, -0.2]]); d.fill(K, [[-0.9, -0.1], [-0.765, -0.1], [-0.75, 0.1], [-0.9, 0.1]]); d.fill(Y, [[-0.72, 0.004], [-0.3, 0.012], [-0.3, 0.02], [-0.72, 0.01]]); d.fill(K, [[-0.63, 0.03], [-0.55, 0.045], [-0.55, 0.08], [-0.63, 0.08]]); d.text('TOMCAT', -0.52, -0.02, 0.04, K); });
    B.canopy({ z0: -0.66, z1: -0.22, hw: 0.047, y0: 0.036, y1: 0.066, h: 0.066, peak: 0.4, hoops: [0.2, 0.55], seats: [0.36, 0.7], helmet: PAL.mustard, suit: '#55604f', frame: '#59646a' });
    B.fuse.add(plate([[0.05, -0.42], [0.27, -0.02], [0.27, 0.2], [0.18, 0.46], [0.05, 0.5]], 0.024, 0.036, mat(G)));
    for (const s of [-1, 1]) B.fuse.add(pod(s * 0.122, -0.012, [[-0.3, 0.04, 0.056], [-0.16, 0.046, 0.058], [0.2, 0.05, 0.054], [0.48, 0.05, 0.05], [0.56, 0.05, 0.05]], (i) => i === 3 ? D : G, { e: 2.6 }));
    for (const s of [-1, 1]) { petals(B, B.fuse, s * 0.122, -0.012, 0.555, 0.049, 0.095, { n: 16 }); core(B, B.fuse, s * 0.122, -0.012, 0.57, 0.04); flame(B, B.fuse, s * 0.122, -0.012, 0.63, 0.036, 0.5); B.k.fuse.box(0.003, 0.094, 0.05, s * 0.078, -0.012, -0.31, G).box(0.08, 0.004, 0.05, s * 0.122, 0.04, -0.29, D, 0.18).box(0.09, 0.002, 0.004, s * 0.122, -0.066, 0.1, D); }
    for (const s of [-1, 1]) B.fuse.add(pod(s * 0.05, -0.082, [[-0.24, 0.004, 0.004], [-0.17, 0.015, 0.015], [0.1, 0.015, 0.015], [0.14, 0.008, 0.008]], (i) => i === 0 ? PAL.orange : L, { front: null, back: null, n: 8 }));
    B.gear({ r: 0.03, x: 0.16, y: -0.03, belly: -0.067, nose: [-0.05, -0.0625], half: 0.03, colour: L, fold: 1, twin: true, solo: true }); B.lights(); B.burner = true; panel(B, { at: [0, 0.044, 0.3], size: [0.085, 0.004, 0.13], turn: -0.85, colour: G, by: braking });
    B.lines([[0.34, 0.1, 0.34, 0.74], [0.62, 0.1, 0.62, 0.74], [0.3, 0.13, 0.92, 0.13], [0.3, 0.6, 0.92, 0.6]]); B.lines([[0.25, 0.14, 0.25, 0.48], [0.6, 0.14, 0.6, 0.48]], 'tail'); B.lines([[0.1, 0.3, 0.76, 0.3]], 'fin', '#5a5e68'); B.mark(0.78, 0.4, 0.04, [[1, PAL.teal], [0.72, L], [0.4, PAL.orange]]);
    { const k = B.k.fuse; k.rod([0, -0.005, -0.86], [0, -0.005, -0.92], 0.0016, '#a89f93', 5).drum(0.012, 0.05, 0, -0.056, -0.68, G, 'z', 10, 0.009).drum(0.009, 0.006, 0, -0.056, -0.707, PAL.ink, 'z', 10).rod([0, -0.03, 0.42], [0, -0.028, 0.66], 0.004, '#d8d3c8', 6).box(0.012, 0.008, 0.02, 0, -0.03, 0.665, PAL.ink).box(0.05, 0.02, 0.014, 0, 0.002, 0.645, D).two(q => { k.box(0.002, 0.007, 0.05, q * 0.0555, 0.012, -0.6, '#cfe0a8').box(0.003, 0.05, 0.12, q * 0.125, -0.088, 0.44, L, 0, 0, q * 0.2).rod([q * 0.05, 0.045, -0.4], [q * 0.26, 0.0435, -0.02], 0.0012, D, 4).rod([q * 0.27, 0.0435, 0.0], [q * 0.18, 0.0435, 0.44], 0.0012, D, 4); for (let i = 0; i < 4; i++) k.box(0.05, 0.002, 0.003, q * 0.12, 0.0435, 0.06 + i * 0.03, D); }).box(0.002, 0.012, 0.05, -0.056, -0.028, -0.55, PAL.ink); } // camera pod, tail hook, belly fins, glove panels, gun port
    B.smoke = [0, 0, 0.74];
  },
};

export function buildPlane(spec) {
  const root = new THREE.Group(), parts = { fuse: new THREE.Group(), wingL: new THREE.Group(), wingR: new THREE.Group(), tail: new THREE.Group(), fin: new THREE.Group() };
  Object.values(parts).forEach(p => root.add(p));
  const S = { ail: [], flap: [], elev: [], rud: [], vtail: [], swing: [] };
  const add = (g, geo) => g.add(new THREE.Mesh(geo, skin)), jobs = [], ink = { wingL: [], wingR: [], tail: [], fin: [] }, kits = Object.fromEntries(Object.keys(parts).map(k => [k, new Kit()])), surf = {};
  const B = {
    fuse: parts.fuse, spec, parts, k: kits, wg: { [-1]: parts.wingL, 1: parts.wingR }, on: f => jobs.push(f), canopy: o => canopy(B, o),
    // one entry for each surface: how to find a point on it, its paint and where its markings go
    at: (side, name) => surf[name].find(q => q.side === side).at,
    lines(list, name = 'wing', colour, wide) { for (const q of surf[name]) for (const up of name === 'fin' ? [1, -1] : [1, -1]) for (const l of list) { const p = []; for (let i = 0; i < l.length; i += 2) p.push([l[i], l[i + 1]]); q.ink.push(ribbon(q.at, p, colour || ((s, c) => shade(q.paint({ s, c, top: up > 0, side: q.side, move: false }), 0.7)), up, wide)); } },
    ribs(n, name = 'wing', wide = 0.0022) { const hc = surf[name][0].hc; B.lines(Array.from({ length: n }, (_, i) => { const s = 0.06 + (i + 0.5) / n * 0.86; return [s, 0.02, s, hc - 0.01]; }), name, (s, c) => shade('#8d8571', 1), wide * 0.55); }, spar(c, name = 'wing') { B.lines([[0.04, c, 0.92, c]], name, '#8d8571', 0.0013); }, rib(s, c) { B.lines([[s, 0.01, s, 0.74]], 'wing', c, 0.004); },
    mark(s, c, r, rings = [[1, PAL.teal], [0.72, PAL.cream], [0.4, PAL.orange]]) { for (const q of surf.wing) for (const up of [1, -1]) q.ink.push(roundel(q.at, s, c, rings.map(([k, v]) => [k * r, v]), up)); },
    // control horns and pushrods on the moving surfaces of the simpler models
    horns() { const w = spec.wing, s = (w.ail[0] + w.ail[1]) / 2 - 0.1, h = 1 - w.ail[2]; for (const q of [-1, 1]) { const a = B.at(q, 'wing')(s, h + 0.03, -1), b = B.at(q, 'wing')(s, h - 0.32, -1), k = q < 0 ? kits.wingL : kits.wingR; k.box(0.003, 0.018, 0.012, a.x, a.y - 0.009, a.z, PAL.cream).rod([a.x, a.y - 0.016, a.z], [b.x, b.y - 0.012, b.z], 0.0012, PAL.ink, 4).box(0.02, 0.006, 0.034, b.x, b.y - 0.001, b.z, '#3a3638').box(0.004, 0.014, 0.006, b.x, b.y - 0.008, b.z, PAL.cream); } },
    gear({ r, x, y, belly, nose, half, colour, hub, twin, solo, noseX = 0 }) { const g = spec.gear; for (const s of [-1, 1]) leg(B, { at: [s * x, y, g[1].p[2] - 0.01], foot: [s * Math.abs(g[1].p[0]), g[1].p[1], g[1].p[2]], r, w: twin && !solo ? 0.012 : 0.021, twin: twin && !solo ? 0.011 : 0, hub, belly, half, colour }); leg(B, { at: [noseX, nose[0], g[2].p[2]], foot: g[2].p, r: r * 0.84, w: twin ? 0.012 : 0.017, twin: twin ? 0.011 : 0.0001, hub, steer: true, fold: [0, 0, spec.id === 'f22' || spec.id === 'jet' ? 1 : -1], belly: nose[1], half: 0.018, colour, lamp: true }); },
    lights() { const w = spec.wing, belly = { jet: -0.087, f22: -0.0735, f117: -0.067, sr71: -0.044, a10: -0.094, f14: -0.05 }[spec.id], a = B.at(1, 'wing')(0.95, 0.3, 1), t = spec.fin; const L = [-1, 1].map(s => { const p = B.at(s, 'wing')(0.955, 0.25, 1); return [B.wg[s], p.x, p.y - 0.002, p.z, s < 0 ? '#ff4b3a' : '#4be07a']; }); lamps(B, [...L, [parts.fuse, 0, spec.fin.y * 0.4, spec.hull[1][2] - 0.02, '#fff6dc', 0.004]]); strobe(B, 0, belly, 0.04); for (const s of [-1, 1]) strobe(B, B.at(s, 'wing')(0.95, 0.75, 1).x, a.y, B.at(s, 'wing')(0.95, 0.75, 1).z, 0.5, B.wg[s]); },
    wing(paint) {
      const w = spec.wing; surf.wing = [-1, 1].map(side => ({ side, at: onWing(w, side, 1 - w.ail[2]), hc: 1 - w.ail[2], paint, ink: side < 0 ? ink.wingL : ink.wingR }));
      for (const side of [-1, 1]) {
        let G = side < 0 ? parts.wingL : parts.wingR; const cuts = [];
        if (spec.swing) { // swing wing: turns about a pivot inside the glove
          const piv = new THREE.Group(), off = new THREE.Group(), { x, z } = spec.swing; piv.position.set(side * x, 0, z); off.position.set(-side * x, 0, -z); piv.add(off); piv.userData.live = off.userData.live = true; G.add(piv); S.swing.push([piv, side]); G = off; B.wg[side] = off;
        }
        if (w.elevon) cuts.push([...w.elevon, 'elev']); if (w.flap) cuts.push([...w.flap, 'flap']); cuts.push([...w.ail, 'ail']);
        const hc = 1 - w.ail[2]; let s = 0;
        add(G, wingPiece(w, side, 0, 1, 0, hc, paint));
        for (const [a, b, c, k] of cuts) {
          if (a > s + 0.001) add(G, wingPiece(w, side, s, a, hc, 1, paint));
          const h = hinged(w, side, a + 0.004, b - 0.004, hc + 0.006, paint); G.add(h.group);
          k === 'ail' ? S.ail.push([h.mesh, side]) : S[k].push(h.mesh); s = b;
        }
        add(G, wingPiece(w, side, s, 1, hc, 1, paint));
      }
    },
    tail(paint) { const w = spec.tail; surf.tail = [-1, 1].map(side => ({ side, at: onWing(w, side, 1 - w.ctl), hc: 1 - w.ctl, paint, ink: ink.tail })); for (const s of [-1, 1]) { add(parts.tail, wingPiece(w, s, 0, 1, 0, 1 - w.ctl, paint)); const h = hinged(w, s, 0.05, 1, 1 - w.ctl + 0.01, paint); parts.tail.add(h.group); S.elev.push(h.mesh); } },
    fin(paint) {
      const f = spec.fin, w = { ...f, span: f.span * 2, y: 0, dihedral: 0, camber: 0 }, V = new THREE.Matrix4().makeTranslation(0, f.y, 0).multiply(UPZ); surf.fin = [{ side: 1, at: onWing(w, 1, 1 - f.ctl), V, hc: 1 - f.ctl, paint, ink: B.finInk(V) }];
      const g = wingPiece(w, 1, 0, 1, 0, 1 - f.ctl, paint, 40); g.applyMatrix4(V); add(parts.fin, g);
      const h = hinged(w, 1, 0.025, 1, 1 - f.ctl + 0.01, paint, V); parts.fin.add(h.group); S.rud.push(h.mesh);
    },
    finInk: V => ({ push: g => ink.fin.push(g.applyMatrix4(V)) }),
    // two fins leaning out by `cant` degrees. They are drawn separately, but fly as the single fin in the aircraft data
    fins(paint, f, out = S.rud) {
      surf.fin = [];
      for (const side of [-1, 1]) {
        const w = { ...f, span: f.span * 2, y: 0, dihedral: 0, camber: 0 }, V = new THREE.Matrix4().makeTranslation(side * f.x, f.y, 0).multiply(new THREE.Matrix4().makeRotationZ(Math.PI / 2 - side * f.cant * Math.PI / 180)); surf.fin.push({ side: 1, at: onWing(w, 1, 1 - f.ctl), hc: 1 - f.ctl, paint, ink: B.finInk(V) });
        const g = wingPiece(w, 1, 0, 1, 0, 1 - f.ctl, paint, 40); g.applyMatrix4(V); add(parts.fin, g);
        const h = hinged(w, 1, 0.025, 1, 1 - f.ctl + 0.01, paint, V); parts.fin.add(h.group); out === S.rud ? (out.push(h.mesh), (S.toe ??= []).push([h.mesh, side])) : out.push([h.mesh, side]);
      }
    },
    vtail(paint, f) { B.fins(paint, f, S.vtail); },
    body(st, paint, count) { parts.fuse.add(body(st, paint, count, PANELS[spec.id])); },
    prop(z, y, R, c) { const p = propeller(z, y, R, c); parts.fuse.add(p.group); B.p = p; },
    wheels(r) { spec.gear.forEach((g, i) => { if (g.r === 0) return; const tail = spec.id === 'aerobat' && i === 2, q = tail ? 0.015 : r; parts.fuse.add(wheel(B, [g.p[0], g.p[1] + q, g.p[2]], q, tail ? 0.01 : 0.022, PAL.cream, !!g.steer)); }); },
  };
  DESIGNS[spec.id](B);
  for (const [n, k] of Object.entries(kits)) if (k.l.length) (n === 'wingL' ? B.wg[-1] : n === 'wingR' ? B.wg[1] : parts[n]).add(new THREE.Mesh(k.done(0), skin));
  for (const g of new Set([...Object.values(parts), B.wg[-1], B.wg[1]])) bake(g); for (const [n, l] of Object.entries(ink)) if (l.length) (n === 'wingL' ? B.wg[-1] : n === 'wingR' ? B.wg[1] : parts[n]).add(inked(l));
  root.traverse(o => { if (o.isMesh && !o.material.transparent) { o.castShadow = true; o.receiveShadow = true; } });
  let spin = 0, sweep = 0, clock = Math.random() * 9;
  return {
    root, parts, burner: !!B.burner, smoke: new THREE.Vector3(...B.smoke),
    update(sim, dt) {
      const s = sim.surf, bk = s.brake || 0; clock += dt; for (const f of jobs) f(sim, dt, clock);
      S.ail.forEach(([m, side]) => { m.rotation.x = -side * s.ail - (B.flapUp || 0) * bk; });
      S.flap.forEach(m => { m.rotation.x = s.flap; }); S.elev.forEach(m => { m.rotation.x = s.elev; });
      S.rud.forEach(m => { m.rotation.x = -s.rud; }); S.vtail.forEach(([m, side]) => { m.rotation.x = side * (s.elev + (B.toe || 0) * bk) - s.rud; }); if (B.toe && S.toe) S.toe.forEach(([m, side]) => { m.rotation.x = -s.rud - side * B.toe * bk; }); // rudders turn apart to slow it down
      if (S.swing.length) { const k = spec.swing, a = k.max * Math.min(1, Math.max(0, (sim.air.length() - k.v0) / (k.v1 - k.v0))); sweep += (a - sweep) * (dt ? Math.min(1, dt * 1.6) : 1); S.swing.forEach(([g, side]) => { g.rotation.y = -side * sweep; }); }
      if (B.p) {
        spin += dt * sim.rpm * 90; B.p.group.rotation.z = -spin;
        const fast = sim.rpm > 0.14; B.p.disc.visible = fast; B.p.blades.children.forEach(b => { b.visible = !fast; });
      }
    },
  };
}
