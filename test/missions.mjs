// Headless mission checks: waves, bombs, winning and losing, and full rounds flown by a simple autopilot. One process per level.
import { Vector3 } from 'three';
import { Sim } from '../src/physics.js';
import { PLANES } from '../src/planes.js';
import { Dogfight, LEVELS } from '../src/combat.js';
import { MISSIONS, Mission } from '../src/missions.js';
const env = { height: () => 0, surface: () => 0.05, wind: (p, t, a, o) => o.set(0, 0, 0) }, DT = 1 / 60;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647, clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mk = (id, level, seed = 11, assist = 'beginner') => {
  const def = MISSIONS.find(m => m.id === id), s = new Sim(PLANES.find(p => p.id === def.plane), env), log = {}, random = rng(seed), d = new Dogfight({ random, emit: (e, x) => (log[e] ??= []).push(x) }), m = new Mission({ random }), [x, z, h, a] = def.start;
  s.reset(x, z, h, a); Object.assign(s.cmd, { assist, agile: true, dive: !!def.dive, thr: s.cruiseRpm }); d.start(s, [], level, assist, def.loadout); m.begin(def, d, s, level); return { s, d, m, log };
};
const tick = (g, ctl) => { if (!g.s.crashed) for (let i = 0; i < 6 && !g.s.crashed; i++) g.s.step(DT / 6); g.d.step(DT, ctl); g.m.step(DT); };
const idle = g => { g.d.step(DT, {}); g.m.step(DT); }; // the plane hangs where it is

if (!process.argv[2]) {
  console.log('\nClose air support');
  for (const l of Object.keys(LEVELS)) {
    const g = mk('a10-cas', l); let open = true, gap = 1e9, wave = 0;
    for (let t = 0; t < 60 * 60 && wave < 3; t++) { idle(g); if (g.m.wave > wave) { wave = g.m.wave; const T = g.d.ground.filter(q => !q.out); T.forEach((a, i) => { if (Math.hypot(a.pos.x / 1.35, a.pos.z + 40) > 164 || Math.abs(a.pos.z) < 7 && Math.abs(a.pos.x) < 75) open = false; T.slice(i + 1).forEach(b => { gap = Math.min(gap, a.pos.distanceTo(b.pos)); }); }); T.forEach(q => { q.out = true; }); } }
    ok(wave === 3 && open && gap > 14, `${l}: three waves, every start on open grass, closest pair ${gap.toFixed(0)} m`);
  }
  { const g = mk('a10-cas', 'rookie'); g.s.pos.set(0, 400, 0); let t = 0, near = 1e9; while (!g.d.over && t < 400) { idle(g); t += DT; const T = g.d.ground; T.forEach((a, i) => T.slice(i + 1).forEach(b => { near = Math.min(near, a.pos.distanceTo(b.pos)); })); } ok(g.d.over === 'lost' && /trucks/.test(g.m.why) && t > 90 && near > 7, `doing nothing loses the trucks after ${t.toFixed(0)} s; tanks never closer than ${near.toFixed(0)} m to each other`); }
  { const g = mk('a10-cas', 'pilot'); let t = 0; while (!g.d.over && t < 900) { idle(g); for (const q of g.d.ground) if (!q.out) g.d.paint(q, 1000, g.d.player, q.pos.clone(), 'ball'); t += DT; } ok(g.d.over === 'won' && g.log.wave.length === 3 && /3 of 3/.test(g.m.why), `painting out all three waves wins: ${g.m.why}`); }
  for (const l of Object.keys(LEVELS)) { // clear each wave the moment it appears: the last wave must really have to be fought
    const g = mk('a10-cas', l), n = g.m.set.n, total = n.reduce((a, b) => a + b, 0); let t = 0, early = false, stood = 0;
    while (!g.d.over && t < 300) { idle(g); t += DT; if (g.d.over === 'won' && g.d.ground.some(q => !q.out)) early = true; if (g.m.wave === 3 && !g.d.over) stood += DT; if (g.m.wave < 3 || stood > 5) for (const q of g.d.ground) if (!q.out) g.d.paint(q, 1e4, g.d.player, q.pos.clone(), 'ball'); }
    ok(g.d.over === 'won' && !early && stood > 5 && g.d.ground.length === total && g.d.ground.every(q => q.out), `${l}: wave 3 stays until fought, and winning takes all ${total} tanks`); }
  { const g = mk('a10-cas', 'pilot'); g.s.crash('x', 20); idle(g); ok(g.d.over === 'lost', 'a crash loses'); }
  { const g = mk('a10-cas', 'pilot'); g.d.paint(g.d.player, 1000, g.d.friends[0], g.s.pos.clone(), 'ball'); ok(g.d.over === 'lost', 'being painted out loses'); }
  { const g = mk('a10-cas', 'pilot'); while (!g.m.wave) idle(g); g.s.pos.copy(g.d.ground[0].pos); idle(g); ok(g.s.crashed, 'flying into a tank is a crash'); }
  { const g = mk('a10-cas', 'rookie'); while (!g.m.wave) idle(g); const n = g.d.ground.length, seen = new Set(); for (let i = 0; i < n; i++) seen.add(g.d.cycle()); ok(seen.size === n && n === 2, 'cycling visits every tank and no trucks'); ok([g.d.swap(), g.d.swap()].join() === 'bomb,gun', 'weapons switch between gun and bombs'); }
  for (const [name, key] of [['controller', 1], ['keyboard', 0.6]]) { // stick held fully forward from the start until the ground
    const g = mk('a10-cas', 'rookie'); g.s.cmd.pitch = -key; g.s.cmd.thr = 0.6; let steep = 0, low = 1e9, t = 0; for (; t < 12 && !g.s.crashed; t += DT) { for (let i = 0; i < 8 && !g.s.crashed; i++) g.s.step(DT / 8); steep = Math.min(steep, g.s.pitch); if (g.s.agl < 15 && !g.up) { g.up = true; g.s.cmd.pitch = key; } if (g.up && t < 11) low = Math.min(low, g.s.agl); }
    ok(steep < -0.38 && !g.s.crashed && low > 3, `Beginner dive on ${name}: nose ${(-steep * 57.3).toFixed(0)}° down, pulling up at 15 m bottoms out at ${low.toFixed(0)} m`); }
  console.log('\nBombs');
  for (const [alt, pitch] of [[25, 0], [60, 0], [50, -0.4], [40, 0.3]]) { const g = mk('a10-cas', 'rookie'); g.s.pos.set(0, alt, 0); g.s.vel.set(24 * Math.cos(pitch), 24 * Math.sin(pitch), 0); const at = g.d.impact(g.d.player).clone(); g.d.drop(g.d.player); for (let i = 0; i < 600 && !g.log.blast; i++) g.d.moveBombs(DT); const e = g.log.blast?.[0].pos.distanceTo(at); ok(e < 1, `from ${alt} m, ${(pitch * 57.3).toFixed(0)}°: lands ${e?.toFixed(2)} m from the marker, ${at.x.toFixed(0)} m ahead`); }
  { const g = mk('a10-cas', 'ace'); while (!g.m.wave) idle(g); const [a, b] = g.d.ground, hit = off => { const h = b.hp; g.d.bombs.push({ pos: new Vector3(b.pos.x + off, 0.1, b.pos.z), vel: new Vector3(0, -20, 0), by: g.d.player }); g.d.moveBombs(DT); return h - b.hp; }; b.pos.set(0, 1.1, 0); const far = hit(20), near = hit(6), full = hit(1); ok(far === 0 && near > 5 && b.out && !a.out, `a bomb 20 m away does nothing, 6 m away paints ${near.toFixed(0)}%, on target finishes an Ace tank`); }
  { const g = mk('a10-cas', 'rookie'); for (let i = 0; i < 6; i++) g.d.drop(g.d.player); ok(g.log.drop.length === 4 && g.log.nobomb.length === 2, 'four bombs, then none'); for (let i = 0; i < 60 * 13; i++) idle(g); ok(g.d.player.bombs === 1, 'and they reload'); }
}

// Dives at a tank with the gun, breaks off low, flies out and comes round again. Beginner assist, like a middling player
const bot = (g, st) => {
  const { s, d } = g, c = s.cmd, fly = (hd, pitch) => { const e = hd - s.heading; c.roll = clamp(Math.atan2(Math.sin(e), Math.cos(e)) * 1.6, -1, 1); c.pitch = clamp((pitch - 0.03) / (pitch < 0.03 ? 0.95 : 0.55), -1, 1); }; c.thr = 0.7;
  const T = d.targets.reduce((b, t) => !b || t.pos.distanceTo(new Vector3(15, 0, -28)) < b.pos.distanceTo(new Vector3(15, 0, -28)) ? t : b, null); if (st.T !== T) { st.T = T; }
  if (!T) { fly(Math.atan2(-s.pos.x, s.pos.z + 28), clamp((45 - s.agl) / 40, -0.3, 0.3)); return {}; }
  const flat = Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z);
  if (st.out) { fly(st.hd, clamp((42 - s.agl) / 30, -0.2, 0.4)); if (flat > 120) st.out = false; return {}; }
  const aim = d.lead(s.pos, s.vel, T, 95, new Vector3()), hd = Math.atan2(aim.x, -aim.z), e = Math.abs(Math.atan2(Math.sin(hd - s.heading), Math.cos(hd - s.heading)));
  if (s.agl < 14 || flat < 30) { st.out = true; st.hd = s.heading; return {}; }
  fly(hd, e < 0.35 && flat < 130 ? Math.asin(aim.y) : clamp((42 - s.agl) / 30, -0.25, 0.35)); return { fire: flat < 115 && aim.angleTo(new Vector3(0, 0, -1).applyQuaternion(s.q)) < 0.14 };
};
function rounds(level) {
  let won = 0, crash = 0, painted = 0, trucks = 0, time = 0, saved = 0; const N = 12;
  for (let k = 0; k < N; k++) { const g = mk('a10-cas', level, 700 + k * 41), st = {}; let t = 0; while (!g.d.over && t < 700) { tick(g, bot(g, st)); t += DT; } won += g.d.over === 'won'; if (g.d.over === 'won' && (g.m.wave < 3 || g.d.ground.some(q => !q.out))) { bad++; console.log('  FAIL won with tanks left'); } if (g.d.over === 'lost') g.s.crashed ? crash++ : g.d.player.hp <= 0 ? painted++ : trucks++; time += t; saved += g.d.friends.filter(q => !q.out).length; }
  ok(won + crash + painted + trucks === N, `${level.padEnd(8)}: won ${won} of ${N}, lost to: crash ${crash}, paint ${painted}, trucks ${trucks}. mean ${(time / N).toFixed(0)} s, ${(saved / N).toFixed(1)} trucks left`); return won / N;
}
if (process.argv[2]) { const r = rounds(process.argv[2]); console.log('RESULT ' + r); process.exit(bad ? 1 : 0); }
console.log('\nFull rounds, simple autopilot, gun only');
const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url'), table = {};
await Promise.all(Object.keys(LEVELS).map(l => new Promise(done => execFile(process.execPath, [fileURLToPath(import.meta.url), l], (err, out) => { table[l] = +(out.match(/RESULT (.*)/)?.[1] ?? NaN); console.log(out.replace(/RESULT.*\n?/, '').trimEnd()); if (err) bad++; done(); }))));
ok(table.rookie > 0.8 && table.rookie > table.ace, 'Rookie can be won, and Ace is harder');
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
