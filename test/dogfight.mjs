// Headless dogfight checks: spawns, target cycling, gun, lock-on, missiles, flares, and full rounds flown by a simple autopilot.
import { Vector3 } from 'three';
import { Sim } from '../src/physics.js';
import { PLANES } from '../src/planes.js';
import { Dogfight, LEVELS, armsOf } from '../src/combat.js';
const env = { height: () => 0, surface: () => 0.05, wind: (p, t, a, o) => o.set(0, 0, 0) }, DT = 1 / 60;
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647, by = id => PLANES.find(p => p.id === id), JETS = PLANES.filter(p => p.arms);
const mk = (id, n, level, seed = 11, assist = 'beginner') => { const s = new Sim(by(id), env); s.reset(-200, -60, -Math.PI / 2, 70); s.cmd.assist = assist; s.cmd.agile = true; s.cmd.thr = s.cruiseRpm; const log = {}, d = new Dogfight({ random: rng(seed), emit: (e, x) => { (log[e] ??= []).push(x); } }); d.start(s, Array.from({ length: n }, (_, i) => JETS[i % JETS.length]), level, assist); return { s, d, log }; };
const still = (d, f, pos) => { f.pos.copy(pos); f.vel.set(0, 0, 0); }, freeze = d => { d.assign = () => {}; d.fly = () => {}; };
const ahead = (s, m, side = 0) => new Vector3(side, 0, -m).applyQuaternion(s.q).add(s.pos);

const main = !process.argv[2];
if (main) {
console.log('\nSpawns');
for (const n of [1, 2, 3, 4, 6, 8]) {
  const { s, d } = mk('f22', n, 'pilot'); let near = 1e9, low = 1e9, me = 1e9;
  d.foes.forEach((f, i) => { low = Math.min(low, f.pos.y); me = Math.min(me, f.pos.distanceTo(s.pos)); d.foes.slice(i + 1).forEach(g => { near = Math.min(near, f.pos.distanceTo(g.pos)); }); });
  ok(d.foes.length === n && low > 40 && me > 120 && (n === 1 || near > 90), `${n} up at once: closest pair ${n > 1 ? near.toFixed(0) : '-'} m, closest to player ${me.toFixed(0)} m, lowest ${low.toFixed(0)} m`);
}
console.log('\nBeginner assist in a dogfight');
for (const p of PLANES) { const s = new Sim(p, env); s.reset(0, 0, 0, 80); Object.assign(s.cmd, { assist: 'beginner', agile: true, roll: 1, thr: 0.85 }); let turn = 0, low = 1e9, h = s.heading; for (let i = 0; i < 480 * 8; i++) { s.step(1 / 480); const d = s.heading - h; h = s.heading; if (i > 960) turn += Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); low = Math.min(low, s.agl); }
  ok(!s.crashed && low > 45 && turn / 6 > 0.45, `${p.name}: full-stick turn ${(turn / 6).toFixed(2)} rad/s at ${s.vel.length().toFixed(0)} m/s, lowest ${low.toFixed(0)} of 80 m, ends ${s.agl.toFixed(0)} m, bank ${(s.bank * 57.3).toFixed(0)}°`); }
console.log('\nTargets and weapons');
{ const { d } = mk('f22', 4, 'pilot'), seen = new Set(); for (let i = 0; i < 4; i++) seen.add(d.cycle().n); ok(seen.size === 4, 'cycling visits all four'); const a = d.target; d.cycle(1); d.cycle(-1); ok(d.target === a, 'previous undoes next');
  d.retire(d.foes[1], d.player, 'ball'); const s2 = new Set(); for (let i = 0; i < 8; i++) s2.add(d.cycle().n); ok(s2.size === 3 && !s2.has(2), 'skips painted-out opponents'); ok(d.swap() === 'missile' && d.swap() === 'gun', 'weapon switches both ways'); }
{ const { s, d, log } = mk('f22', 1, 'rookie'); freeze(d); still(d, d.foes[0], ahead(s, 60)); let t = 0; while (!d.over && t < 4) { d.step(DT, { fire: true }); t += DT; } ok(d.over === 'won', `gun paints out a target ahead in ${t.toFixed(1)} s, ${log.shot.length} balls`); }
{ const { s, d } = mk('f22', 1, 'rookie'); freeze(d); still(d, d.foes[0], ahead(s, 60, 60)); for (let i = 0; i < 90; i++) d.step(DT, { fire: true }); ok(d.foes[0].hp === 100, 'gun misses a target 45° off the nose'); }
const lockTime = (tid, id = 'f22') => { const { s, d } = mk(id, 1, 'rookie'); freeze(d); const f = d.foes[0]; f.arms = armsOf(by(tid)); still(d, f, ahead(s, 150)); d.swap(); let t = 0; while (!d.player.lock.done && t < 12) { d.step(DT); t += DT; } return t; };
{ const a = lockTime('a10'), b = lockTime('f22'), c = lockTime('f117'), e = lockTime('a10', 'f14'); ok(a > 1 && a < 2 && b > a && c > b && e < a, `lock-on takes A-10 ${a.toFixed(1)} s, F-22 ${b.toFixed(1)} s, F-117 ${c.toFixed(1)} s; from an F-14 ${e.toFixed(1)} s`); }
{ const { s, d, log } = mk('f22', 1, 'rookie'); freeze(d); still(d, d.foes[0], ahead(s, 100, 120)); d.swap(); for (let i = 0; i < 300; i++) d.step(DT, { press: i === 200 }); ok(!d.player.lock.done && log.nolock?.length === 1 && !log.launch, 'no lock outside the cone, and no launch without a lock'); }
{ const { s, d, log } = mk('f22', 1, 'rookie'), f = d.foes[0]; freeze(d); f.arms = armsOf(by('a10')); still(d, f, ahead(s, 150)); d.swap(); for (let i = 0; i < 150; i++) d.step(DT); d.step(DT, { press: true }); for (let i = 0; i < 300; i++) d.step(DT); ok(log.launch?.length === 1 && f.hp === 40, `missile hits: opponent ${f.hp}% clean, ${d.player.missiles} left`); }
console.log('\nFlares');
{ const { s, d } = mk('f22', 1, 'rookie'), f = d.foes[0]; freeze(d); f.arms = armsOf(by('a10')); still(d, f, ahead(s, 150)); d.swap(); for (let i = 0; i < 150; i++) d.step(DT); const had = d.player.lock.done; d.flare(f); d.step(DT); const lost = !d.player.lock.done && d.player.lock.t === 0; for (let i = 0; i < 120; i++) d.step(DT); const held = d.player.lock.t === 0; for (let i = 0; i < 180; i++) d.step(DT); ok(had && lost && held && d.player.lock.done, 'flares break a lock, block it for 2.6 s, then it can be rebuilt'); }
{ let hit = 0, safe = 0; const N = 200; for (let k = 0; k < N; k++) for (const use of [0, 1]) { const { s, d } = mk('f22', 1, 'pilot', 100 + k), f = d.foes[0]; freeze(d); still(d, f, ahead(s, -110)); f.q.copy(s.q); f.lock.on = d.player; f.lock.done = true; f.vel.copy(s.vel); d.launch(f, d.player); f.vel.set(0, 0, 0); for (let i = 0; i < 420; i++) { s.step(DT / 4); s.step(DT / 4); s.step(DT / 4); s.step(DT / 4); d.step(DT); const m = d.incoming[0]; if (use && m && m.pos.distanceTo(s.pos) < 50 && d.player.flares === d.player.arms.flares) d.flare(d.player); } if (use) safe += d.player.hp === 100; else hit += d.player.hp < 100; }
  ok(hit > N * 0.95 && safe > N * 0.78, `missile at a player who flies straight: hits ${hit / N * 100}% without flares, misses ${safe / N * 100}% with one burst`); }

}
console.log('\nFull rounds, simple autopilot');
// chases the target like a middling player would, on beginner assist, and flares when a missile gets close
const bot = (s, d, st) => { const c = s.cmd, T = d.target; c.thr = 0.8; c.roll = c.pitch = 0; const ctl = {}; if (T) { const aim = d.lead(s.pos, s.vel, T, 95, new Vector3()), hd = Math.atan2(aim.x, -aim.z) - s.heading, dh = Math.atan2(Math.sin(hd), Math.cos(hd)), el = Math.asin(aim.y); c.roll = Math.max(-1, Math.min(1, dh * 2.2)); c.pitch = Math.max(-1, Math.min(1, (el - s.pitch) * 2.5 + el / 0.55)); const D = T.pos.distanceTo(s.pos); if (D > 110 !== (d.weapon === 'missile')) d.swap(); ctl.fire = Math.abs(dh) < 0.15 && D < 110; ctl.press = d.player.lock.done; }
  if (d.living.some(f => f.pos.distanceTo(s.pos) < 20)) c.pitch = 1; // pull up rather than fly into someone
  if (s.agl < 28) c.pitch = 0.8; if (d.incoming.some(m => m.pos.distanceTo(s.pos) < 45) && !d.player.jam) { if ((st.r = (st.r || 0) + DT) > 0.35) { d.flare(d.player); st.r = 0; } } return ctl; };
// one process per level, all at once: `node test/dogfight.mjs` runs the lot, `node test/dogfight.mjs ace` just one
const only = process.argv[2];
function rounds(level) {
  const res = {};
  for (const n of [1, 3, 6]) {
    let won = 0, lost = 0, rams = 0, time = 0, far = 0, low = 1e9, nan = false, left = 0; const N = 12;
    for (let k = 0; k < N; k++) {
      const { s, d, log } = mk(['f22', 'f14', 'a10', 'sr71'][k % 4], n, level, 500 + k * 37), st = {}; let t = 0;
      while (!d.over && t < 240) { const ctl = bot(s, d, st); for (let i = 0; i < 6; i++) s.step(DT / 6); d.step(DT, ctl); t += DT; for (const f of d.foes) { if (f.out) continue; far = Math.max(far, Math.hypot(f.pos.x, f.pos.z)); low = Math.min(low, f.pos.y); nan ||= !Number.isFinite(f.pos.x + f.q.x + f.vel.y); } }
      rams += !!log.ram; won += d.over === 'won'; lost += d.over === 'lost'; time += t; left += d.living.length;
    }
    res[n] = won / N; ok(!nan && far < 620 && low > 12, `${level.padEnd(8)} x${n}: won ${won}, lost ${lost} (${rams} collisions), of ${N}. mean ${(time / N).toFixed(0)} s, ${(left / N).toFixed(1)} left. furthest ${far.toFixed(0)} m, lowest ${low.toFixed(0)} m`);
  }
  return res;
}
if (only) { const r = rounds(only); console.log('RESULT ' + JSON.stringify(r)); process.exit(bad ? 1 : 0); }
const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url'), table = {};
await Promise.all(Object.keys(LEVELS).map(l => new Promise(done => execFile(process.execPath, [fileURLToPath(import.meta.url), l], (err, out) => { const at = out.indexOf('Full rounds'), r = out.match(/RESULT (.*)/); table[l] = r ? JSON.parse(r[1]) : {}; console.log(out.slice(at < 0 ? 0 : out.indexOf('\n', at) + 1).replace(/RESULT.*\n/, '').trimEnd()); if (err) bad++; done(); }))));
ok(table.rookie[1] > 0.8 && table.rookie[3] > table.ace[3] && table.rookie[6] > table.ace[6], 'harder levels are harder, and one rookie is beatable');
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
