// Shape helpers shared by the aircraft, cars and tracks: rings joined into a solid, and a parts list merged into one mesh.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { facet, PAL } from './style.js';

const col = new THREE.Color(), K = '#2e2b2b', GLASS = '#3f6168', GLASS2 = '#5c8188', clamp = (x, a, b) => Math.min(b, Math.max(a, x));
// Grid of rings -> flat-shaded, per-face coloured geometry
export function loft(rings, paint, { flip = false, caps = true, wrap = false } = {}) {
  const n = rings[0].length, pos = [], idx = [], tag = [];
  rings.forEach(r => r.forEach(p => pos.push(p[0], p[1], p[2])));
  const tri = (a, b, c, i, j) => { flip ? idx.push(a, c, b) : idx.push(a, b, c); tag.push([i, j]); };
  const m = wrap ? n : n - 1;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < m; j++) {
    const a = i * n + j, b = i * n + (j + 1) % n, c = a + n, d = b + n;
    tri(a, c, b, i, j); tri(b, c, d, i, j);
  }
  if (caps) for (const e of [0, rings.length - 1]) {
    const r = rings[e], s = pos.length / 3, c = [0, 0, 0];
    r.forEach(p => { pos.push(p[0], p[1], p[2]); for (let k = 0; k < 3; k++) c[k] += p[k] / n; });
    pos.push(...c);
    for (let j = 0; j < m; j++) e ? tri(s + j, s + n, s + (j + 1) % n, e - 1, j) : tri(s + j, s + (j + 1) % n, s + n, 0, j);
  }
  let g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  g = facet(g);
  const P = g.attributes.position, C = new Float32Array(P.count * 3);
  for (let t = 0; t < tag.length; t++) {
    const x = (P.getX(3 * t) + P.getX(3 * t + 1) + P.getX(3 * t + 2)) / 3, y = (P.getY(3 * t) + P.getY(3 * t + 1) + P.getY(3 * t + 2)) / 3, z = (P.getZ(3 * t) + P.getZ(3 * t + 1) + P.getZ(3 * t + 2)) / 3;
    col.set(paint(tag[t][0], tag[t][1], x, y, z));
    for (let k = 0; k < 3; k++) col.toArray(C, (3 * t + k) * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return g;
}

export const tint = (g, c) => { g = facet(g); g.deleteAttribute('uv'); const n = g.attributes.position.count, a = new Float32Array(n * 3); col.set(c); for (let i = 0; i < n; i++) col.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; };
export const shade = (c, k) => '#' + col.set(c).multiplyScalar(k).getHexString();
// parts list with small helpers; `two` makes the same part on both sides
export class Kit {
  constructor() { this.l = []; }
  add(g) { this.l.push(g); return this; }
  box(w, h, d, x, y, z, c, rx = 0, ry = 0, rz = 0) { return this.add(tint(new THREE.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), c)); }
  rod(a, b, r, c, n = 6) { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), n), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()); return this.add(tint(g.applyQuaternion(q).translate(...A.lerp(B, 0.5).toArray()), c)); }
  drum(r, w, x, y, z, c, axis = 'z', n = 12, r2 = r) { const g = new THREE.CylinderGeometry(r2, r, w, n); if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(Math.PI / 2); return this.add(tint(g.translate(x, y, z), c)); }
  ball(rx, ry, rz, x, y, z, c, n = 9) { return this.add(tint(new THREE.SphereGeometry(1, n, Math.ceil(n * 0.7)).scale(rx, ry, rz).translate(x, y, z), c)); }
  two(fn) { fn(1); fn(-1); return this; }
  // body with real wheel arches. st: [z, half width, floor, shoulder, deck edge, deck middle], paint(row, x, y, z). Rows go up the side and in across the top: 3 sill, 4 side, 5 shoulder, 6 outer deck, 7 to 9 towards the middle
  shell(st, arches, paint, { tyre = 0.09, N = 34 } = {}) {
    const zs = new Set(), z0 = st[0][0], z1 = st.at(-1)[0]; for (let i = 0; i <= N; i++) zs.add(z0 + (z1 - z0) * i / N); for (const s of st) zs.add(s[0]); for (const [z, , R] of arches) for (let i = 0; i <= 12; i++) zs.add(z - R * Math.cos(i / 12 * Math.PI)); const list = [...zs].sort((a, b) => a - b).filter((z, i, l) => !i || z - l[i - 1] > 0.0012);
    const rings = list.map(z => { let i = 0; while (i < st.length - 2 && st[i + 1][0] < z) i++; const f = clamp((z - st[i][0]) / (st[i + 1][0] - st[i][0]), 0, 1), s = f * f * (3 - 2 * f) * 0.4 + f * 0.6, [, hw, yf, sh, dk, cr] = st[i].map((v, k) => v + (st[i + 1][k] - v) * s); let ya = yf; for (const [az, ay, R] of arches) { const d = Math.abs(z - az); if (d < R) ya = Math.max(ya, ay + Math.sqrt(R * R - d * d)); } ya = Math.min(ya, sh - 0.006); const xi = hw - tyre;
      const h = [[0, yf], [xi, yf], [xi, ya], [hw * 0.975, ya], [hw, ya + (sh - ya) * 0.36], [hw * 0.985, sh], [hw * 0.87, dk], ...[0.13, 0.062, 0.024].map(x => { x = Math.min(x, hw * x * 5); return [x, dk + (cr - dk) * (1 - (x / hw) ** 2)]; }), [0, cr]]; return [...h, ...h.slice(1, -1).reverse().map(([x, y]) => [-x, y])].map(([x, y]) => [x, y, z]); });
    let last = '', keep; // one colour for each panel, never two halves
    const g = loft(rings, (i, j, x, y, z) => { const row = j < 10 ? j : 19 - j, id = i + ',' + j; if (id !== last) { last = id; keep = row < 3 ? K : paint(row, x, y, (list[i] + list[Math.min(i + 1, list.length - 1)]) / 2); } return keep; }, { wrap: true, flip: true }); g.deleteAttribute('uv'); return this.add(g);
  }
  // cabin. st: [z, belt half width, belt y, roof half width, roof y], seg: what lies between each pair: 'w' windscreen, 'g' side glass, 'p' pillar
  cabin(st, seg, c, roof = c, crown = 0.008) {
    const mixp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t], rings = st.map(([z, b, yb, r, yr]) => { const B = [b, yb], R = [r, yr], h = [B, mixp(B, R, 0.12), mixp(B, R, 0.87), R, [r * 0.86, yr + crown * 0.5], [0, yr + crown]]; return [...h.slice(0, -1).map(([x, y]) => [-x, y, z]), ...h.slice().reverse().map(([x, y]) => [x, y, z])]; });
    const g = loft(rings, (i, j) => { const row = j < 5 ? j : 9 - j, s = seg[i]; if (row === 1) return s === 'g' ? GLASS : c; if (row >= 4) return s === 'w' ? GLASS2 : roof; return c; }, { flip: true }); g.deleteAttribute('uv'); return this.add(g);
  }
  done(cg) { const g = mergeGeometries(this.l.map(x => { x = x.index ? x.toNonIndexed() : x; for (const k of Object.keys(x.attributes)) if (!['position', 'normal', 'color'].includes(k)) x.deleteAttribute(k); return x; })); g.translate(0, -cg, 0); return g; }
}
