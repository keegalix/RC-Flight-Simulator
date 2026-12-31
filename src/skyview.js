// Draws the time of day: sky, stars, moon, the light, the shadows of the trees and the lights around the club. The numbers come from daynight.js.
import * as THREE from 'three';
import { Clock, blank, lookAt, lightAt, sunAt, moonAt } from './daynight.js';
const V = () => new THREE.Vector3(), col = new THREE.Color(), clamp = (x, a, b) => Math.min(b, Math.max(a, x));

export class SkyView {
  constructor(renderer, scene, hi, size) {
    this.renderer = renderer; this.scene = scene; this.clock = new Clock(); this.look = blank(); this.night = 0; this.haze = new THREE.Color(); this.amb = new THREE.Color(1, 1, 1); this.dir = V(); this.sunDir = V(); this.moonDir = V(); this.d = [0, 1, 0]; this.c = [1, 1, 1]; this.was = null; this.out = 0; this.flat = []; this.masks = []; this.shadeDir = V().set(0, 1, 0);
    scene.fog = new THREE.FogExp2(0, 0.00078); this.haze = scene.fog.color; const L = this.look, u = this.u = { sun: { value: this.sunDir }, moon: { value: this.moonDir }, haze: { value: this.haze }, mid: { value: new THREE.Color() }, top: { value: new THREE.Color() }, glow: { value: new THREE.Color() }, glowK: { value: 0 }, disc: { value: new THREE.Color() }, moonK: { value: 0 } };
    // a plain gradient with a big soft sun, and at night a flat moon
    const sky = this.sky = new THREE.Mesh(new THREE.SphereGeometry(4600, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: u,
      vertexShader: 'varying vec3 d; void main(){ d=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
      fragmentShader: `varying vec3 d; uniform vec3 sun,moon,haze,mid,top,glow,disc; uniform float glowK,moonK; void main(){ vec3 r=normalize(d); float y=max(r.y,0.);
        vec3 c=mix(haze,mid,smoothstep(.02,.26,y)); c=mix(c,top,smoothstep(.18,.95,y));
        float s=max(dot(r,sun),0.); c=mix(c,glow,pow(s,5.)*glowK); c=mix(c,disc,smoothstep(.9966,.9972,s));
        if(moonK>0.){ float m=dot(r,moon); c+=vec3(.20,.28,.46)*moonK*(pow(max(m,0.),9.)*.10+pow(max(m,0.),180.)*.30); float e=smoothstep(.99868,.99876,m);
          if(e>0.){ vec3 a=normalize(cross(moon,vec3(0.,1.,0.))),b=cross(a,moon); vec2 q=vec2(dot(r,a),dot(r,b))/.0512; float k=smoothstep(.34,.31,length(q-vec2(.28,.3)))+smoothstep(.24,.21,length(q-vec2(-.38,.12)))+smoothstep(.3,.27,length(q-vec2(-.05,-.42)))+smoothstep(.13,.1,length(q-vec2(.5,-.25))); c=mix(c,mix(vec3(.93,.90,.78),vec3(.66,.67,.64),min(k,1.)*.75),e*moonK); } }
        c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.99,78.23)))*43758.5)-.5)/255.; gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }` })); sky.renderOrder = -10; sky.frustumCulled = false; scene.add(sky);
    { let s = 11; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647, n = 1300, P = new Float32Array(n * 3), A = new Float32Array(n * 3), g = new THREE.BufferGeometry(), q = V();
      for (let i = 0; i < n; i++) { do q.set(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); while (q.lengthSq() > 1 || q.lengthSq() < 0.01); if (i % 3 === 0) q.y *= 0.22; q.normalize().multiplyScalar(4400).toArray(P, i * 3); const m = rnd() ** 5; A.set([0.5 + m * 0.75, 1.5 + m * 2.4, rnd()], i * 3); } // every third star belongs to a faint band across the sky
      g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('a', new THREE.BufferAttribute(A, 3));
      this.stars = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { k: { value: 0 }, t: { value: 0 }, px: { value: 1 } }, vertexShader: 'attribute vec3 a; uniform float k,t,px; varying vec4 c; void main(){ vec3 w=(modelMatrix*vec4(position,0.)).xyz; gl_Position=projectionMatrix*viewMatrix*vec4(w+cameraPosition,1.); gl_PointSize=a.y*px; c=vec4(mix(vec3(1.,.86,.7),vec3(.78,.87,1.),a.z),k*a.x*(.82+.18*sin(t*(1.5+a.z*3.)+a.z*60.))*smoothstep(.02,.22,normalize(w).y)); }', fragmentShader: 'varying vec4 c; void main(){ float d=length(gl_PointCoord-.5); gl_FragColor=vec4(c.rgb,c.a*smoothstep(.5,.2,d)); }' })); this.stars.frustumCulled = false; this.stars.visible = false; scene.add(this.stars); }
    this.hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1); scene.add(this.hemi);
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1); sun.castShadow = true; sun.shadow.mapSize.setScalar(hi ? 2048 : 1024); Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 900 }); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.014; sun.shadow.radius = 2; scene.add(sun, sun.target);
    this.tk = { value: 0 }; this.apply(true);
  }
  // materials that take no light get darker by hand. `mist` mixes in the colour of the horizon, `k` how much it follows the light
  unlit(mat, mist = 0) { this.flat.push({ mat, base: mat.color.clone(), mist }); this.was = null; return mat; }

  // ---- shadows of the trees: painted from above into a picture that follows the sun and the moon, and laid over the ground
  trees(list, hi) {
    const a = new Float32Array(list.length * 4); list.forEach((t, i) => a.set([t.x, t.z, t.h, t.kind], i * 4)); const attr = new THREE.InstancedBufferAttribute(a, 4), u = this.tu = { area: { value: new THREE.Vector4() }, d: { value: new THREE.Vector2() }, l: { value: 1 } }, P = [], T = (...p) => P.push(...p.flatMap(q => [q[0], q[1], q[2]]));
    T([0, -0.2, 1], [1, 0, 1], [0, 0.2, 1]); T([0, -0.03, 0], [0.62, -0.03, 0], [0, 0.03, 0]); T([0, 0.03, 0], [0.62, -0.03, 0], [0.62, 0.03, 0]); // fir, then trunk and crown
    for (let i = 0; i < 14; i++) { const p = k => [0.62 + Math.cos(k / 14 * 6.2832) * 0.36, Math.sin(k / 14 * 6.2832) * 0.27, 0]; T([0.62, 0, 0], p(i), p(i + 1)); }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('t', attr); g.instanceCount = list.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute vec4 t; uniform vec4 area; uniform vec2 d; uniform float l; void main(){ vec2 w=t.xy+(d*position.x*l+vec2(-d.y,d.x)*position.y)*t.z; gl_Position=abs(position.z-t.w)>.5?vec4(2.,2.,2.,1.):vec4((w-area.xy)/area.zw,0.,1.); }', fragmentShader: 'void main(){ gl_FragColor=vec4(1.); }' })); m.frustumCulled = false; this.painter = new THREE.Scene(); this.painter.add(m); this.eye = new THREE.Camera(); this.was = null;
  }
  ground(mat, x, z, w, d, px) { // give a ground material its own shadow picture covering w by d metres
    const rt = new THREE.WebGLRenderTarget(px, Math.round(px * d / w), { format: THREE.RedFormat, depthBuffer: false, samples: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter }); rt.texture.anisotropy = 8; const area = new THREE.Vector4(x, z, w / 2, d / 2); this.masks.push({ rt, area }); const tk = this.tk;
    mat.onBeforeCompile = s => { s.uniforms.tm = { value: rt.texture }; s.uniforms.ta = { value: area }; s.uniforms.tk = tk; s.vertexShader = 'varying vec2 wxz;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n wxz=(modelMatrix*vec4(transformed,1.)).xz;'); s.fragmentShader = 'varying vec2 wxz; uniform sampler2D tm; uniform vec4 ta; uniform float tk;\n' + s.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb*=mix(vec3(1.),vec3(.53,.52,.88),texture2D(tm,(wxz-ta.xy)/ta.zw*.5+.5).r*tk);'); }; mat.customProgramCacheKey = () => 'treeshade'; return mat;
  }
  shade() {
    const r = this.renderer, d = this.dir, h = Math.hypot(d.x, d.z) || 1; this.shadeDir.copy(d); this.tu.d.value.set(-d.x / h, -d.z / h); this.tu.l.value = Math.min(6, h / Math.max(d.y, 0.02)); const auto = r.autoClear, keep = r.getRenderTarget(), a = r.getClearAlpha(); r.getClearColor(col); r.autoClear = true; r.setClearColor(0, 0);
    for (const m of this.masks) { this.tu.area.value.copy(m.area); r.setRenderTarget(m.rt); r.render(this.painter, this.eye); } r.setRenderTarget(keep); r.setClearColor(col, a); r.autoClear = auto;
  }

  apply(all) {
    const h = this.clock.hour; if (!all && h === this.was) return; this.was = h; const L = lookAt(h, this.look), u = this.u, l = lightAt(h, L, this.d, this.c); this.dir.fromArray(this.d).normalize(); this.light = l; this.night = this.clock.night;
    this.sunDir.fromArray(sunAt(h, this.d)); this.moonDir.fromArray(moonAt(h, this.d)); this.haze.fromArray(L.haze); u.mid.value.fromArray(L.mid); u.top.value.fromArray(L.top); u.glow.value.fromArray(L.glow); u.glowK.value = L.glowK[0]; u.disc.value.fromArray(L.disc); u.moonK.value = clamp((this.night - 0.35) / 0.5, 0, 1) * (this.moonDir.y > -0.1 ? 1 : 0);
    this.sun.color.fromArray(this.c); this.sun.intensity = 1; this.hemi.color.fromArray(L.hs); this.hemi.groundColor.fromArray(L.hg); this.hemi.intensity = L.hemiI[0]; this.amb.fromArray(L.amb);
    if (this.cloud) { this.cloud.color.fromArray(L.cloud); this.cloud.emissive.fromArray(L.puff); } this.scene.fog.density = 0.00078 * (1 - 0.35 * this.night);
    this.paint();
    this.stars.visible = this.night > 0.3; this.stars.material.uniforms.k.value = clamp((this.night - 0.3) / 0.65, 0, 1); this.stars.rotation.set(0.7, h * 0.2618, 0);
    this.tk.value = l.k * (l.sun ? clamp(this.dir.y / 0.2, 0.25, 1) : 0.8); if (this.tu && this.tk.value > 0.02 && (all || this.dir.angleTo(this.shadeDir) > 0.006)) this.shade();
  }
  // colours of what takes no light. The painted hills round the field fade away when you fly far out to sea, where they would show through the land
  paint() { for (const f of this.flat) { f.mat.color.copy(f.base).multiply(this.amb); if (f.mist) f.mat.color.lerp(this.haze, f.mist + (1 - f.mist) * this.out); } }
  update(t, focus, eye) { this.apply(); const out = Math.min(1, Math.max(0, (eye.x - 1300) / 1000)); if (Math.abs(out - this.out) > 0.01 || (out !== this.out && out % 1 === 0)) { this.out = out; this.paint(); } this.sky.position.copy(eye); this.stars.material.uniforms.t.value = t; this.sun.target.position.copy(focus); this.sun.position.copy(focus).addScaledVector(this.dir, 420); }
}
