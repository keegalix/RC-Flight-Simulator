// Headless carrier checks: catapult, wires, bolters, crashes, and the strike mission won and lost at every level.
import { Vector3 } from 'three';
import { Sim } from '../src/physics.js';
import { PLANES } from '../src/planes.js';
import { Carrier, moor, BAY, DECK, SHIP, COURSE, WIRES, SOLID, onDeck, toWorld } from '../src/carrier.js';
import { height, ISLES } from '../src/world.js';
import { Dogfight, LEVELS } from '../src/combat.js';
import { MISSIONS, Mission } from '../src/missions.js';
const DT = 1 / 60, SUB = 6, clamp = (x, a, b) => Math.min(b, Math.max(a, x)), wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const world = (id, assist = 'sport', wind = 0) => {
  const log = {}, ship = new Carrier({ ground: height, emit: (e, x) => (log[e] ??= []).push(x) }), sea = (p, r) => p.x > 250 && p.y < SHIP.sea + 0.45 && height(p.x, p.z) <= SHIP.sea ? 'Down in the sea' : null;
  const env = { height: (x, z, y) => ship.height(x, z, y), surface: () => 0.03, wind: (p, t, a, o) => o.set(-wind, 0, wind * 0.22), obstacle: (p, r) => ship.obstacle(p, r) || sea(p), why: (p, r) => ship.why(p, r) };
  const s = new Sim(PLANES.find(p => p.id === id), env); s.onEvent = (e, x) => (log[e] ??= []).push(x); s.cmd.assist = assist; return { s, ship, log };
};
const tick = g => { for (let i = 0; i < SUB && !g.s.crashed; i++) { g.s.step(DT / SUB); g.ship.step(g.s, DT / SUB); } };
const run = (g, sec, fn) => { for (let t = 0; t < sec && !g.s.crashed; t += DT) { if (fn?.(g, t)) return t; tick(g); } return sec; };
// flies down the slope: roll for the middle, pitch for the path, throttle for the speed. up: aims this many degrees high
const fly = (g, up = 0, side = 0) => {
  const { s, ship } = g, c = s.cmd, a = ship.app, V = s.vel.length(), want = s.vStall * 1.42; if (!a.on && ship.mode) { c.roll = c.pitch = 0; return; }
  const e = wrap(COURSE - s.heading), h = clamp((side - a.side) * 0.035, -0.4, 0.4) + e, bank = clamp(h * 1.6, -0.6, 0.6); c.roll = clamp((bank - s.bank) * 1.4 + s.w.z * 0.12, -1, 1);
  const path = clamp(-SHIP.slope - (a.high - up) * 0.045, -0.24, 0.05), gamma = Math.asin(clamp(s.vel.y / Math.max(V, 1), -1, 1)); g.i = clamp((g.i || 0) + (path - gamma) * DT * 1.2, -0.3, 0.3); c.pitch = clamp((path - gamma) * 1.6 + g.i - s.w.x * 0.12, -0.7, 0.7);
  g.th = clamp((g.th ?? s.cruiseRpm) + (want - V) * DT * 0.1, 0, 1); c.thr = clamp(g.th + (want - V) * 0.08, 0, 1); if (s.surf) c.brake = V > want * 1.25 ? 1 : 0;
};


// ---- the strike mission
const mk = (level, seed = 11, assist = 'beginner') => { const g = world('f14', assist), rng = (x => () => (x = (x * 16807) % 2147483647) / 2147483647)(seed), def = MISSIONS.find(m => m.id === 'f14-strike'); moor(def.deck); g.ship.toCat(g.s); g.d = new Dogfight({ height, random: rng, emit: (e, x) => (g.log[e] ??= []).push(x) }); g.m = new Mission({ height, random: rng }); g.d.start(g.s, [], level, assist, def.loadout); g.m.begin(def, g.d, g.s, level); Object.assign(g.s.cmd, { agile: true, dive: true }); g.t = 0; return g; };
const play = (g, sec, fn) => { for (let t = 0; t < sec && !g.d.over; t += DT) { const c = fn?.(g, t); if (c === 'stop') return; const had = g.log.trap?.length || 0; tick(g); if ((g.log.trap?.length || 0) > had) g.said = g.m.landed(g.log.trap.at(-1)); g.d.step(DT, c || {}); g.m.step(DT); g.t += DT; } };
const go = (g, x, y, z) => { const { s } = g, c = s.cmd, e = wrap(Math.atan2(x - s.pos.x, -(z - s.pos.z)) - s.heading), k = s.cmd.dive; c.roll = clamp(e * 1.6, -1, 1); const p = clamp((y - s.pos.y) / 40, -0.3, 0.35); c.pitch = clamp((p - 0.03) / (p < 0.03 && k ? 0.95 : 0.55), -1, 1); return Math.abs(e); };
const launch = g => { const { s, ship } = g; s.cmd.thr = 1; s.cmd.roll = 0; s.cmd.pitch = s.airTime > 0.5 ? 0.35 : 0; if (ship.mode === 'hold') ship.launch(s); };
// comes round to a point behind the ship, then flies down the slope
const home = (g, st) => { const { s, ship } = g, k = s.cmd; if (k.assist !== 'sport') { k.assist = 'sport'; g.i = 0; g.th = undefined; } if (st.in) { fly(g); if (g.log.bolter?.length > (st.b || 0)) { st.b = g.log.bolter.length; st.in = st.line = false; } return; }
  const { u, v } = ship.at, W = toWorld(-150, 480), e = wrap(COURSE - s.heading); if (!st.line && Math.hypot(W.x - s.pos.x, W.z - s.pos.z) < 80) st.line = true; const h = st.line ? wrap(e - clamp(v * 0.02, -0.9, 0.9)) : wrap(Math.atan2(W.x - s.pos.x, -(W.z - s.pos.z)) - s.heading);
  k.thr = Math.hypot(W.x - s.pos.x, W.z - s.pos.z) > 500 ? 1 : 0.55; k.brake = 0; const bank = clamp(h * 1.4, -0.9, 0.9); k.roll = clamp((bank - s.bank) * 1.4 + s.w.z * 0.12, -1, 1); const path = clamp((DECK + 29 - s.pos.y) / 45, -0.2, 0.25), gam = Math.asin(clamp(s.vel.y / Math.max(s.vel.length(), 1), -1, 1)); k.pitch = clamp((path - gam) * 1.5 - s.w.x * 0.12 + Math.abs(s.bank) * 0.25, -0.8, 0.8);
  if (st.line && u > -80) st.line = false; else if (st.line && ship.app.on && Math.abs(v) < 15 && Math.abs(e) < 0.4 && ship.app.high > -1) st.in = true; };
// fights the jets like a middling player would, the same way as in dogfight.mjs
const duel = (g, st) => { const { s, d } = g, c = s.cmd, T = d.living.filter(f => !f.dark).sort((a, b) => a.pos.distanceToSquared(s.pos) - b.pos.distanceToSquared(s.pos))[0], ctl = {}; if (d.target !== T) { d.target = T; d.unlock(d.player); } if (c.assist !== 'beginner') { c.assist = 'beginner'; st.in = st.line = false; } c.thr = 0.8; c.brake = 0;
  const aim = d.lead(s.pos, s.vel, T, 95, new Vector3()), dh = wrap(Math.atan2(aim.x, -aim.z) - s.heading), el = Math.asin(aim.y), D = T.pos.distanceTo(s.pos), want = D > 110 ? 'missile' : 'gun'; c.roll = clamp(dh * 2.2, -1, 1); c.pitch = clamp((el - s.pitch) * 2.5 + el / 0.55, -1, 1); while (d.weapon !== want) d.swap(); ctl.fire = Math.abs(dh) < 0.15 && D < 110; ctl.press = want === 'missile' && d.player.lock.done;
  if (D < 20) c.pitch = 1; if (s.agl < 28) c.pitch = 0.8; if (d.incoming.some(m => m.pos.distanceTo(s.pos) < 45) && !d.player.jam) { if ((st.r = (st.r || 0) + DT) > 0.35) { d.flare(d.player); st.r = 0; } } return ctl; };
// missiles from a distance, the gun close in, away over the water and round again. Drops flares when something is coming
const strike = (g, st) => { const { s, d, m, ship } = g; if (m.phase === 'launch' || s.airTime < 2.5) { launch(g); return {}; } if (m.seen && !d.hold && d.living.length && s.airTime > 6) return duel(g, st); if (m.phase === 'home') { home(g, st); return {}; } if (d.target && !d.target.ground) d.target = d.nearestAhead(); const T = d.target?.ground ? d.target : d.ground.find(t => !t.out), c = s.cmd; c.thr = 0.75; if (!T) return {}; d.target = T;
  if (d.incoming.length && d.incoming[0].pos.distanceTo(s.pos) < 90 && !(st.f > d.t)) { d.flare(d.player); st.f = d.t + 2; }
  const flat = Math.hypot(T.pos.x - s.pos.x, T.pos.z - s.pos.z), high = height(s.pos.x, s.pos.z); if (st.out) { go(g, st.x, 75, st.z); if (flat > 210) st.out = false; return {}; } if (flat < 45 || s.pos.y - high < 15) { st.out = true; const h = s.heading; st.x = s.pos.x + Math.sin(h) * 500; st.z = s.pos.z - Math.cos(h) * 500; return {}; }
  const mis = d.player.missiles > 0 && flat > 90; if ((d.weapon === 'missile') !== mis) while ((d.weapon === 'missile') !== mis) d.swap(); if (d.weapon === 'bomb') d.swap(); const aim = d.lead(s.pos, s.vel, T, 95, new Vector3()), e = go(g, T.pos.x, 60, T.pos.z); if (flat < 170 && e < 0.4) c.pitch = clamp((Math.asin(aim.y) - 0.03) / 0.95, -1, 1);
  return { press: mis && d.player.lock.done, fire: !mis && flat < 125 && aim.angleTo(new Vector3(0, 0, -1).applyQuaternion(s.q)) < 0.14 }; };
if (process.argv[2]) {
  const l = process.argv[2], N = +(process.env.N || 5), r = { won: 0, crash: 0, painted: 0, late: 0 }; let time = 0, trap = '', hp = 0, jets = 0;
  for (let k = 0; k < N; k++) { const g = mk(l, 300 + k * 77), st = {}; play(g, 600, () => strike(g, st)); r[g.d.over === 'won' ? 'won' : g.s.crashed ? 'crash' : g.d.over ? 'painted' : 'late']++; time += g.t; hp += g.d.player.hp; trap += g.log.trap?.at(-1)?.wire ?? (g.log.crash?.[0].reason || '-'); trap += ' '; jets = (r.jets = (r.jets || 0) + g.d.foes.filter(f => f.out).length); }
  console.log(`  ${l.padEnd(8)}: won ${r.won} of ${N}, crashed ${r.crash}, painted out ${r.painted}, out of time ${r.late}. mean ${(time / N).toFixed(0)} s, paintwork ${(hp / N).toFixed(0)}%, ${jets} jets painted out, wires ${trap}`); console.log('RESULT ' + r.won / N); process.exit(0);
}
console.log('\nCatapult');
for (const p of PLANES) {
  const g = world(p.id, 'beginner'), { s, ship } = g; ship.toCat(s); let low = 99, over = 0;
  if (p.handLaunch) { s.throwIt(); s.cmd.thr = 1; } else { run(g, 1); const still = s.pos.distanceTo(ship.p0) < 0.01, early = ship.launch(s); s.cmd.thr = 1; run(g, 3); const held = ship.mode === 'hold' && s.pos.distanceTo(ship.p0) < 0.01; ok(still && !early && held && ship.launch(s), `${p.name} waits on the catapult until told`); }
  const t = run(g, 9, (_, t) => { s.cmd.pitch = t > 0.8 ? 0.35 : 0; if (ship.mode !== 'shot' && ship.mode !== 'hold') low = Math.min(low, s.pos.y - DECK); }); ok(!s.crashed && s.pos.y - DECK > 6 && low > -2 && (p.handLaunch || g.log.away), `${p.name}: away at ${ship.end ? (ship.end * 3.6).toFixed(0) : '-'} km/h after ${ship.s.toFixed(0)} m, lowest ${low.toFixed(1)} m from the deck, ${(s.pos.y - DECK).toFixed(0)} m up after ${t.toFixed(0)} s ${s.crashed ? g.log.crash[0].reason : ''}`);
}
console.log('\nLanding');
for (const p of PLANES) for (const wind of [0, 4]) {
  const g = world(p.id, 'sport', wind), { s, ship } = g; ship.toFinal(s); s.cmd.thr = s.cruiseRpm; const t = run(g, 60, () => { fly(g); return g.log.trap; }), r = g.log.trap?.[0];
  ok(r && r.wire && !s.crashed && s.vel.length() < 0.6 && ship.over(s.pos), `${p.name}, wind ${wind}: ${r ? `wire ${r.wire}, ${r.sink.toFixed(1)} m/s down, ${r.side.toFixed(1)} m off, ${r.score} ${r.word}` : s.crashed ? g.log.crash[0].reason : 'never stopped'} after ${t.toFixed(0)} s, ${g.log.wire ? g.log.wire[0].speed.toFixed(0) : '-'} m/s`);
}
for (const [side, up] of [[3.5, 0], [-4, 0.6], [0, 1]]) { const g = world('f14', 'beginner'), { s, ship } = g; ship.toFinal(s); s.cmd.thr = 0.4; run(g, 60, () => { fly(g, up, side); return g.log.trap || g.log.bolter; }); const r = g.log.trap?.[0]; ok(r && r.wire, `untidy approach, ${side} m to the side and ${up}° high: ${r ? `wire ${r.wire}, ${r.score} ${r.word}` : g.log.crash?.[0].reason || 'missed'}`); }
for (const as of ['beginner', 'sport', 'expert']) for (const up of [2.2, 3]) { const g = world('f14', as), { s, ship } = g; ship.toFinal(s); s.cmd.thr = s.cruiseRpm; let gone = false, low = 99; run(g, 45, () => { if (g.log.trap) return true; if (g.log.bolter) { gone = true; low = Math.min(low, s.pos.y - DECK); s.cmd.thr = 1; s.cmd.pitch = clamp((0.2 - s.pitch) * 1.5 - s.w.x * 0.15, -0.6, 0.6); s.cmd.roll = clamp(-s.bank, -1, 1); return s.pos.y - DECK > 25; } fly(g, Math.atan2(up, Math.max(ship.app.dist, 8)) * 57.3); }); // a parallel path that many metres above the right one
  ok(gone && !s.crashed && !g.log.trap && s.pos.y - DECK > 20, `${as}, ${up} m too high: misses the wires, lowest ${low.toFixed(1)} m, climbs away to ${(s.pos.y - DECK).toFixed(0)} m ${g.log.trap ? 'caught wire ' + g.log.trap[0].wire : g.log.crash?.[0].reason || ''}`); }
{ const g = world('f14', 'sport'), { s, ship } = g; ship.toFinal(s); let seen = false, early = false; s.gear = s.cmd.gear = 0; run(g, 60, () => { fly(g); if (ship.app.dist > 230 && s.gear > 0) early = true; if (ship.app.dist < 90 && ship.app.dist > 60) seen ||= s.gear > 0.95; return g.log.trap; }); ok(seen && !early, 'the wheels come down by themselves on the way in'); }
{ const g = world('f14'), { s, ship } = g; ship.toFinal(s); run(g, 60, () => { fly(g); return g.log.trap; }); const at = s.pos.clone(); s.cmd.thr = 1; run(g, 3); ok(s.pos.distanceTo(at) < 0.5, 'full throttle in the wire does not pull it off the deck'); s.cmd.thr = 0; run(g, 1); ok(ship.aboard(s), 'then ready to go back to the catapult'); ship.toCat(s); s.cmd.thr = 1; run(g, 2); ship.launch(s); run(g, 5, () => { s.cmd.pitch = 0.2; }); ok(!s.crashed && s.agl > 4, 'and launches again'); }

moor(BAY); console.log('\nThings that end badly');
const drop = (id, x, z, head, v, y = null) => { const g = world(id, 'expert'), { s, ship } = g, p = toWorld(x, z); s.reset(p.x, p.z, -head, y == null ? null : 5); s.gear = s.cmd.gear = 1; if (y != null) s.pos.y = DECK + y; s.vel.set(Math.sin(head) * v, 0, -Math.cos(head) * v); run(g, 8); return g.log.crash?.[0].reason; };
for (const p of PLANES.filter(p => !p.handLaunch)) { const r = [drop(p.id, 0, -40, SHIP.h, 4), drop(p.id, 6, -30, SHIP.h + Math.PI / 2, 4)]; ok(r.every(q => /Rolled off|sea/.test(q)), `${p.name}: off the bow "${r[0]}", off the side "${r[1]}"`); }
for (const [what, x, z, h, v, y, want] of [['below the deck from behind', 0, 80, SHIP.h, 20, -2, /back of the ship/], ['into the side', -50, 0, SHIP.h + Math.PI / 2, 22, -3, /side of the ship/], ['into the tower', 11.5, 60, SHIP.h, 24, 3, /tower/], ['into a parked plane', 7.6, 48, SHIP.h, 12, 0.3, /parked/], ['into the water', 0, 200, SHIP.h, 12, -4, /sea/]]) { const r = drop('f14', x, z, h, v, y); ok(want.test(r), `${what}: "${r}"`); }
{ const g = world('f14'), { s, ship } = g; ship.toFinal(s, 30); s.pos.y = DECK + 6; s.gear = s.cmd.gear = 1; s.vel.set(Math.sin(COURSE) * 12, -9, -Math.cos(COURSE) * 12); run(g, 2); ok(/Too hard on the deck|Crashed on the deck/.test(g.log.crash?.[0].reason), `dropped onto the deck: "${g.log.crash?.[0].reason}"`); }
{ let dry = true; for (let z = -90; z < 90; z += 5) for (let x = -200; x < 200; x += 5) if (Math.abs(height(x, z)) > 0.01) dry = false; ok(dry && height(SHIP.x, SHIP.z) === SHIP.sea, 'the field is as flat as before, and the ship floats'); }

console.log('\nCarrier strike');
for (const l of Object.keys(LEVELS)) {
  { const g = mk(l), T = g.d.ground, gap = Math.min(...T.flatMap((a, i) => T.slice(i + 1).map(b => a.pos.distanceTo(b.pos) - a.r - b.r))); ok(T.every(t => height(t.pos.x, t.pos.z) > SHIP.sea + 2) && gap > 0.5 && T.length >= 5, `${l}: ${T.length} targets on dry land, ${gap.toFixed(1)} m between the closest two`);
    play(g, 12, () => launch(g)); ok(g.m.phase === 'strike' && g.log.order?.length === 1, `${l}: launched, told where to go`); for (const t of T) if (!t.out) g.d.paint(t, 1e4, g.d.player, t.pos.clone(), 'bomb'); play(g, 0.1, () => launch(g)); ok(g.m.phase === 'home' && !g.d.over && g.m.goal, `${l}: clearing the base is not the end yet`);
    g.ship.toFinal(g.s); g.s.cmd.assist = 'sport'; g.i = 0; play(g, 60, () => fly(g)); ok(g.d.over === 'won' && !g.m.part && /wire/.test(g.m.why), `${l}: won, ${g.m.why}`); }
  { const g = mk(l); play(g, 3, () => launch(g)); g.d.paint(g.d.player, 1e4, g.d.ground[0], g.s.pos.clone(), 'ball'); ok(g.d.over === 'lost', `${l}: painted out loses`); }
  { const g = mk(l); play(g, 30, (_, t) => { launch(g); if (t > 6) g.s.cmd.pitch = -1; }); ok(g.d.over === 'lost' && g.s.crashed, `${l}: a crash loses, "${g.log.crash?.[0].reason}"`); }
}
{ const g = mk('pilot'); play(g, 5, () => launch(g)); g.d.player.hp = 20; g.d.player.missiles = 0; g.ship.toFinal(g.s); g.s.cmd.assist = 'sport'; play(g, 60, () => { fly(g); return g.log.trap ? 'stop' : null; }); ok(!g.d.over && g.d.player.hp === 100 && g.d.player.missiles === 8 && g.m.phase === 'launch', `landing early: ${g.said}`); }
{ const g = mk('pilot'); play(g, 5, () => launch(g)); for (const t of g.d.ground) t.out = true; play(g, 0.1); g.s.reset(0, 0, 0); g.ship.clear(); g.s.cmd.thr = 0; g.s.cmd.brake = 1; play(g, 4, () => { g.s.cmd.pitch = 0; }); ok(g.d.over === 'won' && g.m.part, `landing at the field: ${g.m.why}`); }
{ const D = MISSIONS.find(m => m.id === 'f14-strike').deck, gap = Math.hypot(D.x - ISLES[0][0], D.z - ISLES[0][1]), haze = 1 - Math.exp(-((gap * 0.00078) ** 2)); ok(gap > 2000 && haze > 0.92 && height(D.x, D.z) === SHIP.sea, `the ship floats ${gap.toFixed(0)} m from the base, ${(haze * 100).toFixed(0)}% lost in the haze`); }
for (const l of Object.keys(LEVELS)) { // hold the player still in the air over a place and watch the jets
  const g = mk(l), at = new Vector3(ISLES[0][0], 80, ISLES[0][1]), sit = (sec, fn) => { for (let t = 0; t < sec; t += DT) { g.s.pos.copy(at); g.s.vel.set(0, 0, 0); g.s.airTime = 9; g.s.onGround = false; g.d.player.hp = 100; for (const q of g.d.ground) { q.rest = q.wait = 99; } g.d.step(DT); g.m.step(DT); if (fn?.(t)) return t; } return sec; }, J = g.d.foes, away = J.map(j => j.pos.clone());
  sit(40); const quiet = J.every((j, i) => j.asleep && j.pos.equals(away[i])) && !g.log.alert && g.d.targets.every(t => t.ground); g.d.paint(g.d.ground[0], 5, g.d.player, at.clone(), 'ball'); let early = false; const t = sit(60, () => { if (!g.log.alert && g.d.targets.some(q => !q.ground)) early = true; return g.log.alert; }), a = g.log.alert?.[0];
  ok(quiet && !early && a && a.title === 'Enemy aircraft inbound' && a.n === J.length && a.dist <= 850 && a.dist > 700 && t > 8, `${l}: ${J.length} jet${J.length > 1 ? 's' : ''} scramble after the first hit, "${a?.title}" ${t.toFixed(0)} s later, ${a?.dist.toFixed(0)} m to the ${a?.from}`);
  const c = sit(60, () => J.some(j => j.pos.distanceTo(g.s.pos) < 120)); sit(5); ok(c < 60 && g.log.alert.length === 1 && J.some(j => j.attacker) && !g.d.over, `${l}: they arrive ${c.toFixed(0)} s after that and attack, one alert only`);
  at.set(SHIP.x - 500, 60, SHIP.z + 150); sit(1); const shots = g.log.shot?.length || 0; sit(60); ok(g.d.hold && (g.log.shot?.length || 0) === shots && J.every(j => j.pos.distanceTo(g.s.pos) > 900) && g.log.order?.some(o => /turn back/.test(o.title)), `${l}: near the ship they turn back`);
  for (const j of J) g.d.paint(j, 1e4, g.d.player, j.pos.clone(), 'ball'); ok(!g.d.over && !g.d.living.length && !/jet/.test(g.m.status), `${l}: painting out the jets does not end the mission`);
}
{ const g = mk('ace'); g.s.pos.set(ISLES[0][0] - 60, 90, ISLES[0][1]); g.m.phase = 'strike'; let locked = false; const hang = new Vector3().copy(g.s.pos); for (let t = 0; t < 40 && !g.log.launch; t += DT) { g.s.pos.copy(hang); g.s.airTime = 9; g.s.onGround = false; g.d.step(DT); g.m.step(DT); locked ||= !!g.m.warn; } const n = g.d.incoming.length; for (let k = 0; k < 9 && g.d.incoming.length; k++) g.d.flare(g.d.player); ok(locked && n && !g.d.incoming.length, 'a launcher warns, then fires, and flares fool the missile'); }
console.log('\nWhole missions flown by a simple autopilot');
const { execFile } = await import('node:child_process'), { fileURLToPath } = await import('node:url'), table = {};
await Promise.all(Object.keys(LEVELS).map(l => new Promise(done => execFile(process.execPath, [fileURLToPath(import.meta.url), l], (err, out) => { table[l] = +(out.match(/RESULT (.*)/)?.[1] ?? NaN); console.log(out.replace(/RESULT.*\n?/, '').trimEnd()); if (err) bad++; done(); }))));
ok(table.rookie >= 0.8 && table.rookie >= table.ace, 'Rookie can be won, and Ace is no easier');
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
