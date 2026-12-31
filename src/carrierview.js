// What you see of the bay and the aircraft carrier: water, hull, deck, tower, catapult, wires, landing lights and the approach display. The rules are in carrier.js.
import * as THREE from 'three';
import { toon, facet, PAL } from './style.js';
import { Kit, loft, tint } from './kit.js';
import { SEA, terrain } from './world.js';
import { SHIP, DECK, PORT, STAR, WIRES, STRIP, CATS, PARKED, COURSE, edge, toWorld } from './carrier.js';
const clamp = (x, a, b) => Math.min(b, Math.max(a, x)), V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), mix = (a, b, t) => a + (b - a) * t, sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const FONT = '"Barlow Condensed","Avenir Next Condensed","Arial Narrow",sans-serif', p1 = V(), p2 = V(), p3 = V(), sa = Math.sin(SHIP.angle), ca = Math.cos(SHIP.angle), UP = V(0, 1, 0), Z = V(0, 0, 1);
const onStrip = (u, v = 0) => [STRIP.x - sa * u + ca * v, STRIP.z - ca * u - sa * v]; // a place on the landing strip in ship axes
export const far = (d, units) => units === 'metric' ? d < 1000 ? `${Math.round(d)} m` : `${(d / 1000).toFixed(1)} km` : d < 1000 ? `${Math.round(d * 3.281)} ft` : `${(d / 1609).toFixed(1)} mi`;
const GREY = '#8b989a', DARK = '#6d7c81', TOWER = '#b3bbb1', INK = '#2c3436', PLATE = '#575f5c';

// ---- the water. One flat sheet: colour by depth, slow facets, foam along the shore and round the ship
export class SeaView {
  constructor(scene) {
    const { size, n, h } = terrain, w = n + 1, d = new Uint8Array(w * w); for (let i = 0; i < d.length; i++) d[i] = clamp((SEA - h[i] + 3) / 12, 0, 1) * 255; const map = new THREE.DataTexture(d, w, w, THREE.RedFormat); map.magFilter = map.minFilter = THREE.LinearFilter; map.unpackAlignment = 1; map.needsUpdate = true;
    this.ship = { value: new THREE.Vector4(SHIP.x, SHIP.z, Math.cos(SHIP.h), Math.sin(SHIP.h)) }; this.t = { value: 0 }; const c = s => ({ value: new THREE.Color(s) }), u = { st: this.t, sm: { value: map }, deepC: c('#3f858f'), shoalC: c('#8cc3b4'), foamC: c('#fbf3df'), ship: this.ship }, m = toon({ color: '#ffffff' });
    m.onBeforeCompile = s => {
      Object.assign(s.uniforms, u); s.vertexShader = 'varying vec2 wxz;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n wxz=(modelMatrix*vec4(transformed,1.)).xz;');
      s.fragmentShader = `varying vec2 wxz; uniform sampler2D sm; uniform float st; uniform vec3 deepC,shoalC,foamC; uniform vec4 ship;
        float sh1(vec2 p){ p=fract(p*vec2(.1031,.1030)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
        vec2 tri(vec2 p){ p=vec2(p.x-p.y*.577,p.y*1.1547); vec2 i=floor(p),f=p-i; i=i*2.+vec2(step(1.,f.x+f.y),0.); return vec2(sh1(i),sh1(i+57.)); }
      ` + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float far=length(vViewPosition), dep=max(abs(wxz.x),abs(wxz.y))>${(size / 2 - 8).toFixed(1)}?9.:texture2D(sm,((wxz+${(size / 2).toFixed(1)})/${(size / n).toFixed(1)}+.5)/${w.toFixed(1)}).r*12.-3.;
        vec2 L=wxz-ship.xy; L=vec2(ship.z*L.x+ship.w*L.y,ship.z*L.y-ship.w*L.x); vec2 flow=vec2(L.x,L.y-st*2.4);
        vec2 a=tri(flow/7.),b=tri(flow/38.); float wa=sin(st*(.5+a.y)+a.x*6.28), near=1./(1.+far*far/52000.), mid=1./(1.+far*far/900000.);
        vec3 sea=mix(shoalC,deepC,smoothstep(-.2,5.5,dep)); sea*=1.+wa*.085*near+(b.x-.5)*.13*mid; vec2 cr=tri(flow/vec2(3.4,1.5)); sea=mix(sea,foamC,step(.955,cr.x)*smoothstep(.2,1.,sin(st*.8+cr.y*6.28))*.34*near);
        float foam=smoothstep(.62,.3,dep+.22*sin(st*.7+(wxz.x-wxz.y)*.045)+(a.x-.5)*.25); foam=max(foam,smoothstep(.40,.47,abs(fract(dep*.5+st*.13)-.5))*smoothstep(2.9,.7,dep)*.55);
        if(abs(L.x)<70.&&L.y>-60.&&L.y<420.){ vec2 f=tri(vec2(flow.x,L.y-st*4.5)/vec2(1.7,3.2)); float ax=abs(L.x),s=L.y+48.;
          float hull=6.5*smoothstep(-52.,-20.,L.y),q=ax-hull; if(L.y>-50.&&L.y<51.){ foam=max(foam,smoothstep(1.5+f.x*1.2,.3,q)*(.55+.45*f.y)); sea*=1.-.35*smoothstep(7.,0.,q); }
          float arm=1.+s*.24+.6*sin(s*.2); if(s>0.) foam=max(foam,smoothstep(.5+s*.012,.1,abs(ax-arm)-f.x*.9)*exp(-s/62.)*.9*step(.25,f.y));
          float r=L.y-49.; if(r>0.){ float wd=6.+r*.07; foam=max(foam,smoothstep(wd,wd-2.5,ax+f.x*2.)*exp(-r/110.)*(.42+.5*step(.42+.3*(1.-exp(-r/60.)),f.x))); } }
        diffuseColor.rgb=mix(sea,foamC,clamp(foam,0.,1.));`);
    };
    const x0 = 300, x1 = 7200, zz = 7000; this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, zz * 2, 24, 48).rotateX(-Math.PI / 2), m); this.mesh.position.set((x0 + x1) / 2, SEA, 0); this.mesh.frustumCulled = false; this.mesh.renderOrder = -2; scene.add(this.mesh);
  }
  moor() { this.ship.value.x = SHIP.x; this.ship.value.y = SHIP.z; } // the wake goes where the ship is
  update(t) { this.t.value = t % 3600; }
}

// ---- parts of the ship
const slab = (pts, y, t, c) => tint(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: t, bevelEnabled: false }).rotateX(-Math.PI / 2).translate(0, y, 0), c);
const quad = (x0, z0, x1, z1, w, c, y = 0.02) => { const a = Math.hypot(x1 - x0, z1 - z0), g = new THREE.PlaneGeometry(w, a).rotateX(-Math.PI / 2).rotateY(Math.atan2(x1 - x0, z1 - z0)).translate((x0 + x1) / 2, y, (z0 + z1) / 2); return tint(g, c); };
const put = (l, x, y, z, r, k = 1) => l.map(g => g.scale(k, k, k).rotateY(r).translate(x, y, z));
const jet = c => { // a small parked jet with its wings swept, nose towards -z
  const k = new Kit(), d = '#59666c', R = [[-0.85, 0.02, 0.02], [-0.62, 0.07, 0.07], [-0.3, 0.12, 0.11], [0.15, 0.15, 0.1], [0.62, 0.12, 0.08]].map(([z, w, h]) => [[0, h * 1.1], [w, h * 0.4], [w, -h * 0.6], [0, -h], [-w, -h * 0.6], [-w, h * 0.4]].map(([x, y]) => [x, y, z])); k.add(loft(R, () => c, { wrap: true }));
  k.ball(0.055, 0.07, 0.2, 0, 0.1, -0.4, '#3f6168', 7); for (const s of [-1, 1]) { k.add(slab([[s * 0.1, -0.12], [s * 0.42, 0.36], [s * 0.42, 0.46], [s * 0.1, 0.34]], 0.01, 0.02, d)); k.add(slab([[s * 0.1, 0.44], [s * 0.36, 0.66], [s * 0.36, 0.74], [s * 0.1, 0.68]], 0, 0.018, d)); k.add(slab([[0.08, 0.36], [0.38, 0.62], [0.38, 0.74], [0.08, 0.68]], 0, 0.018, c).rotateZ(Math.PI / 2 - s * 0.12).translate(s * 0.1, 0, 0)); k.drum(0.055, 0.05, s * 0.14, -0.2, 0.1, PAL.ink, 'x', 8); k.box(0.02, 0.12, 0.02, s * 0.12, -0.12, 0.1, '#d9cbb0'); k.drum(0.06, 0.06, s * 0.06, 0, 0.64, PAL.ink, 'z', 8); } k.drum(0.045, 0.04, 0, -0.21, -0.45, PAL.ink, 'x', 8).box(0.02, 0.14, 0.02, 0, -0.13, -0.45, '#d9cbb0');
  return k.l;
};
const sailor = (shirt, arm = 0) => { const k = new Kit(); k.box(0.055, 0.15, 0.06, -0.035, 0.075, 0, '#33404a').box(0.055, 0.15, 0.06, 0.035, 0.075, 0, '#33404a').box(0.15, 0.14, 0.09, 0, 0.215, 0, shirt).ball(0.042, 0.05, 0.045, 0, 0.32, -0.006, '#d9a77f', 7).ball(0.052, 0.045, 0.052, 0, 0.345, 0.004, shirt, 7); for (const s of [-1, 1]) arm ? k.box(0.035, 0.15, 0.035, s * 0.12, 0.31, 0, shirt, 0, 0, s * -0.5) : k.box(0.035, 0.14, 0.04, s * 0.095, 0.2, 0, shirt); return k.l; };
const tug = () => { const k = new Kit(); k.box(0.42, 0.15, 0.66, 0, 0.15, 0, PAL.mustard).box(0.36, 0.1, 0.22, 0, 0.27, 0.18, INK).box(0.42, 0.04, 0.05, 0, 0.24, -0.3, PAL.cream); for (const s of [-1, 1]) for (const z of [-0.2, 0.2]) k.drum(0.085, 0.07, s * 0.2, 0.085, z, INK, 'x', 8); return k.l; };
const SEG = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }, digit = (n, x, z, w, h, t) => [...SEG[n]].map(s => ({ a: [x, z, x + w, z], d: [x, z + h, x + w, z + h], g: [x, z + h / 2, x + w, z + h / 2], f: [x, z, x, z + h / 2], e: [x, z + h / 2, x, z + h], b: [x + w, z, x + w, z + h / 2], c: [x + w, z + h / 2, x + w, z + h] })[s]).map(([a, b, c, d]) => { const l = Math.hypot(c - a, d - b), e = t / 2 / l; return quad(a - (c - a) * e, b - (d - b) * e, c + (c - a) * e, d + (d - b) * e, t, PAL.cream); }); // block numbers from bars

function hull() {
  const zs = [50, 46, 34, 28, 24, 10, -2, -4, -8, -13, -22, -30, -38, -44, -50], wl = z => 6.3 * (1 - sm(-14, -50, z)) * (1 - 0.14 * sm(36, 50, z)) + 0.15;
  const rings = zs.map(z => { const l = edge(PORT, z), r = edge(STAR, z), w = wl(z), k = sm(-18, -50, z), at = (x, y) => [x, y, z + k * Math.max(0, -y - 0.9) * 0.62]; return [[l, 0], [l, -1], [-mix(w, -l, 0.4), -2.7], [-w, -4.6], [-w * 0.98, -6.1], [-w * 0.95, -8.6], [w * 0.95, -8.6], [w * 0.98, -6.1], [w, -4.6], [mix(w, r, 0.4), -2.7], [r, -1], [r, 0]].map(p => at(...p)); });
  const paint = (j, y) => y < -6.05 ? '#8a4230' : y > -1.05 ? '#9aa5a3' : j === 1 || j === 9 ? DARK : GREY, end = R => loft([0, 1, 2, 3, 4, 5].map(j => [R[j], R[R.length - 1 - j]]), (j, i, x, y) => paint(j, y), { caps: false }); // plates across the stern and the bow, in the same bands as the sides, right up to the deck
  return [loft(rings, (i, j, x, y) => paint(j, y), { caps: false }), end(rings[0]), end(rings.at(-1))];
}
function body() {
  const k = new Kit(); for (const g of hull()) k.add(g); const deck = new THREE.ShapeGeometry(new THREE.Shape([...PORT, ...STAR.slice().reverse()].map(([z, x]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, 0.001, 0); k.add(tint(deck, PLATE));
  // hangar doors, rows of portholes, stairs of the side, boats
  for (const z of [26, 33]) k.box(0.3, 2, 5.4, edge(STAR, z) * 0.93, -2.1, z, INK); k.box(0.3, 2, 6, 11, -2.1, -0.6, INK); for (let z = 40; z > -34; z -= 2.6) for (const s of [-1, 1]) if (!(s > 0 && z > -5)) k.box(0.12, 0.32, 0.32, s * 6.36 * (z < -14 ? 1 - sm(-14, -50, z) : 1), -4.4, z, '#3b484c'); k.box(8, 2.2, 0.3, 0, -3, 50.05, INK).box(9.5, 0.18, 0.5, 0, -4.2, 50.2, '#9aa5a3').box(8.6, 0.2, 0.4, 0, -1.82, 50.1, '#9aa5a3'); for (const x of [-4.2, 4.2]) k.box(0.22, 2.4, 0.4, x, -3, 50.1, '#9aa5a3'); for (let x = -3; x < 3.1; x += 1.5) k.box(0.08, 2.1, 0.1, x, -3, 50.22, '#46565b'); // the door in the stern
  for (const [x, z] of [[-9.6, 14], [-9.8, 8], [-9.8, 2]]) k.ball(0.55, 0.42, 1.5, x, -2.6, z, PAL.orange, 7);
  // safety nets and a rounded edge round the deck
  for (const [l, s] of [[PORT, -1], [STAR, 1]]) for (let i = 0; i < l.length - 1; i++) { const [z0, x0] = l[i], [z1, x1] = l[i + 1], n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / 3.4)); for (let j = 0; j < n; j++) { const a = (j + 0.08) / n, b = (j + 0.92) / n, A = [mix(x0, x1, a), mix(z0, z1, a)], B = [mix(x0, x1, b), mix(z0, z1, b)], dx = B[1] - A[1], dz = A[0] - B[0], L = Math.hypot(dx, dz) || 1, ox = Math.abs(dx / L) * s * 0.85, oz = z0 > 45 && z1 > 45 ? 0.2 : 0; const g = new THREE.BufferGeometry(), q = [[...A, -0.12], [...B, -0.12], [B[0] + ox, B[1] + oz, -0.32], [A[0] + ox, A[1] + oz, -0.32]].map(([x, z, y]) => [x, y, z]); g.setAttribute('position', new THREE.Float32BufferAttribute([...q[0], ...q[1], ...q[2], ...q[0], ...q[2], ...q[3]], 3)); k.add(tint(g, '#454f50')); } }
  for (let z = 44; z > 26; z -= 2.2) k.drum(0.28, 0.75, edge(STAR, z) + 0.35, -0.5, z, PAL.cream, 'z', 8); // life rafts
  // the tower: blocks, bridge, funnel, mast
  k.box(3, 5.2, 14.6, 11.7, 2.6, 12.5, TOWER).box(3.2, 0.2, 15, 11.7, 5.3, 12.5, '#8f9992').box(2.6, 1.9, 8, 11.7, 6.3, 10.5, TOWER).box(3.3, 1.5, 4.6, 11.6, 7.9, 8.6, '#c3c9bd').box(3.6, 0.18, 5, 11.6, 8.74, 8.6, '#8f9992').box(2.2, 2.6, 3.2, 11.9, 6.5, 16.6, '#5a6568').box(2.3, 0.3, 3.4, 11.9, 7.9, 16.6, INK).box(1.7, 0.8, 1.6, 11.7, 9.2, 10, TOWER);
  k.box(3.6, 0.12, 6, 11.5, 3.4, 6.6, '#8f9992').box(3.5, 0.12, 4, 11.5, 5.5, 16.8, '#8f9992'); for (const y of [1.3, 3.9]) for (let z = 7; z < 20; z += 1.5) k.box(0.08, 0.42, 0.55, 10.17, y, z, '#46565b'); for (const y of [1.3, 3.9]) for (let z = 6.4; z < 19; z += 1.5) k.box(0.08, 0.42, 0.55, 13.23, y, z, '#46565b'); k.box(3.2, 0.1, 0.1, 11.7, 2.6, 19.95, '#8f9992').box(1.2, 2.2, 0.1, 11.7, 1.1, 19.85, '#46565b').box(0.12, 0.12, 14.8, 13.3, 2.6, 12.5, '#8f9992'); k.box(0.1, 1.1, 0.6, 10.16, 0.6, 9.6, '#46565b').box(0.1, 1.1, 0.6, 10.16, 0.6, 15.6, '#46565b');
  for (let z = 6.8; z < 11; z += 0.72) { k.box(0.08, 0.62, 0.58, 9.92, 8.05, z, '#38484d'); k.box(0.08, 0.62, 0.58, 13.28, 8.05, z, '#38484d'); } for (let x = 10.35; x < 13; x += 0.78) k.box(0.62, 0.62, 0.08, x, 8.05, 6.27, '#38484d');
  k.rod([11.7, 9.4, 10.5], [11.7, 15.2, 10.5], 0.13, '#8f9992').rod([10.3, 9, 11.4], [11.7, 13, 10.5], 0.07, '#8f9992').rod([13, 9, 11.4], [11.7, 13, 10.5], 0.07, '#8f9992').box(2.6, 0.1, 0.1, 11.7, 13, 10.5, '#8f9992').box(1.8, 0.08, 0.08, 11.7, 14.2, 10.5, '#8f9992').ball(0.42, 0.45, 0.42, 11.7, 11.4, 10.5, PAL.cream, 8).ball(0.5, 0.55, 0.5, 12, 8.9, 14.2, PAL.cream, 8);
  for (const [x, z] of [[9.3, -30], [10.6, 40], [-10.2, 44]]) k.rod([x, -0.4, z], [x + Math.sign(x) * 0.9, 4.2, z], 0.05, '#8f9992'); for (const v of [[10.14, 1]]) { const g = [...digit(4, 0, 0, 0.8, 1.5, 0.28), ...digit(2, 1.3, 0, 0.8, 1.5, 0.28)]; for (const q of g) k.add(q.rotateX(Math.PI / 2).rotateY(-Math.PI / 2).translate(v[0], 7.35 - 2.4, 11.4)); for (const q of [...digit(4, 0, 0, 0.8, 1.5, 0.28), ...digit(2, 1.3, 0, 0.8, 1.5, 0.28)]) k.add(q.rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(13.26, 7.35 - 2.4, 14)); }
  k.box(1.3, 0.24, 1.3, -12, -0.2, 25.6, GREY).box(1.7, 0.2, 4.2, -10.6, -0.12, 20, GREY).rod([-11.4, 0, 18.2], [-11.4, 0.75, 18.2], 0.03, PAL.cream).rod([-11.4, 0, 21.8], [-11.4, 0.75, 21.8], 0.03, PAL.cream).rod([-11.4, 0.72, 18.2], [-11.4, 0.72, 21.8], 0.03, PAL.cream); // stands for the landing lights and for you
  const cols = ['#a9b1ae', '#97a3a6', '#b7b9ae']; PARKED.forEach(([x, z, r], i) => put(jet(cols[i % 3]), x, 0.25, z, r).forEach(g => k.add(g))); for (const [x, z, r] of [[9, 27.4, 0.4], [8.6, -13.4, 2], [9.2, 22.6, 1.2]]) put(tug(), x, 0, z, r).forEach(g => k.add(g));
  for (const [x, z, c, r, a] of [[1.5, -13.4, PAL.mustard, -1.4, 1], [1.2, -11.8, '#4e8a5c', -1.6, 0], [6.3, -10.6, '#4e8a5c', 1.7, 0], [6.6, -9.4, PAL.cream, 1.3, 0], [8.6, 25.4, PAL.mustard, 0.6, 1], [6.6, 33.2, '#a2432b', 1.2, 0], [6.3, 38, '#5a6ea5', 1, 0], [9.6, 1.9, '#5a6ea5', 2, 0], [9.3, 3, '#7a5a9a', 1.2, 0], [8.8, -15.6, '#7a5a9a', -0.6, 0], [-9.9, 21.2, PAL.cream, -2.8, 1], [-10.3, 18.8, PAL.cream, -2.9, 0], [9.5, 17, '#a2432b', 1, 0], [9.6, 17.6, '#a2432b', -1, 0], [-6, -37, '#4e8a5c', -0.6, 0]]) put(sailor(c, a), x, 0, z, r).forEach(g => k.add(g));
  for (const u of WIRES) for (const s of [-1, 1]) { const [x, z] = onStrip(u, s * (STRIP.w + 0.5)); k.box(0.4, 0.14, 0.4, x, 0.07, z, INK, 0, SHIP.angle); }
  return k.done(0);
}
function marks() {
  const l = [], C = PAL.cream, M = PAL.mustard, S = (u0, v0, u1, v1, w, c, y) => l.push(quad(...onStrip(u0, v0), ...onStrip(u1, v1), w, c, y));
  for (const [u, v, a, w] of [[27, 0.6, 26, 1.3], [30, -1, 22, 1], [25, -0.2, 18, 0.8]]) S(u - a / 2, v, u + a / 2, v, w, '#4b5251', 0.004 + u / 5000); // rubber where everyone touches down
  for (const s of [-1, 1]) S(1, s * STRIP.w, STRIP.len - 5, s * STRIP.w, 0.26, C); for (let u = 6; u < STRIP.len - 5; u += 5.2) S(u, 0, u + 3, 0, 0.34, C); for (let i = -4; i <= 4; i++) if (i) S(1.6, i * 1.3, 4.6, i * 1.3, 0.62, C); for (let u = 2; u < 56; u += 2.4) S(u, STRIP.w + 0.75, u + 1.3, STRIP.w + 0.75, 0.2, PAL.orange);
  for (const [x, z] of CATS) { l.push(quad(x, z + 1, x, -46.5, 0.5, '#6b7472', 0.012), quad(x, z + 1, x, -46.5, 0.16, INK)); for (const s of [-1, 1]) l.push(quad(x + s * 1.6, z + 1.6, x + s * 1.6, z - 1.8, 0.14, M)); l.push(quad(x - 1.7, z + 1.7, x + 1.7, z + 1.7, 0.14, M), quad(x - 1.7, z + 6.6, x + 1.7, z + 6.6, 0.1, M)); }
  for (const [x0, x1, z0, z1] of [[9.9, 13, -3.6, 3.2], [5.3, 9.7, 21.4, 28.4]]) { l.push(quad((x0 + x1) / 2, z0, (x0 + x1) / 2, z1, x1 - x0, '#4e5654', 0.005)); for (const x of [x0, x1]) l.push(quad(x, z0, x, z1, 0.14, C)); for (const z of [z0, z1]) l.push(quad(x0, z, x1, z, 0.14, C)); }
  for (const [x, z, r] of PARKED) { const c = Math.sin(r) * 0.8, d = Math.cos(r) * 0.8; l.push(quad(x + 0.15 - c, z - 0.12 - d, x + 0.15 + c, z - 0.12 + d, 0.6, '#3e4546', 0.012)); } l.push(quad(7.6, -49, 7.2, -27, 0.16, M)); l.push(...digit(4, -0.75, -45.6, 1.3, 3, 0.42), ...digit(2, 1.35, -45.6, 1.3, 3, 0.42).map(g => g));
  return l;
}

export class CarrierView {
  constructor(scene, ship, puff) {
    this.ship = ship; this.puff = puff; const g = this.root = new THREE.Group(); g.position.set(SHIP.x, DECK, SHIP.z); g.rotation.y = -SHIP.h; scene.add(g); const vc = this.vc = toon({ vertexColors: true, side: THREE.DoubleSide }), mesh = (q, m = vc, to = g) => { const o = new THREE.Mesh(q, m); to.add(o); return o; };
    const b = mesh(body()); b.castShadow = b.receiveShadow = true; const flat = new Kit(); flat.l = marks(); const mk = mesh(flat.done(0), toon({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); mk.receiveShadow = true; mk.renderOrder = 1;
    // two radars that turn
    this.big = mesh(new Kit().box(3.4, 1.5, 0.12, 0, 0, 0, '#8f9992').box(3.1, 0.1, 0.2, 0, 0.45, -0.08, TOWER).box(3.1, 0.1, 0.2, 0, -0.45, -0.08, TOWER).rod([0, 0, 0.1], [0, -0.8, 0.35], 0.1, DARK).done(0)); this.big.position.set(11.7, 10.45, 7.4); this.bar = mesh(new Kit().box(2.2, 0.26, 0.26, 0, 0, 0, PAL.cream).box(0.2, 0.3, 0.2, 0, -0.2, 0, DARK).done(0)); this.bar.position.set(11.7, 15.4, 10.5);
    // blast shield behind the catapult, shuttle, wires, hook
    this.shield = new THREE.Group(); this.shield.position.set(CATS[0][0], 0.02, CATS[0][1] + 4.6); const sh = mesh(new Kit().box(3.4, 0.07, 1.25, 0, 0, 0.62, '#7b8683').box(3.1, 0.03, 0.12, 0, 0.05, 1.05, PAL.orange).done(0), vc, this.shield); sh.castShadow = true; g.add(this.shield);
    this.shuttle = mesh(new Kit().box(0.15, 0.05, 0.3, 0, 0.03, 0, PAL.mustard).box(0.05, 0.1, 0.06, 0, 0.06, 0.05, INK).done(0)); const rope = new THREE.MeshBasicMaterial({ color: '#24292a' }), unit = new THREE.BoxGeometry(0.055, 0.055, 1).translate(0, 0, 0.5); this.rope = rope;
    this.wires = WIRES.map(u => { const a = V(), c = V(), [x, z] = onStrip(u, -STRIP.w - 0.5), [x2, z2] = onStrip(u, STRIP.w + 0.5); a.set(x, 0.09, z); c.set(x2, 0.09, z2); return { a, c, m: a.clone().lerp(c, 0.5), at: a.clone().lerp(c, 0.5), l: mesh(unit, rope), r: mesh(unit, rope) }; });
    this.hook = mesh(new Kit().rod([0, 0, 0], [0, 0, 0.32], 0.011, INK).box(0.04, 0.025, 0.05, 0, -0.01, 0.32, PAL.cream).done(0), vc, scene); this.hook.visible = false; this.hq = new THREE.Quaternion();
    // landing lights: the ball climbs when you are high and sinks when you are low
    const f = this.lens = new THREE.Group(), [lx, lz] = onStrip(WIRES[2] - 0.3, -STRIP.w - 4.4); f.position.set(lx, 0, lz); f.rotation.y = SHIP.angle; g.add(f); mesh(new Kit().box(0.12, 1, 0.12, 0, 0.4, -0.1, DARK).box(0.62, 2.5, 0.12, 0, 1.75, -0.1, INK).box(3.4, 0.42, 0.1, 0, 1.75, -0.12, INK).done(0), vc, f);
    const at = []; for (let i = 0; i < 7; i++) at.push([0, 0.78 + i * 0.32, i < 1 ? 'red' : 'ball']); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) at.push([s * (0.52 + i * 0.34), 1.75, 'green']); this.lamps = at; this.bulbs = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 10).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), at.length); const m4 = new THREE.Matrix4(); at.forEach(([x, y], i) => { this.bulbs.setMatrixAt(i, m4.makeTranslation(x, y, -0.02)); this.bulbs.setColorAt(i, new THREE.Color()); }); this.bulbs.frustumCulled = false; f.add(this.bulbs);
    this.col = { off: new THREE.Color('#3a4243'), ball: new THREE.Color('#ffc04a'), red: new THREE.Color('#ff4a2a'), green: new THREE.Color('#52e08a') }; this.lift = 0; this.spin = 0; this.ball = -1; this.back = 0; this.scene = scene;
    // lit windows, only after dark
    const w = []; const pane = (x, y, z, sx, sy, sz) => { const q = new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z); w.push(tint(q, '#ffffff')); }; for (const y of [1.3, 3.9]) for (let z = 7, i = 0; z < 20; z += 1.5, i++) if ((i * 5 + y * 3 | 0) % 4) pane(10.15, y, z, 0.09, 0.4, 0.5); for (let z = 6.8; z < 11; z += 0.72) pane(9.9, 8.05, z, 0.09, 0.5, 0.5); for (let z = 40, i = 0; z > -14; z -= 2.6, i++) for (const s of [-1, 1]) if (!(s > 0 && z > -5) && (i * 7 + s) % 3) pane(s * 6.4, -4.4, z, 0.14, 0.26, 0.26);
    const wk = new Kit(); wk.l = w; this.windows = mesh(wk.done(0), new THREE.MeshBasicMaterial({ color: '#ffcf7a', transparent: true, opacity: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 })); this.windows.visible = false;
    // where you stand when you watch from the ship
    this.stand = V(); this.moor();
  }
  moor() { this.root.position.set(SHIP.x, DECK, SHIP.z); toWorld(-10.7, 20, this.stand, 1.3); } // call after the ship was put somewhere else. lights() has to be read again too
  // lights for the dark, as glow.js wants them: x, y, z, reach, red, green, blue, halo size
  lights() {
    const l = [], add = (x, y, z, r, c, s) => { toWorld(x, z, p1, y); l.push([p1.x, p1.y, p1.z, r, ...c, s]); }, W = [1, 0.92, 0.75], G = [0.3, 1, 0.55], B = [0.35, 0.6, 1], R = [1, 0.22, 0.12];
    for (let u = 3; u < STRIP.len - 4; u += 6) { add(...at3(u, 0), 0, W, 0.7); add(...at3(u, -STRIP.w), 0, G, 0.55); add(...at3(u, STRIP.w), 0, G, 0.55); } for (let y = -1; y > -5; y -= 1.2) add(STRIP.x, y, 50.4, 0, R, 0.7); for (let z = -14; z > -46; z -= 6) for (const s of [-1.1, 1.1]) add(CATS[0][0] + s, 0.08, z, 0, B, 0.5);
    for (const [x, y, z, r] of [[9.6, 6.6, 7, 30], [9.6, 6.6, 18, 30], [8.4, 3.4, 38, 22], [6.5, 4, -16, 26]]) { add(x, y, z, 0, [1.1, 0.88, 0.6], 1); add(x, y, z, r, [0.17, 0.135, 0.09], 0); } add(-9.4, 3.6, 12, 0, [0.9, 0.8, 0.62], 0.7); add(-9.4, 3.6, 12, 24, [0.13, 0.115, 0.09], 0); // the lamp itself stays bright, the light it throws on the deck is dim: planes and markings must stand out
    add(11.7, 15.9, 10.5, 0, R, 1.6); return l;
  }
  update(sim, dt, t, night, glow, live = true) {
    const s = this.ship, mode = live ? s.mode : null, near = Math.abs(sim.pos.x - SHIP.x) < 700; this.spin += dt; this.big.rotation.y = this.spin * 0.9; this.bar.rotation.y = -this.spin * 2.3; this.windows.visible = night > 0.02; this.windows.material.opacity = night;
    const up = mode === 'hold' ? clamp(sim.rpm * 2 - 0.2, 0, 1) : mode === 'shot' ? 1 : 0; this.lift += (up - this.lift) * (1 - Math.exp(-dt * 3)); this.shield.rotation.x = -this.lift * 0.95;
    this.back = mode === 'shot' ? s.s : mode === 'hold' ? 0 : Math.max(0, this.back - dt * 9); this.shuttle.position.set(CATS[0][0], 0, CATS[0][1] - 0.45 - this.back);
    if (mode === 'shot' && dt) for (let i = 0; i < 3; i++) { toWorld(CATS[0][0] + (Math.random() - 0.5) * 0.4, CATS[0][1] - Math.random() * s.s, p1, 0.1); this.puff(p1, p2.set((Math.random() - 0.5) * 0.8, 0.7 + Math.random(), (Math.random() - 0.5) * 0.8), 0.3, 0.9, 1.1 + Math.random(), 0.97, 0.96, 0.92, 0.34); } // steam along the slot
    // the hook hangs down on the way in, and pulls the wire out
    const show = live && !sim.spec.handLaunch && !sim.crashed && (sim.approach || mode === 'wire' || mode === 'stopped') && sim.gear > 0.3; this.hook.visible = show; if (show) { this.hook.position.set(0, -0.06, 0.36).applyQuaternion(sim.q).add(sim.pos); this.hook.quaternion.copy(sim.q).multiply(this.hq.setFromAxisAngle(p1.set(1, 0, 0), sim.onGround ? 0.32 : 0.62)); }
    this.wires.forEach((w, i) => { const held = (mode === 'wire' || mode === 'stopped') && s.wire === i + 1; if (held) { p1.set(0, sim.onGround ? -0.17 : -0.24, 0.65).applyQuaternion(sim.q).add(sim.pos); this.root.worldToLocal(p1); p1.y = Math.max(p1.y, 0.08); w.at.copy(p1); } else w.at.lerp(w.m, 1 - Math.exp(-dt * 4)); for (const [o, a] of [[w.l, w.a], [w.r, w.c]]) { o.position.copy(a); p2.copy(w.at).sub(a); const n = p2.length(); o.scale.z = n; o.quaternion.setFromUnitVectors(Z, p2.divideScalar(n)); } });
    // the ball: a lamp for every 0.7 degrees off the slope
    const a = s.app, on = a.on && live, k = on ? clamp(Math.round(a.high / 0.7), -3, 3) + 3 : -2; if (k !== this.ball) { this.ball = k; this.lamps.forEach(([, , c], i) => { this.bulbs.setColorAt(i, c === 'green' || i === k ? this.col[c] : this.col.off); }); this.bulbs.instanceColor.needsUpdate = true; }
    this.lens.scale.setScalar(near ? clamp(sim.pos.distanceTo(this.root.position) / 55, 1, 3) : 1); this.lens.updateWorldMatrix(true, false); if (glow?.on && near) this.lamps.forEach(([x, y, c], i) => { if (c !== 'green' && i !== k) return; const q = this.col[c]; this.lens.localToWorld(p1.set(x, y, 0.04)); glow.add(p1.x, p1.y, p1.z, q.r, q.g, q.b, 0.55 * this.lens.scale.x); });
  }

  // ---- drawn over the picture: where the ship is, and how the approach looks. find: point the way to the ship
  hud(x, sim, cam, W, H, { units, find }) {
    const s = this.ship, a = s.app, dist = d => far(d, units), text = (t, u, v, size, c = '#fff', al = 'center') => { x.font = `700 ${size}px ${FONT}`; x.textAlign = al; x.textBaseline = 'middle'; x.lineJoin = 'round'; x.strokeStyle = 'rgba(30,38,40,.75)'; x.lineWidth = 3.5; x.strokeText(t, u, v); x.fillStyle = c; x.fillText(t, u, v); };
    if (sim.crashed || s.busy) return; const d = sim.pos.distanceTo(this.root.position);
    if (find && d > 130) { cam.updateMatrixWorld(); p1.copy(this.root.position).setY(DECK + 19).applyMatrix4(cam.matrixWorldInverse); if (p1.z < 0) { p1.applyMatrix4(cam.projectionMatrix); if (Math.abs(p1.x) < 1 && Math.abs(p1.y) < 1) { const u = (p1.x + 1) / 2 * W, v = (1 - p1.y) / 2 * H - 8; x.beginPath(); x.moveTo(u - 7, v - 9); x.lineTo(u, v); x.lineTo(u + 7, v - 9); x.closePath(); x.fillStyle = '#f6e3a8'; x.fill(); text(`Carrier  ${dist(d)}`, u, v - 21, 18, '#f6e3a8'); } } }
    if (!a.on || sim.onGround) return; // the approach display: ball against the green line, and a strip to line up with
    const cx = W < 860 ? W * 0.16 : W * 0.24, cy = H * 0.5, h = 74, high = clamp(a.high / 2.4, -1, 1), ok = Math.abs(a.high) < 0.8, low = a.high < -1.5; x.fillStyle = 'rgba(16,28,38,.6)'; x.beginPath(); x.roundRect(cx - 62, cy - h - 14, 124, h * 2 + 78, 8); x.fill();
    x.fillStyle = 'rgba(255,255,255,.16)'; x.beginPath(); x.roundRect(cx - 11, cy - h, 22, h * 2, 11); x.fill(); x.fillStyle = '#52e08a'; for (const q of [-1, 1]) for (let i = 0; i < 3; i++) { x.beginPath(); x.arc(cx + q * (24 + i * 13), cy, 4.5, 0, 7); x.fill(); } x.fillStyle = low ? '#ff5a35' : '#ffc04a'; x.beginPath(); x.arc(cx, cy - high * (h - 11), 11, 0, 7); x.fill(); if (ok) { x.strokeStyle = '#fff'; x.lineWidth = 2.5; x.stroke(); }
    const ly = cy + h + 19, side = clamp(a.side / (6 + a.dist * 0.09), -1, 1), good = Math.abs(a.side) < 2.5 + a.dist * 0.02; x.fillStyle = 'rgba(255,255,255,.16)'; x.fillRect(cx - 50, ly - 2.5, 100, 5); x.fillStyle = '#fff'; x.fillRect(cx - 1.5, ly - 8, 3, 16); x.fillStyle = good ? '#52e08a' : '#ffc04a'; x.beginPath(); x.moveTo(cx + side * 48, ly - 9); x.lineTo(cx + side * 48 + 8, ly + 7); x.lineTo(cx + side * 48 - 8, ly + 7); x.closePath(); x.fill();
    text(!ok ? (a.high > 0 ? 'High: less throttle' : low ? 'Low: add throttle' : 'A little low') : !good ? (a.side > 0 ? 'Go left' : 'Go right') : 'On the path', cx, ly + 25, 17, ok && good ? '#8ff0b4' : low ? '#ff8a6a' : '#ffd98a');
  }
}
const at3 = (u, v) => { const [x, z] = onStrip(u, v); return [x, 0.08, z]; };
