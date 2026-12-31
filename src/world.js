// The flying field: countryside, sky, trees, buildings, windsock, birds. Pilot stands at PILOT looking north (-z).
import * as THREE from 'three';
import { toon, facet, PAL } from './style.js';
import { SkyView } from './skyview.js';
import { clubLights } from './clublights.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export const PILOT = new THREE.Vector3(0, 1.7, 15);
export const SUN = new THREE.Vector3(-0.64, 0.52, 0.56).normalize();
export const RUNWAY = { l: 150, w: 13 };
export const THERMALS = [[-70, -95], [95, -120], [10, -190]];
const SIZE = 3600, N = 240, CELL = SIZE / N, POND = [135, -235, 46], WATER = -0.9;
export const SEA = -1.2; // water level of the bay east of the field
export const ISLES = [[1080, -520, 135, 5.2], [1490, 60, 62, 15], [860, -1010, 48, 12], [1330, 610, 80, 22]]; // x, z, radius, height. The first one is flat on top and holds the base in the carrier mission

let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const R = (a, b) => a + (b - a) * rnd();
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
const hash = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
const vn = (x, y) => { const i = Math.floor(x), j = Math.floor(y), u = sm(0, 1, x - i), v = sm(0, 1, y - j); return (hash(i, j) * (1 - u) + hash(i + 1, j) * u) * (1 - v) + (hash(i, j + 1) * (1 - u) + hash(i + 1, j + 1) * u) * v; };
const coast = z => 372 + z * z * 0.0006 + (vn(z / 170 + 40, 3.5) - 0.5) * 70 + (vn(z / 52 + 9, 8.5) - 0.5) * 18; // the bay lies east of this line
export const inland = (x, z) => x < 200 ? 999 : (coast(z) - x) / Math.hypot(1, 0.0012 * z); // metres from the waterline, negative out at sea
const isle = (i, x, z) => ISLES[i][2] - Math.hypot(x - ISLES[i][0], z - ISLES[i][1]) + (vn(x / 45, z / 45) - 0.5) * 40;
function bay(x, z, h) { // turns the land in the east into a beach, a sea bed and a few islands. Nothing near the field changes
  const d = inland(x, z); if (d > 0) h = Math.max(h, 0.4 - 9 * (1 - sm(250, 300, x))); // no puddles behind the beach
  const w = 100 + Math.max(0, Math.abs(z) - 480) * 0.4; if (d >= w) return h; if (d > 0) { const t = 1 - Math.exp(-d / w * 4.5); return SEA + (h - SEA) * (t + (1 - t) * sm(w * 0.4, w, d)); } // the high coast far away comes down more slowly
  let off = -d; for (let i = 0; i < ISLES.length; i++) { const e = isle(i, x, z), [a, b, r, top] = ISLES[i]; if (e > 0) return SEA + top * (1 - Math.exp(-e / (i ? 24 : 14))) + (i ? vn(x / 20, z / 20) * top * 0.6 * sm(0, 30, e) : 30 * sm(0, 40, e) * Math.exp(-((x - a - 62) ** 2 + (z - b + 66) ** 2) / 1900)); off = Math.min(off, -e); }
  return SEA - 9 * (1 - Math.exp(-off / 35));
}
const hills = (x, z) => {
  const r = Math.hypot(x, z * 1.1);
  let h = sm(230, 760, r) * (vn(x / 260 + 9, z / 260) * 38 + vn(x / 90, z / 90 + 4) * 9 - 8) + sm(800, 1700, r) * (50 + vn(x / 380 + 3, z / 380 + 7) * 210);
  const p = Math.hypot(x - POND[0], z - POND[1]); h = h * sm(POND[2], POND[2] + 60, p) - 2.6 * (1 - sm(POND[2] - 12, POND[2] + 6, p));
  return x > 200 ? bay(x, z, h) : h;
};
const H = new Float32Array((N + 1) ** 2);
for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) H[j * (N + 1) + i] = hills(i * CELL - SIZE / 2, j * CELL - SIZE / 2);
export const terrain = { size: SIZE, n: N, h: H };
export const height = (x, z) => { const h = land(x, z); return x > 250 && h < SEA ? SEA : h; }; // over the bay this is the water
function land(x, z) {
  const u = Math.min(N - 1e-3, Math.max(0, (x + SIZE / 2) / CELL)), v = Math.min(N - 1e-3, Math.max(0, (z + SIZE / 2) / CELL)), i = u | 0, j = v | 0, a = u - i, b = v - j, k = j * (N + 1) + i;
  // same triangle split as PlaneGeometry
  return a + b <= 1 ? H[k] + (H[k + 1] - H[k]) * a + (H[k + N + 1] - H[k]) * b : H[k + N + 2] + (H[k + N + 1] - H[k + N + 2]) * (1 - a) + (H[k + 1] - H[k + N + 2]) * (1 - b);
}
export const surface = (x, z) => Math.abs(x) < RUNWAY.l / 2 && Math.abs(z) < RUNWAY.w / 2 ? 0.035 : Math.hypot(x / 1.7, z) < 95 ? 0.07 : 0.2;

const grid = new Map(), solids = [];
const key = (x, z) => Math.floor(x / 12) + ',' + Math.floor(z / 12);
export function obstacle(p, r) {
  if (p.y < WATER + 0.1 && Math.hypot(p.x - POND[0], p.z - POND[1]) < POND[2] + 6) return 'In the pond';
  if (p.x > 250 && p.y < SEA + 0.45 && land(p.x, p.z) < SEA) return 'Down in the sea';
  const i = Math.floor(p.x / 12), j = Math.floor(p.z / 12);
  for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const t of grid.get((i + a) + ',' + (j + b)) || []) {
    const d = Math.hypot(p.x - t.x, p.z - t.z), y = p.y - t.y;
    if (y < t.h * 0.28 ? d < 0.35 + r * 0.6 : y < t.h * 0.96 && d < t.r * 0.8 * Math.sin(Math.PI * Math.min(1, y / t.h) * 0.95) + r * 0.3) return 'Hit a tree';
  }
  for (const s of solids) if (p.x > s[0] - r * 0.4 && p.x < s[1] + r * 0.4 && p.z > s[2] - r * 0.4 && p.z < s[3] + r * 0.4 && p.y < s[4]) return s[5];
  return null;
}

const canvas = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c; };
const tex = (c, srgb = true) => { const t = new THREE.CanvasTexture(c); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };

function tinted(g, c, fn) { // paint a geometry with vertex colours so everything static merges into one mesh
  g = g.index ? g.toNonIndexed() : g; g.deleteAttribute('uv');
  const n = g.attributes.position.count, a = new Float32Array(n * 3), k = new THREE.Color();
  for (let i = 0; i < n; i++) { k.set(c); if (fn) k.multiplyScalar(fn(g.attributes.position.getX(i), g.attributes.position.getY(i), g.attributes.position.getZ(i))); k.toArray(a, i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g;
}
const box = (w, h, d, x, y, z, c, ry = 0) => tinted(new THREE.BoxGeometry(w, h, d).rotateY(ry).translate(x, y, z), c);
function gable(w, h, d, x, y, z, c, ry = 0, over = 0.3) { // ridge along x
  const a = w / 2 + over, b = d / 2 + over, s = new THREE.Shape([new THREE.Vector2(-b, 0), new THREE.Vector2(b, 0), new THREE.Vector2(0, h)]);
  return tinted(new THREE.ExtrudeGeometry(s, { depth: a * 2, bevelEnabled: false }).translate(0, 0, -a).rotateY(Math.PI / 2 + ry).translate(x, y, z), c);
}

export function buildWorld(renderer, scene, hi) {
  seed = 7;
  const o = new THREE.Object3D(), c = new THREE.Color();

  // ---- sky, sun, moon and the time of day
  const day = new SkyView(renderer, scene, hi), sun = day.sun;

  // ---- far ridges: flat silhouettes, each layer closer to the haze
  [[1950, 170, 260, 0.50, 3], [2700, 330, 420, 0.70, 11], [3700, 560, 640, 0.84, 23]].forEach(([r, base, amp, mist, sd]) => {
    const P = [], n = 150, pt = i => { const a = i / n * Math.PI * 2, u = Math.cos(a) * 5 + sd, v = Math.sin(a) * 5 + sd; const open = 1 - sm(0.62, 0.85, Math.abs(Math.atan2(Math.sin(a), Math.cos(a)))), h = (base * 0.35 + amp * (Math.abs(vn(u, v) - 0.35) * 1.1 + vn(u * 3.1, v * 3.1) * 0.28)) * (1 - open) - 60 * open; return [Math.cos(a) * r, h, Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) { const a = pt(i), b = pt((i + 1) % n); P.push(...a, ...b, a[0], -120, a[2], ...b, b[0], -120, b[2], a[0], -120, a[2]); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    const m = new THREE.Mesh(g, day.unlit(new THREE.MeshBasicMaterial({ color: '#4d7277', side: THREE.DoubleSide, fog: false }), mist)); m.renderOrder = -5 + sd / -100; m.frustumCulled = false; scene.add(m);
  });

  // ---- plan the landscape
  const trees = [], rocks = []; let grass;
  const free = (x, z) => !(Math.hypot(x / 1.35, z + 40) < 165 && !(z > 55 && Math.abs(x) > 18)) && Math.hypot(x - POND[0], z - POND[1]) > POND[2] + 7 && Math.hypot(x, z) < 1550;
  const plant = (x, z, h, kind) => {
    if (!free(x, z)) return;
    const y = height(x, z), t = { x, z, y: y - 0.2, h, r: h * (kind === 1 ? 0.24 : 0.36), kind, rot: rnd() * 6.28, tint: rnd() };
    if (x > 250 && (y < SEA + 1.4 || (isle(0, x, z) > 0 && Math.hypot(x - ISLES[0][0] - 62, z - ISLES[0][1] + 66) > 52))) return; // none in the water or on the island base
    trees.push(t); const k = key(x, z); (grid.get(k) || grid.set(k, []).get(k)).push(t);
  };
  const G = 210, C = 17, nodes = []; for (let j = 0; j <= C; j++) { nodes.push([]); for (let i = 0; i <= C; i++) nodes[j].push([(i - C / 2) * G + R(-60, 60), (j - C / 2) * G + R(-60, 60)]); }
  const hedges = []; for (let j = 0; j <= C; j++) for (let i = 0; i <= C; i++) { if (i < C && rnd() < 0.55) hedges.push([nodes[j][i], nodes[j][i + 1]]); if (j < C && rnd() < 0.55) hedges.push([nodes[j][i], nodes[j + 1][i]]); }
  for (const [a, b] of hedges) { const L = Math.hypot(a[0] - b[0], a[1] - b[1]); for (let d = R(0, 30); d < L; d += R(12, 75)) plant(a[0] + (b[0] - a[0]) * d / L + R(-3, 3), a[1] + (b[1] - a[1]) * d / L + R(-3, 3), R(7, 14), 0); }
  for (let k = 0; k < 42; k++) { const a = R(0, 6.28), r = R(250, 1350), x = Math.cos(a) * r, z = Math.sin(a) * r, s = R(22, 75), con = k % 5 < 3 ? 1 : 0; for (let i = 0; i < s * 0.85; i++) plant(x + R(-s, s) * rnd() ** 0.4, z + R(-s, s) * rnd() ** 0.4, con ? R(10, 21) : R(8, 14), rnd() < 0.12 ? 1 - con : con); }
  for (let x = -130; x < 140; x += R(8, 16)) if (Math.abs(x) > 19) plant(x, 63 + R(-6, 9), R(8, 15), rnd() < 0.45 ? 1 : 0);
  for (const x of [-275, 272]) for (let z = -170; z < 60; z += R(12, 26)) plant(x + R(-9, 9), z, R(9, 17), rnd() < 0.5 ? 1 : 0);
  for (let i = 0; i < 260; i++) { const a = R(0, 6.28), r = R(190, 1300), x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z)) rocks.push([x, land(x, z), z, R(0.5, 1) * (rnd() < 0.15 ? 5 : 1.7)]); }
  for (let i = 0; i < 16; i++) { const a = R(0, 6.28), r = POND[2] + R(1, 7), x = POND[0] + Math.cos(a) * r, z = POND[1] + Math.sin(a) * r; rocks.push([x, height(x, z), z, R(0.8, 2.4)]); }

  // ---- painted ground: large clean shapes, a handful of colours
  const blob = (g, x, z, r, n = 9, q = 0.35) => { const p = Array.from({ length: n }, (_, i) => { const a = i / n * 6.283, k = r * (1 + R(-q, q)); return [x + Math.cos(a) * k * 1.5, z + Math.sin(a) * k]; }), m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; g.beginPath(); g.moveTo(...m(p[n - 1], p[0])); p.forEach((a, i) => g.quadraticCurveTo(...a, ...m(a, p[(i + 1) % n]))); g.fill(); };
  const lane = (g, w, col) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(8, 42); g.lineTo(10, 80); g.bezierCurveTo(20, 160, -90, 190, -160, 300); g.bezierCurveTo(-260, 460, -100, 700, 200, 1200); g.stroke(); };
  const tones = ['#b7b065', '#a5a75f', '#c6b465', '#d8b86a', '#94a062', '#cfa35c', '#aeb06a', '#86975e', '#c08e5a', '#bdb372'];
  const T = hi ? 4096 : 2048, map = canvas(T, T, g => {
    const k = T / SIZE; g.scale(k, k); g.translate(SIZE / 2, SIZE / 2); g.fillStyle = '#a9ab62'; g.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
    for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) if (rnd() < 0.62) {
      const q = [nodes[j][i], nodes[j][i + 1], nodes[j + 1][i + 1], nodes[j + 1][i]]; g.save(); g.beginPath(); q.forEach(p => g.lineTo(...p)); g.closePath(); g.clip(); g.fillStyle = tones[Math.floor(rnd() * tones.length)]; g.fillRect(-SIZE / 2, -SIZE / 2, SIZE, SIZE);
      if (rnd() < 0.4) { g.translate(q[0][0] + G / 2, q[0][1] + G / 2); g.rotate(rnd() * 3.14); g.fillStyle = 'rgba(255,240,190,.16)'; for (let x = -260; x < 260; x += 17) g.fillRect(x, -260, 8, 520); } g.restore();
    }
    for (let i = 0; i < 420; i++) { g.fillStyle = ['rgba(122,140,82,.34)', 'rgba(226,190,112,.26)', 'rgba(196,140,84,.2)'][i % 3]; blob(g, R(-1700, 1700), R(-1700, 1700), R(12, 60)); }
    g.strokeStyle = '#74804e'; g.lineWidth = 3.2; g.lineCap = 'round'; for (const [a, b] of hedges) { g.beginPath(); g.moveTo(...a); g.lineTo(...b); g.stroke(); }
    lane(g, 7.5, '#c7a273'); lane(g, 5, '#dbbb8a');
    for (const [test, col, r] of [[(h, e) => e > 0 && h > SEA, '#a3a962', 7], [h => h > SEA - 3 && h < SEA + 0.95, '#dcc592', 7], [h => h > SEA - 3 && h < SEA + 0.2, '#c4ac7c', 6]]) { g.fillStyle = col; for (let x = 306; x < 1795; x += 6) for (let z = -1790; z < 1795; z += 6) { if (inland(x, z) > 45) continue; let e = -1; for (let i = 0; i < ISLES.length; i++) e = Math.max(e, isle(i, x, z)); if (test(land(x, z), e)) { g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); } } } // grass on the islands, then sand, then wet sand
    { const [a, b] = ISLES[0]; for (let i = 0; i < 46; i++) { const u = hash(i, 3) * 6.283, r = Math.sqrt(hash(i, 5)) * 92, s = 4 + hash(i, 9) * 13; g.fillStyle = ['rgba(122,140,82,.4)', 'rgba(214,186,112,.36)', 'rgba(146,158,92,.5)'][i % 3]; g.beginPath(); g.ellipse(a + Math.cos(u) * r, b + Math.sin(u) * r, s * 1.6, s, hash(i, 7) * 3, 0, 7); g.fill(); } g.save(); g.translate(a, b); g.strokeStyle = g.fillStyle = '#c9b48b'; g.lineWidth = 6; g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(-78, 34); g.lineTo(-40, 8); g.lineTo(18, 14); g.lineTo(62, 44); g.moveTo(-40, 8); g.lineTo(-34, -46); g.moveTo(18, 14); g.lineTo(12, -34); g.stroke(); for (const [x, z, r] of [[-34, -48, 13], [12, -36, 15], [18, 14, 14], [-40, 8, 11], [62, 44, 11], [-78, 34, 10]]) { g.beginPath(); g.arc(x, z, r, 0, 7); g.fill(); } g.restore(); } // tracks between the targets
    g.fillStyle = '#d9bd86'; g.beginPath(); g.arc(POND[0], POND[1], POND[2] + 5, 0, 7); g.fill();
  });
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, N, N); geo.rotateX(-Math.PI / 2);
  for (let i = 0; i < H.length; i++) geo.attributes.position.setY(i, H[i]); geo.computeVertexNormals();
  day.trees(trees); const ground = new THREE.Mesh(geo, day.ground(toon({ map: tex(map) }), 0, 0, SIZE, SIZE, hi ? 4096 : 2048)); ground.receiveShadow = true; scene.add(ground);

  // ---- the club field: a sharper painted sheet over the flat middle
  const FW = 480, FD = 230, FZ = -18, fw = hi ? 4096 : 2048, fh = Math.round(fw * FD / FW);
  const field = canvas(fw, fh, g => {
    const k = fw / FW; g.scale(k, k); g.translate(FW / 2, FD / 2 - FZ);
    g.fillStyle = '#a3ab60'; blob(g, 0, -20, 150 / 1.02, 14, 0.07); g.save(); g.globalCompositeOperation = 'source-atop';
    g.fillStyle = '#afb468'; for (let z = -170; z < 130; z += 15) g.fillRect(-250, z, 500, 7.5);
    for (let i = 0; i < 90; i++) { g.fillStyle = ['rgba(126,145,82,.42)', 'rgba(206,184,106,.42)'][i % 2]; blob(g, R(-215, 215), R(-125, 75), R(1.5, 8)); }
    g.fillStyle = 'rgba(216,190,128,.75)'; blob(g, -8, 23, 7.5, 12, 0.22); blob(g, 18, 24, 5, 10, 0.25); g.restore();
    g.fillStyle = '#d6b888'; blob(g, 18, 45, 17.5, 14, 0.08); lane(g, 6.5, '#d6b888');
    const RL = RUNWAY.l, RW = RUNWAY.w; for (let i = 0; i < 15; i++) { g.fillStyle = i % 2 ? '#c3c67c' : '#b8bd72'; g.fillRect(-RL / 2 + i * RL / 15, -RW / 2, RL / 15 + 0.05, RW); }
    g.fillStyle = 'rgba(212,182,120,.6)'; for (const z of [-0.9, 0.7]) blob(g, -6, z, 0.42, 24, 0.5); g.save(); g.scale(6, 1); blob(g, -1.5, 0, 0.95, 16, 0.3); g.restore();
    g.fillStyle = PAL.cream; g.fillRect(-RL / 2, -RW / 2, RL, 0.22); g.fillRect(-RL / 2, RW / 2 - 0.22, RL, 0.22); for (const x of [-RL / 2, RL / 2 - 0.22]) g.fillRect(x, -RW / 2, 0.22, RW);
    for (const x of [-RL / 2 + 1.6, RL / 2 - 6]) for (let i = 0; i < 6; i++) g.fillRect(x, -5.3 + i * 1.92, 4.4, 1); for (let x = -58; x < 58; x += 9) g.fillRect(x, -0.16, 4, 0.32);
  });
  const sheet = new THREE.Mesh(new THREE.PlaneGeometry(FW, FD).rotateX(-Math.PI / 2), day.ground(toon({ map: tex(field), transparent: true, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), 0, FZ, FW, FD, hi ? 2048 : 1024)); sheet.position.set(0, 0.008, FZ); sheet.receiveShadow = true; sheet.renderOrder = -1; scene.add(sheet);

  const pond = new THREE.Mesh(new THREE.CircleGeometry(POND[2] + 12, 40).rotateX(-Math.PI / 2), day.unlit(new THREE.MeshBasicMaterial({ color: 0x7fb3ae }))); pond.position.set(POND[0], WATER, POND[1]); scene.add(pond);
  const deep = new THREE.Mesh(new THREE.CircleGeometry(POND[2] - 9, 22).rotateX(-Math.PI / 2), day.unlit(new THREE.MeshBasicMaterial({ color: 0x5f9c9c }))); deep.position.set(POND[0], WATER + 0.12, POND[1]); scene.add(deep);

  // ---- faceted trees
  const jag = (g, k) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), q = 1 + (hash(Math.round(x * 50) + Math.round(y * 50) * 3.7, Math.round(z * 50)) - 0.5) * k; p.setXYZ(i, x * q, y * q, z * q); } return g; };
  const white = (g, f) => tinted(facet(g), '#ffffff', f), low = y => 0.8 + 0.22 * sm(0.3, 0.95, y);
  const oak = v => mergeGeometries((v ? [[0, 0.66, 0, 0.27, 0.32]] : [[0, 0.7, 0, 0.26, 0.26], [0.17, 0.52, 0.05, 0.2, 0.17], [-0.16, 0.55, -0.05, 0.19, 0.17]]).map(([x, y, z, r, h]) => white(jag(new THREE.IcosahedronGeometry(1, 1), 0.3).scale(r, h, r).translate(x, y, z), (_, q) => low(q))));
  const fir = () => mergeGeometries([[0.15, 0.24, 0.36], [0.36, 0.19, 0.33], [0.56, 0.135, 0.44]].map(([y, r, h], i) => white(new THREE.ConeGeometry(r, h, 7).rotateY(i).translate(0, y + h / 2, 0), (_, q) => 0.84 + 0.2 * q)));
  const trunk = (r, h) => tinted(facet(new THREE.CylinderGeometry(r * 0.7, r, h, 5).translate(0, h / 2, 0)), '#ffffff');
  const vc = toon({ vertexColors: true });
  const LEAF = ['#c9622f', '#d98a35', '#dcae48', '#b8a24b', '#8f9a55', '#a8743d', '#7e8f58'], PINE = ['#3f6660', '#4a7264', '#365a5c', '#567a63'];
  for (const [kind, v, crown] of [[0, 0, oak(0)], [0, 1, oak(1)], [1, 0, fir()]]) {
    const list = trees.filter(t => t.kind === kind && (kind || (t.tint < 0.35 ? 1 : 0) === v));
    for (const [g, pal] of [[crown, kind ? PINE : LEAF], [kind ? trunk(0.028, 0.2) : trunk(0.03, 0.55), kind ? ['#6e5242'] : v ? ['#e9dcc4'] : ['#7a5a44']]]) {
      const im = new THREE.InstancedMesh(g, vc, list.length);
      list.forEach((t, i) => { const w = t.h * (0.88 + ((t.rot * 7.3) % 1) * 0.26); o.position.set(t.x, t.y, t.z); o.rotation.set(0, t.rot, 0); o.scale.set(w, t.h, w); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(pal[Math.floor(hash(t.x, t.z) * pal.length)]).multiplyScalar(0.95 + ((t.rot * 3.1) % 1) * 0.1)); });
      im.frustumCulled = false; scene.add(im);
    }
  }
  { const im = new THREE.InstancedMesh(tinted(facet(jag(new THREE.IcosahedronGeometry(1, 0), 0.5)), '#ffffff'), vc, rocks.length); rocks.forEach(([x, y, z, s], i) => { o.position.set(x, y + s * 0.15, z); o.rotation.set(R(-0.4, 0.4), R(0, 6), 0); o.scale.set(s * R(0.8, 1.3), s * R(0.5, 0.8), s); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(['#a99c8b', '#bba894', '#958d86'][i % 3])); }); im.frustumCulled = false; scene.add(im); }

  // ---- chunky grass clumps along the flight line
  { const P = []; for (let i = 0; i < 5; i++) { const a = i * 1.26 + R(-0.3, 0.3), r = 0.055, h = R(0.1, 0.22), w = 0.028, x = Math.cos(a) * r, z = Math.sin(a) * r, nx = -Math.sin(a) * w, nz = Math.cos(a) * w; P.push(x - nx, 0, z - nz, x + nx, 0, z + nz, x * 2.3, h, z * 2.3, x + nx, 0, z + nz, x - nx, 0, z - nz, x * 2.3, h, z * 2.3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
    const n = hi ? 5200 : 2600, im = new THREE.InstancedMesh(g, toon({}), n);
    for (let i = 0; i < n; i++) { let x, z; do { const cx = R(-120, 120), cz = i % 3 ? R(8, 34) : R(-70, 34); x = cx; z = cz; } while ((Math.abs(z) < RUNWAY.w / 2 + 0.6 && Math.abs(x) < RUNWAY.l / 2 + 1) || vn(x * 0.16, z * 0.22) < 0.42 || Math.hypot(x - PILOT.x, z - PILOT.z) < 2.2); o.position.set(x, 0, z); o.rotation.set(0, R(0, 6.28), 0); o.scale.setScalar(R(0.7, 1.7)); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, c.set(['#8e9a55', '#c8b566', '#7d8c50', '#d9bd72'][Math.floor(vn(x * 0.1 + 5, z * 0.1) * 3.99)])); }
    im.receiveShadow = true; im.frustumCulled = false; scene.add(im); grass = im; }

  // ---- clouds: flat-bottomed low-poly puffs drifting far off
  const cg = jag(new THREE.IcosahedronGeometry(1, 1), 0.22); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.22) p.setY(i, -0.22); }
  const puffs = []; for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283 + R(-0.13, 0.13), r = R(1500, 2700), y = R(430, 800), s = R(50, 110); for (let k = -2; k <= 2; k++) puffs.push([Math.cos(a) * r - Math.sin(a) * k * s * 0.85, y, Math.sin(a) * r + Math.cos(a) * k * s * 0.85, s * (1.12 - Math.abs(k) * R(0.24, 0.36))]); }
  const clouds = new THREE.InstancedMesh(facet(cg), new THREE.MeshToonMaterial({ color: '#fff3dc', emissive: '#7d6a58', emissiveIntensity: 0.55, fog: false }), puffs.length); puffs.forEach(([x, y, z, s], i) => { o.position.set(x, y, z); o.rotation.set(0, i, 0); o.scale.set(s * 1.25, s * 0.72, s * 1.05); o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); }); clouds.frustumCulled = false; scene.add(clouds); day.cloud = clouds.material;

  // ---- buildings and pit area
  const homes = [], parts = [], add = (...g) => parts.push(...g.map(x => x.index ? x.toNonIndexed() : x));
  const solid = (x, z, w, d, h, why) => { const y = height(x, z); solids.push([x - w / 2, x + w / 2, z - d / 2, z + d / 2, y + h, why]); return y; };
  { const [x, z] = [-30, 40]; solid(x, z, 12, 6, 4.4, 'Hit the clubhouse');  // clubhouse
    add(box(12, 2.7, 6, x, 1.35, z, '#efe2c8'), box(12.1, 0.5, 6.1, x, 0.25, z, '#8c7a68'), gable(12, 1.7, 6, x, 2.7, z, '#c25a34', 0, 0.5), box(1.1, 2.1, 0.1, x + 3.4, 1.05, z - 3.02, '#2f5658'), box(3, 1.1, 0.1, x - 0.4, 1.6, z - 3.02, '#3d5457'), box(2, 1.1, 0.1, x - 4, 1.6, z - 3.02, '#3d5457'), box(13, 0.12, 2.6, x, 0.06, z - 4.3, '#c9ab7d'), ...[-6, 0, 6].map(a => box(0.12, 2.5, 0.12, x + a, 1.3, z - 5.4, '#f3e8d0')), box(13, 0.1, 2.8, x, 2.6, z - 4.3, '#a94c2c')); }
  for (let i = 0; i < 5; i++) { const x = -15 + i * 7 + (i > 1 ? 4 : 0), z = 25; add(box(1.9, 0.06, 0.8, x, 0.82, z, '#9c7a4e'), ...[-0.85, 0.85].flatMap(a => [-0.3, 0.3].map(b => box(0.06, 0.8, 0.06, x + a, 0.4, z + b, '#6d5334')))); }
  for (let x = -36; x < 37; x += 3) if (Math.abs(x) > 3.1) { add(box(0.07, 1.1, 0.07, x, 0.55, 19.5, '#f3e8d0')); if (x + 3 < 37 && Math.abs(x + 3) > 3.1 && x !== -3) add(box(3, 0.06, 0.04, x + 1.5, 1.02, 19.5, '#f3e8d0'), box(3, 0.05, 0.04, x + 1.5, 0.55, 19.5, '#f3e8d0')); }
  const car = (x, z, col, ry, rack) => { const g = [box(3.7, 0.62, 1.6, 0, 0.92, 0, col), box(2.15, 0.62, 1.5, -0.7, 1.52, 0, '#3d5457'), box(2.3, 0.1, 1.6, -0.7, 1.86, 0, PAL.cream), ...[-1.8, -0.75, 0.32].flatMap(a => [-0.72, 0.72].map(b => box(0.12, 0.64, 0.09, a, 1.52, b, col))), box(0.12, 0.2, 1.7, 1.92, 0.7, 0, '#d9cbb0'), box(0.06, 0.34, 1.1, 1.88, 0.98, 0, '#3a3533'), ...[-0.62, 0.62].map(b => tinted(new THREE.CylinderGeometry(0.13, 0.13, 0.06, 8).rotateZ(Math.PI / 2).translate(1.9, 1.02, b), '#fff3d0')), ...[-1.15, 1.15].flatMap(a => [-0.74, 0.74].map(b => tinted(new THREE.CylinderGeometry(0.42, 0.42, 0.28, 10).rotateX(Math.PI / 2).translate(a, 0.42, b), '#332f2e'))), tinted(new THREE.CylinderGeometry(0.36, 0.36, 0.2, 10).rotateZ(Math.PI / 2).translate(-1.96, 1.2, 0), '#332f2e')];
    if (rack) g.push(box(1.1, 0.34, 0.8, -0.9, 2.12, 0.15, '#a9743f'), box(0.55, 0.3, 0.6, 0.05, 2.1, -0.3, '#6f8062')); add(...g.map(k => (k.index ? k.toNonIndexed() : k).rotateY(ry).translate(x, 0, z))); };
  car(3, 44, '#c25a34', 1.57, 1); car(9, 44.5, '#e6d6b6', 1.68); car(17, 44, '#5a8590', 1.5, 1); car(27, 44.3, '#7f8d61', 1.57); car(33, 44, '#dba034', 1.7);
  const man = (x, z, shirt, ry) => { const g = [tinted(new THREE.CapsuleGeometry(0.17, 0.42, 2, 7).scale(1.15, 1, 0.75).translate(0, 1.18, 0), shirt), ...[-0.1, 0.1].map(a => tinted(new THREE.CapsuleGeometry(0.085, 0.68, 4, 10).translate(a, 0.43, 0), '#2d3a4c')), tinted(new THREE.SphereGeometry(0.115, 8, 6).translate(0, 1.66, 0), '#d9a77f'), tinted(new THREE.SphereGeometry(0.122, 8, 4, 0, 6.3, 0, 1.5).translate(0, 1.68, 0), '#c9402b'), box(0.16, 0.02, 0.14, 0, 1.69, -0.15, '#c9402b'), ...[-1, 1].map(s => tinted(new THREE.CapsuleGeometry(0.05, 0.3, 4, 8).rotateX(-1.1).rotateY(s * 0.3).translate(s * 0.19, 1.2, -0.13), shirt)), box(0.24, 0.18, 0.05, 0, 1.15, -0.32, '#22262b')]; return g.map(k => (k.index ? k.toNonIndexed() : k).rotateY(ry).translate(x, 0, z)); };
  add(...man(-9.5, 17.2, '#3f7d5b', 0.3), ...man(9, 22.5, '#e0a43a', -0.2), ...man(10.1, 22.9, '#5a6ea5', 0.5));
  // farm, church and houses as landmarks
  { const [x, z] = [-235, -215], y = solid(x, z, 24, 13, 12, 'Hit the barn'); add(box(24, 7, 12, x, y + 3.2, z, '#b2492d'), gable(24, 5, 12, x, y + 6.7, z, '#6b6a6c', 0, 0.7), box(4.5, 5, 0.2, x, y + 2.5, z + 6.05, '#f3e8d0'), box(3.9, 4.6, 0.3, x, y + 2.3, z + 6.08, '#8d3a26'), tinted(new THREE.CylinderGeometry(3, 3, 13, 24).translate(x + 18, y + 6, z - 1), '#d8cdb8'), tinted(new THREE.SphereGeometry(3, 24, 10, 0, 6.3, 0, 1.57).translate(x + 18, y + 12.5, z - 1), '#9aa39b')); solid(x + 18, z - 1, 6, 6, 16, 'Hit the silo'); }
  { const [x, z] = [40, -400], y = solid(x, z, 20, 9, 11, 'Hit the church'); add(box(20, 7, 8, x, y + 3, z, '#e6d6b6'), gable(20, 5, 8, x, y + 6.5, z, '#6b6a6c'), box(6, 17, 6, x - 12, y + 8, z, '#eddfc2'), tinted(new THREE.ConeGeometry(4.5, 13, 4).rotateY(Math.PI / 4).translate(x - 12, y + 23, z), '#4c6468')); solid(x - 12, z, 6, 6, 29, 'Hit the steeple'); }
  for (let i = 0; i < 17; i++) { const x = 40 + R(-120, 130), z = -400 + R(-60, 60); if (Math.abs(x - 34) < 24 && Math.abs(z + 400) < 16) continue; const ry = R(0, 3.14), y = solid(x, z, 9, 9, 7, 'Hit a house'); homes.push([x, y, z, ry]); add(box(9, 5, 7, x, y + 2, z, ['#f3e8d0', '#d9b48c', '#c98d6d', '#eadbbf'][i % 4], ry), gable(9, 3.2, 7, x, y + 4.5, z, ['#8c4030', '#6d4a3c', '#59606a'][i % 3], ry), box(0.9, 2.4, 0.9, x + Math.cos(ry) * 2.6, y + 7, z - Math.sin(ry) * 2.6, '#9b5a44')); }
  { const L = clubLights(homes, height); for (const [x, z] of L.posts) add(box(0.09, 0.16, 0.09, x, 0.08, z, '#d9cbb0')); for (const [x, z, h] of L.poles) add(box(0.1, h, 0.1, x, h / 2, z, '#8c7a68'), box(0.5, 0.12, 0.3, x, h, z, '#2f5658')); scene.add(L.windows); day.lamps = L.lamps; day.windows = L.windows; } // they come on after dark
  const built = new THREE.Mesh(facet(mergeGeometries(parts)), toon({ vertexColors: true, side: THREE.DoubleSide })); built.castShadow = built.receiveShadow = true; scene.add(built);
  // soft contact shadows for the fixed objects
  { const s = tex(canvas(64, 64, g => { const r = g.createRadialGradient(32, 32, 4, 32, 32, 32); r.addColorStop(0, 'rgba(52,48,84,.62)'); r.addColorStop(0.55, 'rgba(52,48,84,.4)'); r.addColorStop(1, 'rgba(52,48,84,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); }));
    const m = new THREE.MeshBasicMaterial({ map: s, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 });
    for (const [x, z, w, d] of [[-28, 37.5, 19, 13], [3.6, 43.4, 3.6, 6], [9.6, 43.9, 3.6, 6], [17.6, 43.4, 3.6, 6], [27.6, 43.7, 3.6, 6], [33.6, 43.4, 3.6, 6], [-9.1, 16.8, 1.2, 1.5], [9.4, 22.1, 1.2, 1.5], [10.5, 22.5, 1.2, 1.5], ...[0, 1, 2, 3, 4].map(i => [-14.6 + i * 7 + (i > 1 ? 4 : 0), 24.6, 2.8, 1.7])]) { const q = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), m); q.position.set(x, 0.015, z); scene.add(q); } }

  // ---- windsock
  const sock = new THREE.Group(); sock.position.set(-24, 0, 13);
  { const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.05, 5, 10).translate(0, 2.5, 0), toon({ color: PAL.cream })); pole.castShadow = true; sock.add(pole); }
  const segs = []; { let parent = new THREE.Group(); parent.position.y = 4.9; sock.add(parent); sock.arm = parent; for (let i = 0; i < 5; i++) { const g = new THREE.Group(); g.position.z = i ? 0.42 : 0; const r0 = 0.24 - i * 0.027, m = new THREE.Mesh(new THREE.CylinderGeometry(r0 - 0.027, r0, 0.42, 18, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.21), toon({ color: i % 2 ? PAL.cream : PAL.orange, side: THREE.DoubleSide })); m.castShadow = true; g.add(m); parent.add(g); segs.push(g); parent = g; } }
  scene.add(sock);

  // ---- soaring birds mark the thermals
  const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.35, -1, 0.22, 0, 0, 0, 0.3, 0, 0, -0.35, 0, 0, 0.3, 1, 0.22, 0, 0, 0, 0.2, -0.16, 0, 0.6, 0.16, 0, 0.6], 3)); bg.computeVertexNormals();
  const birds = new THREE.InstancedMesh(bg, day.unlit(new THREE.MeshBasicMaterial({ color: 0x3a4a4e, side: THREE.DoubleSide })), THERMALS.length * 4); birds.frustumCulled = false; scene.add(birds);

  const w = new THREE.Vector3(), tufts = grass.instanceMatrix.array.slice();
  return {
    sun, clock: day.clock, day, lamps: day.lamps, get night() { return day.night; }, get amb() { return day.amb; }, unlit: (m, mist) => day.unlit(m, mist), // night is 0 by day and 1 in the dark; unlit() darkens a material that takes no light
    shadow(r) { Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); sun.shadow.bias = r > 12 ? -0.00006 : -0.0005; /* 5 cm for cars, which sit low; 45 cm for aircraft */ sun.shadow.camera.updateProjectionMatrix(); }, // how far around you things cast shadows
    mow(cut) { sheet.material.polygonOffsetFactor = sheet.material.polygonOffsetUnits = cut ? -1 : -4; const a = grass.instanceMatrix.array; a.set(tufts); if (cut) for (let i = 0; i < a.length; i += 16) if (cut(a[i + 12], a[i + 14])) a.fill(0, i, i + 16); grass.instanceMatrix.needsUpdate = true; }, // take away the tall grass where a race track goes
    update(t, wind, focus, eye) {
      day.update(t, focus, eye); day.windows.visible = day.night > 0.02; day.windows.material.opacity = day.night;
      wind(PILOT, t, 5, w); const v = Math.hypot(w.x, w.z), lift = sm(0.3, 7, v);
      sock.arm.rotation.y = Math.atan2(w.x, w.z) + Math.sin(t * 1.3) * 0.1; segs.forEach((g, i) => { g.rotation.x = (1 - lift) * (i ? 0.24 : 0.75) + Math.sin(t * 5 - i) * 0.05; });
      THERMALS.forEach(([x, z], k) => { for (let i = 0; i < 4; i++) { const a = t * (0.5 + i * 0.04) * (k % 2 ? 1 : -1) + i * 1.7, r = 14 + i * 5; o.position.set(x + Math.cos(a) * r, 52 + i * 11 + Math.sin(t * 0.2 + i) * 4 + k * 8, z + Math.sin(a) * r); o.rotation.set(0, -a + (k % 2 ? Math.PI : 0), k % 2 ? 0.35 : -0.35, 'YXZ'); o.scale.setScalar(0.85); o.updateMatrix(); birds.setMatrixAt(k * 4 + i, o.matrix); } }); birds.instanceMatrix.needsUpdate = true;
    },
  };
}
