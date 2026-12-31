// Night vision: the scene is drawn into a picture first, then shown the way an image tube does. Bright, green, grainy, with a bloom round anything hot.
// Nothing here runs while it is off, so the normal picture is untouched.
import * as THREE from 'three';
const VS = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }', PIX = 2.3e6; // a tube is softer than the screen, so there is no point in drawing more dots than this
const pass = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader, depthTest: false, depthWrite: false });
const LUM = 'float lum(vec3 c){ c=pow(clamp(c,0.,6.),vec3(2.2)); return dot(c,vec3(.62,.32,.06)); }';

export class NightVision {
  constructor(renderer) { this.r = renderer; this.on = false; this.warm = 0; this.t = 0; this.size = new THREE.Vector2(); this.still = matchMedia('(prefers-reduced-motion:reduce)'); }
  build() {
    const opt = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.a = new THREE.WebGLRenderTarget(4, 4, { ...opt, depthBuffer: true, samples: 4 }); this.b = new THREE.WebGLRenderTarget(4, 4, opt); this.c = new THREE.WebGLRenderTarget(4, 4, opt);
    this.a.isXRRenderTarget = true; this.a.texture.colorSpace = THREE.SRGBColorSpace; // same colours as on the screen, so every material keeps the program it already has and switching on does not stutter
    const v = x => ({ value: x }); this.bright = pass({ t: v(this.a.texture), px: v(new THREE.Vector2()), cut: v(0.5) }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float cut; ${LUM} void main(){ float s=0.; for(int i=0;i<4;i++){ vec2 o=vec2(i<2?-1.:1.,(i&1)==0?-1.:1.); s+=min(max(lum(texture2D(t,u+o*px).rgb)-cut,0.),5.); } gl_FragColor=vec4(s*.25); }`);
    this.blur = pass({ t: v(null), d: v(new THREE.Vector2()) }, 'varying vec2 u; uniform sampler2D t; uniform vec2 d; void main(){ float s=texture2D(t,u).r*.2,w=.2; for(int i=1;i<9;i++){ float f=float(i),k=.17*exp(-f*f*.045); s+=k*(texture2D(t,u+d*f*1.4).r+texture2D(t,u-d*f*1.4).r); w+=2.*k; } gl_FragColor=vec4(s/w); }');
    // leaf: grass and trees throw back far more of the light a tube sees than roads do, so tracks and runways stand out
    this.show = pass({ t: v(this.a.texture), b: v(this.b.texture), px: v(new THREE.Vector2()), night: v(1), time: v(0), warm: v(1), asp: v(1.6), win: v(new THREE.Vector4()) }, `varying vec2 u; uniform sampler2D t,b; uniform vec2 px; uniform float night,time,warm,asp; uniform vec4 win; ${LUM}
      float h(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
      void main(){ vec3 c=texture2D(t,u).rgb; float leaf=smoothstep(.02,.18,(c.g-.5*(c.r+c.b))/max(c.g,.02)), l=lum(c)*mix(1.,mix(.55,1.6,leaf),night), g=texture2D(b,u).r, y=(1.-exp(-l*mix(6.,17.,night)))*mix(1.,.7,night)+g*mix(.25,.55,night);
        float hot=smoothstep(1.1,2.6,max(c.r,max(c.g,c.b)))+smoothstep(.5,2.4,g)*.55; y=min(y,1.)+hot*.35;
        vec2 e=floor(u/px*.8); float n=h(e+floor(time*24.)*vec2(17.3,41.9)), n2=h(e*.5+floor(time*24.)*vec2(7.1,23.7)); y+=(n-.5)*mix(.05,.13,night)*(1.15-min(y,1.)*.75)+step(.9985,n2)*.22*night;
        vec2 p=abs(u-.5)*2.; bool pip=win.z>0.&&u.x>win.x&&u.x<win.x+win.z&&u.y>win.y&&u.y<win.y+win.w; float r=pow(pow(p.x,2.7)+pow(p.y,2.7),1./2.7); if(!pip)y*=1.-.93*smoothstep(.9,1.27,r)-.12*smoothstep(.3,.95,r);
        y*=warm; y=clamp(y,0.,1.4); vec3 q=mix(vec3(.008,.035,.018),vec3(.30,.93,.36),min(y,1.)); q=mix(q,vec3(.80,1.,.80),smoothstep(.72,1.12,y)*.8); q=mix(q,vec3(.93,1.,.93),clamp(hot,0.,1.)*.85*step(.01,y)); gl_FragColor=vec4(q,1.); }`);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.show); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad); this.cam = new THREE.Camera();
  }
  resize() { const s = this.r.getDrawingBufferSize(this.size), k = Math.min(1, Math.sqrt(PIX / (s.x * s.y))), w = Math.max(4, Math.round(s.x * k)), h = Math.max(4, Math.round(s.y * k)); this.k = k; if (this.a.width === w && this.a.height === h) return; this.a.setSize(w, h); this.b.setSize(w >> 2, h >> 2); this.c.setSize(w >> 2, h >> 2); }
  // call begin(), draw the scene as usual, then end(). begin(rect) again aims at a window in the picture, given as 0 to 1 from the bottom left
  begin(win) { if (!this.a) this.build(); this.resize(); const a = this.a; if (win) { a.viewport.set(win.x * a.width, win.y * a.height, win.z * a.width, win.w * a.height); a.scissor.copy(a.viewport); } else { a.viewport.set(0, 0, a.width, a.height); a.scissor.copy(a.viewport); } a.scissorTest = !!win; this.win = win; this.r.setRenderTarget(a); return a.height; }
  draw(m, to) { this.quad.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  end(dt, night) {
    const s = this.show.uniforms, w = this.a.width, h = this.a.height; if (!this.still.matches) this.t = (this.t + dt) % 60; this.warm = Math.min(1, this.warm + dt * 3.2);
    this.bright.uniforms.px.value.set(1 / w, 1 / h); this.bright.uniforms.cut.value = 1.15 - 0.65 * night; this.draw(this.bright, this.b); const d = this.blur.uniforms; d.t.value = this.b.texture; d.d.value.set(4 / w, 0); this.draw(this.blur, this.c); d.t.value = this.c.texture; d.d.value.set(0, 4 / h); this.draw(this.blur, this.b);
    s.px.value.set(1 / w, 1 / h); s.night.value = night; s.time.value = this.t; s.warm.value = 0.25 + 0.75 * this.warm; this.win ? s.win.value.copy(this.win) : s.win.value.set(0, 0, 0, 0); this.draw(this.show, null);
  }
  set(on) { if (on && !this.on) this.warm = 0; this.on = on; }
}
