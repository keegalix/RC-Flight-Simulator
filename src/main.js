import * as THREE from 'three';
import { Sim } from './physics.js';
import { PLANES } from './planes.js';
import { buildPlane } from './models.js';
import { buildWorld, height, surface, obstacle, PILOT, RUNWAY, THERMALS } from './world.js';
import { Input, MODES } from './input.js';
import { toon, facet, PAL } from './style.js';
import { Sound } from './audio.js';
import { Dogfight, BLAST } from './combat.js';
import { FightView } from './dogfight.js';
import { MISSIONS, Mission } from './missions.js';
import { MissionView, baseLights } from './missionview.js';
import { Attract } from './attract.js';
import { Carrier, BAY, moor } from './carrier.js';
import { CarrierView, SeaView, far } from './carrierview.js';
import { CARS, PAINTS } from './cars.js';
import { Track, TRACKS } from './tracks.js';
import { Race, KINDS, DRIFT_GOALS } from './race.js';
import { TrackView } from './trackview.js';
import { RaceView } from './raceview.js';
import { RaceHud, lapTime, gapText } from './racehud.js';
import { TIMES } from './daynight.js';
import { Glow } from './glow.js';
import { craftGlow } from './craftglow.js';
import { NightVision } from './nightvision.js';
import { ACTIONS, PRESETS, FIELDS, MAX, assign, btnName, builtIn, clean, cleanName, copyOf, freeTrigger } from './controls.js';

const $ = id => document.getElementById(id), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

// ---------------------------------------------------------------- settings
let custom = []; // your own controller profiles; the built-in ones are PRESETS
const OPT = {
  get profile() { return ['Profile', [...PRESETS, ...custom].map(p => [p.id, p.name])]; },
  plane: ['Aircraft', PLANES.map((p, i) => [i, p.name])],
  task: ['Activity', [['free', 'Free flight'], ['rings', 'Ring race'], ['balloons', 'Balloon pop'], ['spot', 'Spot landing']]],
  start: ['Start from', [['field', 'Club field'], ['carrier', 'Aircraft carrier']]],
  foes: ['Opponents', [1, 2, 3, 4, 5, 6, 7, 8].map(n => [n, n === 1 ? 'Just one' : `${n} at once`])],
  level: ['CPU difficulty', [['rookie', 'Rookie'], ['pilot', 'Pilot'], ['veteran', 'Veteran'], ['ace', 'Ace']]],
  assist: ['Skill level', [['beginner', 'Beginner, self-levels'], ['sport', 'Sport, steadied'], ['expert', 'Expert, no help']]],
  wind: ['Wind', [[0, 'Calm'], [2, 'Light'], [4.5, 'Breezy'], [7, 'Gusty']]],
  view: ['View', [['pilot', 'Pilot on ground'], ['chase', 'Chase'], ['board', 'On board'], ['flyby', 'Fly-by']]],
  fview: ['View', [['chase', 'Chase'], ['board', 'On board'], ['pilot', 'Pilot on ground'], ['flyby', 'Fly-by']]], // combat keeps its own view
  vehicle: ['Vehicle', CARS.map((c, i) => [i, c.name])],
  paint: ['Paint', PAINTS.map(p => [p[0], p[1]])],
  track: ['Track', TRACKS.map(t => [t.id, t.name])],
  rmode: ['Race type', Object.entries(KINDS).map(([k, v]) => [k, v.name])],
  laps: ['Laps', [1, 2, 3, 4, 5, 8, 10, 15, 20].map(n => [n, n === 1 ? '1 lap' : `${n} laps`])],
  drivers: ['Drivers', [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => [n, `${n}, with you`])],
  rlevel: ['CPU drivers', [['easy', 'Easy'], ['club', 'Club'], ['pro', 'Pro'], ['ace', 'Ace']]],
  rivals: ['Their cars', [['same', 'Same as yours'], ['mixed', 'Mixed']]],
  rassist: ['Driving help', [['beginner', 'Full, brakes for you'], ['sport', 'Some'], ['expert', 'None']]],
  rview: ['View', [['chase', 'Chase'], ['board', 'On board'], ['flyby', 'Trackside'], ['pilot', 'Driver stand']]],
  throttle: ['Throttle', [['hold', 'Stick, stays put'], ['trigger', 'Right trigger'], ['direct', 'Stick, direct']]],
  mode: ['Stick mode', [[2, 'Mode 2 (usual)'], [1, 'Mode 1'], [3, 'Mode 3'], [4, 'Mode 4']]],
  invert: ['Elevator', [[false, 'Pull back to climb'], [true, 'Push to climb']]],
  expo: ['Stick softness', [[0, 'Off'], [20, '20%'], [35, '35%'], [50, '50%'], [70, '70%']]],
  deadzone: ['Dead zone', [[3, '3%'], [6, '6%'], [10, '10%'], [16, '16%']]],
  tod: ['Time of day', TIMES],
  daylen: ['Length of a day', [[3, '3 minutes'], [5, '5 minutes'], [10, '10 minutes'], [20, '20 minutes'], [40, '40 minutes']]],
  nvauto: ['Night vision', [[false, 'When you press it'], [true, 'By itself after dark']]],
  inset: ['Close-up window', [[true, 'On'], [false, 'Off']]],
  units: ['Units', [['metric', 'km/h, metres'], ['imperial', 'mph, feet']]],
  volume: ['Sound', [[0, 'Off'], [0.35, 'Low'], [0.7, 'Normal'], [1, 'Loud']]],
  rumble: ['Vibration', [[true, 'On'], [false, 'Off']]],
};
const cfg = { plane: 0, task: 'free', start: 'field', foes: 3, level: 'rookie', assist: 'beginner', wind: 2, view: 'pilot', fview: 'chase', vehicle: 1, paint: 'orange', track: 'meadow', rmode: 'race', laps: 3, drivers: 6, rlevel: 'club', rivals: 'same', rassist: 'sport', rview: 'chase', profile: 'standard', throttle: 'hold', mode: 2, invert: false, expo: 35, deadzone: 6, tod: 'cycle', daylen: 10, nvauto: false, inset: true, units: 'metric', volume: 0.7, rumble: true };
let best = {};
try {
  const s = JSON.parse(localStorage.getItem('rcsim') || '{}'); custom = clean(s.profiles); const std = PRESETS[0], old = {};
  if (s.cfg && !s.profiles) { for (const k in FIELDS) if (FIELDS[k].includes(s.cfg[k]) && s.cfg[k] !== std[k]) old[k] = s.cfg[k]; if (Object.keys(old).length) { const p = Object.assign(copyOf(std, custom, 'My settings'), old); freeTrigger(p); custom.push(p); s.cfg.profile = p.id; } } // stick settings from before there were profiles
  for (const k in cfg) if (OPT[k][1].some(o => o[0] === s.cfg?.[k])) cfg[k] = s.cfg[k]; best = s.best || {};
} catch {}
const profile = () => custom.find(p => p.id === cfg.profile) || PRESETS.find(p => p.id === cfg.profile) || PRESETS[0];
const save = () => { try { localStorage.setItem('rcsim', JSON.stringify({ cfg, best, profiles: custom })); } catch {} };

// what is being played: 'free' (cfg.task says which activity), 'fight', 'mission' or 'race'
let mode = 'free', chosen = MISSIONS[0];
const racing = () => mode === 'race', fighting = () => mode === 'fight' || mode === 'mission', atSea = () => mode === 'mission' ? !!chosen.deck : mode === 'free' && cfg.task === 'free' && cfg.start === 'carrier', /* flying from the ship */ viewKey = () => racing() ? 'rview' : mode === 'free' ? 'view' : 'fview', viewNow = () => cfg[viewKey()];

// ---------------------------------------------------------------- renderer
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch (e) { $('boot').textContent = 'This browser has 3D graphics (WebGL) turned off. Turn on hardware acceleration in its settings and reload.'; throw e; }
const soft = /swiftshader|llvmpipe|software/i.test((() => { const g = renderer.getContext(), x = g.getExtension('WEBGL_debug_renderer_info'); return x ? g.getParameter(x.UNMASKED_RENDERER_WEBGL) : ''; })());
const hi = !soft && !matchMedia('(pointer:coarse)').matches;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap; renderer.autoClear = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, 0.12, 5200), zoomCam = new THREE.PerspectiveCamera(8, 1.5, 0.5, 5200);
let ratio = Math.min(devicePixelRatio || 1, hi ? 2 : 1), W = 1, Ht = 1;
function resize() { W = innerWidth; Ht = innerHeight; renderer.setPixelRatio(ratio); renderer.setSize(W, Ht, false); const w = Math.min(290, W * 0.4); Object.assign($('inset').style, { width: w + 'px', height: w / 1.5 + 'px' }); }
addEventListener('resize', resize);

const input = new Input(cfg), sound = new Sound(), glow = new Glow(scene), nv = new NightVision(renderer);
function useProfile() { const p = profile(); cfg.profile = p.id; for (const k in FIELDS) cfg[k] = p[k]; input.map = p.map; input.cut(); }
useProfile();
const padNow = () => !!(input.usedPad && input.pad), key = a => { if (padNow() && input.map[input.set][a] != null) return btnName(input.map[input.set][a]); return ACTIONS[input.set].find(q => q[0] === a)[3]; }, again_ = () => padNow() ? 'A' : 'R';
addEventListener('pointerdown', () => sound.start()); addEventListener('keydown', () => sound.start());

// ---------------------------------------------------------------- wind and thermals
const wind = (p, t, agl, out) => {
  const w = cfg.wind, sh = clamp(Math.pow(Math.max(agl, 0.3) / 12, 0.18), 0.45, 1.35), g = w * 0.06;
  const n = (a, b) => Math.sin(t * a + p.x * 0.031 + b) * Math.sin(t * a * 0.63 + p.z * 0.027 + b * 2.1);
  out.set(-w * sh * (1 + 0.32 * n(0.7, 1) + 0.12 * n(2.3, 4)), g * 1.6 * n(1.7, 2) * clamp(agl / 8, 0, 1), w * sh * (0.22 + 0.3 * n(0.5, 5)));
  if (w === 0) out.set(0, 0, 0);
  for (const [x, z] of THERMALS) { const d = Math.hypot(p.x - x, p.z - z); if (d < 70) out.y += (2.3 * Math.exp(-((d / 27) ** 2)) - 0.25) * clamp(agl / 25, 0, 1) * clamp((190 - agl) / 50, 0, 1); }
  return out;
};
const ship = new Carrier({ ground: height, emit: onShip }), env = { height: (x, z, y) => ship.height(x, z, y), surface: (x, z) => ship.height(x, z) > height(x, z) ? 0.03 : surface(x, z), wind, obstacle: (p, r) => ship.obstacle(p, r) || obstacle(p, r), why: (p, r) => ship.why(p, r) };

// ---------------------------------------------------------------- particles (smoke, dust)
const PN = 4000, part = { i: 0, pos: new Float32Array(PN * 3), vel: new Float32Array(PN * 3), a: new Float32Array(PN * 4), life: new Float32Array(PN), max: new Float32Array(PN), grow: new Float32Array(PN), size: new Float32Array(PN) };
const pg = new THREE.BufferGeometry(); pg.setAttribute('position', new THREE.BufferAttribute(part.pos, 3)); pg.setAttribute('a', new THREE.BufferAttribute(part.a, 4)); pg.setAttribute('size', new THREE.BufferAttribute(part.size, 1)); part.heat = new Float32Array(PN); part.h0 = new Float32Array(PN); pg.setAttribute('heat', new THREE.BufferAttribute(part.heat, 1)); // heat makes a puff shine in the dark until it cools
const pm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, premultipliedAlpha: true, uniforms: { k: { value: 500 }, amb: { value: new THREE.Color(1, 1, 1) }, night: { value: 0 }, hot: { value: 0 } }, vertexShader: 'attribute vec4 a; attribute float size,heat; uniform vec3 amb; uniform float k,night,hot; varying vec4 c; varying float add; void main(){ add=heat*night; c=vec4(a.rgb*mix(amb,vec3(1.+hot),add),a.a); vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=a.a<=0.?0.:clamp(size*k/-m.z,1.,300.); }', fragmentShader: 'varying vec4 c; varying float add; void main(){ vec2 p=gl_PointCoord-.5; float d=1.-smoothstep(.3,.5,length(p)); if(d*c.a<.004)discard; float a=c.a*d; gl_FragColor=vec4(c.rgb*(1.-.16*(p.y+.5))*a,a*(1.-.75*add)); }' });
const puffs = new THREE.Points(pg, pm); puffs.frustumCulled = false; scene.add(puffs);
function puff(p, v, size, grow, life, r, g, b, al, heat = 0) { const i = part.i = (part.i + 1) % PN; part.h0[i] = heat; p.toArray(part.pos, i * 3); part.vel.set([v.x, v.y, v.z], i * 3); part.size[i] = size; part.grow[i] = grow; part.life[i] = part.max[i] = life; part.a.set([r, g, b, al], i * 4); part.al ??= new Float32Array(PN); part.al[i] = al; }
const wv = V();
function particles(dt, t) {
  for (let i = 0; i < PN; i++) { if (part.life[i] <= 0) { part.a[i * 4 + 3] = 0; continue; } part.life[i] -= dt; const j = i * 3; wind(wv.fromArray(part.pos, j), t, 8, wv); for (let k = 0; k < 3; k++) { part.vel[j + k] += (wv.getComponent(k) - part.vel[j + k]) * Math.min(1, dt * 2); part.pos[j + k] += part.vel[j + k] * dt; } part.size[i] += part.grow[i] * dt; const q = Math.max(0, part.life[i] / part.max[i]); part.a[i * 4 + 3] = part.al[i] * q ** 1.3; part.heat[i] = part.h0[i] * q ** 5; }
  for (const k in pg.attributes) pg.attributes[k].needsUpdate = true;
}

// ---------------------------------------------------------------- aircraft
let world, sim, model, debris = null, spec; const models = {};
function mount(i = mode === 'mission' ? PLANES.findIndex(p => p.id === chosen.plane) : cfg.plane) {
  clearDebris(); if (model) scene.remove(model.root); if (racing()) return mountRace(); leaveRace(); spec = PLANES[i];
  if (!models[i]) { models[i] = buildPlane(spec); models[i].root.traverse(o => { if (o.material?.isMeshBasicMaterial && o.material.map) world.unlit(o.material); }); } // the propeller blur darkens with the day
  model = models[i]; scene.add(model.root); sim = new Sim(spec, env); sim.onEvent = onEvent; place();
}
function berth() { if (!moor(mode === 'mission' && chosen.deck || BAY)) return; shipView.moor(); sea.moor(); glow.set('ship', shipView.lights()); } // the ship lies further out for some missions
let traps = 0, flapStep = 0, smokeOn = false, smokeLast = V(), airStart = false;
const again = () => { if (racing()) { setupRace(); race.start(); } else place(fighting(), fighting()); }; // a dogfight always starts in the air
function place(air = false, battle = false) {
  clearDebris(); flapStep = 0; input.cut(); sim.cmd.trimP = sim.cmd.trimR = 0; airStart = air; ship.clear(); traps = 0; berth();
  if (atSea() && (!air || battle)) ship.toCat(sim); else if (atSea()) { ship.toFinal(sim, 400); if (input.armed) input.thr = sim.cruiseRpm; }
  else if (air) { battle ? sim.reset(...(mode === 'mission' ? chosen.start : [-200, -60, -Math.PI / 2, 70])) : sim.reset(-70, -32, -Math.PI / 2, 28); if (input.armed) input.thr = sim.cruiseRpm; }
  else if (spec.handLaunch) sim.reset(1.2, 10.5, -Math.PI / 2); else { sim.reset(mode === 'free' && cfg.task === 'spot' ? -45 : -14, 0, -Math.PI / 2); Object.assign(sim.cmd, { thr: 0, roll: 0, pitch: 0, yaw: 0, brake: 1, panic: false }); for (let k = 0; k < 500; k++) sim.step(1 / 480); sim.vel.set(0, 0, 0); sim.w.set(0, 0, 0); }
  resetTask(battle); flyby.on = false; chase.init = false; sync(0);
}
const attract = new Attract(), calm = matchMedia('(prefers-reduced-motion:reduce)');
const sync = dt => { if (racing()) return; if (attract.on) { model.root.position.copy(attract.pos); model.root.quaternion.copy(attract.q); model.update(attract, dt); return; } model.root.position.copy(sim.pos); model.root.quaternion.copy(sim.q); model.update(sim, dt); model.root.updateMatrixWorld(); };
function clearDebris() { if (!debris) return; for (const d of debris) { model.root.add(d.o); d.o.position.set(0, 0, 0); d.o.quaternion.identity(); d.o.scale.set(1, 1, 1); } debris = null; }
function breakUp() {
  const v = sim.vel, out = V(); debris = Object.entries(model.parts).map(([k, o]) => {
    out.set(k === 'wingL' ? -1 : k === 'wingR' ? 1 : 0, 0.4, k === 'tail' || k === 'fin' ? 1 : 0).applyQuaternion(sim.q);
    const c = V(k === 'wingL' ? -spec.wing.span / 4 : k === 'wingR' ? spec.wing.span / 4 : 0, spec.wing.y, k === 'tail' || k === 'fin' ? 0.7 : 0); // spin about the part's own middle
    const piv = c.clone().applyMatrix4(model.root.matrixWorld); scene.attach(o);
    return { o, c, piv, q: o.quaternion.clone(), v: V(v.x * (0.25 + Math.random() * 0.4), Math.abs(v.y) * 0.3 + 1.5 + Math.random() * 2.2, v.z * (0.25 + Math.random() * 0.4)).addScaledVector(out, 1.8), ax: V(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).normalize(), s: 4 + Math.random() * 11 };
  });
  for (let i = 0; i < 46; i++) { const d = i % 3 === 0; puff(sim.pos, V((Math.random() - 0.5) * 7 + v.x * 0.2, Math.random() * 4.5, (Math.random() - 0.5) * 7 + v.z * 0.2), 0.2 + Math.random() * 0.4, 0.9, 1 + Math.random() * 1.5, ...(d ? [0.32, 0.27, 0.18, 0.5] : [0.72, 0.7, 0.62, 0.35])); }
}
const dq = new THREE.Quaternion(), dv = V();
function moveDebris(dt) { for (const d of debris || []) { d.v.y -= 9.8 * dt; d.piv.addScaledVector(d.v, dt); const g = env.height(d.piv.x, d.piv.z, d.piv.y + 0.3) + 0.07; if (d.piv.y < g) { d.piv.y = g; d.v.set(d.v.x * 0.55, Math.abs(d.v.y) * 0.25, d.v.z * 0.55); d.s *= 0.5; } d.q.premultiply(dq.setFromAxisAngle(d.ax, d.s * dt)); d.o.quaternion.copy(d.q); d.o.position.copy(d.piv).sub(dv.copy(d.c).applyQuaternion(d.q)); } }

// ---------------------------------------------------------------- activities
const RING = 6.5, ringPts = [[45, 9, -4], [112, 17, -34], [128, 27, -88], [70, 32, -126], [0, 22, -112], [-72, 30, -128], [-128, 24, -86], [-108, 13, -34], [-42, 8, -4]].map(p => V(...p));
const rings = ringPts.map((p, i) => { const g = new THREE.Mesh(facet(new THREE.TorusGeometry(RING, 0.32, 6, 28)), toon({ color: PAL.cream })), a = ringPts[Math.max(0, i - 1)], b = ringPts[Math.min(ringPts.length - 1, i + 1)]; g.position.copy(p); g.n = i === 0 || i === ringPts.length - 1 ? V(1, 0, 0) : b.clone().sub(a).normalize(); g.lookAt(p.clone().add(g.n)); g.visible = false; scene.add(g); return g; });
const balloons = Array.from({ length: 12 }, (_, i) => { const g = new THREE.Group(), m = new THREE.Mesh(facet(new THREE.IcosahedronGeometry(0.95, 2)).scale(1, 1.18, 1), toon({ color: [PAL.orange, PAL.mustard, PAL.blue, PAL.cream][i % 4] })), s = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 3), new THREE.MeshBasicMaterial({ color: 0xffffff })); s.position.y = -2.6; g.add(m, s); g.visible = false; scene.add(g); return g; });
const spotAt = V(25, 0.02, 0), spot = new THREE.Mesh(new THREE.CircleGeometry(5, 48).rotateX(-Math.PI / 2), (() => { const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d'); [[PAL.orange, 127], [PAL.cream, 96], [PAL.orange, 64], [PAL.cream, 32]].forEach(([k, r]) => { g.fillStyle = k; g.beginPath(); g.arc(128, 128, r, 0, 7); g.fill(); }); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return toon({ map: t, transparent: true, polygonOffset: true, polygonOffsetFactor: -8, polygonOffsetUnits: -8 }); })()); spot.position.copy(spotAt); spot.receiveShadow = true; scene.add(spot);
const T = { n: 0, t: 0, on: false, done: false, touch: null };
function resetTask(battle = false) {
  battle ? startFight() : endFight();
  Object.assign(T, { n: 0, t: 0, on: false, done: false, touch: null }); rings.forEach(r => { r.visible = mode === 'free' && cfg.task === 'rings'; }); paintRings(); spot.visible = mode === 'free' && cfg.task === 'spot';
  balloons.forEach((b, i) => { b.visible = mode === 'free' && cfg.task === 'balloons'; const a = i * 2.4; b.home = V(Math.cos(a) * (30 + i * 5.5), 9 + (i * 7.3) % 24, -62 + Math.sin(a) * (18 + i * 2.6)); b.position.copy(b.home); });
}
// dogfight: the rules live in combat.js, the drawing in dogfight.js
const view = new FightView(scene, puff, glow), fight = new Dogfight({ height, emit: onFight }), mission = new Mission({ height }), ground = new MissionView(scene, puff), sea = new SeaView(scene), shipView = new CarrierView(scene, ship, puff), trig = { fire: false, press: false }; let beep = 0;
function startFight() {
  sim.measure(); if (mode === 'mission') { ground.clear(); fight.start(sim, [], cfg.level, cfg.assist, chosen.loadout); mission.begin(chosen, fight, sim, cfg.level); glow.set('base', chosen.deck && baseLights(fight.ground)); view.setup(fight, model); trig.fire = trig.press = false; return; }
  const jets = PLANES.filter(p => p.sound.type === 'jet').sort(() => Math.random() - 0.5), picks = Array.from({ length: cfg.foes }, (_, i) => jets[i % jets.length]);
  sim.measure(); fight.start(sim, picks, cfg.level, cfg.assist); view.setup(fight, model); trig.fire = trig.press = false;
}
function endFight() { if (fight.player) { fight.clear(); view.clear(); ground.clear(); mission.clear(); glow.set('base'); } }
const missionKey = m => `mission-${m.id}-r${m.rev}-${cfg.level}`; // times from before a rules change are not comparable
const fightKey = () => mode === 'mission' ? missionKey(chosen) : `fight-${cfg.foes}-${cfg.level}`;
function onFight(e, x) {
  view.event(e, x); ground.event(e, x); const me = x.craft === fight.player, mine = x.by && !x.by.foe, near = x.by ? clamp(1 - x.by.pos.distanceTo(sim.pos) / 160, 0, 1) : 1;
  if (e === 'shot') { if (mine) { sound.hit('shot'); input.rumble(0.12, 0.3, 40); } else if (near > 0.3) sound.hit('shot'); }
  else if (e === 'hit') { if (me || x.by === fight.player || x.craft.pos.distanceTo(sim.pos) < 60) sound.hit('splat'); if (me) input.rumble(x.how === 'missile' ? 1 : 0.4, 0.6, x.how === 'missile' ? 400 : 90); }
  else if (e === 'launch') { if (me || x.by === fight.player) sim.bay = 1.1; if (mine || near > 0.2) sound.hit('launch'); if (mine) input.rumble(0.5, 0.2, 160); }
  else if (e === 'flare') { if (mine || near > 0.2) sound.hit('flare'); if (mine) { if (x.fooled) say('', x.fooled > 1 ? 'Missiles fooled' : 'Missile fooled', 1.4); else if (x.broke) say('', 'Lock broken', 1.4); } else if (x.broke && x.by === fight.target) say('', 'They dropped flares: lock lost', 1.6); }
  else if (e === 'burst') sound.hit('pop');
  else if (e === 'nolock') { sound.hit('tick'); say('', fight.target?.jam ? 'Flares are blocking the lock' : 'No lock yet: keep the target inside the circle', 1.6); }
  else if (e === 'drop') { sound.hit('launch'); input.rumble(0.4, 0.2, 120); }
  else if (e === 'blast') { sound.hit('crash'); input.rumble(0.3, 0.2, 150); }
  else if (e === 'nobomb') { sound.hit('tick'); say('', 'No bombs left. Another loads shortly', 1.6); }
  else if (e === 'wave') { sound.hit('ding'); say(`Wave ${x.n} of ${x.of}`, `${x.tanks} tanks ${x.from}`, 4); }
  else if (e === 'order') { sound.hit('ding'); say(x.title, x.text, 6); }
  else if (e === 'alert') { sound.alarm(); input.rumble(0.7, 0.7, 700); say(x.title, `${x.n > 1 ? `${x.n} jets` : 'One jet'} from the ${x.from}, ${far(x.dist, cfg.units)} away`, 6); $('toast').classList.add('alert'); }
  else if (e === 'nomissile') { sound.hit('tick'); say('', 'No missiles left. Another loads shortly', 1.6); }
  else if (e === 'noflare') { sound.hit('tick'); say('', 'No flares left. Another loads shortly', 1.6); }
  else if (e === 'dry') say('', 'Hopper empty, refilling', 1.4);
  else if (e === 'out' && x.craft.ground) { if (x.craft.foe) { sound.hit('ding'); const n = fight.ground.filter(g => !g.out).length; if (mission.def?.deck && n) say(`${x.craft.spec.name} painted out`, `${n} to go`, 2); } else { sound.hit('pop'); if (!fight.over) say('Truck painted out', `${fight.friends.filter(q => !q.out).length} left`, 2.5); } }
  else if (e === 'out' && x.craft.foe) { sound.hit('ding'); const n = fight.living.length; if (x.how !== 'ram' && (n || mission.def)) say(`${x.craft.spec.name} painted out`, mission.def ? n ? `${n} enemy jet${n > 1 ? 's' : ''} left` : 'That was the last enemy jet' : `${n} to go`, mission.def ? 3 : 2); }
  else if (e === 'ram') { if (!sim.crashed) sim.crash('Mid-air collision', sim.vel.length()); }
  else if (e === 'won') { T.done = true; const nb = !mission.part && record(fightKey(), T.t, true); sound.hit('win'); say(mode === 'mission' ? 'Mission complete' : `All painted out in ${clock(T.t)}`, `${mode === 'mission' ? `${mission.why} in ${clock(T.t)}. ` : ''}${mission.part ? 'Land on the carrier to set a best time' : nb ? 'New best time' : 'Best ' + clock(bestOf(fightKey()))}. Press ${again_()} to go again`, 99); }
  else if (e === 'lost') { T.done = true; if (mode === 'mission' && mission.why) { sound.hit('crash'); say('Mission failed', `${mission.why}. Press ${again_()} to try again`, 99); } else if (!sim.crashed && fight.player.hp <= 0) { sound.hit('crash'); say('Painted out', `${mode === 'mission' ? 'The mission is over' : `You got ${fight.foes.filter(f => f.out).length} of ${fight.foes.length}`}. Press ${again_()} to go again`, 99); } }
}
function runFight(dt) {
  if (!fight.over && ship.mode !== 'hold') T.t += dt; fight.step(dt, trig); mission.step(dt); trig.press = false; if ((beep -= dt) > 0 || fight.over) return;
  const inc = fight.incoming, l = fight.player.lock; // warnings first, then your own lock tone
  if (inc.length) { const d = Math.min(...inc.map(m => m.pos.distanceTo(sim.pos))); sound.tone(1250, 0.07, 0.2, 900); input.rumble(0, 0.5, 60); beep = clamp(d / 350, 0.1, 0.35); }
  else if (fight.lockedBy > 0.15) { sound.tone(620, 0.08, 0.12); beep = 0.6 - fight.lockedBy * 0.3; }
  else if (l.done) { sound.tone(1000, 0.12, 0.07); beep = 0.13; } else if (l.t > 0) { sound.tone(760, 0.05, 0.07); beep = 0.4 - l.t * 0.2; }
}
const paintRings = () => rings.forEach((r, i) => { r.material.color.set(i === T.n ? '#e0562a' : PAL.cream); r.material.emissive.set(i === T.n ? '#5a1c08' : '#000'); if (i < T.n) r.visible = false; });
const clock = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const bestOf = k => best[k + ':' + spec.id];
function record(k, v, lower) { const o = bestOf(k); if (o == null || (lower ? v < o : v > o)) { best[k + ':' + spec.id] = v; save(); return true; } return false; }
const prev = V(), tmp = V(), tmp2 = V();
function runTask(dt) {
  if (sim.crashed || T.done) return;
  if (cfg.task === 'rings') {
    if (T.on) T.t += dt; const r = rings[T.n], a = tmp.copy(prev).sub(r.position).dot(r.n), b = tmp2.copy(sim.pos).sub(r.position).dot(r.n);
    if (a * b <= 0 && a !== b) { const p = tmp.copy(prev).lerp(sim.pos, a / (a - b)); if (p.distanceTo(r.position) < RING) { T.on = true; T.n++; sound.hit('ding'); input.rumble(0.1, 0.5, 90); if (T.n === rings.length) { T.done = true; r.visible = false; const nb = record('rings', T.t, true); sound.hit('win'); say(clock(T.t), `${nb ? 'New best time' : `Best ${clock(bestOf('rings'))}`}. Press ${again_()} to race again`, 9); } else paintRings(); } }
  } else if (cfg.task === 'balloons') {
    if (sim.airTime > 0.6) T.on = true; if (T.on) T.t += dt;
    balloons.forEach((b, i) => { if (!b.visible) return; b.position.set(b.home.x + Math.sin(clockT * 0.3 + i) * 1.5, b.home.y + Math.sin(clockT * 0.5 + i * 2) * 1.2, b.home.z); if (b.position.distanceTo(sim.pos) < 1.05 + spec.wing.span * 0.42) { b.visible = false; T.n++; sound.hit('pop'); input.rumble(0.2, 0.8, 90); for (let k = 0; k < 14; k++) puff(b.position, V((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8), 0.25, 0.4, 0.6, ...b.children[0].material.color.toArray(), 0.9); if (T.n === 12) finish(); } });
    const finish = () => { T.done = true; const nb = record('balloons', T.t, true); sound.hit('win'); say(`All 12 in ${clock(T.t)}`, `${nb ? 'New best time' : `Best ${clock(bestOf('balloons'))}`}. Press ${again_()} to go again`, 9); };
  } else if (cfg.task === 'spot' && T.touch && sim.vel.length() < 0.6) {
    T.done = true; const d = T.touch.dist, sc = Math.round(clamp(100 - Math.max(0, d - 0.5) * 4 - Math.max(0, T.touch.sink - 0.7) * 18, 0, 100)), nb = record('spot', sc); sound.hit('win'); say(`${sc} points`, `Touched down ${len(d)} from the centre at ${T.touch.sink.toFixed(1)} m/s. ${nb ? 'New best' : 'Best ' + bestOf('spot')}. Press ${again_()} to try again`, 10);
  }
}
const len = m => cfg.units === 'metric' ? `${m.toFixed(1)} m` : `${(m * 3.281).toFixed(0)} ft`;
const ax = $('aim').getContext('2d');
function fightHud() {
  const on = !!fight.player, p = fight.player; $('hud').classList.toggle('war', on); for (const [id, off] of [['arms', !on], ['tx', on]]) if ($(id).hidden !== off) $(id).hidden = off;
  const cv = $('aim'), r = Math.min(devicePixelRatio || 1, 2), w = Math.round(W * r), h = Math.round(Ht * r); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } ax.setTransform(r, 0, 0, r, 0, 0);
  view.hud(ax, fight, cam, W, Ht, { units: cfg.units, radar: W > 860, sim, blast: BLAST, lens: viewNow() === 'chase' || viewNow() === 'board', aiming: !sim.crashed && (viewNow() === 'chase' || viewNow() === 'board') }); if (!on) return banner(deckTip());
  put('nGun', p.dry ? 'Refilling' : Math.floor(p.ammo) + ''); const three = fight.loadout.length > 2, bomb = fight.loadout.includes('bomb') && !three; put('nBom', p.bombs + ''); $('aBom').hidden = !three; put('tMis', bomb ? 'Paint bombs' : 'Paint missiles'); put('nMis', (bomb ? p.bombs : p.missiles) + ''); put('nFla', p.flares + ''); put('nHp', Math.ceil(p.hp) + '%'); $('bHp').style.width = p.hp + '%'; const g = fight.weapon === 'gun'; $('aGun').className = (g ? 'on' : '') + (p.dry ? ' low' : ''); $('aBom').className = (fight.weapon === 'bomb' ? 'on' : '') + (p.bombs ? '' : ' low'); $('aMis').className = (g || (three && fight.weapon === 'bomb') ? '' : 'on') + ((bomb ? p.bombs : p.missiles) ? '' : ' low'); $('aFla').hidden = bomb; $('aFla').className = p.flares ? '' : 'low'; $('arms').classList.toggle('up', !$('inset').hidden);
  const n = fight.over ? 0 : fight.incoming.length, lk = fight.over ? 0 : fight.lockedBy, t = n ? `${n > 1 ? n + ' missiles' : 'Missile'} incoming: flares, ${key('flare')}` : p.jam > 0 && !fight.over ? 'Flares out: they cannot lock on' : lk > 0.15 ? 'Someone is locking on to you' : mission.def ? deckTip() || mission.warn : ''; banner(t, n);
}
function banner(t, hot) { if ($('warn').hidden === !!t) $('warn').hidden = !t; const b = $('warn').firstChild; if (b._v !== t) { b._v = t; b.textContent = t; b.className = hot ? 'hot' : ''; } }
// what to do next on the ship
function deckTip() { if (sim.crashed || T.done) return ''; if (ship.mode === 'hold') return ship.want ? 'Engine running up' : sim.cmd.thr < 0.9 ? padNow() ? 'Push the throttle to full' : 'Hold W for full throttle' : `Press ${again_()} to launch`; return ship.aboard(sim) ? `Press ${again_()} for the catapult` : ''; }
function toCat() { flapStep = 0; ship.toCat(sim); input.cut(); chase.init = false; flyby.on = false; say('', spec.handLaunch ? 'Back at the bow' : 'Back on the catapult', 1.6); }
function onShip(e, x) {
  if (e === 'shot') { sound.hit('launch'); input.rumble(1, 0.6, 700); }
  else if (e === 'wire') { sound.hit('launch'); sound.bang(0.7); input.rumble(1, 0.8, 500); }
  else if (e === 'bolter') { sound.tone(700, 0.2, 0.15, 500); say('Missed the wires', 'Full throttle and go round again', 3); }
  else if (e === 'trap') {
    traps++; const more = mission.landed(x); if (fight.over) return; const nb = mode === 'free' && record('deck', x.score); sound.hit(x.score >= 75 ? 'win' : 'ding');
    say(more ? x.word : `${x.word}, ${x.score} points`, more || `${x.wire ? `Wire ${x.wire}` : 'No wire, but you stopped'}, ${x.sink.toFixed(1)} m/s down, ${len(Math.abs(x.side))} from the middle.${mode === 'free' ? nb ? ' New best' : ` Best ${bestOf('deck')}` : ''}`, 6);
  }
}
function onEvent(e, d) {
  if (e === 'crash') { if (state !== 'fly') return; breakUp(); sound.hit('crash'); input.rumble(1, 1, 480); say(d.reason, `Press ${again_()} for a fresh aircraft`, 99); }
  else if (e === 'touch' && state === 'fly') { const s = d.sink; sound.hit('touch'); input.rumble(clamp(s / 4, 0.15, 1), 0.3, 120); if (!ship.over(sim.pos) && d.airTime > 3 && d.maxAgl > 2.5) { if (mode === 'free' && cfg.task === 'spot') { if (!T.touch) T.touch = { dist: Math.hypot(sim.pos.x - spotAt.x, sim.pos.z - spotAt.z), sink: s }; } else say(s < 0.6 ? 'Greaser!' : s < 1.4 ? 'Good landing' : s < 2.6 ? 'Firm landing' : 'That was a hard one', `Touched down at ${s.toFixed(1)} m/s`, 3); } }
}

// ---------------------------------------------------------------- racing: rules in race.js, the track in trackview.js, cars and cameras in raceview.js, the overlay in racehud.js
const race = new Race({ emit: onRace }), tracks = new Map(), trackView = new TrackView(scene), raceView = new RaceView(scene, puff, glow), raceHud = new RaceHud(), trackOf = id => { let t = tracks.get(id); if (!t) tracks.set(id, t = new Track(TRACKS.find(d => d.id === id), height)); return t; };
let laps = {}, homeIn = 0, green = 0, shownAt = 0; try { laps = JSON.parse(localStorage.getItem('rcsim-laps') || '{}') || {}; } catch {} // your best lap on each track with each car: { lap, marks, tape }
const lapKey = () => `${cfg.track}:${CARS[cfg.vehicle].id}`, myLap = () => { const l = laps[lapKey()], n = trackOf(cfg.track).marks; return l && Number.isFinite(l.lap) && Array.isArray(l.marks) && l.marks.length === n ? l : null; }, driftKey = () => `drift-${cfg.track}-${cfg.laps}`, goalsNow = () => DRIFT_GOALS.map(([n, p]) => [n, p * cfg.laps]);
function mountRace() { model = null; const t = trackOf(cfg.track); resetTask(); if (trackView.now?.track !== t) { trackView.show(t).track = t; glow.set('track', trackView.now.flood); world.mow((x, z) => t.relief(x, z) > 0.03 || (t.def.theme !== 'speedway' && z < -9) || Math.abs(t.project(x, z).lat) < t.hw + 3); world.shadow(16); } setupRace(); }
function setupRace() { const l = myLap(); homeIn = green = 0; race.setup({ track: trackOf(cfg.track), kind: cfg.rmode, laps: cfg.laps, drivers: cfg.drivers, car: CARS[cfg.vehicle], level: cfg.rlevel, assist: cfg.rassist, rivals: cfg.rivals, best: l && { lap: l.lap, marks: l.marks } }); sim = race.player; spec = sim.spec; raceView.setup(race, cfg.paint, l?.tape); trackView.lights(0); raceHud.flash = ''; raceHud.brief = race.kind === 'trial' ? 'The clock starts at the line' : race.kind === 'drift' ? `Tap ${key('hand')} to start a slide` : race.kind === 'knockout' ? 'Do not be last across the line' : `${race.laps} lap${race.laps > 1 ? 's' : ''}, ${race.cars.length} drivers`; }
function leaveRace() { if (race.phase === 'off') return; race.phase = 'off'; race.cars = []; raceView.clear(); trackView.hide(); glow.set('track'); world.mow(); world.shadow(10); sound.race(null); $('hud').classList.remove('race'); }
function onRace(e, x) {
  const me = x?.car?.me, near = x?.car ? clamp(1 - x.car.pos.distanceTo(cam.position) / 40, 0, 1) : 1;
  if (e === 'light') { sound.tone(440, 0.16, 0.22); trackView.lights(x.n); } else if (e === 'go') { sound.tone(880, 0.45, 0.22); trackView.lights(3, true); green = 2.5; input.rumble(0.3, 0.6, 200); }
  else if (e === 'hit') { raceView.hit(x); if (near > 0) sound.bang(x.power * near, x.what === 'bale' || x.what === 'tyres'); if (me) input.rumble(clamp(x.power / 9, 0.1, 1), 0.4, 120); }
  else if (e === 'lap' && me) {
    const tape = raceView.lap(x.rec); if (x.rec) { record('lap-' + cfg.track, x.time, true); laps[lapKey()] = { lap: x.time, marks: race.best.marks.map(v => Math.round(v * 1000) / 1000), tape: tape || [] }; try { localStorage.setItem('rcsim-laps', JSON.stringify(laps)); } catch {} if (race.kind === 'trial' && !raceView.ghost) { raceView.setGhost(); } }
    if (race.kind !== 'drift') { sound.hit(x.rec ? 'win' : 'ding'); const left = race.laps - x.n, last = race.kind === 'race' && left === 1 ? 'Final lap. ' : ''; if (race.kind === 'trial' || left > 0) say(lapTime(x.time), last + (x.rec ? 'Your best lap here' : `${(x.time - race.best.lap).toFixed(2)} s off your best`), 2.6); }
  }
  else if (e === 'out' && !me) { sound.hit('pop'); if (!race.player.out) say(`${x.car.name} is out`, x.left > 1 ? `${x.left} still running` : '', 2.4); }
  else if (e === 'place') { if (x.to < x.from) sound.hit('tick'); }
  else if (e === 'rescue') say('', x.why === 'over' ? 'Back on your wheels' : 'Back on the track', 1.6);
  else if (e === 'bank') { sound.hit('ding'); say(`+${x.points.toLocaleString('en')}`, x.mult > 1 ? `Slides linked, ×${x.mult}` : '', 1.4); }
  else if (e === 'drop') { sound.hit('pop'); say('Slide lost', `${x.points.toLocaleString('en')} points gone`, 1.6); }
  else if (e === 'done') {
    race.bank?.(); const S = race.score, n = race.cars.length, won = x.place === 1; if (race.kind === 'drift') { S.fresh = record(driftKey(), S.total, false); }
    sound.hit(race.kind === 'drift' || x.place <= Math.max(1, n / 2) ? 'win' : 'ding'); homeIn = race.kind === 'drift' ? 1.6 : 2.8; say(race.kind === 'drift' ? `${S.total.toLocaleString('en')} points` : x.car.out ? 'Knocked out' : won ? 'You win' : `Finished ${nth(x.place)}`, '', 3);
  }
}
const nth = n => `${n}${n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'}`;
function raceInput(dt) {
  if (input.hit('nv')) toggleNv();
  const down = input.held('restart'); if (settle) settle = down || !!input.raw.b[0]; else if (down && !race.over) { hold += dt; if (hold > 0.7) { again(); say('Restart', '', 1); settle = true; hold = 0; } } else hold = 0;
  if (input.hit('view')) { const o = OPT.rview[1].map(v => v[0]); setView(o[(o.indexOf(cfg.rview) + 1) % o.length]); } if (input.hit('reset') && race.phase === 'run' && !race.over) race.rescue(race.player); if (input.hit('horn')) { sound.tone(392, 0.28, 0.16); sound.tone(494, 0.28, 0.12); }
  if (input.btn('MENU', 'Escape') || input.pressed.has('KeyP')) pause();
}
function advanceRace(dt) {
  const w = input.drive(dt, sim.speed), c = { steer: w.steer, thr: w.thr, brake: w.brake, hand: settle ? 0 : w.hand }; if (cfg.rassist === 'beginner' && race.phase === 'run' && !race.over) race.coach(c); race.step(dt, c); if ((buzz -= dt) < 0) { buzz = 0.1; const p = race.player; if (!race.over && (p.skid > 0.3 || p.scrape)) input.rumble(p.scrape ? 0.3 : 0, clamp(p.skid * 0.4, 0, 0.4), 120); }
  if (green > 0 && (green -= dt) <= 0) trackView.lights(0); if (homeIn > 0 && (homeIn -= dt) <= 0) showResults();
}
function raceSound(live) { const p = race.player; if (!live || !p) return sound.race(null); let rival = null, bd = 30; for (const c of race.cars) if (!c.me && !c.gone) { const d = c.pos.distanceTo(cam.position); if (d < bd) { bd = d; rival = c; } } const loose = p.wheels.some(h => h.on && h.surf !== 'tarmac' && h.surf !== 'concrete'); sound.race({ skid: p.skid || 0, loose: loose ? 0.05 + clamp(p.vel.length() / 70 + p.skid * 0.25, 0, 0.45) : 0, rival: rival && { rpm: rival.rpm, dist: bd, spec: rival.spec } }); }
function overlay() {
  $('hud').classList.add('race'); $('hud').classList.remove('war'); const cv = $('aim'), k = Math.min(devicePixelRatio || 1, 2), w = Math.round(W * k), h = Math.round(Ht * k); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } ax.setTransform(k, 0, 0, k, 0, 0);
  raceHud.draw(ax, race, cam, W, Ht, { units: cfg.units, top: DESKTOP ? 44 : 16, best: bestOf(driftKey()), goals: goalsNow() }); const p = race.player, t = p.wrong > 0.8 ? 'Wrong way' : race.over ? '' : raceHud.flash || (p.off > 1.2 && p.lost > 0.3 ? 'Too far off the track' : p.stuck > 1 ? `Stuck? Press ${key('reset')}` : ''); $('warn').hidden = !t; const b = $('warn').firstChild; if (b._v !== t) { b._v = t; b.textContent = t; b.className = t === 'Wrong way' ? 'hot' : ''; }
}
// the finishing order. It keeps filling in while the others come home
function showResults() { state = 'menu'; page = 'results'; shownAt = clockT; trail = []; sel = 0; note = ''; $('hud').hidden = true; raceView.cam.init = false; drawMenu(); }
function resultsHtml() {
  const p = race.player, S = race.score, head = (a, b) => `<p class="lead"><b>${a}</b>${b}</p>`, where = `${race.track.name}, ${spec.name}`; if (race.kind === 'drift') { const g = goalsNow().filter(q => S.total >= q[1]).at(-1); return head(`${S.total.toLocaleString('en')} points`, `${g ? g[0] + ' reached. ' : ''}${S.fresh ? 'Your best here.' : `Your best is ${bestOf(driftKey()).toLocaleString('en')}.`} ${where}.`) + `<table class="table"><thead><tr><th>Lap</th><th></th><th>Time</th><th>Points</th></tr></thead><tbody>${p.laps.map((t, i) => `<tr><td>${i + 1}</td><td></td><td>${lapTime(t)}</td><td>${(S.laps[i] || 0).toLocaleString('en')}</td></tr>`).join('')}</tbody></table>`; }
  const lead = race.order[0], quick = Math.min(...race.cars.map(c => c.best ?? Infinity)); return head(p.out ? `Knocked out, ${nth(p.place)}` : p.place === 1 ? 'You won' : `${nth(p.place)} of ${race.cars.length}`, `${where}.${p.best == null ? '' : ` Best lap ${lapTime(p.best)}.`}`) + `<table class="table"><thead><tr><th></th><th>Driver</th><th>${race.kind === 'knockout' ? 'Laps' : 'Gap'}</th><th>Best lap</th></tr></thead><tbody>${race.order.map(c => `<tr class="${c.me ? 'me' : ''}"><td>${c.place}</td><td><i style="background:${c.color}"></i>${c.name}</td><td>${race.kind === 'knockout' ? c.laps.length : !c.done ? 'Racing' : c === lead ? lapTime(c.time) : gapText(race.gap(lead, c))}</td><td>${lapTime(c.best)}${c.best === quick ? ' ★' : ''}</td></tr>`).join('')}</tbody></table>`;
}

// ---------------------------------------------------------------- cameras
const chase = { p: V(), init: false }, flyby = { p: V(), on: false }, look = V(), aim = V(), upv = V(0, 1, 0);
function cameras(dt) {
  if (racing()) return raceCamera(dt); const p = sim.pos, post = atSea() ? shipView.stand : PILOT, d = post.distanceTo(p); cam.up.set(0, 1, 0); cam.near = 0.12; let fov = 45;
  if (state === 'menu' && attract.on) { attract.camera(cam, height); fov = 42; } else if (state === 'menu') {
    const a = clockT * 0.13 + 2.5, r = Math.max(spec.wing.span, 1.5) * 1.25 + 1.8; cam.position.set(p.x + Math.sin(a) * r, Math.max(height(p.x, p.z) + 0.35, p.y + 0.55 + Math.sin(a * 0.7) * 0.18), p.z + Math.cos(a) * r); cam.lookAt(p.x, p.y + 0.02, p.z); fov = 38;
  }
  if (state === 'menu') { // keep the aircraft in the part of the window the menu leaves free
    const side = page === 'home' || page === 'missions'; if (W > 900) cam.setViewOffset(W, Ht, side ? -Math.min(210, W * 0.16) : 0, 0, W, Ht); else cam.setViewOffset(W, Ht, 0, side ? 0 : Ht * 0.28, W, Ht);
  } else {
    cam.clearViewOffset(); const v = viewNow();
    if (v === 'board') { cam.near = 0.03; cam.position.fromArray(spec.cam).applyQuaternion(sim.q).add(p); cam.quaternion.copy(sim.q); fov = 78; if (sim.crashed && debris) { cam.position.y = Math.max(cam.position.y, height(p.x, p.z) + 0.6); } }
    else if (v === 'chase') {
      const f = tmp.set(0, 0, -1).applyQuaternion(sim.q), s = sim.vel.length(); f.lerp(tmp2.copy(sim.vel).normalize(), clamp((s - 4) / 8, 0, 0.6)); f.y *= 0.55; if (f.lengthSq() < 0.02) f.copy(look).sub(chase.p); f.normalize();
      const L = spec.wing.span * 0.9 + 1.5; tmp2.copy(p).addScaledVector(f, -L); tmp2.y += 0.55 + L * 0.1; tmp2.y = Math.max(tmp2.y, height(tmp2.x, tmp2.z) + 0.35);
      if (!chase.init) { chase.p.copy(tmp2); chase.init = true; } chase.p.addScaledVector(sim.vel, sim.crashed ? 0 : dt); chase.p.lerp(tmp2, 1 - Math.exp(-dt * 5)); chase.p.y = Math.max(chase.p.y, height(chase.p.x, chase.p.z) + 0.3);
      cam.position.copy(chase.p); look.copy(p).addScaledVector(f, 1.2); cam.lookAt(look); fov = 60 + clamp(s * 0.25, 0, 12);
    } else if (v === 'flyby') {
      if (!flyby.on || flyby.p.distanceTo(p) > 60) { const s = sim.vel.length(); flyby.p.copy(p).addScaledVector(sim.vel, s > 3 ? 32 / s : 0); flyby.p.x += (Math.random() - 0.5) * 6; flyby.p.z += s > 3 ? 7 : 5; flyby.p.y = Math.max(env.height(flyby.p.x, flyby.p.z, p.y) + 1.5, p.y - 2.5); flyby.on = true; }
      cam.position.copy(flyby.p); cam.lookAt(p); fov = clamp(2 * Math.atan(3.4 / flyby.p.distanceTo(p)) * 57.3, 9, 60);
    } else {
      cam.position.copy(post); if (!aim.lengthSq()) aim.copy(p); aim.lerp(p, 1 - Math.exp(-dt * 14)); if (aim.distanceTo(p) > 25) aim.copy(p); cam.lookAt(aim.x, aim.y - d * 0.03, aim.z); fov = clamp(2 * Math.atan(spec.wing.span * 7.5 / d) * 57.3, 20, 54);
    }
  }
  cam.aspect = W / Ht; const portrait = cam.aspect < 1 ? 1.25 : 1; const want = Math.min(95, fov * portrait); cam.fov += (want - cam.fov) * (state === 'fly' && viewNow() === 'pilot' ? 1 - Math.exp(-dt * 4) : 1); cam.updateProjectionMatrix();
}
function raceCamera(dt) {
  const over = page === 'results', menu = state === 'menu' && !over && !started; let f = raceView.camera(cam, state === 'fly' || over ? dt : 0, viewNow(), { back: state === 'fly' && input.held('back'), menu, clock: clockT, results: state === 'menu' && over }); if (state === 'menu' && W > 900) cam.setViewOffset(W, Ht, over ? -Math.min(280, W * 0.2) : 0, 0, W, Ht); else if (state === 'menu') cam.setViewOffset(W, Ht, 0, Ht * 0.28, W, Ht); else cam.clearViewOffset();
  cam.aspect = W / Ht; cam.fov = Math.min(100, f * (cam.aspect < 1 ? 1.25 : 1)); cam.updateProjectionMatrix();
}
function setView(v) { cfg[viewKey()] = v; raceView.cam.init = false; raceView.spot = null; flyby.on = false; chase.init = false; aim.copy(sim.pos); save(); }

// ---------------------------------------------------------------- HUD
let sayT = 0; function say(a, b = '', t = 2.5) { $('toast').classList.remove('alert'); $('toast').replaceChildren(a, Object.assign(document.createElement('small'), { textContent: b })); sayT = t; $('toast').style.opacity = 1; }
const put = (id, v) => { const e = $(id); if (e._v !== v) { e._v = v; e.textContent = v; } };
const sc = $('sticks').getContext('2d');
function hud(dt) {
  const m = cfg.units === 'metric', c = sim.cmd; if ((sayT -= dt) < 0) $('toast').style.opacity = 0;
  put('spd', Math.round((sim.crashed ? 0 : sim.air.length() * (sim.onGround && sim.vel.length() < 0.5 ? 0 : 1)) * (m ? 3.6 : 2.237)) + ''); put('spdu', m ? 'km/h' : 'mph'); put('alt', Math.max(0, Math.round((sim.pos.y - height(0, 0) - 0.2) * (m ? 1 : 3.281))) + ''); put('altu', m ? 'm high' : 'ft high'); put('thr', Math.round(c.thr * 100) + '');
  const k = mode === 'free' ? cfg.task : mode, a = k === 'rings' ? [clock(T.t), `Ring ${Math.min(T.n + 1, rings.length)} of ${rings.length}`] : k === 'balloons' ? [clock(T.t), `${T.n} of 12 popped`] : k === 'spot' ? ['Spot landing', 'Take off, circle round, land on the target'] : k === 'mission' && mission.def ? [clock(T.t), mission.status] : k === 'fight' && fight.player ? [clock(T.t), `${fight.foes.length - fight.living.length} of ${fight.foes.length} painted out, ${label('level').toLowerCase()} opponent${fight.foes.length > 1 ? 's' : ''}`] : atSea() ? [ship.mode === 'hold' ? 'On the catapult' : 'Carrier landings', `${traps ? `${traps} landing${traps > 1 ? 's' : ''}` : 'No landings yet'}${bestOf('deck') != null ? ` · best ${bestOf('deck')} points` : ''}`] : ['', ''], b = k === 'rings' || k === 'balloons' ? bestOf(k) != null ? ` · best ${clock(bestOf(k))}` : '' : k === 'spot' && bestOf(k) != null ? ` · best ${bestOf(k)}` : k !== 'free' && fight.player && bestOf(fightKey()) != null ? ` · best ${clock(bestOf(fightKey()))}` : '';
  const sum = a.join() + b; if ($('task')._v !== sum) { $('task')._v = sum; $('task').replaceChildren(a[0], Object.assign(document.createElement('small'), { textContent: a[1] + b })); }
  const tags = [OPT.view[1].find(o => o[0] === viewNow())[1], OPT.assist[1].find(o => o[0] === cfg.assist)[1].split(',')[0] + (input.low ? ', low rates' : '')]; if (c.panic) tags.push('Recovering'); if (spec.retract && (sim.airTime > 0.5 || sim.gear < 0.9)) tags.push(sim.gear > 0.95 ? 'Gear down' : sim.gear < 0.05 ? 'Gear up' : 'Gear moving'); if (sim.surf.brake > 0.1 && spec.airbrake && !sim.onGround) tags.push('Air brakes'); if (model.burner && sim.rpm > 0.88) tags.push('Afterburner'); if (flapStep) tags.push(`Flaps ${flapStep === 1 ? 'half' : 'full'}`); if (Math.abs(c.trimP) + Math.abs(c.trimR) > 0.001) tags.push(`Trim ${c.trimP >= 0 ? 'up' : 'down'} ${Math.abs(Math.round(c.trimP * 100))}, ${c.trimR >= 0 ? 'right' : 'left'} ${Math.abs(Math.round(c.trimR * 100))}`); if (sim.stalled > 0.45 && sim.airTime > 0.5 && !sim.crashed) tags.push('Stalled'); if (cfg.volume && sound.blocked) tags.push('Click once for sound');
  const g = tags.join('\n'); if ($('tags')._v !== g) { $('tags')._v = g; $('tags').replaceChildren(...tags.map(t => Object.assign(document.createElement('div'), { textContent: t }))); }
  // transmitter sticks, showing what the aircraft is actually being told
  const mo = MODES[cfg.mode], val = { roll: c.roll, pitch: c.pitch, yaw: c.yaw, thr: 1 - 2 * c.thr }; sc.clearRect(0, 0, 352, 168);
  [['lx', 'ly'], ['rx', 'ry']].forEach((ax, i) => { const x0 = i * 184 + 4, f = q => val[Object.keys(mo).find(n => mo[n] === q)]; sc.fillStyle = 'rgba(16,28,38,.5)'; sc.beginPath(); sc.roundRect(x0, 4, 160, 160, 12); sc.fill(); sc.strokeStyle = 'rgba(255,255,255,.55)'; sc.lineWidth = 2; sc.beginPath(); sc.moveTo(x0 + 80, 14); sc.lineTo(x0 + 80, 154); sc.moveTo(x0 + 10, 84); sc.lineTo(x0 + 150, 84); sc.stroke(); sc.fillStyle = '#fff'; sc.beginPath(); sc.arc(x0 + 80 + f(ax[0]) * 62, 84 + f(ax[1]) * 62, 13, 0, 7); sc.fill(); sc.fillStyle = '#cf5a2c'; sc.beginPath(); sc.arc(x0 + 80 + f(ax[0]) * 62, 84 + f(ax[1]) * 62, 7, 0, 7); sc.fill(); });
  // arrow towards the next target when it is off screen
  let tg = null; if (!T.done && !sim.crashed) { if (k === 'fight' || k === 'mission') tg = mission.goal || fight.target?.pos; else if (atSea()) tg = sim.onGround || sim.held ? null : shipView.root.position; else if (k === 'rings') tg = rings[T.n]?.position; else if (k === 'balloons') { let bd = 1e9; for (const q of balloons) if (q.visible) { const d = q.position.distanceToSquared(sim.pos); if (d < bd) { bd = d; tg = q.position; } } } }
  const ar = $('arrow'); let show = false; if (tg && viewNow() !== 'pilot' && viewNow() !== 'flyby') { tmp.copy(tg).applyMatrix4(cam.matrixWorldInverse); const back = tmp.z > 0; tmp.applyMatrix4(cam.projectionMatrix); let x = tmp.x, y = tmp.y; if (back) { x = -x; y = -y; } if (back || Math.abs(x) > 0.92 || Math.abs(y) > 0.88) { show = true; const s = 0.84 / Math.max(Math.abs(x), Math.abs(y), 1e-4); x *= s; y = Math.max(y * s, Math.abs(x) < 0.4 ? -0.6 : -0.84); /* clear of the numbers */ ar.style.transform = `translate(${(x + 1) / 2 * W}px,${(1 - y) / 2 * Ht}px) rotate(${Math.atan2(-y * Ht, x * W)}rad)`; } } ar.toggleAttribute('hidden', !show);
}

// ---------------------------------------------------------------- menu
let state = 'menu', page = 'home', trail = [], sel = 0, started = false, bind = null, note = '', sure = false;
const DESKTOP = /Electron/.test(navigator.userAgent); // a web page cannot close itself, so only the Mac app offers Quit
const chev = l => `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="${l ? 'M10 2 4 8l6 6' : 'M6 2l6 6-6 6'}"/></svg>`, esc = t => String(t).replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`);
const label = k => OPT[k][1].find(o => o[0] === cfg[k])?.[1] ?? '';
const HOME = [
  ['free', 'Free Flight', 'Fly any aircraft from the club field, or try the ring race, balloon pop and spot landing.', () => open('free')],
  ['fight', 'Dog Fight', 'Paintball combat against up to eight computer opponents.', () => open('fight')],
  ['race', 'Racing', 'Race a 4x4, sports car, buggy or drift car on five tracks, against the clock or up to eleven others.', () => open('race')],
  ['missions', 'Missions', 'Jobs built around one aircraft and what it does best.', () => open('missions')],
  ['settings', 'Settings', 'Controller profiles, sound, units and display.', () => open('settings')],
  ...(DESKTOP ? [['quit', 'Quit to Desktop', 'Close RC Flight Sim.', () => window.close()]] : []),
];
// rows on each page. Plain names are options from OPT, '@' is something to press, '#' is a button you can remap
const PAGES = {
  home: () => HOME.map(h => '@' + h[0]), free: () => ['plane', 'task', ...(cfg.task === 'free' ? ['start'] : []), 'assist', 'wind', 'tod', 'view'], fight: () => ['plane', 'foes', 'level', 'assist', 'wind', 'tod', 'fview'],
  race: () => ['vehicle', 'track', 'rmode', ...(KINDS[cfg.rmode].laps ? ['laps'] : []), ...(KINDS[cfg.rmode].field ? ['drivers', 'rlevel'] : []), 'rassist', '@racemore'], racemore: () => ['paint', 'tod', ...(KINDS[cfg.rmode].field ? ['rivals'] : []), 'rview'], results: () => ['@rerun', '@setup', '@home'],
  missions: () => MISSIONS.map(m => '@go:' + m.id), brief: () => ['level', 'assist', 'wind', 'tod', 'fview'],
  settings: () => ['@controls', 'tod', 'daylen', 'nvauto', 'inset', 'units', 'volume'],
  controls: () => ['profile', 'throttle', 'mode', 'invert', 'expo', 'deadzone', 'rumble', '@bindfight', '@bindfree', '@bindrace', '@saveas', ...(builtIn(profile()) ? [] : ['@rename', '@delete'])],
  bindfight: () => ACTIONS.fight.map(a => '#' + a[0]), bindfree: () => ACTIONS.free.map(a => '#' + a[0]), bindrace: () => ACTIONS.race.map(a => '#' + a[0]), rename: () => [],
  pause: () => ['@resume', '@again', 'tod', '@setup', '@settings', '@home'],
};
const TITLE = { free: 'Free Flight', fight: 'Dog Fight', missions: 'Missions', settings: 'Settings', controls: 'Controller', bindfight: 'Combat buttons', bindfree: 'Free flight buttons', bindrace: 'Driving buttons', race: 'Racing', racemore: 'Paint, view and time', results: 'Results', rename: 'Rename profile', pause: 'Paused' };
const FOOT = { free: [['Fly', fly], ['Back', back]], fight: [['Fly', fly], ['Back', back]], brief: [['Start', fly], ['Back', back]], missions: [['Back', back]], settings: [['Done', back], ['Reset', resetSettings]], controls: [['Done', back]], bindfight: [['Done', back], ['Reset', resetBinds]], bindfree: [['Done', back], ['Reset', resetBinds]], bindrace: [['Done', back], ['Reset', resetBinds]], race: [['Start', fly], ['Back', back]], racemore: [['Done', back]], results: [], rename: [['Save', saveName], ['Back', back]], pause: [], home: [] };
const modeName = () => mode === 'mission' ? chosen.name : mode === 'fight' ? 'Dog Fight' : racing() ? `${race.track.name}, ${KINDS[race.kind].name.toLowerCase()}` : 'Free Flight', ends = () => page === 'results' ? '' : racing() ? 'Ends this race' : 'Ends this flight';
const LINK = { // name, small text at the right, what it does
  controls: () => ['Controller', profile().name, () => open('controls')], bindfight: () => ['Combat buttons', 'Change', () => open('bindfight')], bindfree: () => ['Free flight buttons', 'Change', () => open('bindfree')], bindrace: () => ['Driving buttons', 'Change', () => open('bindrace')],
  racemore: () => ['Paint, view and time', PAINTS.find(p => p[0] === cfg.paint)[1], () => open('racemore')], rerun: () => [race.kind === 'drift' ? 'Go again' : 'Race again', '', () => { started = false; fly(); }],
  saveas: () => ['Save as a new profile', '', () => { if (fork(true)) { trail.push([page, sel]); page = 'rename'; sel = 0; } drawMenu(); }], rename: () => ['Rename', '', () => open('rename')], delete: () => [sure ? 'Press again to delete' : 'Delete this profile', '', dropProfile],
  resume: () => ['Resume', '', fly], again: () => ['Restart', '', () => { started = false; fly(); }], setup: () => ['Change setup', ends(), changeSetup], settings: () => ['Settings', '', () => open('settings')], home: () => ['Main menu', ends(), goHome],
};
const setOf = () => page === 'bindfree' ? 'free' : page === 'bindrace' ? 'race' : 'fight', items = () => PAGES[page]();
function link(id) {
  if (id.startsWith('go:')) { const m = MISSIONS.find(q => q.id === id.slice(3)), t = best[`${missionKey(m)}:${m.plane}`]; return [m.name, t != null ? `${label('level')} best ${clock(t)}` : '', () => { chosen = m; open('brief'); }, `${PLANES.find(p => p.id === m.plane).name}. ${m.short}`]; }
  return LINK[id]();
}

// ---- moving between pages
function setMode(m) { mode = m; input.set = m === 'free' || m === 'race' ? m : 'fight'; started = false; sayT = 0; mount(); }
function stage() { // the start menu has the aircraft flying behind it, the setup pages show it parked
  if (page === 'home' || page === 'missions') { if (mode !== 'free') setMode('free'); if (!attract.on && !calm.matches) attract.start(spec); } else if (page === 'free' || page === 'fight' || page === 'brief' || page === 'race') attract.on = false;
}
function open(p) { trail.push([page, sel]); page = p; note = ''; sure = false; if (p === 'free' || p === 'fight' || p === 'race') setMode(p); else if (p === 'brief') setMode('mission'); sel = FOOT[p].length > 1 && ['free', 'fight', 'brief', 'race'].includes(p) ? items().length : 0; stage(); drawMenu(); }
function back() { if (page === 'results') return changeSetup(); const t = trail.pop(); if (!t) return; [page, sel] = t; note = ''; sure = false; sel = Math.min(sel, items().length + FOOT[page].length - 1); stage(); drawMenu(); }
function goHome() { state = 'menu'; page = 'home'; trail = []; sel = Math.max(0, HOME.findIndex(h => h[0] === (mode === 'mission' ? 'missions' : mode))); attract.on = false; setMode('free'); stage(); $('hud').hidden = true; drawMenu(); }
function changeSetup() { const p = mode === 'mission' ? 'brief' : mode; goHome(); if (p === 'brief') open('missions'); open(p); }

// ---- controller profiles
function fork(ask) { // built-in profiles never change: editing one makes a copy that is yours
  if (custom.length >= MAX) { note = `You can keep ${MAX} profiles. Delete one first.`; return false; }
  const p = copyOf(profile(), custom); custom.push(p); cfg.profile = p.id; useProfile(); save(); if (!ask) note = `Saved to a new profile, ${p.name}`; return true;
}
const mine = () => !builtIn(profile()) || fork();
function resetBinds() { const set = setOf(); if (!mine()) return drawMenu(); const p = profile(); p.map[set] = { ...PRESETS[p.throttle === 'trigger' ? 1 : 0].map[set] }; note = 'Buttons are back to the standard layout'; useProfile(); save(); drawMenu(); }
function dropProfile() { if (!sure) { sure = true; return drawMenu(); } const n = profile().name; custom = custom.filter(p => p.id !== cfg.profile); cfg.profile = 'standard'; sure = false; useProfile(); save(); sel = 0; note = `${n} deleted`; drawMenu(); }
function saveName() { const n = cleanName($('name')?.value); if (!n) { note = 'Type a name first'; return drawMenu(); } if ([...PRESETS, ...custom].some(p => p.name === n && p.id !== cfg.profile)) { note = 'Another profile has that name'; const v = $('name').value; drawMenu(); $('name').value = v; return; } profile().name = n; save(); back(); note = `Saved as ${n}`; drawMenu(); }
function resetSettings() { Object.assign(cfg, { tod: 'cycle', daylen: 10, nvauto: false, inset: true, units: 'metric', volume: 0.7 }); sound.vol = cfg.volume; world.clock.set(cfg.tod, cfg.daylen); save(); note = 'Settings reset. Your profiles are untouched'; drawMenu(); }
function startBind(a) { if (!input.pad) { note = 'Connect a controller first'; return drawMenu(); } bind = { a, wait: true, t: 8 }; note = 'Press a button on your controller, or Esc to cancel'; drawMenu(); }
function runBind(dt) {
  if (bind.wait) { bind.wait = input.raw.b.some(Boolean); if (bind.wait) return; } const b = input.down.values().next().value;
  if (b == null) { if ((bind.t -= dt) < 0 || input.pressed.has('Escape') || !input.pad) { bind = null; note = ''; drawMenu(); } return; }
  const a = bind.a, set = setOf(); bind = null; if (b === 9 || (b === 7 && cfg.throttle === 'trigger')) note = assign(profile(), set, a, b).error; // refused before a copy is made
  else if (profile().map[set][a] === b) note = ''; else if (mine()) { const from = note, r = assign(profile(), set, a, b); useProfile(); save(); note = [from, r.swapped && `${r.swapped} moved to ${btnName(profile().map[set][ACTIONS[set].find(q => q[1] === r.swapped)[0]])}`].filter(Boolean).join('. '); sound.hit('ding'); }
  drawMenu();
}

// ---- drawing
function drawMenu() {
  const home = page === 'home', list = items(), foot = FOOT[page]; $('home').hidden = state !== 'menu' || !home; $('menu').hidden = state !== 'menu' || home; $('menu').classList.toggle('solo', page === 'missions'); $('menu').classList.toggle('results', page === 'results'); $('track').hidden = page !== 'race' && page !== 'racemore'; if (!$('track').hidden) drawTrack();
  if (home) { $('homelist').innerHTML = HOME.map((h, i) => `<button data-i="${i}">${h[1]}</button>`).join(''); mark(); return; }
  const s = spec, m = chosen, steps = (k, mid) => `<button class="step" data-k="${k}" data-d="-1" tabindex="-1" aria-label="Previous ${OPT[k][0].toLowerCase()}">${chev(1)}</button>${mid}<button class="step" data-k="${k}" data-d="1" tabindex="-1" aria-label="Next ${OPT[k][0].toLowerCase()}">${chev(0)}</button>`;
  const stats = !s.stats ? '' : Object.entries(s.stats).map(([n, v]) => `<div class="stat"><span>${n}</span><i>${[1, 2, 3, 4, 5].map(q => `<b class="${q <= v ? 'on' : ''}"></b>`).join('')}</i></div>`).join('');
  $('title').textContent = page === 'brief' ? m.name : TITLE[page];
  $('rows').className = /^bind/.test(page) ? 'tight' : ''; $('rows').innerHTML = (page === 'brief' ? `<div class="brief"><h2>${s.name}</h2>${m.brief.map(t => `<p>${t}</p>`).join('')}<ul>${m.tips.map(t => `<li>${t}</li>`).join('')}</ul></div>` : page === 'results' ? `<div id="table">${resultsHtml()}</div>` : page === 'pause' ? `<div class="brief"><h2>${modeName()}</h2><p>${s.name}</p></div>` : page === 'rename' ? `<div class="brief"><label for="name">Profile name</label><input id="name" maxlength="24" autocomplete="off" spellcheck="false" value="${esc(profile().name)}"></div>` : '')
    + list.map((k, i) => {
      if (k === 'plane' || k === 'vehicle') return `<div class="plane" data-i="${i}"><div class="pick">${steps(k, `<h2>${s.name}</h2>`)}</div><p><b>${s.kind}.</b> ${s.blurb}</p>${stats}</div>`;
      if (k[0] === '@') { const [n, r, , sub] = link(k.slice(1)); return `<button class="row link" data-i="${i}" tabindex="-1"><span>${n}${sub ? `<small>${sub}</small>` : ''}</span><em>${esc(r)}</em></button>`; }
      if (k[0] === '#') { const set = setOf(), a = ACTIONS[set].find(q => q[0] === k.slice(1)), on = bind?.a === a[0]; return `<button class="row link${on ? ' wait' : ''}" data-i="${i}" tabindex="-1"><span>${a[1]}</span><em>${on ? 'Press a button' : btnName(profile().map[set][a[0]])}</em></button>`; }
      return `<div class="row" data-i="${i}"><span>${OPT[k][0]}</span><div class="val">${steps(k, `<output>${esc(label(k))}</output>`)}</div>${k === 'rmode' ? `<small class="why">${KINDS[cfg.rmode].short}</small>` : ''}</div>`;
    }).join('') + (note ? `<p id="note" role="status">${esc(note)}</p>` : '');
  $('acts').innerHTML = foot.map((q, i) => `<button class="${i || page === 'missions' ? 'alt' : 'go'}" data-f="${i}">${q[0]}</button>`).join(''); $('acts').hidden = !foot.length; mark(); drawMap(); if (page === 'rename') { $('name').focus(); $('name').select(); }
}
function mark(scroll) { // show what is selected, without rebuilding the page
  if (page === 'home') { [...$('homelist').children].forEach((b, i) => { b.className = i === sel ? 'sel' : ''; }); $('homehint').textContent = HOME[sel][2]; return; }
  const n = items().length; $('rows').querySelectorAll('[data-i]').forEach(e => { const on = +e.dataset.i === sel; e.classList.toggle('sel', on); if (on && scroll) e.scrollIntoView({ block: 'nearest' }); }); $('acts').querySelectorAll('button').forEach((b, i) => { b.classList.toggle('sel', sel === n + i); if (sel === n + i && scroll) b.scrollIntoView({ block: 'nearest' }); });
}
function drawTrack() {
  const t = trackOf(cfg.track), c = $('trackmap'), k = Math.min(devicePixelRatio || 1, 2), w = 360, h = 170; c.width = w * k; c.height = h * k; const x = c.getContext('2d'); x.setTransform(k, 0, 0, k, 0, 0); raceHud.drawMap(x, t, w / 2, h / 2, w - 24, h - 24, 11); const l = bestOf('lap-' + cfg.track), len = cfg.units === 'metric' ? `${Math.round(t.length)} m` : `${Math.round(t.length * 3.281)} ft`;
  $('trackname').textContent = t.name; $('trackblurb').textContent = t.def.blurb; const f = [['Type', t.def.type], ['Lap', len], [`Best lap, ${CARS[cfg.vehicle].name}`, l == null ? 'None yet' : lapTime(l)]]; if (cfg.rmode === 'drift') { const b = bestOf(driftKey()); f.push(['Best score', b == null ? 'None yet' : b.toLocaleString('en')], ...goalsNow().map(([n, p]) => [n, p.toLocaleString('en')])); } $('trackfacts').innerHTML = f.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('');
}
const FN = { thr: 'throttle', yaw: 'rudder', pitch: 'elevator', roll: 'ailerons' };
let mapRows = [];
function drawMap() {
  const p = input.pad, m = MODES[cfg.mode], of = a => Object.keys(m).find(n => m[n] === a), st = (x, y) => { const v = of(y), h = of(x), vn = v === 'thr' && cfg.throttle === 'trigger' ? '' : FN[v] + ' up/down, '; const t = vn + FN[h] + ' left/right'; return t[0].toUpperCase() + t.slice(1); };
  const set = /^bind/.test(page) ? setOf() : input.set, b = profile().map[set], bombs = mode === 'mission' && !chosen.loadout.includes('missile'), acts = ACTIONS[set].filter(a => !(bombs && a[0] === 'flare' && page !== 'bindfight')).map(a => a[0] === 'restart' && set === 'fight' && page === 'brief' && atSea() ? [a[0], 'Launch, or hold to restart', a[2], a[3]] : a), dpad = set === 'free' && b.trimUp === 12 && b.trimDown === 13 && b.trimLeft === 14 && b.trimRight === 15;
  if (set === 'race') mapRows = p ? [['RT', 'Throttle', 7], ['LT', 'Brake, then reverse', 6], ['Left stick', 'Steer', () => Math.abs(input.raw.lx) > 0.15], ...acts.filter(a => b[a[0]] != null).map(a => [btnName(b[a[0]]), a[1], b[a[0]]]), ['Menu', 'Pause', 9]] : [['W S', 'Throttle, brake and reverse', 'KeyW', 'KeyS'], ['A D', 'Steer', 'KeyA', 'KeyD'], ['Arrow keys', 'Drive with these if you prefer', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], ...acts.map(a => [a[3], a[1], a[2]]), ['Esc', 'Pause', 'Escape']];
  else mapRows = p ? [['Left stick', st('lx', 'ly'), () => Math.abs(input.raw.lx) + Math.abs(input.raw.ly) > 0.15], ['Right stick', st('rx', 'ry'), () => Math.abs(input.raw.rx) + Math.abs(input.raw.ry) > 0.15], ...(cfg.throttle === 'trigger' ? [['RT', 'Throttle', 7]] : []),
    ...acts.filter(a => b[a[0]] != null && !(dpad && a[0].startsWith('trim'))).map(a => [btnName(b[a[0]]), a[1], b[a[0]]]), ...(dpad ? [['D-pad', 'Trim', () => [12, 13, 14, 15].some(i => input.raw.b[i])]] : []), ['Menu', 'Pause', 9]]
    : [['W S', 'Throttle', 'KeyW', 'KeyS'], ['Arrow keys', 'Elevator and ailerons', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'], ['A D', 'Rudder', 'KeyA', 'KeyD'], ...acts.filter(a => a[2]).map(a => [a[3], a[1], a[2]]), ['Esc', 'Pause', 'Escape']];
  $('maphead').textContent = p ? `Controls: ${profile().name}` : 'Keyboard controls'; $('map').innerHTML = mapRows.map(r => `<div><b>${r[0]}</b><span>${r[1]}</span></div>`).join(''); $('padsvg').style.display = p && $('track').hidden ? '' : 'none';
}
$('padsvg').innerHTML = `<path d="M72 26C52 26 42 34 34 62 22 104 8 148 26 160c18 11 36-28 58-32h102c22 4 40 43 58 32 18-12 4-56-8-98-8-28-18-36-38-36-12 0-14 7-24 7H96c-10 0-12-7-24-7Z" fill="#2e3f42"/>${[[70, 12, 4], [170, 12, 5]].map(([x, y, i]) => `<rect data-b="${i}" x="${x - 12}" y="${y + 6}" width="54" height="9" rx="4" fill="#5d6f70"/>`).join('')}<rect x="64" y="3" width="42" height="12" rx="4" fill="#5d6f70"/><rect x="164" y="3" width="42" height="12" rx="4" fill="#5d6f70"/><rect id="lt" x="64" y="3" width="0" height="12" rx="4" fill="#cf5a2c"/><rect id="rt" x="164" y="3" width="0" height="12" rx="4" fill="#cf5a2c"/><circle cx="74" cy="64" r="20" fill="#0f1215"/><circle id="ls" data-b="10" cx="74" cy="64" r="13" fill="#a9b3ac"/><circle cx="166" cy="104" r="20" fill="#0f1215"/><circle id="rs" data-b="11" cx="166" cy="104" r="13" fill="#a9b3ac"/>${[[104, 92, 12], [104, 114, 13], [93, 103, 14], [115, 103, 15]].map(([x, y, i]) => `<rect data-b="${i}" x="${x - 6}" y="${y - 6}" width="12" height="12" rx="2" fill="#5d6f70"/>`).join('')}${[[196, 80, 0, 'A'], [212, 64, 1, 'B'], [180, 64, 2, 'X'], [196, 48, 3, 'Y']].map(([x, y, i, t]) => `<circle data-b="${i}" cx="${x}" cy="${y}" r="9" fill="#5d6f70"/><text x="${x}" y="${y + 4}" text-anchor="middle" font-size="11" font-weight="600" fill="#fff" font-family="Barlow,sans-serif">${t}</text>`).join('')}<circle data-b="8" cx="119" cy="62" r="6" fill="#5d6f70"/><circle data-b="9" cx="151" cy="62" r="6" fill="#5d6f70"/><circle cx="135" cy="42" r="8" fill="#e9ebec"/>`;
const padBtns = [...$('padsvg').querySelectorAll('[data-b]')];
let padKey = '';
function liveMenu() {
  const r = input.raw, p = input.pad, k = p ? p.id + p.mapping : 'none' + input.blocked; if (k !== padKey) { padKey = k; drawMap(); }
  const t = p ? (p.mapping === 'standard' ? (/xbox|045e|microsoft/i.test(p.id) ? 'Xbox controller connected' : 'Controller connected') : 'Controller connected, but its layout is not known. Set your buttons in Settings, Controller.') : input.blocked ? 'This page is not allowed to read controllers. Keyboard works.' : 'Press any button on your controller to connect it'; put('status', t); put('homestatus', t); if (page === 'home') return;
  if (p) { padBtns.forEach(e => { const i = +e.dataset.b; e.setAttribute('fill', r.b[i] ? '#cf5a2c' : i === 10 || i === 11 ? '#a9b3ac' : '#5d6f70'); }); $('ls').setAttribute('cx', 74 + r.lx * 9); $('ls').setAttribute('cy', 64 + r.ly * 9); $('rs').setAttribute('cx', 166 + r.rx * 9); $('rs').setAttribute('cy', 104 + r.ry * 9); $('lt').setAttribute('width', r.lt * 42); $('rt').setAttribute('width', r.rt * 42); }
  mapRows.forEach((q, i) => { const f = q[2]; $('map').children[i]?.classList.toggle('on', typeof f === 'function' ? f() : typeof f === 'number' ? !!r.b[f] : q.slice(2).some(c => input.keys.has(c))); });
}
function change(k, d) {
  const o = OPT[k][1], i = o.findIndex(x => x[0] === cfg[k]), v = o[(i + d + o.length) % o.length][0]; note = ''; sure = false;
  if (k in FIELDS) { if (!mine()) return drawMenu(); const p = profile(); p[k] = v; freeTrigger(p); useProfile(); } else cfg[k] = v; // stick settings belong to the profile
  if (k === 'profile') useProfile(); else if (k === 'plane') { started = false; sayT = 0; mount(); } else if (racing() && ['vehicle', 'paint', 'track', 'rmode', 'laps', 'drivers', 'rlevel', 'rivals', 'rassist'].includes(k)) { started = false; mount(); } else if (k === 'task' || k === 'start') { started = false; place(); } else if (k === 'view' || k === 'fview' || k === 'rview') setView(v);
  world.clock.set(cfg.tod, cfg.daylen); sound.vol = cfg.volume; sound.hit('tick'); save(); drawMenu();
}
function press() {
  if (page === 'results' && clockT - shownAt < 0.6) return; // you may still be on the handbrake when the table comes up
  const l = items(), n = l.length; if (sel >= n) return FOOT[page][sel - n]?.[1](); const k = l[sel]; if (k !== '@delete') sure = false;
  if (page === 'home') HOME[sel][3](); else if (k[0] === '@') link(k.slice(1))[2](); else if (k[0] === '#') startBind(k.slice(1)); else change(k, 1);
}
const pick = i => { if (i !== sel && !bind) { sel = i; mark(); } };
$('rows').addEventListener('click', e => { if (bind) return; const b = e.target.closest('.step'); if (b) { sel = items().indexOf(b.dataset.k); change(b.dataset.k, +b.dataset.d); return; } const l = e.target.closest('.link'); if (l) { sel = +l.dataset.i; press(); } });
$('acts').addEventListener('click', e => { const b = e.target.closest('button'); if (b && !bind) { sel = items().length + +b.dataset.f; document.activeElement?.blur(); press(); } });
$('homelist').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { sel = +b.dataset.i; b.blur(); press(); } });
for (const ev of ['pointermove', 'focusin']) $('homelist').addEventListener(ev, e => { const b = e.target.closest('button'); if (b) pick(+b.dataset.i); });
$('rows').addEventListener('keydown', e => { if (e.target.id !== 'name') return; if (e.key === 'Enter') { e.preventDefault(); saveName(); } else if (e.key === 'Escape') back(); });
function fly() {
  attract.on = false;
  if (!started) {
    again(); started = true; const p = padNow();
    if (racing()) say('', '', 0); // what to do is written under the start lights
    else if (atSea() && !spec.handLaunch) say(mode === 'mission' ? chosen.name : spec.name, `Throttle to full, then press ${again_()} to launch`, 5);
    else if (mode === 'mission') say(chosen.name, `${key('fire')} fires, ${key('swap')} switches gun and bombs, ${key('next')} next target`, 5);
    else if (mode === 'fight') say('Dogfight', `${cfg.foes} ${label('level').toLowerCase()} opponent${cfg.foes > 1 ? 's' : ''}. ${key('fire')} fires, ${key('swap')} switches weapon, ${key('next')} next target, ${key('flare')} flares`, 7);
    else say(spec.name, input.pad && cfg.throttle !== 'hold' && !input.armed ? 'Bring the throttle to zero to arm the motor' : spec.handLaunch ? `Press ${again_()} to throw it, then add throttle` : p ? cfg.throttle === 'trigger' ? 'Squeeze the right trigger to take off' : `Push the ${MODES[cfg.mode].thr[0] === 'l' ? 'left' : 'right'} stick up for throttle, then ease back to climb` : 'Hold W for throttle, then Down arrow to climb', 5);
    aim.copy(sim.pos);
  }
  state = 'fly'; trail = []; bind = null; $('menu').hidden = $('home').hidden = true; $('hud').hidden = false; sound.start(); $('view').focus({ preventScroll: true }); hold = 0; settle = true;
}
function pause() { state = 'menu'; page = 'pause'; trail = []; sel = 0; note = ''; $('hud').hidden = true; drawMenu(); }
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'fly') pause(); });
addEventListener('gamepaddisconnected', () => { if (state === 'fly' && input.usedPad) pause(); });

let rep = 0, held = '';
function menuInput(dt) {
  if (bind) return runBind(dt); const typing = document.activeElement?.tagName === 'INPUT';
  const r = input.raw, dir = (r.b[12] || r.ly < -0.6 || input.keys.has('ArrowUp')) ? 'u' : (r.b[13] || r.ly > 0.6 || input.keys.has('ArrowDown')) ? 'd' : (r.b[14] || r.lx < -0.6 || input.keys.has('ArrowLeft')) ? 'l' : (r.b[15] || r.lx > 0.6 || input.keys.has('ArrowRight')) ? 'r' : '';
  let act = ''; if (dir !== held) { held = dir; rep = 0.42; act = dir; } else if (dir && (rep -= dt) < 0) { rep = 0.13; act = dir; }
  const l = items(), n = l.length, all = n + FOOT[page].length; if (act === 'u' || act === 'd') { if (document.activeElement?.tagName === 'BUTTON') document.activeElement.blur(); sel = page === 'home' || page === 'pause' || page === 'results' ? (sel + (act === 'd' ? 1 : -1) + all) % all : clamp(sel + (act === 'd' ? 1 : -1), 0, all - 1); mark(true); }
  if (act === 'l' || act === 'r') { if (sel < n && l[sel] in OPT) change(l[sel], act === 'r' ? 1 : -1); else if (sel >= n) { sel = clamp(sel + (act === 'r' ? 1 : -1), n, all - 1); mark(true); } }
  if (input.btn('A') || (!typing && input.pressed.has('Enter') && document.activeElement?.tagName !== 'BUTTON')) press();
  else if (input.btn('B', 'Escape')) page === 'pause' ? fly() : back(); else if (input.btn('MENU')) { if (page === 'pause' || page === 'free' || page === 'fight' || page === 'brief' || page === 'race') fly(); }
}

// ---------------------------------------------------------------- flying
let hold = 0, settle = false, buzz = 0, ended = 0;
function flyInput(dt) {
  const s = input.sticks, c = sim.cmd, go = input.btn('A', 'KeyR') || input.hit('restart'), down = input.held('restart') || input.raw.b[0]; // A always launches and goes again, whatever else it is mapped to
  ended = sim.crashed || T.done ? ended + dt : 0; const over = ended > 0.6, stuck = sim.onGround && sim.vel.length() < 1.5 && (sim.upY < 0.6 || Math.abs(sim.pos.z) > RUNWAY.w / 2 || Math.abs(sim.pos.x) > 40);
  if (settle) { settle = down; } else {
    if (go && sim.held) { sim.throwIt(); if (input.armed) input.thr = Math.max(input.thr, 0.7); settle = true; }
    else if (go && !over && ship.mode === 'hold') { if (!ship.launch(sim)) say('', 'Throttle to full first', 1.6); settle = true; }
    else if (go && !over && ship.aboard(sim)) { toCat(); settle = true; }
    else if (go && (over || stuck)) { again(); say('', '', 0); settle = true; }
    else if (input.held('restart')) { hold += dt; if (hold > 0.7) { again(); say('Reset', '', 1); settle = true; hold = 0; } } else hold = 0;
  }
  if (sim.held && s.thr > 0.6) sim.throwIt();
  if (input.hit('view')) { const o = OPT.view[1].map(x => x[0]); setView(o[(o.indexOf(viewNow()) + 1) % o.length]); }
  const war = !!fight.player;
  if (war) {
    if (input.hit('swap')) { fight.swap(); sound.hit('tick'); }
    if (input.hit('next')) { fight.cycle(1); sound.hit('tick'); } if (input.hit('prev')) { fight.cycle(-1); sound.hit('tick'); }
    if (input.hit('flare') && fight.loadout.includes('missile')) fight.flare(fight.player);
    trig.fire = !settle && input.held('fire'); trig.press ||= !settle && input.hit('fire');
  } else {
    if (input.hit('smoke')) smokeOn = !smokeOn;
    if (input.hit('gear')) { if (!spec.retract) say('', 'The wheels on this aircraft are fixed', 1.6); else if (sim.onGround) say('', 'The gear stays down on the ground', 1.6); else { sim.gearAuto = false; c.gear = c.gear ? 0 : 1; sound.hit('tick'); say('', c.gear ? 'Gear coming down' : 'Gear coming up', 1.4); } }
    if (input.hit('flaps')) { if (spec.max.flap) flapStep = (flapStep + 1) % 3; else say('', 'This aircraft has no flaps', 1.6); }
    if (input.hit('air')) { place(true); say('In the air', input.armed ? '' : 'Bring the throttle to zero, then up', 1.6); }
    for (const [a, k, d] of [['trimUp', 'trimP', -0.02], ['trimDown', 'trimP', 0.02], ['trimLeft', 'trimR', -0.02], ['trimRight', 'trimR', 0.02]]) if (input.hit(a)) { c[k] = clamp(Math.round((c[k] + d) * 100) / 100, -0.3, 0.3); sound.hit('tick'); }
  }
  if (input.hit('rates')) { input.low = !input.low; say('', input.low ? 'Low rates: gentler controls' : 'High rates: full control throw', 1.6); }
  if (input.hit('nv')) toggleNv();
  if (input.btn('MENU', 'Escape') || input.pressed.has('KeyP')) return pause();
  Object.assign(c, { roll: s.roll, pitch: s.pitch, yaw: s.yaw, thr: input.thr, brake: s.brake, flap: flapStep / 2, assist: cfg.assist, agile: war, dive: !!mission.def?.dive, panic: !settle && input.held('recover') });
  if (c.panic && sim.airTime > 0.5) c.thr = Math.max(c.thr, 0.65);
  if (sim.onGround && c.thr < 0.02 && sim.vel.length() < 0.8) c.brake = 1;
}

let clockT = 0, last = 0, slow = 0, fast = 0, lastD = 0; let tableT = 0; const thing = V(), nose = V();
function frame(now) {
  requestAnimationFrame(frame); const raw = (now - last) / 1000; last = now; const dt = clamp(raw, 0, 0.05); clockT += dt;
  input.poll(dt);
  if (state === 'menu') { menuInput(dt); if (state === 'menu') liveMenu(); } else racing() ? raceInput(dt) : flyInput(dt);
  const after = page === 'results' && state === 'menu' && racing(); if (state === 'fly' || after) advance(dt); if (after && (tableT -= dt) < 0) { tableT = 0.5; const h = resultsHtml(), e = $('table'); if (e && e._v !== h) { e._v = h; e.innerHTML = h; } }
  input.end(); timeOfDay(dt);
  if (attract.on) { attract.step(dt); }
  const seen = attract.on ? attract : racing() ? race.watch || sim : sim; sync(state === 'fly' || attract.on ? dt : 0); if (debris) { moveDebris(state === 'fly' ? dt : 0); }
  if (racing()) raceView.update(state === 'fly' || after ? dt : 0, cam.position); cameras(dt); world.update(clockT, wind, seen.pos, cam.position); particles(dt, clockT);
  const dist = cam.position.distanceTo(seen.pos), closing = dt ? clamp((lastD - dist) / dt, -90, 90) : 0; lastD = dist; sound.update(seen, attract.on ? dist + 16 : dist, viewNow() === 'board' || viewNow() === 'chase' ? 0 : closing, viewNow() === 'board', state === 'fly');
  if (fight.player) { view.update(fight, state === 'fly' ? dt : 0, cam.position); if (mission.def) ground.update(fight, state === 'fly' ? dt : 0, cam.position); }
  if (racing()) { raceSound(state === 'fly' || after); if (state === 'fly') { if ((sayT -= dt) < 0) $('toast').style.opacity = 0; overlay(); } } else if (state === 'fly') { hud(dt); fightHud(); shipView.hud(ax, sim, cam, W, Ht, { units: cfg.units, find: mode === 'mission' ? !!mission.def?.deck && (mission.phase === 'home' || fight.player.hp < 60) : mode === 'free' && (atSea() || sim.pos.x > 330) }); } if (!racing()) { sea.update(clockT); shipView.update(seen, state === 'fly' || attract.on || !paused() ? dt : 0, clockT, world.night, glow, !attract.on); } shine(dt, seen); draw(dt);
  // drop resolution a notch if the machine cannot keep up
  if (state === 'fly' && raw < 0.2) { slow = raw > 0.0215 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 90 && ratio > 0.8) { ratio = Math.max(0.75, ratio * 0.8); slow = 0; resize(); } }
}
function advance(dt) {
  if (racing()) return advanceRace(dt);
  prev.copy(sim.pos); const n = Math.ceil(dt * 480); for (let i = 0; i < n && !sim.crashed; i++) { sim.step(dt / n); ship.step(sim, dt / n); }
  sim.bay = Math.max(0, (sim.bay || 0) - dt); sim.firing = !!fight.player && !fight.over && trig.fire && fight.weapon === 'gun'; if (fight.player) runFight(dt); else runTask(dt);
  if (smokeOn && !sim.crashed && sim.rpm > 0.08) { thing.copy(model.smoke).applyQuaternion(sim.q).add(sim.pos); const d = Math.min(16, Math.ceil(thing.distanceTo(smokeLast) / 0.2)); nose.set(0, 0, 1).applyQuaternion(sim.q).multiplyScalar(3); if (d < 16) for (let i = 1; i <= d; i++) puff(tmp.copy(smokeLast).lerp(thing, i / d), nose, 0.14, 0.42, 5.5, 1, 0.96, 0.88, 0.36); smokeLast.copy(thing); } else smokeLast.copy(model.smoke).applyQuaternion(sim.q).add(sim.pos);
  if (sim.gForce > 5.5 && sim.air.length() > 20 && !sim.crashed) for (const k of [-1, 1]) { thing.set(k * spec.wing.span * 0.49, spec.wing.y, spec.wing.z0 + spec.wing.sweep + spec.wing.tip * 0.8).applyQuaternion(sim.q).add(sim.pos); nose.copy(sim.vel).multiplyScalar(0.1); puff(thing, nose, 0.05, 0.12, 0.8, 1, 1, 1, clamp((sim.gForce - 5) * 0.08, 0.08, 0.3)); } // vapour off the wingtips in a hard turn
  if (env.surface(sim.pos.x, sim.pos.z) > 0.05 && sim.onGround && sim.vel.length() > 3 && Math.random() < 0.3) puff(tmp.copy(sim.pos).setY(sim.pos.y - 0.15), V(0, 0.4, 0), 0.08, 0.3, 0.5, 0.45, 0.42, 0.25, 0.25);
  if ((buzz -= dt) < 0 && !sim.crashed) { buzz = 0.1; const st = sim.airTime > 0.4 ? clamp((sim.stalled - 0.3) * 0.6, 0, 0.35) : 0, gr = sim.onGround ? clamp(sim.vel.length() / 60, 0, 0.2) : 0, gf = clamp((Math.abs(sim.gForce || 0) - 6) / 20, 0, 0.3); if (st + gr + gf > 0.04) input.rumble(st + gf, gr + st * 0.5, 120); }
}
// ---------------------------------------------------------------- time of day and night vision
let dark = false, told = false; let lit = 0; const beam = { v: 0 };
const paused = () => state === 'menu' && (page === 'pause' || trail.some(t => t[0] === 'pause'));
function toggleNv(on = !nv.on) { nv.set(on); sound.hit('tick'); $('hud').classList.toggle('nv', on); if (state === 'fly') say('', !on ? 'Night vision off' : world.clock.night > 0.4 ? 'Night vision on' : 'Night vision on. It is made for the dark, so daylight looks washed out', on && world.clock.night < 0.4 ? 3 : 1.6); }
function timeOfDay(dt) { // the clock stands still while the game is paused
  if (!paused()) world.clock.step(dt); const k = world.clock.night, was = dark; dark = dark ? k > 0.45 : k > 0.7;
  if (state === 'fly' && dark !== was) { if (cfg.nvauto && nv.on !== dark) toggleNv(dark); else if (dark && !nv.on && !told && sayT <= 0) { told = true; say('It is getting dark', `${key('nv')} switches night vision on`, 4); } }
  if (state === 'menu' && !paused() && page !== 'results' && nv.on) { nv.set(false); $('hud').classList.remove('nv'); }
  glow.amb = world.amb; glow.begin(k, nv.on);
}
function shine(dt, seen) { // everything that gives off light, once a frame. Combat and racing add their own in their views
  if (glow.on) {
    if (!racing()) { const low = attract.on || sim.crashed || sim.rpm < 0.03 || (spec.retract && sim.gear < 0.5) || !spec.gear?.length ? 0 : clamp((70 - sim.pos.y) / 25, 0, 1); beam.v += (low - beam.v) * Math.min(1, dt * 3); craftGlow(glow, model, seen, spec, { nav: true, beam: beam.v, t: clockT }); }
    if (mode === 'free' && !attract.on) { // the activities carry their own lights
      if (cfg.task === 'rings' && rings[T.n]?.visible) { const r = rings[T.n]; for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; r.localToWorld(tmp.set(Math.cos(a) * RING, Math.sin(a) * RING, 0)); glow.add(tmp.x, tmp.y, tmp.z, 1, 0.42, 0.16, 1.3); } if (rings[T.n + 1]) { const q = rings[T.n + 1]; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; q.localToWorld(tmp.set(Math.cos(a) * RING, Math.sin(a) * RING, 0)); glow.add(tmp.x, tmp.y, tmp.z, 0.5, 0.45, 0.36, 0.9); } } }
      else if (cfg.task === 'balloons') for (const b of balloons) { if (b.visible) { const c = b.children[0].material.color; glow.add(b.position.x, b.position.y, b.position.z, 0.25 + c.r * 0.6, 0.12 + c.g * 0.6, 0.06 + c.b * 0.6, 3.4); } }
      else if (cfg.task === 'spot') for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832; glow.add(spotAt.x + Math.cos(a) * 5.1, 0.15, spotAt.z + Math.sin(a) * 5.1, 1, 0.5, 0.2, 0.6); }
    }
  }
  if (lit !== glow.k) { lit = glow.k; for (const b of balloons) { const m = b.children[0].material; m.emissive.copy(m.color).multiplyScalar(lit * 0.5); } } if (racing()) trackView.update(world.day, glow);
  glow.finish(state === 'fly' || racing() ? dt : 0, racing() ? cam.position : seen.pos);
  const A = world.amb; pm.uniforms.amb.value.setRGB(A.r ** 0.4545, A.g ** 0.4545, A.b ** 0.4545); pm.uniforms.night.value = glow.k; pm.uniforms.hot.value = nv.on ? 1.2 : 0.25;
}

const win = new THREE.Vector4();
function draw(dt) {
  let Hp; const px = (h, c) => { pm.uniforms.k.value = h / (2 * Math.tan(c.fov * Math.PI / 360)); glow.scaleTo(pm.uniforms.k.value); };
  renderer.setViewport(0, 0, W, Ht); renderer.setScissorTest(false); Hp = nv.on ? nv.begin() : Ht * ratio; px(Hp, cam); renderer.clear(); renderer.shadowMap.autoUpdate = true; renderer.render(scene, cam);
  const on = state === 'fly' && !racing() && viewNow() === 'pilot' && cfg.inset && !sim.crashed && sim.pos.distanceTo(atSea() ? shipView.stand : PILOT) > 14; if ($('inset').hidden === on) $('inset').hidden = !on;
  if (on) { const w = Math.min(290, W * 0.4), h = w / 1.5; const post = atSea() ? shipView.stand : PILOT; zoomCam.position.copy(post); zoomCam.lookAt(sim.pos); zoomCam.fov = clamp(2 * Math.atan(spec.wing.span * 0.62 / sim.pos.distanceTo(post)) * 57.3, 0.2, 40); zoomCam.updateProjectionMatrix(); renderer.shadowMap.autoUpdate = false; renderer.setViewport(W - 16 - w, 16, w, h); renderer.setScissor(W - 16 - w, 16, w, h); renderer.setScissorTest(true); if (nv.on) nv.begin(win.set((W - 16 - w) / W, 16 / Ht, w / W, h / Ht)); renderer.clear(); px(Hp * h / Ht, zoomCam); renderer.render(scene, zoomCam); renderer.setScissorTest(false); }
  if (nv.on) { renderer.setViewport(0, 0, W, Ht); nv.end(dt, world.night); }
}

requestAnimationFrame(() => setTimeout(() => {
  world = buildWorld(renderer, scene, hi); scene.add(cam); glow.set('club', world.lamps); glow.set('ship', shipView.lights()); world.clock.set(cfg.tod, cfg.daylen); world.clock.jump(); for (const m of [ground.marks[0].material, raceView.glass]) world.unlit(m); resize(); sound.vol = cfg.volume; mount(); goHome(); $('boot').hidden = true;
  window.rcsim = { ship, shipView, world, glow, nv, toggleNv, draw, renderer, race, raceView, trackView, cam, get laps() { return laps; }, showResults, fight, mission, attract, obstacle, height, again, open, back, goHome, get page() { return page; }, get mode() { return mode; }, get sel() { return sel; }, get custom() { return custom; }, PLANES, change, get sim() { return sim; }, cfg, input, T, advance, step(sec) { for (let t = 0; t < sec; t += 1 / 60) { clockT += 1 / 60; advance(1 / 60); particles(1 / 60, clockT); if (racing()) raceView.update(1 / 60, cam.position); } }, place, setView, mount, fly, pause, get state() { return state; }, get debris() { return debris; } };
  requestAnimationFrame(t => { last = t; frame(t); });
}, 30));
