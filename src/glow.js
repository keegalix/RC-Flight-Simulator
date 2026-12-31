// Things that shine in the dark: soft halos (all drawn in one go) and a few cheap lights that every toon material understands.
// In daylight none of this is drawn and the extra light code is skipped.
import * as THREE from 'three';
const MAX = 1500, NL = 12, FLASH = 24, clamp = (x, a, b) => Math.min(b, Math.max(a, x));

// ---- lights: added once to the shared toon shader, so no material has to be rebuilt when a lamp or a muzzle flash comes on.
// nl[0] = number of lamps, spot strength, spot cosine. nl[1], nl[2] = the spot. Then position and reach, then colour, for each lamp. All in camera space
const nl = new Float32Array((3 + NL * 2) * 4), LIB = THREE.ShaderLib.toon;
LIB.uniforms.nl = { value: nl };
LIB.fragmentShader = LIB.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec4 nl[${3 + NL * 2}];`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  if (nl[0].x + nl[0].y > 0.) { vec3 lq = vec3(0.), lp = -vViewPosition;
    if (nl[0].y > 0.) { vec3 v = nl[1].xyz - lp; float d = length(v); v /= max(d, .001); float c = dot(-v, nl[2].xyz), f = max(0., 1. - d / nl[1].w) * smoothstep(.25, .9, d); lq += vec3(1., .93, .76) * nl[0].y * f * f * smoothstep(nl[0].z, nl[0].z + .1, c) * (.5 + .5 * smoothstep(-.1, .4, dot(normal, v))); }
    for (int i = 0; i < ${NL}; i++) { if (float(i) >= nl[0].x) break; vec3 v = nl[3 + i].xyz - lp; float q = dot(v, v) / (nl[3 + i].w * nl[3 + i].w); if (q > 1.) continue; q = 1. - q; lq += nl[${3 + NL} + i].rgb * q * q * (.3 + .7 * smoothstep(-.15, .35, dot(normal, normalize(v)))); }
    reflectedLight.directDiffuse += lq * diffuseColor.rgb; }`);

const v = new THREE.Vector3();
export class Glow {
  constructor(scene) {
    this.scene = scene; this.k = 0; this.nv = false; this.amb = new THREE.Color(1, 1, 1); this.n = 0; this.pos = new Float32Array(MAX * 3); this.col = new Float32Array(MAX * 3); this.size = new Float32Array(MAX); this.lamps = []; this.sets = new Map();
    const g = this.geo = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); g.setAttribute('c', new THREE.BufferAttribute(this.col, 3)); g.setAttribute('size', new THREE.BufferAttribute(this.size, 1)); for (const a in g.attributes) g.attributes[a].setUsage(THREE.DynamicDrawUsage);
    this.mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { k: { value: 500 }, gain: { value: 1 } },
      // one right in front of the lens fades away instead of filling the screen. The halo is tested a little nearer than it is, so the thing it belongs to does not cut it in half
      vertexShader: 'attribute vec3 c; attribute float size; uniform float k,gain; varying vec3 q; void main(){ vec4 m=modelViewMatrix*vec4(position,1.); float s=size*k/max(-m.z,.05),p=clamp(s,2.6,420.); q=c*gain*clamp(s/p+.35*step(s,p-.001),0.,1.)*(1.-smoothstep(420.,1300.,s)); gl_Position=projectionMatrix*m; vec4 b=projectionMatrix*vec4(m.xyz*(1.-min(.5,size*.6/max(length(m.xyz),.01))),1.); gl_Position.z=b.z/b.w*gl_Position.w; gl_PointSize=p; }',
      fragmentShader: 'varying vec3 q; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.)discard; float h=1.-d; h*=h; float core=smoothstep(.3,.08,d); gl_FragColor=vec4(q*(h*h*.6+h*.12)+mix(q,vec3(max(q.r,max(q.g,q.b))),.65)*core,1.); }' });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = 6; this.points.visible = false; scene.add(this.points);
    this.fl = Array.from({ length: FLASH }, () => ({ t: 0, life: 1, p: new THREE.Vector3(), c: [1, 1, 1], size: 1, reach: 0 })); this.fi = 0;
    this.near = Array.from({ length: NL + 1 }, () => ({ d: 0, l: null })); this.count = 0; this.w = new Float32Array(NL * 7); this.spotP = new THREE.Vector3(); this.spotD = new THREE.Vector3(0, 0, -1); this.spotK = 0; this.spotR = 30; this.spotC = 0.85; this.ds = Array(NL + 1);
    scene.onBeforeRender = (r, s, cam) => this.toView(cam);
  }
  get on() { return this.k > 0.01; }
  begin(night, nv) { this.k = nv ? Math.max(night, 0.75) : night; this.nv = nv; this.n = 0; this.spotK = 0; this.count = 0; }
  // a halo: place, colour (may be brighter than 1 for something hot), width in metres
  add(x, y, z, r, g, b, size) { if (this.n >= MAX || this.k < 0.01) return; const i = this.n++, j = i * 3, k = this.k; this.pos[j] = x; this.pos[j + 1] = y; this.pos[j + 2] = z; this.col[j] = r * k; this.col[j + 1] = g * k; this.col[j + 2] = b * k; this.size[i] = size; }
  at(p, c, size, k = 1) { this.add(p.x, p.y, p.z, c[0] * k, c[1] * k, c[2] * k, size); }
  // a short burst of light. reach is how far it lights up the surroundings, 0 for not at all
  flash(p, c, size, life, reach = 0) { if (this.k < 0.01) return; const f = this.fl[this.fi = (this.fi + 1) % FLASH]; f.p.copy(p); f.c = c; f.size = size; f.t = f.life = life; f.reach = reach; }
  // lamps that stay put, as [x, y, z, reach, r, g, b, halo size]. A set can be swapped or taken away by name
  set(name, list) { if (list) this.sets.set(name, list); else this.sets.delete(name); this.lamps = [...this.sets.values()].flat(); }
  spot(p, d, k, reach, cone) { this.spotP.copy(p); this.spotD.copy(d).normalize(); this.spotK = k * this.k; this.spotR = reach; this.spotC = cone; }
  // a light for this frame only
  put(x, y, z, reach, r, g, b) { if (this.count >= NL) return; const i = this.count++ * 7, w = this.w; w[i] = x; w[i + 1] = y; w[i + 2] = z; w[i + 3] = reach; w[i + 4] = r * this.k; w[i + 5] = g * this.k; w[i + 6] = b * this.k; }
  finish(dt, focus) {
    const k = this.k;
    for (const f of this.fl) { if (f.t <= 0) continue; const a = (f.t / f.life) ** 1.4; this.at(f.p, f.c, f.size * (1.15 - 0.3 * a), a); if (f.reach && this.count < 8) this.put(f.p.x, f.p.y, f.p.z, f.reach, f.c[0] * a * 0.8, f.c[1] * a * 0.8, f.c[2] * a * 0.8); f.t -= dt; }
    if (k > 0.01 && this.lamps.length) { // the nearest few really light things up. The last of them fades, so none pops in or out
      const N = this.near, room = NL - this.count; let n = 0;
      for (const l of this.lamps) { if (l[7]) this.add(l[0], l[1], l[2], l[4], l[5], l[6], l[7]); if (!l[3]) continue; const d = Math.max(0.1, Math.hypot(l[0] - focus.x, l[1] - focus.y, l[2] - focus.z) - l[3] * 2); let i = n; if (n <= room) n++; else if (d >= N[room].d) continue; else i = room; while (i > 0 && N[i - 1].d > d) { N[i].d = N[i - 1].d; N[i].l = N[i - 1].l; i--; } N[i].d = d; N[i].l = l; }
      const edge = n > room ? N[room].d : Infinity; for (let i = 0; i < Math.min(n, room); i++) { const l = N[i].l, a = (edge === Infinity ? 1 : clamp((edge - N[i].d) / (edge * 0.3), 0, 1)); this.put(l[0], l[1], l[2], l[3], l[4] * a, l[5] * a, l[6] * a); }
    }
    const g = this.geo, n = this.n; this.points.visible = n > 0; g.setDrawRange(0, n); if (n) for (const a in g.attributes) { const q = g.attributes[a]; q.clearUpdateRanges(); q.addUpdateRange(0, n * q.itemSize); q.needsUpdate = true; } this.mat.uniforms.gain.value = this.nv ? 1.6 : 1;
  }
  scaleTo(px) { this.mat.uniforms.k.value = px; }
  toView(cam) {
    nl[0] = this.count; nl[1] = this.spotK; nl[2] = this.spotC; const M = cam.matrixWorldInverse;
    if (this.spotK > 0) { v.copy(this.spotP).applyMatrix4(M).toArray(nl, 4); nl[7] = this.spotR; v.copy(this.spotD).transformDirection(M).toArray(nl, 8); }
    for (let i = 0; i < this.count; i++) { const w = this.w, j = i * 7; v.fromArray(w, j).applyMatrix4(M).toArray(nl, (3 + i) * 4); nl[(3 + i) * 4 + 3] = w[j + 3]; const c = (3 + NL + i) * 4; nl[c] = w[j + 4]; nl[c + 1] = w[j + 5]; nl[c + 2] = w[j + 6]; }
  }
}
