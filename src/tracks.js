// The race tracks: layout, hills, jumps, banking, and the racing line. Geometry only, no graphics, so it can be tested headless.
// Everything lies on the open grass north of the runway. +x is east, -z is north, and heading 0 faces north.
import { CatmullRomCurve3, Vector3 } from 'three';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
export const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j); return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v); };

// pts: centre line [x, z], closed. width: metres. wall: barrier this far outside the edge. bank: steepest banking, in degrees.
// stand: where the driver stand is, [x, height above the ground, z], picked for the clearest view of the whole lap
// relief: hills as [x, z, radius, height]. jumps: [where, kind], where counts along pts (2.5 is halfway between the third and fourth)
export const TRACKS = [
  {
    id: 'meadow', name: 'Meadow Park', type: 'Tarmac circuit', surface: 'tarmac', width: 7.4, bank: 3, laps: 3,
    blurb: 'Fast sweeps over gentle hills, then a tight back section. A fair test for every car.',
    pts: [[-40, -20], [20, -20], [76, -22], [118, -34], [130, -62], [106, -82], [68, -74], [36, -58], [8, -67], [3, -94], [32, -115], [74, -118], [94, -138], [66, -157], [12, -153], [-34, -141], [-55, -112], [-46, -84], [-64, -60], [-96, -68], [-112, -98], [-138, -106], [-153, -80], [-147, -46], [-122, -29], [-88, -23]],
    relief: [[95, -100, 42, 3.4], [-20, -130, 48, 4.2], [-125, -80, 40, 2.6]], jumps: [], theme: 'meadow', stand: [-35, 10, -45],
  },
  {
    id: 'speedway', name: 'Kiln Speedway', type: 'Banked oval', surface: 'tarmac', width: 9.6, bank: 17, wall: 0.9, laps: 5,
    blurb: 'Flat out between two walls. Stay in the slipstream of the car ahead and pick your moment.',
    pts: [[0, -28], [72, -34], [108, -50], [122, -78], [108, -106], [72, -122], [0, -122], [-72, -122], [-108, -106], [-122, -78], [-108, -50], [-72, -34]],
    relief: [], jumps: [], theme: 'speedway', stand: [0, 10, 4],
  },
  {
    id: 'harbour', name: 'Harbour Yard', type: 'Concrete drift course', surface: 'concrete', width: 9, bank: 0, wall: 1.1, laps: 3,
    blurb: 'Hairpins and long links between stacked containers. Built for going sideways.',
    pts: [[-10, -25], [-58, -26], [-80, -29], [-90, -41], [-80, -53], [-58, -57], [-46, -68], [-54, -86], [-70, -106], [-48, -126], [-10, -128], [42, -132], [68, -118], [58, -98], [24, -94], [-8, -91], [-15, -72], [6, -60], [38, -65], [66, -59], [68, -39], [40, -27]],
    relief: [], jumps: [], theme: 'harbour', stand: [0, 10, -75],
  },
  {
    id: 'quarry', name: 'Quarry Cross', type: 'Dirt jumps', surface: 'dirt', width: 7.4, bank: 13, laps: 3,
    blurb: 'Table-tops, a double and a run of bumps, with banked dirt corners. The buggy is at home here.',
    pts: [[-20, -23], [50, -24], [88, -34], [93, -56], [66, -64], [20, -57], [-22, -59], [-47, -72], [-36, -91], [10, -88], [58, -92], [83, -108], [68, -130], [20, -126], [-30, -130], [-76, -124], [-98, -98], [-88, -74], [-104, -52], [-102, -33], [-78, -25]],
    relief: [[-10, -108, 30, 2.4], [70, -78, 26, 1.8], [-70, -98, 26, 2]], jumps: [[0.55, 'table'], [4.5, 'double'], [5.6, 'hop'], [9.5, 'table'], [13.45, 'bumps'], [14.5, 'hop']], theme: 'quarry', stand: [0, 10, -75],
  },
  {
    id: 'ridge', name: 'Pine Ridge', type: 'Gravel hill rally', surface: 'gravel', width: 6.2, bank: 4, laps: 2,
    blurb: 'A narrow gravel road that climbs through the pines twice a lap. Four-wheel drive pays here.',
    pts: [[0, -23], [-62, -25], [-100, -27], [-128, -39], [-114, -62], [-142, -80], [-145, -112], [-114, -138], [-80, -126], [-70, -92], [-42, -78], [-16, -96], [-14, -128], [20, -150], [66, -153], [80, -126], [44, -112], [30, -84], [54, -63], [84, -72], [108, -94], [142, -88], [148, -58], [110, -36], [60, -26]],
    relief: [[130, -80, 38, 9], [62, -138, 34, 8.5], [-108, -124, 40, 10], [-24, -100, 26, 3.5]], jumps: [[9.5, 'hop'], [24.5, 'hop']], theme: 'ridge', stand: [-60, 32, -35],
  },
];

// a jump's height along the track, u metres from where it starts
const JUMPS = {
  hop: { len: 9, at: u => 0.42 * (u < 4 ? sm(0, 5.2, u) * 1.12 : 1 - sm(4, 9, u)) },
  table: { len: 17, at: u => 0.85 * (u < 5 ? sm(-1, 6, u) * 1.12 : u < 9.5 ? 0.98 : 1 - sm(9.5, 17, u)) },
  double: { len: 21, at: u => u < 5.4 ? 0.72 * sm(-1, 6.4, u) * 1.08 : u < 8 ? 0.76 - 0.42 * sm(5.4, 8, u) : u < 9.5 ? 0.34 : u < 12.5 ? 0.34 + 0.3 * sm(9.5, 12.5, u) : 0.64 * (1 - sm(12.5, 21, u)) },
  bumps: { len: 22.4, at: u => 0.12 * (1 - Math.cos(u / 3.2 * Math.PI * 2)) },
};
export const SHOULDER = 1.2, BLEND = 7; // flat ground beside the road, and how far out it takes to meet the hills

export class Track {
  constructor(def, ground = () => 0) {
    Object.assign(this, { def, id: def.id, name: def.name, ground });
    const curve = new CatmullRomCurve3(def.pts.map(([x, z]) => new Vector3(x, 0, z)), true, 'centripetal'); curve.arcLengthDivisions = def.pts.length * 60;
    const L = this.length = curve.getLength(), n = this.n = Math.round(L / 0.5), step = this.step = L / n, A = () => new Float32Array(n);
    Object.assign(this, { x: A(), z: A(), y: A(), tx: A(), tz: A(), k: A(), bank: A() }); this.hw = def.width / 2; this.wallAt = def.wall != null ? this.hw + def.wall : null;
    const p = new Vector3(), t = new Vector3(); for (let i = 0; i < n; i++) { curve.getPointAt(i / n, p); curve.getTangentAt(i / n, t); this.x[i] = p.x; this.z[i] = p.z; const l = Math.hypot(t.x, t.z); this.tx[i] = t.x / l; this.tz[i] = t.z / l; }
    const w = i => (i % n + n) % n, smooth = (a, r, times = 2) => { for (let q = 0; q < times; q++) { const b = a.slice(); let s = 0; for (let j = -r; j <= r; j++) s += b[w(j)]; for (let i = 0; i < n; i++) { a[i] = s / (2 * r + 1); s += b[w(i + r + 1)] - b[w(i - r)]; } } return a; };
    // curvature: positive when the road turns right
    for (let i = 0; i < n; i++) { const a = w(i - 3), b = w(i + 3); this.k[i] = (this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b]) / (6 * step); } smooth(this.k, 3);
    const top = Math.tan(def.bank * Math.PI / 180); for (let i = 0; i < n; i++) this.bank[i] = -clamp(this.k[i] * (def.bank > 10 ? 40 : 16), -1, 1) * top; smooth(this.bank, 14); // the outside of the corner is higher
    for (let i = 0; i < n; i++) this.y[i] = this.relief(this.x[i], this.z[i]); smooth(this.y, 10); // the road irons out the hills a little
    // distance along the track at a place counted in control points
    const at = u => { const c = curve.getPoint(u / def.pts.length); let b = 0, bd = 1e9; for (let i = 0; i < n; i++) { const d = (this.x[i] - c.x) ** 2 + (this.z[i] - c.z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
    this.jumps = def.jumps.map(([u, kind]) => { const J = JUMPS[kind], i0 = at(u) - Math.round(J.len / 2 / step); for (let j = 0; j * step <= J.len; j++) { this.y[w(i0 + j)] += J.at(j * step); this.bank[w(i0 + j)] *= 0.2; } return { s: w(i0) * step, len: J.len, kind }; });
    this.lift = Float32Array.from({ length: n }, (_, i) => Math.abs(this.bank[i]) * this.hw + 0.03);
    // quick lookup: for every 4 m square, the nearest sample of each stretch of road that comes close
    this.cells = new Map(); const reach = Math.max(this.hw + BLEND, this.wallAt || 0) + 5; this.cs = 4;
    for (let i = 0; i < n; i += 2) { const cx = Math.floor(this.x[i] / 4), cz = Math.floor(this.z[i] / 4), r = Math.ceil(reach / 4); for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b++) {
      const d = Math.hypot((cx + a + 0.5) * 4 - this.x[i], (cz + b + 0.5) * 4 - this.z[i]); if (d > reach + 3) continue; const key = (cx + a) * 4096 + cz + b, l = this.cells.get(key); if (!l) { this.cells.set(key, [[i, d]]); continue; }
      const near = l.find(q => { const g = Math.abs(q[0] - i); return Math.min(g, n - g) * step < 24; }); if (!near) l.push([i, d]); else if (d < near[1]) { near[0] = i; near[1] = d; } } }
    this.marks = Math.round(L / 10); // timing points, about every 10 m
    this.solids = this.dress(); this.grid = new Map(); for (const o of this.solids) { const k = Math.floor(o.x / 6) * 4096 + Math.floor(o.z / 6); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(o); }
    this.line = this.racingLine();
  }
  relief(x, z) { let h = 0; for (const [a, b, r, t] of this.def.relief) { const d = ((x - a) ** 2 + (z - b) ** 2) / (r * r); if (d < 6) h += t * Math.exp(-d * 1.6); } return this.def.relief.length ? h * sm(-9, -30, z) * sm(212, 168, Math.hypot(x / 1.35, z + 40)) : 0; }

  // nearest place on the road. near: search only around this sample, so a car never jumps to the next stretch over
  project(x, z, near = -1, span = 30, out = {}) {
    const { n } = this, d2 = i => (x - this.x[i]) ** 2 + (z - this.z[i]) ** 2; let best = -1, bd = 1e9;
    if (near >= 0) { for (let j = -span; j <= span; j += 5) { const i = (near + j + n) % n, d = d2(i); if (d < bd) { bd = d; best = i; } } }
    else { const l = this.cells.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)); if (l) for (const [i] of l) { const d = d2(i); if (d < bd) { bd = d; best = i; } } else for (let i = 0; i < n; i += 6) { const d = d2(i); if (d < bd) { bd = d; best = i; } } }
    for (const st of [4, 2, 1]) for (;;) { const a = (best + st) % n, b = (best - st + n) % n, da = d2(a), db = d2(b); if (da < bd && da <= db) { bd = da; best = a; } else if (db < bd) { bd = db; best = b; } else break; }
    const dx = x - this.x[best], dz = z - this.z[best], along = clamp(dx * this.tx[best] + dz * this.tz[best], -this.step, this.step);
    out.i = best; out.s = best * this.step + along; out.lat = dz * this.tx[best] - dx * this.tz[best]; out.along = along; return out; // lat is positive to the right
  }
  lerp(a, s) { const u = ((s / this.step) % this.n + this.n) % this.n, i = Math.floor(u), f = u - i; return a[i] * (1 - f) + a[(i + 1) % this.n] * f; }
  // height of the road surface, or of the ground where it runs out
  heightAt(s, lat, x, z) {
    const y = this.lerp(this.y, s), b = this.lerp(this.bank, s), a = Math.abs(lat), e = clamp(lat, -this.hw - 0.6, this.hw + 0.6), road = y + b * e + this.lerp(this.lift, s);
    if (a <= this.hw + 0.6) return road + this.ground(x, z); return mix(road, this.relief(x, z), sm(this.hw + SHOULDER, this.hw + BLEND, a)) + this.ground(x, z);
  }
  height(x, z) { const l = this.cells.get(Math.floor(x / 4) * 4096 + Math.floor(z / 4)); if (!l) return this.relief(x, z) + this.ground(x, z); const p = this.project(x, z, -1, 0, P); return Math.abs(p.lat) > this.hw + BLEND || Math.abs(p.along) >= this.step ? this.relief(x, z) + this.ground(x, z) : this.heightAt(p.s, p.lat, x, z); }
  surface(lat) { const a = Math.abs(lat); return a <= this.hw + 0.5 ? this.def.surface : 'grass'; }
  // a point on the road: s metres along, lat metres to the right
  point(s, lat = 0, out = new Vector3()) { const x = this.lerp(this.x, s), z = this.lerp(this.z, s), tx = this.lerp(this.tx, s), tz = this.lerp(this.tz, s); out.set(x - tz * lat, 0, z + tx * lat); out.y = this.heightAt(s, lat, out.x, out.z); return out; }
  heading(s) { return Math.atan2(this.lerp(this.tx, s), -this.lerp(this.tz, s)); }

  // things beside the track that a car can hit: [x, z, radius, height, kind]
  dress() {
    const out = [], { def, n, step } = this; let seed = 11 + def.name.length * 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const clear = (x, z, r) => { const p = this.project(x, z, -1, 0, P); return Math.hypot(x - this.x[p.i], z - this.z[p.i]) > this.hw + r && z < -12 - r && Math.hypot(x / 1.35, z + 40) < 163 && !out.some(o => (o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r * 0.35) ** 2 * 1.6); };
    const put = (x, z, r, h, kind, gap) => { if (clear(x, z, r + gap)) out.push({ x, z, r, h, kind, y: this.height(x, z), rot: rnd() * 6.28, tint: rnd() }); };
    const edge = (kind, r, h, gap, limit, every) => { for (let i = 0; i < n; i += Math.round(every / step)) { const k = this.k[i]; if (Math.abs(k) < limit) continue; const lat = -Math.sign(k) * (this.hw + gap); put(this.x[i] - this.tz[i] * lat, this.z[i] + this.tx[i] * lat, r, h, kind, gap - r - 0.4); } }; // along the outside of the corners
    if (def.theme === 'meadow') { edge('bale', 0.75, 0.9, 5.2, 0.035, 2.6); for (let i = 0; i < 46; i++) put(-150 + rnd() * 300, -150 + rnd() * 128, 1.1, 5 + rnd() * 4, 'tree', 6); }
    if (def.theme === 'quarry') { edge('tyres', 0.55, 0.8, 4.4, 0.04, 1.5); for (let i = 0; i < 90; i++) { const r = 0.7 + rnd() ** 3 * 3.4; put(-125 + rnd() * 250, -152 + rnd() * 136, r, r * 1.3, 'rock', 3.2); } }
    if (def.theme === 'ridge') { for (let i = 0; i < 620; i++) { const x = -172 + rnd() * 344, z = -172 + rnd() * 152; if (noise(x * 0.03 + 4, z * 0.03) > 0.36) put(x, z, 0.55, 6 + rnd() * 7, 'pine', 2.4); } for (let i = 0; i < 40; i++) put(-160 + rnd() * 320, -160 + rnd() * 140, 0.6 + rnd() * 0.9, 1.2, 'rock', 2.2); }
    return out;
  }
  near(x, z, fn) { const a = Math.floor(x / 6), b = Math.floor(z / 6); for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const o of this.grid.get((a + i) * 4096 + b + j) || []) fn(o); }

  // The quickest way round: bends the centre line as little as the width of the road allows. Offsets to the right of centre, one per sample
  racingLine() {
    const lim = this.hw - 0.95; let m = Math.max(24, Math.round(this.length / 16)), o = new Float32Array(m);
    for (;;) {
      const st = this.n / m, X = [], Z = [], NX = [], NZ = []; for (let i = 0; i < m; i++) { const j = Math.round(i * st) % this.n; X.push(this.x[j]); Z.push(this.z[j]); NX.push(-this.tz[j]); NZ.push(this.tx[j]); }
      const w = i => (i + m) % m, px = i => X[i] + NX[i] * o[i], pz = i => Z[i] + NZ[i] * o[i];
      for (let q = 0; q < 260; q++) for (let i = 0; i < m; i++) { const a = w(i - 1), b = w(i + 1), c = w(i - 2), d = w(i + 2), tx = (4 * (px(a) + px(b)) - px(c) - px(d)) / 6, tz = (4 * (pz(a) + pz(b)) - pz(c) - pz(d)) / 6; o[i] = clamp(mix(o[i], (tx - X[i]) * NX[i] + (tz - Z[i]) * NZ[i], 0.9), -lim, lim); }
      if (m * 2 > this.length / 1.9) break; const f = new Float32Array(m * 2); for (let i = 0; i < m; i++) { f[i * 2] = o[i]; f[i * 2 + 1] = (o[i] + o[(i + 1) % m]) / 2; } o = f; m *= 2;
    }
    const line = new Float32Array(this.n), k = new Float32Array(this.n); for (let i = 0; i < this.n; i++) { const u = i / this.n * m, j = Math.floor(u) % m, f = u - Math.floor(u); line[i] = o[j] * (1 - f) + o[(j + 1) % m] * f; }
    const R = 6, X = i => this.x[i] - this.tz[i] * line[i], Z = i => this.z[i] + this.tx[i] * line[i]; for (let i = 0; i < this.n; i++) { const a = (i - R + this.n) % this.n, b = (i + R) % this.n, ax = X(i) - X(a), az = Z(i) - Z(a), bx = X(b) - X(i), bz = Z(b) - Z(i), la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); k[i] = Math.asin(clamp((ax * bz - az * bx) / (la * lb), -1, 1)) / ((la + lb) / 2); }
    this.lineK = k; return line;
  }
  // how fast a car can be going at each sample: grip in the corners, then room to brake for them. pace scales the corner speeds
  speeds(spec, pace = 1) {
    const { n, step } = this, firm = /tarmac|concrete/.test(this.def.surface) ? 0.9 : 0.83, v = new Float32Array(n), mu = spec.grip[this.def.surface], g = 9.81; for (let i = 0; i < n; i++) { const b = Math.abs(this.bank[i]); v[i] = Math.min(spec.top * 1.05, Math.sqrt(g * (mu * firm + b) / Math.max(1e-4, Math.abs(this.lineK[i])))) * pace; }
    for (const j of this.jumps) if (j.kind !== 'bumps') for (let i = -30; i < 6; i++) { const q = (Math.round(j.s / step) + i + n) % n; v[q] = Math.min(v[q], { hop: 17, table: 13.2, double: 13.5 }[j.kind] * (0.85 + 0.15 * pace)); } else for (let i = -8; i < j.len / step; i++) { const q = (Math.round(j.s / step) + i + n) % n; v[q] = Math.min(v[q], 11.5 * pace); }
    const a = 9.81 * Math.min(mu, spec.brake) * 0.62; for (let q = 0; q < 2; q++) for (let i = n - 1; i >= 0; i--) v[i] = Math.min(v[i], Math.sqrt(v[(i + 1) % n] ** 2 + 2 * a * step)); return v;
  }
}
const P = {};
