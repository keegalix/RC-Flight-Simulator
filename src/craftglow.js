// What an aircraft gives off in the dark: hot jet pipes, afterburner flames, wingtip lights and a landing light.
import * as THREE from 'three';
const p = new THREE.Vector3(), d = new THREE.Vector3(), m = new THREE.Matrix4(), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), Y = new THREE.Vector3(0, 1, 0);
const RED = [1, 0.1, 0.06], GREEN = [0.1, 1, 0.4], WHITE = [1, 0.95, 0.85];

// where the hot parts and lights sit on this model. Worked out once
function find(model, spec) {
  const pipes = [], w = spec.wing, half = w.span / 2; model.root.updateMatrixWorld(true); m.copy(model.root.matrixWorld).invert();
  model.root.traverse(o => { if (o.isMesh && o.geometry.type === 'CircleGeometry' && o.material.isMeshBasicMaterial && !o.material.transparent && o.scale.x !== 1) pipes.push({ p: new THREE.Vector3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(m), r: Math.max(o.scale.x, o.scale.y) }); });
  if (!pipes.length && spec.sound.type === 'jet') pipes.push({ p: model.smoke.clone(), r: 0.04 }); // for example a slit instead of a round pipe
  const engine = spec.sound.type === 'electric' || spec.handLaunch ? null : model.smoke.clone();
  return model.glows = { pipes, engine, tips: [-1, 1].map(s => new THREE.Vector3(s * half * 0.96, w.y + half * Math.tan(w.dihedral || 0), w.z0 + w.sweep * 0.96 + w.tip * 0.3)), tail: new THREE.Vector3(0, (spec.fin?.y || 0) * 0.4 + 0.02, model.smoke.z + 0.02), nose: new THREE.Vector3(0, -0.05, spec.gear?.[2]?.p[2] < 0 ? spec.gear[2].p[2] : w.z0 - 0.15) };
}
export function craftGlow(glow, model, sim, spec, { nav = false, beam = -1, t = 0, scale = 1 } = {}) {
  if (!glow.on) return; const G = model.glows || find(model, spec), at = v => p.copy(v).multiplyScalar(scale).applyQuaternion(sim.q).add(sim.pos), rpm = sim.crashed || sim.out ? 0 : clamp(sim.rpm ?? 0.7, 0, 1.2), burn = model.burner ? clamp((rpm - 0.86) / 0.12, 0, 1) : 0, nv = glow.nv;
  if (rpm > 0.05) {
    for (const q of G.pipes) {
      const r = q.r * scale, h = 0.25 + rpm * 0.5 + (nv ? 0.6 : 0); at(q.p); glow.add(p.x, p.y, p.z, h, h * (0.42 + burn * 0.2), h * (0.16 + burn * 0.2), r * (5 + rpm * 5 + burn * 6)); d.set(0, 0, 1).applyQuaternion(sim.q);
      if (burn > 0.05) { const j = 0.85 + Math.random() * 0.3; for (let i = 1; i < 4; i++) { const f = burn * j * (1.1 - i * 0.26); p.addScaledVector(d, r * 3.1); glow.add(p.x, p.y, p.z, f, f * 0.52, f * 0.22, r * (8 - i * 1.3)); } if (nav && q === G.pipes[0]) glow.put(p.x, p.y, p.z, 5.5, 0.75 * burn * j, 0.35 * burn * j, 0.12 * burn * j); }
    }
    if (!G.pipes.length && G.engine) { const h = 0.1 + rpm * 0.18 + (nv ? 0.5 : 0); at(G.engine); glow.add(p.x, p.y, p.z, h, h * 0.45, h * 0.2, 0.24 * scale); }
  }
  if (!nav || sim.crashed) return;
  const k = spec.swing, a = k ? k.max * clamp((sim.air.length() - k.v0) / (k.v1 - k.v0), 0, 1) : 0, near = nv ? 0.5 : 0.9; // swing wings carry their lights with them
  G.tips.forEach((v, i) => { const s = i ? 1 : -1; if (a) { d.copy(v); d.x -= s * k.x; d.z -= k.z; d.applyAxisAngle(Y, -s * a); d.x += s * k.x; d.z += k.z; at(d); } else at(v); glow.at(p, i ? GREEN : RED, 0.22, near); if ((t + 0.5) % 1.15 < 0.07) glow.at(p, WHITE, 0.55, 1); }); at(G.tail); glow.at(p, WHITE, 0.16, near * 0.7);
  if (beam > 0) { at(G.nose); glow.at(p, WHITE, 0.42, beam); glow.spot(p, d.set(0, -0.14, -1).applyQuaternion(sim.q), 0.8 * beam, 42, 0.9); }
}
