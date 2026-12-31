// Everything you hear is synthesised: motor, prop, fan, airframe rush, thumps.
export class Sound {
  constructor() { this.vol = 0.7; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = 0;
    const comp = c.createDynamicsCompressor(); this.out.connect(comp).connect(c.destination);
    const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const osc = (type, g) => { const o = c.createOscillator(), a = c.createGain(); o.type = type; a.gain.value = g; o.connect(a); o.start(); return [o, a]; };
    const loop = (f, q, type = 'bandpass') => { const s = c.createBufferSource(), k = c.createBiquadFilter(), a = c.createGain(); s.buffer = b; s.loop = true; k.type = type; k.frequency.value = f; k.Q.value = q; a.gain.value = 0; s.connect(k).connect(a); s.start(); return { s, k, a }; };
    this.motor = c.createGain(); this.motor.gain.value = 0; this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 1500; this.lp.connect(this.motor).connect(this.out);
    this.o = [osc('sawtooth', 0.32), osc('square', 0.13), osc('triangle', 0.4), osc('sine', 0.0)]; this.o.forEach(([, a]) => a.connect(this.lp));
    this.wash = loop(900, 0.6); this.wash.a.connect(this.motor); this.rush = loop(700, 0.4); this.rush.a.connect(this.out); this.amb = loop(320, 0.3, 'lowpass'); this.amb.a.connect(this.out);
    this.skid = loop(1150, 5); this.skid.a.connect(this.out); this.dirt = loop(520, 0.7); this.dirt.a.connect(this.out); this.riv = osc('sawtooth', 0); this.rivLp = c.createBiquadFilter(); this.rivLp.type = 'lowpass'; this.rivLp.frequency.value = 900; this.riv[1].connect(this.rivLp).connect(this.out); // tyres, and the nearest other car
  }
  get blocked() { return !this.ctx || this.ctx.state !== 'running'; }
  update(sim, dist, closing, inside, live) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k), s = sim.spec.sound;
    set(this.out.gain, live ? this.vol : this.vol * 0.25, 0.1);
    const dop = 340 / (340 - Math.max(-120, Math.min(120, closing))), n = sim.crashed ? 0 : sim.rpm, jet = s.type === 'jet', car = s.type === 'engine', load = 1 - Math.min(0.12, sim.air.length() * 0.002);
    const f = (s.base + (s.top - s.base) * n) * dop * (2 - load), g = Math.min(1, 5 / (dist + 3)) * (inside ? 0.7 : 1);
    set(this.o[0][0].frequency, jet ? f * 1.5 : f); set(this.o[1][0].frequency, jet ? f * 3.02 : f * 2.01); set(this.o[2][0].frequency, jet ? f * 0.5 : f * 0.5); set(this.o[3][0].frequency, f * 4);
    set(this.o[0][1].gain, jet ? 0.05 : 0.32); set(this.o[1][1].gain, jet ? 0.03 : 0.13); set(this.o[2][1].gain, jet ? 0.05 : 0.4); set(this.o[3][1].gain, jet ? 0.05 : 0.02);
    if (car) { set(this.o[0][1].gain, 0.3, 0.02); set(this.o[1][1].gain, 0.2); set(this.o[1][0].frequency, f * 0.5); set(this.o[2][1].gain, 0.5); set(this.o[3][1].gain, 0.05); set(this.o[3][0].frequency, f * 1.5); }
    set(this.lp.frequency, (jet ? 5200 : 700 + n * 2600) * Math.max(0.25, 1 - dist / 260));
    set(this.wash.k.frequency, (jet ? 700 + n * 1700 : 500 + n * 900) * dop); set(this.wash.a.gain, n * n * (jet ? 1.5 : 0.35));
    set(this.motor.gain, n < 0.02 ? 0 : (0.12 + 0.88 * n) * g * 1.5);
    const v = sim.crashed || sim.held ? 0 : sim.air.length(); set(this.rush.k.frequency, 300 + v * 34); set(this.rush.a.gain, Math.min(0.6, (v / 48) ** 2) * (inside ? 1 : g * 2.2)); set(this.amb.a.gain, 0.035);
  }
  // r: null when not racing, otherwise { skid, loose, rival: { rpm, dist, spec } }
  race(r) { if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v, k = 0.05) => p.setTargetAtTime(v, t, k); set(this.skid.a.gain, r && !r.loose ? Math.min(0.5, r.skid * 0.55) : 0); if (r) set(this.skid.k.frequency, 980 + r.skid * 500); set(this.dirt.a.gain, r?.loose ? Math.min(0.5, r.loose) : 0); const o = r?.rival; if (o) { set(this.riv[0].frequency, o.spec.sound.base + (o.spec.sound.top - o.spec.sound.base) * o.rpm, 0.03); set(this.riv[1].gain, Math.min(0.22, 0.5 / (o.dist + 1.5))); } else set(this.riv[1].gain, 0); }
  bang(k, soft) { if (!this.ctx || this.blocked) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; f.type = 'lowpass'; f.frequency.setValueAtTime(soft ? 700 : 2600, t); f.frequency.exponentialRampToValueAtTime(110, t + 0.22); a.gain.setValueAtTime(Math.min(1.3, 0.25 + k * 0.12), t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.24); s.connect(f).connect(a).connect(this.out); s.start(t, Math.random()); s.stop(t + 0.26); }
  alarm() { for (let i = 0; i < 4; i++) { this.tone(640, 0.17, 0.3, 700, i * 0.42); this.tone(900, 0.17, 0.3, 960, i * 0.42 + 0.2); } } // enemy jets
  tone(f, l = 0.09, g = 0.12, to = f, wait = 0) { // short beep for lock-on and missile warnings
    if (!this.ctx || this.blocked) return; const c = this.ctx, t = c.currentTime + wait, o = c.createOscillator(), a = c.createGain(); o.type = 'square'; o.frequency.setValueAtTime(f, t); o.frequency.linearRampToValueAtTime(to, t + l); a.gain.setValueAtTime(g * 0.5, t); a.gain.setValueAtTime(g * 0.5, t + l * 0.7); a.gain.linearRampToValueAtTime(0, t + l); o.connect(a).connect(this.out); o.start(t); o.stop(t + l);
  }
  hit(kind) {
    if (!this.ctx || this.blocked) return; const c = this.ctx, t = c.currentTime;
    if (kind === 'ding' || kind === 'win' || kind === 'tick') { (kind === 'win' ? [523, 659, 784, 1046] : kind === 'tick' ? [1500] : [880, 1318]).forEach((f, i) => { const o = c.createOscillator(), a = c.createGain(), s = t + i * 0.09; o.frequency.value = f; a.gain.setValueAtTime(0, s); a.gain.linearRampToValueAtTime(kind === 'tick' ? 0.08 : 0.22, s + 0.01); a.gain.exponentialRampToValueAtTime(0.001, s + 0.35); o.connect(a).connect(this.out); o.start(s); o.stop(s + 0.4); }); return; }
    const [f, l, g] = { crash: [900, 0.9, 1.6], touch: [420, 0.16, 0.5], pop: [2400, 0.12, 1.1], shot: [1500, 0.07, 0.5], splat: [700, 0.13, 1], launch: [1300, 0.8, 1.1], flare: [2600, 0.45, 0.7] }[kind], s = c.createBufferSource(), k = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noise; k.type = 'lowpass'; k.frequency.setValueAtTime(f * 3, t); k.frequency.exponentialRampToValueAtTime(f * 0.2, t + l); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + l); s.connect(k).connect(a).connect(this.out); s.start(t, Math.random()); s.stop(t + l);
  }
}
