// Headless flight checks: every aircraft must trim, take off, stay level hands-off, roll/pitch/yaw the right way and recover.
import { Sim } from '../src/physics.js';
import { PLANES } from '../src/planes.js';
const env = { height: () => 0, surface: () => 0.05, wind: (p, t, a, o) => o.set(0, 0, 0) };
const H = 1 / 480, run = (s, sec, fn) => { for (let i = 0; i < sec / H && !s.crashed; i++) { fn?.(s, i * H); s.step(H); } };
let bad = 0; const ok = (c, m) => { console.log((c ? '  ok   ' : '  FAIL ') + m); if (!c) bad++; };
const D = 57.3, f = x => x.toFixed(2);
for (const spec of PLANES) {
  console.log(`\n${spec.name}`);
  const mk = (assist, alt) => { const s = new Sim(spec, env); s.onEvent = (e, d) => { s.last = [e, d]; }; s.reset(0, 0, 0, alt); s.cmd.assist = assist; s.cmd.thr = s.cruiseRpm; return s; };
  let s = mk('expert', 60);
  console.log(`  trim elev ${f(s.trim * D)}° alpha ${f(s.trimAlpha * D)}° rpm ${f(s.cruiseRpm)} vStall ${f(s.vStall)}`);
  ok(Math.abs(s.trim) < 0.25 && s.cruiseRpm < 0.95, 'trims within limits');
  run(s, 8); ok(!s.crashed && Math.abs(s.pitch) < 0.5 && s.agl > 25, `hands-off 8 s: agl ${f(s.agl)} pitch ${f(s.pitch * D)} bank ${f(s.bank * D)} v ${f(s.vel.length())}`);
  const rate = k => { const a = mk('expert', 80); a.cmd[k] = 1; const m = { roll: 0, pitch: 0, yaw: 0 }; run(a, 0.6, x => { m.roll = Math.max(m.roll, -x.w.z); m.pitch = Math.max(m.pitch, x.w.x); m.yaw = Math.max(m.yaw, -x.w.y); }); return m[k] * D; };
  const R = rate('roll'), P = rate('pitch'), Y = rate('yaw');
  ok(R > 40 && P > 30 && Y > 8, `rates roll ${f(R)} pitch ${f(P)} yaw ${f(Y)} °/s`);
  s = mk('expert', 150); s.cmd.thr = 1; run(s, 12, x => { x.cmd.pitch = Math.max(-1, Math.min(1, (0 - x.pitch) * 2 - x.w.x * .2)); x.cmd.roll = Math.max(-1, Math.min(1, -x.bank - (-x.w.z) * .1)); });
  console.log(`  top speed ${f(s.vel.length() * 3.6)} km/h`);
  // take-off in every assist level
  for (const as of ['beginner', 'sport', 'expert']) {
    s = mk(as, null); s.cmd.thr = 0; s.reset(0, 0, 0); run(s, 1);
    const still = s.vel.length(); s.throwIt(); s.cmd.thr = 1;
    run(s, 9, x => { const lev = as !== 'beginner'; const go = x.vel.length() > x.vStall * 1.25; x.cmd.pitch = go ? (lev ? Math.max(-.6, Math.min(.6, (0.2 - x.pitch) * 1.5 - x.w.x * .15)) : 0.5) : 0; if (lev) x.cmd.roll = Math.max(-1, Math.min(1, -x.bank)); x.cmd.yaw = Math.max(-1, Math.min(1, -x.heading * 1.5)); });
    ok(!s.crashed && s.agl > 6 && still < 0.6, `${as} take-off: agl ${f(s.agl)} bank ${f(s.bank * D)} hdg ${f(s.heading * D)} ${s.crashed ? s.last[1].reason : ''}`);
  }
  s = mk('beginner', 60); s.cmd.roll = 1; s.cmd.thr = 0.8; run(s, 10);
  ok(!s.crashed && s.bank > 0.4 && s.bank < 1.2 && s.agl > 25, `beginner full-stick turn holds bank ${f(s.bank * D)}° agl ${f(s.agl)}`);
  s = mk('expert', 90); s.cmd.pitch = 1; s.cmd.yaw = 1; s.cmd.thr = 0; run(s, 3); const wasBank = s.bank; s.cmd.pitch = s.cmd.yaw = 0; s.cmd.panic = true; s.cmd.thr = .7; run(s, 5);
  ok(!s.crashed && Math.abs(s.bank) < 0.3 && s.agl > 5, `panic recovery from spin (bank ${f(wasBank * D)}): bank ${f(s.bank * D)} pitch ${f(s.pitch * D)} agl ${f(s.agl)}`);
  // glide to a landing on beginner
  s = mk('beginner', 12); s.cmd.thr = 0.0; s.cmd.flap = 1; run(s, 40, x => { x.cmd.pitch = x.agl < 1.4 ? 0.45 : (x.vel.length() < x.vStall * 1.35 ? -0.35 : -.12); x.cmd.brake = x.onGround ? 1 : 0; });
  ok(!s.crashed && s.vel.length() < 0.3, `landing: ${s.crashed ? s.last[1].reason : 'stopped'} sink ${f(s.last?.[1].sink ?? -1)} after ${f(-s.pos.z)} m`);
}
{ // hover: aerobat hangs on the prop
  const s = new Sim(PLANES[1], env); s.reset(0, 0, 0, 60); s.cmd.assist = 'expert'; const { Vector3 } = await import('three'); const a = new Vector3();
  run(s, 12, x => { a.set(-x.vel.x * .08, 1, -x.vel.z * .08).normalize().applyQuaternion(x.qi.copy(x.q).conjugate()); x.cmd.pitch = Math.max(-1, Math.min(1, a.y * 2.5 - x.w.x * .4)); x.cmd.yaw = Math.max(-1, Math.min(1, a.x * 2.5 + x.w.y * .4)); x.cmd.roll = Math.max(-1, Math.min(1, x.w.z * .2)); x.cmd.thr = Math.max(0, Math.min(1, .7 + (60 - x.agl) * .05 - x.vel.y * .12)); });
  console.log('\nHover'); ok(!s.crashed && s.vel.length() < 3 && s.pitch > 1.2, `hover: v ${f(s.vel.length())} pitch ${f(s.pitch * D)} agl ${f(s.agl)}`);
}
// landing gear and air brakes
for (const spec of PLANES) {
  console.log(`\n${spec.name}: gear and air brakes`); const mk = alt => { const s = new Sim(spec, env); s.onEvent = (e, d) => { s.last = [e, d]; }; s.reset(0, 0, 0, alt); s.cmd.assist = 'beginner'; s.cmd.thr = s.cruiseRpm; return s; };
  const slow = b => { const s = mk(80); s.cmd.assist = 'expert'; s.cmd.thr = 0; s.cmd.brake = b; run(s, 2.5); return Math.hypot(s.vel.x, s.vel.z); }, a = slow(0), b = slow(1); ok(spec.airbrake ? b < a - 0.4 : Math.abs(a - b) < 0.01, spec.airbrake ? `air brakes slow it: ${f(a)} to ${f(b)} m/s` : 'no air brakes, no change');
  let s = mk(null); if (!spec.retract) { s.throwIt(); s.cmd.thr = 1; run(s, 6, x => { x.cmd.pitch = x.vel.length() > x.vStall * 1.25 ? 0.5 : 0; }); ok(s.gear === 1, 'fixed gear stays down'); continue; }
  run(s, 1); s.cmd.gear = 0; run(s, 1); ok(s.gear === 1, 'will not fold on the ground'); s.gearAuto = true; s.throwIt(); s.cmd.thr = 1; run(s, 9, x => { x.cmd.pitch = x.vel.length() > x.vStall * 1.25 ? 0.5 : 0; }); ok(!s.crashed && s.gear === 0, `folds away by itself after take-off (agl ${f(s.agl)})`);
  s.gearAuto = false; s.cmd.gear = 1; s.cmd.pitch = 0; run(s, 1.2); ok(s.gear === 1, 'comes down with the switch'); s.cmd.gear = 0; run(s, 1.2); ok(s.gear === 0, 'and up again');
  s = mk(12); s.cmd.thr = 0; s.cmd.flap = 1; let down = -1; run(s, 40, x => { x.cmd.pitch = x.agl < 1.4 ? 0.45 : (x.vel.length() < x.vStall * 1.35 ? -0.35 : -.12); if (down < 0 && x.gear > 0.99) down = x.agl; }); ok(!s.crashed && down > 0.4, `comes down by itself for landing (at ${f(down)} m)`);
}
console.log(bad ? `\n${bad} failed` : '\nall good'); process.exit(bad ? 1 : 0);
