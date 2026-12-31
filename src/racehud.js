// The driving overlay: position, laps, times, gaps, map, speed and revs. Drawn on one canvas over the 3D view.
import * as THREE from 'three';
import { DRIFT_GOALS } from './race.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), COND = '"Barlow Condensed","Avenir Next Condensed","Arial Narrow",sans-serif', BODY = 'Barlow,"Avenir Next",system-ui,sans-serif', BG = 'rgba(20,30,36,.62)', FAST = '#8fe0a0', SLOW = '#ff9a6e', GOLD = '#ffd98a', p1 = new THREE.Vector3();
export const lapTime = t => t == null || !Number.isFinite(t) ? '–' : `${Math.floor(t / 60)}:${(Math.floor(t * 1000) / 1000 % 60).toFixed(3).padStart(6, '0')}`;
export const diffText = d => `${d < 0 ? '−' : '+'}${Math.abs(d).toFixed(2)}`;
export const gapText = g => g.laps ? `+${g.laps} lap${g.laps > 1 ? 's' : ''}` : `+${g.t.toFixed(2)}`;

export class RaceHud {
  // the outline of the track, scaled to fit
  path(T) { if (this.T === T) return this.map; this.T = T; const X = [...T.x], Z = [...T.z], a = Math.min(...X), b = Math.max(...X), c = Math.min(...Z), d = Math.max(...Z); return this.map = { cx: (a + b) / 2, cz: (c + d) / 2, w: b - a, h: d - c }; }
  drawMap(x, T, cx, cy, w, h, road = 7) {
    const m = this.path(T), k = Math.min(w / m.w, h / m.h), at = (a, b) => [cx + (a - m.cx) * k, cy + (b - m.cz) * k], key = `${cx},${cy},${k}`; if (m.key !== key) { m.key = key; m.p = new Path2D(); for (let i = 0; i < T.n; i += 5) m.p.lineTo(...at(T.x[i], T.z[i])); m.p.closePath(); } // the outline is built once for each size
    x.lineJoin = 'round'; x.strokeStyle = 'rgba(20,28,32,.75)'; x.lineWidth = road + 3; x.stroke(m.p); x.strokeStyle = '#f3e8d0'; x.lineWidth = road - 2; x.stroke(m.p); const [a, b] = at(T.x[0], T.z[0]); x.save(); x.translate(a, b); x.rotate(Math.atan2(T.tz[0], T.tx[0])); x.fillStyle = '#c04a1e'; x.fillRect(-2, -road, 4, road * 2); x.restore(); return at;
  }

  draw(x, race, cam, W, H, { units, top = 16, best, goals }) {
    x.clearRect(0, 0, W, H); const q = race.player; if (!q) return; const T = race.track, field = race.cars.length > 1, small = W < 900, S = race.score, R = 16;
    const text = (t, a, b, size, c = '#fff', al = 'left', f = COND, w = 700) => { x.font = `${w} ${size}px ${f}`; x.textAlign = al; x.textBaseline = 'middle'; x.fillStyle = c; x.fillText(t, a, b); }, body = (t, a, b, size, c, al) => text(t, a, b, size, c, al, BODY, 600), panel = (a, b, w, h) => { x.fillStyle = BG; x.beginPath(); x.roundRect(a, b, w, h, 6); x.fill(); };
    const width = (t, size, f = COND, w = 700) => { x.font = `${w} ${size}px ${f}`; return x.measureText(t).width; };

    // ---- names over the cars near you: the closest few, never on top of each other or behind a panel
    if (field && race.phase === 'run' && race.t > 1.5) {
      cam.updateMatrixWorld(); const L = this.near ??= [], taken = this.taken ??= []; L.length = taken.length = 0; for (const c of race.cars) if (!c.me && !c.gone && !c.out) { c.away = c.pos.distanceTo(cam.position); if (c.away < 34 && c.away > 2) L.push(c); } L.sort((a, b) => a.away - b.away);
      for (const c of L) { if (taken.length > 3) break; const d = c.away; p1.copy(c.pos); p1.y += c.spec.size[1] + 0.34; p1.applyMatrix4(cam.matrixWorldInverse); if (p1.z > -0.5) continue; p1.applyMatrix4(cam.projectionMatrix); if (Math.abs(p1.x) > 1 || Math.abs(p1.y) > 0.96) continue;
        const a = (p1.x + 1) / 2 * W, b = (1 - p1.y) / 2 * H, s = `${c.place}  ${c.name}`, sz = clamp(24 - d * 0.35, 13, 19), tw = width(s, sz) + 16, l = a - tw / 2 - 5, t = b - sz * 0.7 - 4, r = l + tw + 10, u = t + sz * 1.35 + 8; if (l < R + 236 && t < 350 || r > W - R - 230 && t < 250 || b > H - 176 && (l < R + 236 || r > W - R - 190)) continue; if (taken.some(q => l < q[2] && r > q[0] && t < q[3] && u > q[1])) continue; taken.push([l, t, r, u]);
        x.globalAlpha = clamp((34 - d) / 10, 0, 1) * clamp((d - 2) / 1.5, 0, 1); x.fillStyle = BG; x.beginPath(); x.roundRect(a - tw / 2, b - sz * 0.7, tw, sz * 1.35, 3); x.fill(); x.fillStyle = c.color; x.fillRect(a - tw / 2, b + sz * 0.65 - 1, tw, 3); text(s, a, b, sz, '#fff', 'center'); x.globalAlpha = 1; }
    }

    // ---- left: position and the running order
    let y = top; if (race.kind === 'drift') {
      panel(R, y, 210, 104); text(Math.round(S.total).toLocaleString('en'), R + 14, y + 30, 42); body(`Lap ${Math.min(q.lap || 1, race.laps)} of ${race.laps}`, R + 196, y + 26, 14, '#fff', 'right'); const n = goals.filter(g => S.total >= g[1]).length, g = goals[n]; body(g ? `${g[0]} at ${g[1].toLocaleString('en')}` : 'Gold reached', R + 14, y + 62, 15, GOLD); body(best != null ? `Your best ${best.toLocaleString('en')}` : 'No score yet', R + 14, y + 84, 14);
    } else if (field) {
      const n = race.cars.length, place = String(q.place), w = 232; panel(R, y, w, 62); text(place, R + 14, y + 33, 54); const pw = width(place, 54); body(`of ${n}`, R + 20 + pw, y + 20, 15); body(race.kind === 'knockout' ? `${race.cars.filter(c => !c.out).length} still running` : `Lap ${clamp(q.lap || 1, 1, race.laps)} of ${race.laps}`, R + 20 + pw, y + 42, 15); y += 68;
      const rh = n > 8 && H < 760 ? 21 : 25, fit = Math.max(3, Math.floor((H - y - (small ? 104 : 148) - R * 2 - 18) / rh)), from = n <= fit ? 0 : clamp(q.place - 1 - (fit >> 1), 0, n - fit), rows = n <= fit ? race.order : race.order.slice(from, from + fit); // a long list shows the part around you
      panel(R, y, w, rows.length * rh + 8); const lead = race.order[0]; let least = 0; race.order.forEach((c, j) => {
        const g = c.out || c === lead || race.phase !== 'run' ? null : race.gap(lead, c); if (g && !g.laps) least = g.t = Math.max(least, g.t); // gaps only grow down the list
        const i = j - from; if (i < 0 || i >= rows.length) return; const b = y + 4 + rh * (i + 0.5); if (c.me) { x.fillStyle = '#f8efdc'; x.fillRect(R + 4, b - rh / 2, w - 8, rh); } const ink = c.me ? '#26393b' : c.out ? 'rgba(255,255,255,.45)' : '#fff'; text(c.place, R + 26, b + 1, 18, ink, 'right'); x.fillStyle = c.color; x.fillRect(R + 33, b - 7, 5, 14); text(c.name, R + 46, b + 1, 18, ink);
        body(c.out ? 'Out' : c === lead ? c.done ? lapTime(c.time) : 'Leader' : g ? gapText(g) : '', R + w - 12, b + 1, 14, ink, 'right'); });
      if (race.kind === 'knockout' && !race.over) { const c = race.order.filter(o => !o.out).at(-1); if (c?.me && race.t > 5) this.flash = 'Last place goes out at the line'; else this.flash = ''; }
    } else { panel(R, y, 150, 62); text('Lap', R + 14, y + 33, 26); text(q.lap || 1, R + 58, y + 33, 48); }

    // ---- right: lap times, and how this lap compares
    const w = 226, L = W - R - w; y = top; const D = race.delta, laps = race.kind !== 'drift' ; panel(L, y, w, laps ? 172 : 134); text(q.begun || field ? lapTime(q.done && q.laps.length ? q.laps.at(-1) : q.lapT) : '0:00.000', W - R - 14, y + 30, 44, '#fff', 'right');
    const line = (k, v, b, c = '#fff') => { body(k, L + 14, b, 15, 'rgba(255,255,255,.8)'); text(v, W - R - 14, b + 1, 21, c, 'right'); }; line('Last lap', lapTime(q.laps.at(-1)), y + 66, q.laps.length && q.laps.at(-1) === race.best?.lap ? FAST : '#fff'); line('Best here', lapTime(race.best?.lap), y + 90); line(field ? 'Best this race' : 'Best today', lapTime(q.best), y + 114);
    if (laps) { const sp = race.split; this.secs ??= [null, null, null]; if (sp && this.sp !== sp) { this.sp = sp; if (sp.i === 0) this.secs = [null, null, null]; this.secs[sp.i] = sp.diff; } if (!sp) { this.sp = null; this.secs = [null, null, null]; } const bw = (w - 28 - 8) / 3; this.secs.forEach((d, i) => { const a = L + 14 + i * (bw + 4), b = y + 133; x.fillStyle = d == null ? 'rgba(255,255,255,.16)' : d <= 0 ? FAST : SLOW; x.fillRect(a, b, bw, 24); text(d == null ? `S${i + 1}` : diffText(d), a + bw / 2, b + 13, 17, d == null ? 'rgba(255,255,255,.75)' : '#1c2a2e', 'center'); }); }
    y += laps ? 178 : 140; if (D != null && !race.over) { panel(L, y, w, 40); const k = clamp(D / 2, -1, 1) * (w / 2 - 14), m = L + w / 2; x.fillStyle = D <= 0 ? FAST : SLOW; x.fillRect(Math.min(m, m + k), y + 28, Math.abs(k), 5); x.fillStyle = '#fff'; x.fillRect(m - 1, y + 25, 2, 11); text(diffText(D), m, y + 14, 23, D <= 0 ? FAST : SLOW, 'center'); }

    // ---- gaps to the cars either side of you
    if (field && race.phase === 'run' && !q.done) { const A = race.order[q.place - 2], B = race.order[q.place]; const tag = (c, a, al, head) => { if (!c || c.out) return; const g = c === A ? race.gap(c, q) : race.gap(q, c), s = `${head} ${c.name}`, v = g.laps ? gapText(g) : (c === A ? '−' : '+') + g.t.toFixed(2), tw = Math.max(width(s, 15, BODY, 600), width(v, 30)) + 24; const l = al === 'right' ? a - tw : a; panel(l, H - 74, tw, 58); body(s, l + 12, H - 58, 15); text(v, l + 12, H - 34, 30, c === A ? GOLD : '#fff'); }; tag(A, W / 2 - 8, 'right', 'Ahead:'); tag(B, W / 2 + 8, 'left', 'Behind:'); }

    // ---- map
    { const mw = small ? 130 : 210, mh = small ? 80 : 124, cx = R + 12 + mw / 2, cy = H - R - 12 - mh / 2; panel(R, H - R - mh - 24, mw + 24, mh + 24); const at = this.drawMap(x, T, cx, cy, mw - 8, mh - 8, 6); for (const c of [...race.order].reverse()) { if (c.gone) continue; const [a, b] = at(c.pos.x, c.pos.z), r = c.me ? 6.5 : 4.5; x.beginPath(); x.arc(a, b, r, 0, 7); x.fillStyle = c.me ? '#c04a1e' : c.color; x.fill(); x.lineWidth = c.me ? 2.5 : 1.5; x.strokeStyle = c.me ? '#fff' : '#26393b'; x.stroke(); } }

    // ---- speed, gear and revs
    { const cx = W - R - 78, cy = H - R - 72, r = 62, a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, rev = clamp(q.rpm, 0, 1); x.fillStyle = BG; x.beginPath(); x.arc(cx, cy, 76, 0, 7); x.fill(); x.lineWidth = 9; x.strokeStyle = 'rgba(255,255,255,.2)'; x.beginPath(); x.arc(cx, cy, r, a0, a1); x.stroke(); x.strokeStyle = '#c04a1e'; x.beginPath(); x.arc(cx, cy, r, a0 + (a1 - a0) * 0.88, a1); x.stroke(); x.strokeStyle = rev > 0.9 ? '#ff6a3a' : '#f3e8d0'; x.beginPath(); x.arc(cx, cy, r, a0, a0 + (a1 - a0) * rev); x.stroke();
      text(Math.round(Math.abs(q.speed) * (units === 'metric' ? 3.6 : 2.237)), cx, cy - 4, 46, '#fff', 'center'); body(units === 'metric' ? 'km/h' : 'mph', cx, cy + 23, 13, '#fff', 'center'); text(q.speed < -0.4 ? 'R' : q.gear, cx, cy + 48, 24, GOLD, 'center'); const bar = (a, v, c) => { x.fillStyle = 'rgba(20,30,36,.62)'; x.fillRect(a, cy - 40, 9, 92); x.fillStyle = c; x.fillRect(a, cy + 52 - 92 * v, 9, 92 * v); }; bar(cx - 104, clamp(q.cmd.brake, 0, 1), '#ff6a3a'); bar(cx - 91, clamp(q.cmd.thr, 0, 1), FAST); if (q.draft > 0.2 && field) body('Slipstream', cx, cy - 92, 14, GOLD, 'center'); }

    // ---- drift points building up
    if (race.kind === 'drift' && S.run > 0) { const hold = clamp(S.hold / 1.1, 0, 1), cx = W / 2, cy = H * 0.3; x.lineJoin = 'round'; const big = (t, a, b, sz, c, al = 'center') => { x.font = `700 ${sz}px ${COND}`; x.textAlign = al; x.textBaseline = 'middle'; x.strokeStyle = 'rgba(20,30,36,.8)'; x.lineWidth = 6; x.strokeText(t, a, b); x.fillStyle = c; x.fillText(t, a, b); }; big(Math.round(S.run).toLocaleString('en'), cx, cy, 64, '#fff'); big(`×${S.mult}`, cx + 110, cy - 6, 40, GOLD); big(S.angle ? `${Math.round(S.angle)}°` : 'Keep it sliding', cx, cy + 46, 26, GOLD); x.fillStyle = BG; x.fillRect(cx - 80, cy + 66, 160, 6); x.fillStyle = GOLD; x.fillRect(cx - 80, cy + 66, 160 * hold, 6); }

    // ---- start lights
    const green = race.phase === 'run' && race.t < 1.1; if (race.phase === 'count' || green) { const n = green ? 3 : race.lit, cx = W / 2, cy = Math.max(top + 40, H * 0.13), t = green ? '' : this.brief || '', bw = Math.max(236, t ? width(t, 17, BODY, 600) + 32 : 0); x.fillStyle = 'rgba(20,26,30,.88)'; x.beginPath(); x.roundRect(cx - bw / 2, cy - 40, bw, t ? 108 : 80, 10); x.fill(); for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(cx - 74 + i * 74, cy, 28, 0, 7); x.fillStyle = green ? '#6fdc84' : i < n ? '#ff4a2a' : '#4a2320'; x.fill(); } if (t) body(t, cx, cy + 49, 17, '#fff', 'center'); }
  }
}
export { DRIFT_GOALS };
