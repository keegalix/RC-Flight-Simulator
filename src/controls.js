// Controller profiles: what each button does, in free flight, in combat and at the wheel. No browser code here, so it can be tested headless.
export const NAMES = ['A', 'B', 'X', 'Y', 'LB', 'RB', 'LT', 'RT', 'View', 'Menu', 'Left stick click', 'Right stick click', 'D-pad up', 'D-pad down', 'D-pad left', 'D-pad right'];
export const btnName = i => i == null ? 'Not set' : NAMES[i] || `Button ${i + 1}`;
const PAUSE = 9, RT = 7;

// action: [id, what it does, keyboard code, key name]
export const ACTIONS = {
  fight: [['fire', 'Fire', 'Space', 'Space'], ['flare', 'Drop flares', 'KeyF', 'F'], ['swap', 'Switch weapon', 'KeyQ', 'Q'], ['next', 'Next target', 'KeyE', 'E'], ['prev', 'Previous target', 'KeyZ', 'Z'], ['recover', 'Hold to recover from trouble', 'KeyV', 'V'], ['rates', 'Low or high rates', 'KeyG', 'G'], ['view', 'Change view', 'KeyC', 'C'], ['nv', 'Night vision', 'KeyN', 'N'], ['restart', 'Hold to restart', 'KeyR', 'R']],
  race: [['hand', 'Handbrake', 'Space', 'Space'], ['reset', 'Put me back on the track', 'KeyE', 'E'], ['back', 'Look back', 'KeyQ', 'Q'], ['view', 'Change view', 'KeyC', 'C'], ['horn', 'Horn', 'KeyH', 'H'], ['nv', 'Night vision', 'KeyN', 'N'], ['restart', 'Hold to restart', 'KeyR', 'R']],
  free: [['brake', 'Wheel brakes, or air brakes in flight', 'KeyB', 'B'], ['gear', 'Landing gear', 'KeyL', 'L'], ['recover', 'Hold to recover from trouble', 'Space', 'Space'], ['smoke', 'Smoke', 'KeyX', 'X'], ['flaps', 'Flaps', 'KeyF', 'F'], ['rates', 'Low or high rates', 'KeyG', 'G'], ['air', 'Start in the air', 'KeyT', 'T'], ['view', 'Change view', 'KeyC', 'C'], ['nv', 'Night vision', 'KeyN', 'N'], ['restart', 'Launch, or hold to reset', 'KeyR', 'R'], ['trimUp', 'Trim nose down'], ['trimDown', 'Trim nose up'], ['trimLeft', 'Trim left'], ['trimRight', 'Trim right']],
};
// everything a profile holds besides its buttons
export const FIELDS = { throttle: ['hold', 'trigger', 'direct'], mode: [1, 2, 3, 4], invert: [false, true], expo: [0, 20, 35, 50, 70], deadzone: [3, 6, 10, 16], rumble: [true, false] };
const base = { throttle: 'hold', mode: 2, invert: false, expo: 35, deadzone: 6, rumble: true }, trims = { trimUp: 12, trimDown: 13, trimLeft: 14, trimRight: 15 }, race = { hand: 0, reset: 2, back: 5, view: 1, horn: 3, nv: 4, restart: 8 }; // RT drives, LT brakes, always

export const PRESETS = [
  // both thumbs stay on the sticks: everything urgent is on a trigger or bumper. Recover flies for you, so it can sit under the thumb
  { id: 'standard', name: 'Standard', ...base, map: {
    fight: { fire: 7, flare: 6, swap: 4, next: 5, prev: 2, recover: 0, rates: 3, nv: 12, view: 1, restart: 8 },
    free: { brake: 6, recover: 0, smoke: 7, flaps: 5, rates: 4, air: 3, nv: 10, view: 1, restart: 8, gear: 2, ...trims }, race } },
  { id: 'trigger', name: 'Trigger throttle', ...base, throttle: 'trigger', map: {
    fight: { fire: 5, flare: 6, swap: 4, next: 2, prev: 3, recover: 0, rates: 12, nv: 13, view: 1, restart: 8 },
    free: { brake: 6, recover: 0, smoke: 2, flaps: 5, rates: 4, air: 3, nv: 10, view: 1, restart: 8, gear: 11, ...trims }, race } },
  // as it was up to version 1.1
  { id: 'classic', name: 'Classic', ...base, map: {
    fight: { fire: 7, flare: 6, swap: 2, next: 3, prev: 14, recover: 4, rates: 11, nv: 12, view: 1, restart: 0 },
    free: { brake: 6, recover: 4, smoke: 2, flaps: 3, rates: 5, air: 8, nv: 10, view: 1, restart: 0, gear: 7, ...trims }, race } },
];
export const builtIn = p => PRESETS.includes(p), MAX = 12;
export const cleanName = s => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, 24);

export function copyOf(p, list, name) {
  let n = 1; const taken = q => [...PRESETS, ...list].some(o => o.name === q); while (taken(`My profile ${n}`)) n++;
  let id = 1; while (list.some(o => o.id === 'c' + id)) id++;
  return { ...structuredClone(p), id: 'c' + id, name: name || `My profile ${n}` };
}
// Give an action a button. If something else had it, the two trade places, so nothing ever ends up on the same button twice.
export function assign(p, set, action, btn) {
  if (btn === PAUSE) return { error: 'Menu always pauses the game' };
  if (set === 'race' && (btn === RT || btn === 6)) return { error: 'RT and LT are always throttle and brake' };
  if (btn === RT && p.throttle === 'trigger') return { error: 'RT is the throttle in this profile' };
  const m = p.map[set], other = Object.keys(m).find(a => a !== action && m[a] === btn); if (other) m[other] = m[action]; m[action] = btn;
  return { swapped: other && ACTIONS[set].find(a => a[0] === other)[1] };
}
// when RT becomes the throttle, whatever was on it moves to the handiest free button
export function freeTrigger(p) {
  if (p.throttle !== 'trigger') return;
  for (const m of Object.values(p.map)) for (const a in m) if (m[a] === RT) m[a] = [5, 4, 2, 3, 0, 11, 10, 12, 13, 14, 15, 8].find(b => !Object.values(m).includes(b)) ?? null;
}
// Saved profiles come from disk, so check every value and fall back to Standard's
export function clean(raw) {
  if (!Array.isArray(raw)) return []; const out = [];
  for (const r of raw.slice(0, MAX)) {
    if (!r || typeof r !== 'object' || !/^c\d+$/.test(r.id) || out.some(o => o.id === r.id)) continue; const p = structuredClone(PRESETS[0]); p.id = r.id; p.name = cleanName(r.name) || 'My profile';
    for (const k in FIELDS) if (FIELDS[k].includes(r[k])) p[k] = r[k];
    for (const set in p.map) { const m = p.map[set], used = new Set(), src = r.map?.[set] || m; for (const a in m) { const b = src[a]; m[a] = Number.isInteger(b) && b >= 0 && b < 32 && b !== PAUSE && !used.has(b) ? b : null; if (m[a] != null) used.add(m[a]); }
      for (const a in m) if (!(a in src)) { const b = PRESETS[0].map[set][a]; m[a] = used.has(b) ? null : b; if (m[a] != null) used.add(m[a]); } // actions added since the profile was saved
      if (set === 'race') for (const a in m) if (m[a] === 6 || m[a] === RT) m[a] = null; }
    freeTrigger(p); out.push(p);
  }
  return out;
}
