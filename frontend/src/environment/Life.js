// Drobný život v krajině: kouř z komínů a hejna ptáků.
import * as THREE from 'three';
/** Ústí komínů v souřadnicích domu [x, y, z] */
const FLUES = { house: [[1.2, 8.1, -2]], farmhouse: [[-0.7, 7.5, 4]], tenement: [[1.6, 14.8, 4.6]], chimney: [[0, 26.6, 0]], ship: [[0, 21.4, -23]] };

export class Life {
  constructor(scene, data, fx, quality) {
    this.fx = fx; this.t = 0; this.acc = 0; const cond = data.def.condition, wind = cond === 'storm';
    this.flues = []; data.objects.forEach((o, i) => { const f = FLUES[o.type]; if (!f || (!['chimney', 'ship'].includes(o.type) && (i * 7) % 5 > 2)) return; for (const [x, y, z] of f) { const c = Math.cos(o.rot), s = Math.sin(o.rot); this.flues.push({ o, x: o.x + x * c + z * s, y: o.y + y, z: o.z - x * s + z * c, big: o.type === 'chimney' ? 2.6 : o.type === 'ship' ? 1.7 : 1 }); } });
    this.wind = wind ? 7 : 1.1;
    if (cond === 'clear' || cond === 'dusk' || !cond) this.#birds(scene, data, Math.round(26 * quality.particles));
  }
  #birds(scene, data, n) {
    const p = [], a = [], b = []; for (let i = 0; i < n; i++) { const f = i % 3, s = [Math.random(), Math.random(), Math.random(), Math.random()]; for (const v of [[0, 0, 0.32, 0], [0, 0, -0.3, 0], [1, 0, -0.12, 1], [0, 0, 0.32, 0], [-1, 0, -0.12, 1], [0, 0, -0.3, 0]]) { p.push(v[0], v[1], v[2]); a.push(f, v[3], s[0], s[1]); b.push(s[2], s[3]); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aA', new THREE.Float32BufferAttribute(a, 4)); g.setAttribute('aB', new THREE.Float32BufferAttribute(b, 2));
    this.u = { uT: { value: 0 }, uFog: { value: new THREE.Color(data.def.look.fog.color) } };
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: this.u, side: THREE.DoubleSide, transparent: true, vertexShader: `attribute vec4 aA; attribute vec2 aB; uniform float uT; varying float vD;
      void main(){ float f=aA.x, r=70.+f*45.+aA.z*14., w=(.075-f*.014)*(f==1.?-1.:1.), a=uT*w+f*2.1+aA.w*.55; vec3 c=vec3(f*60.-60.,48.+f*13.+aB.x*9.+sin(uT*.4+aA.z*6.)*3.,f*-50.+30.);
        vec3 q=c+vec3(sin(a)*r,0.,cos(a)*r*.8); float h=a+1.5708*sign(w); float glide=smoothstep(-.2,.5,sin(uT*.7+aB.y*20.)); float fl=sin(uT*(9.+aB.x*3.)+aB.y*30.)*mix(.75,.12,glide);
        vec3 v=position; v.y+=aA.y*fl; v*=.62; v.xz=mat2(cos(h),-sin(h),sin(h),cos(h))*v.xz; vec4 e=modelViewMatrix*vec4(q+v,1.); vD=-e.z; gl_Position=projectionMatrix*e; }`,
      fragmentShader: `uniform vec3 uFog; varying float vD; void main(){ gl_FragColor=vec4(mix(vec3(.055,.06,.07),uFog,clamp(vD/420.,0.,.8)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; scene.add(m); this.mesh = m;
  }
  update(dt, cam) {
    this.t += dt; if (this.u) this.u.uT.value = this.t; this.acc += dt; if (this.acc < 0.16) return; this.acc = 0;
    for (const f of this.flues) { if (f.o.collapsed || f.dead || Math.random() > 0.42 || Math.hypot(f.x - cam.x, f.z - cam.z) > 210) continue; this.fx.smoke(f.x, f.y, f.z, 1 / this.fx.k, { tone: 0.5, s0: 0.45 * f.big, s1: 3.2 * f.big, life: 5, up: 1.25, v: 0.15, a: 0.26, spread: 0.12, drag: 0.12, vx: this.wind, vz: this.wind * 0.35 }); }
  }
  dispose() { this.mesh?.material.dispose(); }
}
