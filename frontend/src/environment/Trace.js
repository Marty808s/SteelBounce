// Paměť země: textura přes celou mapu, do které se otiskují koleje, krátery a slehlá tráva.
// R = hloubka (1 = 0,4 m), G = ohoření, B = vyhrnutý okraj, A = slehlá tráva. Nic se nemaže, bojiště si vše pamatuje.
import * as THREE from 'three';

const MAX = 400; // otisků za snímek

export class Trace {
  constructor(half, size) {
    this.half = half; this.size = size; this.n = 0;
    this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false }); this.rt.texture.minFilter = this.rt.texture.magFilter = THREE.LinearFilter;
    this.uni = { tT: { value: this.rt.texture }, uTexel: { value: (half * 2) / size } };
    const g = this.g = new THREE.BufferGeometry(), A = (n) => { const a = new THREE.BufferAttribute(new Float32Array(MAX * 4 * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    g.setAttribute('position', this.p = A(3)); g.setAttribute('uv', this.uv = A(2)); g.setAttribute('aV', this.v = A(4));
    const idx = new Uint16Array(MAX * 6); for (let i = 0; i < MAX; i++) idx.set([0, 2, 1, 1, 2, 3].map((k) => k + i * 4), i * 6); g.setIndex(new THREE.BufferAttribute(idx, 1));
    this.mat = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, side: THREE.DoubleSide, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'attribute vec4 aV; varying vec4 vV; varying vec2 vU; void main(){ vU=uv; vV=aV; gl_Position=vec4(position.xy,0.,1.); }',
      // z = 0 kolej (profil přes šířku), jinak kráter (paprskovitý profil)
      uniforms: { uRim: { value: size > 2048 ? 0.9 : 0.5 } }, fragmentShader: `uniform float uRim; varying vec4 vV; varying vec2 vU;
        float h(vec2 p){ return fract(sin(dot(p,vec2(12.98,78.23)))*43758.5); }
        void main(){ vec2 q=vU*2.-1.;
          if(vV.w>.5){ float a=atan(q.y,q.x), j=.86+.09*sin(a*3.+vV.z*40.)+.05*sin(a*7.+vV.z*90.), r=length(q)/j;
            float bowl=1.-smoothstep(.0,.5,r), rim=smoothstep(.38,.55,r)*(1.-smoothstep(.55,.85,r)), ray=.75+.25*sin(a*11.+vV.z*70.);
            gl_FragColor=vec4(bowl*vV.x, (1.-smoothstep(.25,1.,r))*ray*vV.y, rim*vV.x*.8, 1.-smoothstep(.5,.85,r)); }
          else { float x=abs(q.x); gl_FragColor=vec4((1.-smoothstep(.3,.62,x))*vV.x, 0., smoothstep(.42,.72,x)*(1.-smoothstep(.72,1.,x))*vV.x*uRim, (1.-smoothstep(.55,.9,x))*vV.y); }
        }` });
    this.scene = new THREE.Scene(); const m = new THREE.Mesh(g, this.mat); m.frustumCulled = false; this.scene.add(m); this.cam = new THREE.Camera(); this.clear = true;
  }
  #put(pts, v) {
    if (this.n >= MAX) return; const i = this.n++, h = this.half;
    pts.forEach((p, k) => { this.p.setXYZ(i * 4 + k, p[0] / h, p[1] / h, 0); this.uv.setXY(i * 4 + k, k % 2, k >> 1); this.v.setXYZW(i * 4 + k, ...v); });
  }
  /** Úsek koleje mezi dvěma příčnými hranami [[x, z], [x, z]] */
  track(a, b, depth, press) {
    // rozšíření o vyhrnutý okraj a malý přesah po délce, aby úseky navazovaly
    const w = (e) => { const cx = (e[0][0] + e[1][0]) / 2, cz = (e[0][1] + e[1][1]) / 2; return e.map((p) => [cx + (p[0] - cx) * 2, cz + (p[1] - cz) * 2]); };
    const A = w(a), B = w(b); let dx = B[0][0] - A[0][0], dz = B[0][1] - A[0][1]; const l = Math.hypot(dx, dz) || 1; dx *= 0.08 / l; dz *= 0.08 / l;
    this.#put([[A[0][0] - dx, A[0][1] - dz], [A[1][0] - dx, A[1][1] - dz], [B[0][0] + dx, B[0][1] + dz], [B[1][0] + dx, B[1][1] + dz]], [depth, press, 0, 0]);
  }
  crater(x, z, r, depth) { const s = r * 1.7; this.#put([[x - s, z - s], [x + s, z - s], [x - s, z + s], [x + s, z + s]], [Math.min(1, depth / 0.4), 0.9, Math.random(), 1]); }
  /** Zapíše nové otisky do textury */
  flush(r) {
    if (!this.n && !this.clear) return; const old = r.getRenderTarget(), auto = r.autoClear, sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.autoClear = false; r.setRenderTarget(this.rt);
    if (this.clear) { const c = r.getClearColor(new THREE.Color()).clone(), a = r.getClearAlpha(); r.setClearColor(0, 0); r.clear(true, false, false); r.setClearColor(c, a); this.clear = false; }
    if (this.n) { for (const a of [this.p, this.uv, this.v]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4 * a.itemSize); a.needsUpdate = true; } this.g.setDrawRange(0, this.n * 6); r.render(this.scene, this.cam); this.n = 0; }
    r.setRenderTarget(old); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
  dispose() { this.rt.dispose(); this.g.dispose(); this.mat.dispose(); }
}
