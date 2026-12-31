// The time of day: where the sun and moon stand and what colour everything is. No browser code here, so it can be tested headless.
// All colours are linear light. The entry at 17:00 is the look the game was drawn in, so its numbers must not change.
const sm = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); }, DEG = Math.PI / 180;
const lin = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255].map(v => { v /= 255; return v < 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); };
export const GOLDEN = 17;
export const TIMES = [['cycle', 'Day and night cycle'], ['morning', 'Morning'], ['day', 'Day'], ['golden', 'Golden hour'], ['dusk', 'Dusk'], ['night', 'Night']];
export const FIXED = { morning: 7.1, day: 12.5, golden: GOLDEN, dusk: 19.75, night: 22.6 };

// The sun rises in the east (+x), stands in the south (+z) at noon and sets in the west. It lingers around the golden hour. [hour, degrees round its circle]
const PATH = [[0, -180], [5.5, -90], [12, 0], [GOLDEN, null], [19.5, 90], [24, 180]], S0 = [-0.64, 0.52, 0.56], S1 = Math.hypot(...S0), G = Math.asin(-S0[0] / S1); PATH[3][1] = G / DEG;
const TILT = [S0[1] / S1 / Math.cos(G), S0[2] / S1 / Math.cos(G)], RISE = 19.2, SET = 29.8, MOON = [Math.sin(37 * DEG), Math.cos(37 * DEG)];
export const wrap = h => ((h % 24) + 24) % 24;
export function sunAt(h, out = [0, 0, 0]) { h = wrap(h); let i = 0; while (i < PATH.length - 2 && PATH[i + 1][0] <= h) i++; const [a, p] = PATH[i], [b, q] = PATH[i + 1], w = (p + (q - p) * (h - a) / (b - a)) * DEG, c = Math.cos(w); out[0] = -Math.sin(w); out[1] = c * TILT[0]; out[2] = c * TILT[1]; return out; }
// a full moon, over the hills in front of the pilot through the middle of the night
export function moonAt(h, out = [0, 0, 0]) { h = wrap(h); if (h < 12) h += 24; const w = (-90 + 180 * (h - RISE) / (SET - RISE)) * DEG, c = Math.cos(w); out[0] = -Math.sin(w); out[1] = c * MOON[0]; out[2] = -c * MOON[1]; return out; }

// what the sky and the light look like through the day. haze is also the fog; glow is the bright patch round the sun
const key = (h, top, mid, haze, glow, glowK, disc, sun, sunI, hs, hg, hemiI, cloud, puff, amb) => ({ h, v: { top, mid, haze: typeof haze === 'string' ? lin(haze) : haze, glow, glowK: [glowK], disc, sun: lin(sun), sunI: [sunI], hs: lin(hs), hg: lin(hg), hemiI: [hemiI], cloud: lin(cloud), puff: lin(puff), amb } });
const NIGHT = [[0.003, 0.009, 0.03], [0.01, 0.024, 0.062], [0.034, 0.058, 0.108], [0.05, 0.07, 0.11], 0, [0.9, 0.5, 0.3], '#ff9a5a', 0, '#4c6fd2', '#38497e', 0.58, '#8090b4', '#080c18', [0.09, 0.125, 0.22]];
const LOOKS = [
  key(0, ...NIGHT), key(4.5, ...NIGHT),
  key(5.15, [0.035, 0.075, 0.18], [0.15, 0.19, 0.34], [0.36, 0.27, 0.32], [0.95, 0.5, 0.36], 0.35, [1, 0.6, 0.4], '#ff9a68', 0.8, '#7f8cc6', '#6d6480', 1.6, '#b79bb0', '#241c30', [0.34, 0.32, 0.46]),
  key(5.95, [0.12, 0.26, 0.42], [0.5, 0.5, 0.58], '#f3b897', [1, 0.6, 0.36], 0.6, [1, 0.82, 0.58], '#ffb27c', 1.7, '#a9b0dc', '#bd9684', 1.55, '#ffd7c4', '#6a4a4c', [0.82, 0.72, 0.76]),
  key(7.1, [0.17, 0.4, 0.55], [0.6, 0.72, 0.74], '#f4d9c4', [1, 0.8, 0.6], 0.48, [1, 0.94, 0.8], '#ffd4a6', 2.0, '#b8c2e6', '#c8aa98', 1.95, '#ffeede', '#74635c', [0.98, 0.96, 0.98]),
  key(9.5, [0.12, 0.39, 0.57], [0.52, 0.75, 0.78], '#e9e2cd', [1, 0.93, 0.76], 0.36, [1, 0.98, 0.9], '#ffedcc', 2.2, '#c0cfea', '#c9b496', 2.1, '#fffaf0', '#75706a', [1, 1, 1]),
  key(12.5, [0.09, 0.36, 0.58], [0.46, 0.73, 0.8], '#e4e6d6', [1, 0.96, 0.84], 0.32, [1, 0.99, 0.94], '#fff3da', 2.3, '#c4d4ee', '#c8b898', 2.15, '#fffdf6', '#77756f', [1, 1, 1]),
  key(15, [0.13, 0.4, 0.57], [0.53, 0.75, 0.76], '#eae1c9', [1, 0.92, 0.74], 0.38, [1, 0.98, 0.9], '#ffeac4', 2.15, '#c0cce8', '#cbb294', 2.08, '#fff8ea', '#7a6f62', [1, 1, 1]),
  key(GOLDEN, [0.2, 0.47, 0.53], [0.62, 0.76, 0.7], '#f1dcb8', [1, 0.86, 0.6], 0.45, [1, 0.96, 0.84], '#ffdca6', 2, '#bcc4e2', '#cfae92', 2, '#fff3dc', '#7d6a58', [1, 1, 1]),
  key(18.4, [0.2, 0.38, 0.5], [0.66, 0.62, 0.54], '#f6c892', [1, 0.68, 0.34], 0.6, [1, 0.88, 0.62], '#ffbf78', 2.1, '#b3b4da', '#cf9f7e', 1.8, '#ffe2bd', '#7a5846', [0.97, 0.88, 0.84]),
  key(19.15, [0.12, 0.22, 0.4], [0.5, 0.4, 0.46], '#f09a68', [1, 0.42, 0.16], 0.75, [1, 0.62, 0.32], '#ff9552', 1.8, '#9a9bcc', '#b88470', 1.9, '#ffb893', '#63384a', [0.78, 0.62, 0.62]),
  key(19.6, [0.06, 0.12, 0.27], [0.27, 0.23, 0.36], [0.6, 0.29, 0.22], [1, 0.36, 0.14], 0.6, [1, 0.5, 0.25], '#ff7f48', 1.1, '#8389c4', '#8a6a74', 2.25, '#d08a92', '#3a2238', [0.5, 0.42, 0.52]),
  key(20.05, [0.022, 0.05, 0.13], [0.085, 0.105, 0.21], [0.2, 0.15, 0.2], [0.6, 0.25, 0.18], 0.3, [0.9, 0.5, 0.3], '#ff8a58', 0.4, '#6d7dbe', '#5b5874', 1.95, '#8d7fa4', '#171a2e', [0.24, 0.24, 0.36]),
  key(20.7, ...NIGHT), key(24, ...NIGHT),
];
export const blank = () => Object.fromEntries(Object.entries(LOOKS[0].v).map(([k, a]) => [k, a.slice()]));
export function lookAt(h, out = blank()) { h = wrap(h); let i = 0; while (i < LOOKS.length - 2 && LOOKS[i + 1].h <= h) i++; const a = LOOKS[i], b = LOOKS[i + 1], t = (h - a.h) / (b.h - a.h); for (const k in out) for (let j = 0; j < out[k].length; j++) { const p = a.v[k][j]; out[k][j] = p + (b.v[k][j] - p) * t; } return out; }

// The sun and the moon share one light. Each is faded out completely before the other takes over, so shadows never jump
const NM = [0.4, 0.62, 1].map(v => v * 0.62), tmp = [0, 0, 0];
export function lightAt(h, look, dir, col) {
  const y = sunAt(h, dir)[1], up = sm(-0.05, 0.05, y); if (y > -0.05) { for (let i = 0; i < 3; i++) col[i] = look.sun[i] * look.sunI[0] * up; return { sun: true, k: up }; }
  moonAt(h, dir); const k = sm(-0.055, -0.17, y) * sm(0.02, 0.2, dir[1]); for (let i = 0; i < 3; i++) col[i] = NM[i] * k; return { sun: false, k };
}
export const nightAt = h => 1 - sm(-0.13, 0.05, sunAt(h, tmp)[1]); // 0 by day, 1 when it is properly dark

export class Clock {
  constructor() { this.hour = GOLDEN - 0.4; this.mode = 'cycle'; this.minutes = 10; this.goal = null; } // it starts in the golden hour, with the sunset to come
  set(mode, minutes = this.minutes) { this.minutes = minutes; if (mode === this.mode) return; this.mode = mode; this.goal = mode in FIXED ? FIXED[mode] : null; }
  jump() { if (this.goal != null) { this.hour = this.goal; this.goal = null; } }
  step(dt) {
    if (this.mode === 'cycle') this.hour = wrap(this.hour + dt * 24 / (this.minutes * 60));
    else if (this.goal != null) { let d = wrap(this.goal - this.hour + 12) - 12; const v = Math.sign(d) * Math.max(0.6, Math.abs(d) * 2.2) * dt; if (Math.abs(v) >= Math.abs(d)) { this.hour = this.goal; this.goal = null; } else this.hour = wrap(this.hour + v); } // a chosen time sweeps into place
  }
  get night() { return nightAt(this.hour); }
  get text() { const m = Math.floor(this.hour * 60); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; }
}
