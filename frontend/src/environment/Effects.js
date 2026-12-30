// Částicové efekty, stopy pásů, krátery, trosky a střely.
import * as THREE from 'three';
import { canvasTexture } from '../utils/textures.js';
import { makeRng, lerp, Noise2D } from '../utils/math.js';
import { TICK } from '../game/Match.js';

let puffCache;
const puffTex = () => puffCache ||= canvasTexture(256, 256, (g) => {
  const r = makeRng(3);
  for (let i = 0; i < 90; i++) { const a = r() * 6.28, d = Math.sqrt(r()) * 66, x = 128 + Math.cos(a) * d, y = 128 + Math.sin(a) * d, s = 24 + r() * 34, k = 200 + r() * 55, gr = g.createRadialGradient(x, y, 0, x, y, s); gr.addColorStop(0, `rgba(${k},${k},${k},.15)`); gr.addColorStop(1, `rgba(${k},${k},${k},0)`); g.fillStyle = gr; g.fillRect(0, 0, 256, 256); }
});

/** Bezešvý šum: jím se plameny i kouř trhají na cáry */
let ragCache;
const ragTex = () => ragCache ||= (() => { const n = 128, N = new Noise2D(9), d = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = Math.max(0, Math.min(255, (0.5 + N.fbm(i / n * 5, j / n * 5, 4, 5) * 0.95) * 255)); const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();

/** Jedna dávka billboardů. mode: 'soft' (kouř, prach), 'fire' (plameny) nebo 'add' (záblesky, jiskry) */
class ParticlePool {
  constructor(scene, max, mode, tex, look, glow = null) {
    this.max = max; this.n = 0; this.mode = mode;
    this.p = Array.from({ length: max }, () => ({}));
    const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const A = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.aP = A(4); this.aC = A(4); this.aV = A(4); g.setAttribute('aP', this.aP); g.setAttribute('aC', this.aC); g.setAttribute('aV', this.aV); g.instanceCount = 0; this.g = g;
    const soft = mode === 'soft', fire = mode === 'fire'; this.sorted = soft;
    const m = new THREE.ShaderMaterial({
      uniforms: { tP: { value: tex }, uFog: { value: new THREE.Color(look.fog.color) }, uDen: { value: look.fog.density }, uLit: { value: look.night ? 0.2 : 1 }, tN: { value: ragTex() }, uS: { value: new THREE.Vector3(...((e, a) => [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)])(look.sun.elev * Math.PI / 180, look.sun.azim * Math.PI / 180)) }, uSC: { value: new THREE.Color(look.sun.color) }, uG: glow || { value: [new THREE.Vector4(0, 0, 0, 0), new THREE.Vector4(0, 0, 0, 0)] } }, transparent: true, depthWrite: false, blending: soft || fire ? THREE.NormalBlending : THREE.AdditiveBlending,
      vertexShader: `attribute vec4 aP,aC,aV; varying vec2 vU; varying vec4 vC; varying float vD,vR; varying vec3 vP,vX,vY;
        void main(){ vU=uv; vR=aV.x; vP=aP.xyz; float cr=cos(aV.x),sr=sin(aV.x); vec3 cx=vec3(viewMatrix[0].x,viewMatrix[1].x,viewMatrix[2].x), cy=vec3(viewMatrix[0].y,viewMatrix[1].y,viewMatrix[2].y); vX=cr*cx+sr*cy; vY=-sr*cx+cr*cy; vC=aC; vec4 v=modelViewMatrix*vec4(aP.xyz,1.); vec2 o=position.xy;
          if(aV.w>0.){ vec3 d=(modelViewMatrix*vec4(aV.xyz,0.)).xyz; vec2 a=length(d.xy)>1e-4?normalize(d.xy):vec2(0,1); float l=1.+aV.w*length(d.xy)/max(length(d),1e-4); o=a*o.y*l+vec2(-a.y,a.x)*o.x; }
          else { float c=cos(aV.x),s=sin(aV.x); o=mat2(c,s,-s,c)*o; }
          v.xy+=o*aP.w; vD=-v.z; gl_Position=projectionMatrix*v; }`,
      fragmentShader: `uniform sampler2D tP; uniform vec3 uFog; uniform float uDen,uLit; uniform sampler2D tN; uniform vec3 uS,uSC; uniform vec4 uG[2]; varying vec2 vU; varying vec4 vC; varying float vD,vR; varying vec3 vP,vX,vY;
        void main(){ vec4 t=texture2D(tP,vU); float f=1.-exp(-uDen*uDen*vD*vD);
          ${soft ? `vec2 q=vU*2.-1.; float rr=dot(q,q); float nz=texture2D(tN,vU*.55+vR*1.7).r; float a=smoothstep(.0,.75,t.a*(.45+nz*1.1))*vC.a*smoothstep(.4,2.5,vD);
            vec3 fw=cross(vX,vY), N=normalize(vX*q.x+vY*q.y+fw*sqrt(max(0.,1.-rr))*.8); float l=dot(N,uS)*.5+.5; // chomáč kouře osvětlený sluncem
            vec3 c=vC.rgb*(.62+t.r*.3)*(.5+.75*l*mix(vec3(1.),uSC,.5))*(.8+nz*.35)*uLit; for(int i=0;i<2;i++){ vec3 d=uG[i].xyz-vP; float e=uG[i].w/(1.+dot(d,d)*.16); c+=vec3(1.3,.42,.09)*e*(.35+.65*max(0.,dot(N,normalize(d+1e-3)))); }
            c=mix(c,uFog,f);` : fire ? `vec2 q=vU*2.-1.; float r=length(q), k=vC.a; float n1=texture2D(tN,vU*.8+vec2(vR*3.1,vR)).r, n2=texture2D(tN,vU*1.9-vec2(vR,vR*2.3)).r; float b=(1.-r)*1.35+(n1-.5)*1.5+(n2-.5)*.6-(1.-k)*1.05; float a=smoothstep(.0,.22,b)*(1.-smoothstep(.85,1.,r)); float hot=clamp(b*.85+k*.42-.3+(n2-.5)*.5,0.,1.);
            vec3 c=mix(vec3(.32,.035,.004),mix(vec3(2.6,.62,.06),vec3(6.,3.4,1.15),smoothstep(.45,1.,hot)),smoothstep(.05,.5,hot))*vC.r; a*=(1.-f);` : 'float r=length(vU-.5)*2.; float a=(1.-smoothstep(.0,1.,r)); a=a*a*vC.a*(1.-f); vec3 c=vC.rgb;'}
          if(a<.004) discard; gl_FragColor=vec4(c,a);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = soft ? 5 : 6; this.mesh.name = mode; scene.add(this.mesh);
  }
  spawn(o) {
    const p = this.n < this.max ? this.p[this.n++] : this.p[(Math.random() * this.max) | 0];
    Object.assign(p, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s0: 1, s1: 1, life: 1, r: 1, g: 1, b: 1, a: 1, drag: 1, grav: 0, stretch: 0, fadeIn: 0.08 }, o);
    p.t = 0; p.rot = Math.random() * 6.28; p.spin = (Math.random() - 0.5) * 0.8;
  }
  update(dt, cam) {
    const P = this.p;
    for (let i = 0; i < this.n; i++) {
      const p = P[i]; p.t += dt;
      if (p.t >= p.life) { this.n--; P[i] = P[this.n]; P[this.n] = p; i--; continue; }
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vy = p.vy * d - p.grav * dt; p.vz *= d; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
      p.d = (p.x - cam.x) ** 2 + (p.y - cam.y) ** 2 + (p.z - cam.z) ** 2;
    }
    if (this.mode === 'soft') { const live = P.slice(0, this.n).sort((a, b) => b.d - a.d); for (let i = 0; i < this.n; i++) P[i] = live[i]; }
    const fire = this.mode === 'fire', a = this.aP.array, c = this.aC.array, v = this.aV.array;
    for (let i = 0; i < this.n; i++) {
      const p = P[i], k = p.t / p.life, j = i * 4, s = lerp(p.s0, p.s1, 1 - (1 - k) ** 2);
      a[j] = p.x; a[j + 1] = p.y; a[j + 2] = p.z; a[j + 3] = s; c[j] = p.r; c[j + 1] = p.g; c[j + 2] = p.b; c[j + 3] = p.a * Math.min(1, k / p.fadeIn) * (fire ? 1 - k : (1 - k) ** 1.2);
      if (p.stretch) { v[j] = p.vx; v[j + 1] = p.vy; v[j + 2] = p.vz; v[j + 3] = p.stretch; } else { v[j] = p.rot; v[j + 1] = v[j + 2] = v[j + 3] = 0; }
    }
    for (const t of [this.aP, this.aC, this.aV]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; }
    this.g.instanceCount = this.n;
  }
}

const R = (a, b) => a + Math.random() * (b - a);

/** Jak dlouho hoří vrak (s) */
const BURN = 110;
export class Effects {
  constructor(scene, data, quality, trace = null, terrain = null) {
    this.trace = trace; this.terrain = terrain; this.soil = data.def.look.snow ? 0.42 : data.def.id === 'pevnost' ? 0.24 : 0.2; if (data.def.look.wet) this.soil *= 1.5;
    this.scene = scene; this.data = data; this.k = quality.particles; const L = this.last = quality.last || 1;
    const look = data.def.look, tex = puffTex();
    this.soft = new ParticlePool(scene, Math.round(1500 * this.k * Math.max(1, L)), 'soft', tex, look); this.glow = { value: [new THREE.Vector4(), new THREE.Vector4()] }; this.soft.mesh.material.uniforms.uG = this.glow; this.fire = new ParticlePool(scene, 420, 'fire', tex, look); this.add = new ParticlePool(scene, 700, 'add', tex, look); this.rings = []; this.trails = [];
    const c = new THREE.Color(look.ground.dirt[1]).lerp(new THREE.Color(look.fog.color), 0.35); this.dust = [c.r, c.g, c.b];
    this.fires = []; this.lights = [0, 1].map(() => { const l = new THREE.PointLight('#ffb060', 0, 40, 1.6); scene.add(l); return l; });
    this.#marks(); this.#craters(); this.#debris(); this.#shells(); this.markState = new Map();
  }

  // ---------- opakovaně používané dávky ----------
  /** Kouř po výbuchu a z vraků vydrží podle nastavení; krátký dým od ústí ne, ten by bránil v míření */
  #stay(t) { return t >= 1.9 ? t * this.last : t; }
  smoke(x, y, z, n, o = {}) { for (let i = 0; i < n * this.k; i++) { const g = R(0.75, 1.1) * (o.tone ?? 0.35); this.soft.spawn({ x: x + R(-1, 1) * (o.spread ?? 0.4), y: y + R(-0.2, 0.6), z: z + R(-1, 1) * (o.spread ?? 0.4), vx: R(-1, 1) * (o.v ?? 1) + (o.vx || 0), vy: R(0.5, 1.4) * (o.up ?? 1), vz: R(-1, 1) * (o.v ?? 1) + (o.vz || 0), s0: o.s0 ?? 0.8, s1: (o.s1 ?? 4) * R(0.7, 1.2), life: R(0.7, 1.2) * this.#stay(o.life ?? 2), r: g, g: g * 0.98, b: g * 0.95, a: o.a ?? 0.7, drag: o.drag ?? 1.4 }); } }
  dirt(x, y, z, n, o = {}) { const [r, g, b] = this.dust; for (let i = 0; i < n * this.k; i++) { const k = R(0.7, 1.05); this.soft.spawn({ x: x + R(-1, 1) * (o.spread ?? 0.5), y: y + R(0, 0.3), z: z + R(-1, 1) * (o.spread ?? 0.5), vx: R(-1, 1) * (o.v ?? 2) + (o.vx || 0), vy: R(0.2, 1) * (o.up ?? 2), vz: R(-1, 1) * (o.v ?? 2) + (o.vz || 0), s0: o.s0 ?? 0.6, s1: (o.s1 ?? 3) * R(0.7, 1.2), life: R(0.7, 1.2) * this.#stay(o.life ?? 1.4), r: r * k, g: g * k, b: b * k, a: o.a ?? 0.6, drag: o.drag ?? 1.8, grav: o.grav ?? 0 }); } }
  sparks(x, y, z, n, dir, sp = 14) { for (let i = 0; i < n; i++) this.add.spawn({ x, y, z, vx: dir.x * sp * R(0.2, 1) + R(-1, 1) * sp * 0.6, vy: dir.y * sp * R(0.2, 1) + R(-0.2, 1) * sp * 0.55, vz: dir.z * sp * R(0.2, 1) + R(-1, 1) * sp * 0.6, s0: 0.11, s1: 0.03, life: R(0.25, 0.75), r: 7, g: 3.6, b: 1.1, grav: 13, drag: 0.6, stretch: 5, fadeIn: 0.01 }); }
  flash(x, y, z, size, life = 0.1, I = 60) { this.add.spawn({ x, y, z, s0: size, s1: size * 1.35, life, r: 5, g: 2.6, b: 0.8, fadeIn: 0.01, drag: 0 }); const l = this.lights.reduce((a, b) => (a.intensity < b.intensity ? a : b)); l.position.set(x, y + 0.4, z); l.intensity = I * 2.4; const G = this.glow.value[this.lights.indexOf(l)]; G.set(x, y, z, Math.min(5, I / 34)); }
  fireball(x, y, z, n, s) { for (let i = 0; i < n; i++) this.fire.spawn({ x: x + R(-1, 1) * s * 0.35, y: y + R(0, 1) * s * 0.35, z: z + R(-1, 1) * s * 0.35, vx: R(-1, 1) * s * 2.1, vy: R(-0.1, 1.5) * s * 1.9, vz: R(-1, 1) * s * 2.1, s0: s * 0.7, s1: s * R(1.5, 2.6), life: R(0.35, 0.95), r: R(0.8, 1.15), drag: 3.4, grav: -2.2, fadeIn: 0.02 }); }
  /** Tlaková vlna: prstenec prachu při zemi a zkřivený vzduch (Ultra) */
  shock(x, y, z, r) { this.rings.push({ pos: new THREE.Vector3(x, y + 0.6, z), t: 0, max: r, r: 0, a: 0 }); if (this.rings.length > 3) this.rings.shift(); const g = this.data.field.heightAt(x, z), n = Math.round(22 * this.k); if (y - g < 3) for (let i = 0; i < n; i++) { const a = i / n * 6.283 + R(-0.1, 0.1), v = r * R(1.9, 2.5); this.dirt(x + Math.cos(a) * 1.2, g + 0.15, z + Math.sin(a) * 1.2, 1 / this.k, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, v: 0.4, up: 0.5, s0: 0.9, s1: r * 0.42, life: 1.5, a: 0.4, drag: 3.1, spread: 0.1 }); } }
  /** Hořící kusy, které za sebou táhnou kouř */
  chunks(x, y, z, n, v) { for (let i = 0; i < n; i++) { const a = R(0, 6.28), h = R(0.25, 1); this.trails.push({ x, y, z, vx: Math.cos(a) * v * h, vy: v * R(0.65, 1.25), vz: Math.sin(a) * v * h, t: 0, life: R(1, 2.1), acc: 0 }); } }
  /** Plameny hořícího vraku */
  flames(x, y, z, k, s = 1) { this.fire.spawn({ x: x + R(-0.7, 0.7) * s, y: y + R(-0.1, 0.2), z: z + R(-0.7, 0.7) * s, vx: R(-0.3, 0.5), vy: R(1.4, 2.8) * (0.6 + k * 0.5), vz: R(-0.3, 0.3), s0: R(0.7, 1.2) * s * (0.5 + k * 0.6), s1: R(0.9, 1.6) * s * (0.4 + k * 0.6), life: R(0.45, 0.95), r: R(0.7, 1), drag: 0.4, fadeIn: 0.12 }); }

  shot(pos, dir, cal) {
    this.flash(pos.x + dir.x * 0.7, pos.y + dir.y * 0.7, pos.z + dir.z * 0.7, 2.4 * cal, 0.09, 70 * cal);
    for (let i = 0; i < 7; i++) this.add.spawn({ x: pos.x, y: pos.y, z: pos.z, vx: dir.x * R(8, 34) + R(-2, 2), vy: dir.y * R(8, 34) + R(-2, 2), vz: dir.z * R(8, 34) + R(-2, 2), s0: 0.55 * cal, s1: 1.3 * cal, life: R(0.05, 0.13), r: 3, g: 1.2, b: 0.25, drag: 7, fadeIn: 0.01 });
    for (let i = 0; i < 13; i++) { const v = R(2, 15); this.smoke(pos.x + dir.x * 0.5, pos.y - 0.1, pos.z + dir.z * 0.5, 1 / this.k, { vx: dir.x * v, vz: dir.z * v, v: 0.9, up: 0.5, s0: 0.5 * cal, s1: 3 * cal, life: 1.5, tone: 0.62, a: 0.42, drag: 2.6 }); }
    const gy = this.data.field.heightAt(pos.x, pos.z); // tlaková vlna zvedne prach
    if (pos.y - gy < 4) for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28, v = R(4, 8); this.dirt(pos.x + Math.cos(a), gy + 0.1, pos.z + Math.sin(a), 1 / this.k, { vx: Math.cos(a) * v, vz: Math.sin(a) * v, v: 0.5, up: 0.7, s0: 0.7, s1: 3.2 * cal, life: 1.4, a: 0.38, drag: 2.8 }); }
  }
  impact(e) {
    const { x, y, z } = e.pos, n = e.normal;
    if (e.kind === 'terrain') { this.dirt(x, y, z, 16, { up: 9, v: 2.2, s0: 0.5, s1: 3.4, life: 1.5, a: 0.8, grav: 4 }); this.dirt(x, y, z, 9, { up: 1, v: 5, s1: 4, life: 1.8, a: 0.4 }); this.flash(x, y + 0.3, z, 1.5, 0.07, 20); this.#crater(x, y, z, n); this.throwDebris(x, y + 0.2, z, 6, '#4e4030', 7); }
    else if (e.kind === 'object') { this.smoke(x, y, z, 13, { tone: 0.62, vx: n.x * 4, vz: n.z * 4, v: 1.6, s1: 3.2, life: 1.7, a: 0.62 }); this.sparks(x, y, z, 7, n, 9); this.flash(x, y, z, 1.1, 0.06, 16); this.throwDebris(x, y, z, 7, '#8a8274', 6, n); }
    else { const pen = e.result === 'pen', ric = e.result === 'ricochet'; this.sparks(x, y, z, pen ? 34 : 18, ric ? { x: e.dir.x + n.x, y: 0.5, z: e.dir.z + n.z } : n, ric ? 22 : 14); this.flash(x, y, z, pen ? 2.6 : 1.3, 0.09, pen ? 50 : 22); this.smoke(x, y, z, pen ? 9 : 4, { tone: pen ? 0.16 : 0.45, s1: 2.4, life: 1.4, vx: n.x * 2, vz: n.z * 2 }); if (pen) this.fireball(x, y, z, 6, 0.7); }
  }
  /** Zřícení budovy */
  collapse({ x, y, z }) {
    this.dirt(x, y + 1, z, 46, { spread: 5, up: 3, v: 4.5, s0: 2, s1: 9, life: 3.4, a: 0.7, drag: 1.5 }); this.smoke(x, y + 2, z, 20, { spread: 4, tone: 0.62, s0: 2, s1: 9, life: 4, up: 1.6, v: 2, a: 0.55 });
    for (const c of ['#9a7a62', '#8a5a44', '#6a5644']) this.throwDebris(x, y + 2.4, z, 16, c, 7, { x: 0, y: 1, z: 0 }, 3.6);
  }
  /** Dopad dělostřeleckého granátu */
  blast({ x, y, z }, r) {
    this.flash(x, y + 0.8, z, r * 0.7, 0.12, 120); this.fireball(x, y + 0.3, z, 14, 1.7); this.dirt(x, y, z, 26, { up: 15, v: 3, s0: 0.9, s1: 5.5, life: 2, a: 0.85, grav: 5, spread: 1.2 }); this.dirt(x, y, z, 20, { up: 1.2, v: 10, s1: 5, life: 2, a: 0.45 }); this.smoke(x, y + 1, z, 12, { tone: 0.16, s0: 1.2, s1: 6, life: 2.8, up: 3, v: 2 }); this.throwDebris(x, y + 0.4, z, 14, '#4e4030', 10); this.#crater(x, y, z, { x: 0, y: 1, z: 0 }, 3.6); this.shock(x, y, z, r * 1.3); this.chunks(x, y + 0.5, z, 5, 9);
  }
  explode(x, y, z) {
    this.flash(x, y + 1, z, 8, 0.16, 260); this.fireball(x, y + 1, z, 30, 2.6); this.sparks(x, y + 1.4, z, 60, { x: 0, y: 1, z: 0 }, 22);
    this.smoke(x, y + 1.5, z, 26, { tone: 0.1, s0: 1.6, s1: 8, life: 3.6, up: 4, v: 3.4, a: 0.85 }); this.dirt(x, y, z, 22, { up: 1.4, v: 9, s1: 6, life: 2.2, a: 0.5 }); this.throwDebris(x, y + 1.3, z, 18, '#2b2723', 12); this.#crater(x, y, z, { x: 0, y: 1, z: 0 }, 4);
    this.fires.push({ x, y: y + 1.5, z, t: 0, acc: 0 }); this.shock(x, y, z, 15); this.chunks(x, y + 1.6, z, 8, 11);
    for (let i = 0; i < 12; i++) this.fire.spawn({ x: x + R(-0.7, 0.7), y: y + 1.6, z: z + R(-0.7, 0.7), vx: R(-1.2, 1.2), vy: R(7, 15), vz: R(-1.2, 1.2), s0: 1.2, s1: R(2.4, 3.8), life: R(0.5, 1.15), r: 1.1, drag: 2, fadeIn: 0.02 }); // sloup ohně z poklopů
  }
  broken(type, e) {
    const y = e.y + 1.4;
    if (type === 'tree') { this.dirt(e.x, y - 0.4, e.z, 7, { up: 1.6, v: 1.6, s1: 2.2 }); return; }
    const col = { stonewall: '#8c8678', fence: '#7a6248', crates: '#8c8a64', haybale: '#c4a654', sandbags: '#94835c', tower: '#7a6248', chimney: '#96604a', lamp: '#33352f', barricade: '#8a7a68', logs: '#8f7656', ruin: '#96604a', stub: '#9a8a76', shed: '#8c7355' }[type] || '#777', big = ['shed', 'ruin', 'barricade'].includes(type), wall = ['stonewall', 'ruin', 'stub'].includes(type);
    if (big) { this.dirt(e.x, y - 0.5, e.z, 26, { spread: 2.4, up: 2.4, v: 3, s0: 1.2, s1: 5.5, life: 2.2, a: 0.6, drag: 1.4 }); this.throwDebris(e.x, y + 0.4, e.z, 20, type === 'ruin' ? '#b0705a' : '#6f5a45', 6.5, { x: e.dx, y: 0.9, z: e.dz }, 2.4); }
    if (type === 'sandbags') this.dirt(e.x, y - 0.9, e.z, 22, { spread: 1.8, up: 1.4, v: 2.2, s0: 0.8, s1: 3.6, life: 1.7, a: 0.6 });
    this.throwDebris(e.x, y - 0.4, e.z, wall ? 34 : 20, col, 5, { x: e.dx, y: 0.6, z: e.dz }, ['stonewall', 'ruin'].includes(type) ? 3.4 : 1.2); this.dirt(e.x, y - 0.6, e.z, 14, { spread: type === 'stonewall' || type === 'fence' ? 2.2 : 0.7, up: 2, s1: 2.8, life: 1.3 });
  }
  /** Bubliny a pěna na hladině nad potopeným tankem */
  bubbles(x, z, n = 2) { const y = this.data.field.water + 0.08; for (let i = 0; i < n; i++) this.soft.spawn({ x: x + R(-1.5, 1.5), y, z: z + R(-1.5, 1.5), vx: R(-0.4, 0.4), vy: R(0.4, 1.6), vz: R(-0.4, 0.4), s0: 0.25, s1: R(0.7, 1.7), life: R(0.5, 1.1), r: 0.82, g: 0.88, b: 0.9, a: 0.6, grav: 3 }); }
  /** Prach od pásů, výfuk a kouř poškozeného tanku */
  tankTrail(sim, dt, camDist) {
    if (camDist > 170) return;
    const sp = Math.abs(sim.speed) + Math.abs(sim.yawRate) * 1.6, d = sim.config.dims, s = Math.sin(sim.yaw), c = Math.cos(sim.yaw);
    if (sp > 1.5 && sim.grounded && Math.random() < dt * sp * 2.6) for (const e of [-1, 1]) {
      const b = -Math.sign(sim.speed || 1) * d.length * 0.45, x = sim.pos.x + s * b + c * e * d.width * 0.4, z = sim.pos.z + c * b - s * e * d.width * 0.4;
      if (sim.inWater > 0.2) this.soft.spawn({ x, y: this.data.field.water + 0.1, z, vx: R(-1, 1), vy: R(1, 3), vz: R(-1, 1), s0: 0.4, s1: 1.8, life: 0.7, r: 0.8, g: 0.86, b: 0.88, a: 0.5, grav: 5 }); else this.dirt(x, sim.pos.y + 0.1, z, 1, { up: 0.9, v: 0.7, s0: 0.6, s1: 1.5 + sp * 0.17, life: 1.5, a: 0.3, spread: 0.3 });
    }
    if (sim.sunk) { if (sim.alive && Math.random() < dt * 22) this.bubbles(sim.pos.x, sim.pos.z, 1); return; }
    if (sim.alive && Math.random() < dt * (5 + sp)) { const b = sim.config.id === 'kladivo' ? 1.5 : -d.length * 0.48, e = sim.config.id === 'kladivo' ? -d.width * 0.56 : (Math.random() < 0.5 ? -0.5 : 0.5); this.smoke(sim.pos.x + s * b + c * e, sim.pos.y + d.height * 0.52, sim.pos.z + c * b - s * e, 1, { tone: 0.28, s0: 0.22, s1: 1.3, life: 0.8, a: 0.2, spread: 0.05, v: 0.3 }); }
    if (sim.alive && sim.hp < sim.maxHp * 0.35 && Math.random() < dt * 11) this.smoke(sim.pos.x - s, sim.pos.y + d.height * 0.8, sim.pos.z - c, 1, { tone: 0.12, s0: 0.5, s1: 3, life: 2.2, a: 0.5, up: 2 });
  }

  /** Vyřazené části jsou vidět: hořící motor, kouřící lafeta, jiskry u přetrženého pásu */
  damaged(sim, dt) {
    if (!sim.alive) return; const M = sim.modules, d = sim.config.dims, s = Math.sin(sim.yaw), c = Math.cos(sim.yaw), at = (f, l, h) => [sim.pos.x + s * f + c * l, sim.pos.y + h, sim.pos.z + c * f - s * l];
    if (M.engine > 0) {
      const front = sim.config.id === 'kladivo', [x, y, z] = at(d.length * (front ? 0.28 : -0.34), R(-0.5, 0.5), d.height * 0.6);
      if (Math.random() < dt * 16) this.smoke(x, y + 0.2, z, 1 / this.k, { tone: 0.09, s0: 0.6, s1: 3.6, life: 2.2, up: 2.8, v: 0.5, a: 0.66 });
      if (Math.random() < dt * 26) this.flames(x, y - 0.05, z, 0.35, 0.5);
    }
    if (M.gun > 0 && Math.random() < dt * 9) { const a = sim.yaw + sim.turretYaw, f = d.width * 0.45, p = sim.config.turret.pivot; this.smoke(sim.pos.x + s * p[2] + Math.sin(a) * f, sim.pos.y + p[1] + 0.45, sim.pos.z + c * p[2] + Math.cos(a) * f, 1 / this.k, { tone: 0.3, s0: 0.25, s1: 1.5, life: 1.3, up: 1.4, v: 0.25, a: 0.45, spread: 0.12 }); if (Math.random() < 0.12) this.sparks(sim.pos.x + s * p[2] + Math.sin(a) * f, sim.pos.y + p[1] + 0.4, sim.pos.z + c * p[2] + Math.cos(a) * f, 4, { x: Math.sin(a), y: 0.5, z: Math.cos(a) }, 5); }
    if (M.track > 0 && Math.random() < dt * 0.9) { const [x, y, z] = at(-d.length * 0.4, sim.brokenSide * d.width * 0.42, 0.4); this.sparks(x, y, z, 5, { x: 0, y: 0.6, z: 0 }, 4); }
  }

  // ---------- stopy pásů ----------
  #marks() {
    const N = this.mN = Math.round(3600 * Math.max(1, this.last)), g = new THREE.BufferGeometry(); this.mi = 0; this.mCount = 0; this.mPos = new THREE.BufferAttribute(new Float32Array(N * 12), 3); this.mPos.setUsage(THREE.DynamicDrawUsage); this.mUv = new THREE.BufferAttribute(new Float32Array(N * 8), 2);
    const idx = new Uint16Array(N * 6); for (let i = 0; i < N; i++) idx.set([0, 2, 1, 1, 2, 3].map((k) => k + i * 4), i * 6); g.setAttribute('position', this.mPos); g.setAttribute('uv', this.mUv); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.setDrawRange(0, 0);
    const t = canvasTexture(64, 64, (c) => { const gr = c.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(28,20,12,0)'); gr.addColorStop(0.14, 'rgba(28,20,12,.5)'); gr.addColorStop(0.86, 'rgba(28,20,12,.5)'); gr.addColorStop(1, 'rgba(28,20,12,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 64); c.fillStyle = 'rgba(18,12,7,.55)'; for (const y of [6, 38]) c.fillRect(6, y, 52, 14); }); t.wrapT = THREE.RepeatWrapping;
    this.markMesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); this.markMesh.frustumCulled = false; this.markMesh.renderOrder = 1; this.scene.add(this.markMesh);
  }
  trackMarks(sim, gear) {
    let st = this.markState.get(sim.id); if (!st) this.markState.set(sim.id, (st = { x: sim.pos.x, z: sim.pos.z, yaw: sim.yaw, v: 0, prev: null }));
    const moved = Math.hypot(sim.pos.x - st.x, sim.pos.z - st.z), turned = Math.abs(sim.yaw - st.yaw); if (moved < 0.7 && turned < 0.12) return;
    if (sim.inWater > 0.15) this.terrain?.wake(sim.pos.x, sim.pos.z, Math.min(1, 0.25 + Math.abs(sim.speed) * 0.09));
    if (!sim.grounded || sim.inWater > 0.1) { st.prev = null; st.x = sim.pos.x; st.z = sim.pos.z; return; }
    const f = this.data.field, s = Math.sin(sim.yaw), c = Math.cos(sim.yaw), b = -Math.sign(sim.speed || 1) * sim.config.dims.length * 0.3; const edge = [];
    for (const e of [1, -1]) for (const w of [0.5, -0.5]) { const o = e * gear.trackX + w * gear.trackWidth, x = sim.pos.x + s * b + c * o, z = sim.pos.z + c * b - s * o; edge.push([x, f.heightAt(x, z) + 0.045, z]); }
    st.v += Math.max(moved, 0.4) / 0.6;
    if (st.prev) for (const k of [0, 2]) { const i = this.mi; this.mPos.array.set([...st.prev[k], ...st.prev[k + 1], ...edge[k], ...edge[k + 1]], i * 12); const v0 = st.pv, v1 = st.v; this.mUv.array.set([0, v0, 1, v0, 0, v1, 1, v1], i * 8); this.mPos.addUpdateRange(i * 12, 12); this.mUv.addUpdateRange(i * 8, 8); this.mi = (i + 1) % this.mN; this.mCount = Math.min(this.mN, this.mCount + 1); this.dirty = true; }
    if (st.prev && this.trace && !f.iceAt(sim.pos.x, sim.pos.z)) { const k = this.soil * (0.75 + Math.min(1, sim.config.stats.mass / 60) * 0.6) * (turned > 0.09 ? 1.25 : 1), P = st.prev.map((q) => [q[0], q[2]]), Q = edge.map((q) => [q[0], q[2]]); for (const i of [0, 2]) this.trace.track([P[i], P[i + 1]], [Q[i], Q[i + 1]], Math.min(0.75, k), 1); this.trace.track([P[1], P[2]], [Q[1], Q[2]], 0, 0.42); }
    st.prev = edge; st.pv = st.v; st.x = sim.pos.x; st.z = sim.pos.z; st.yaw = sim.yaw;
  }

  // ---------- krátery, trosky, střely ----------
  #craters() {
    const t = canvasTexture(128, 128, (g) => { const r = makeRng(8); g.translate(64, 64); for (let i = 0; i < 80; i++) { const a = r() * 6.28, d = r() * 34, s = 9 + r() * 18, gr = g.createRadialGradient(Math.cos(a) * d, Math.sin(a) * d, 0, Math.cos(a) * d, Math.sin(a) * d, s); gr.addColorStop(0, 'rgba(18,13,9,.2)'); gr.addColorStop(1, 'rgba(18,13,9,0)'); g.fillStyle = gr; g.fillRect(-64, -64, 128, 128); } });
    const g = new THREE.PlaneGeometry(1, 1); g.rotateX(-Math.PI / 2); this.cr = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }), 96); this.cr.count = 0; this.ci = 0; this.cr.frustumCulled = false; this.cr.renderOrder = 1; this.scene.add(this.cr);
  }
  #crater(x, y, z, n, s = 1.7) { if (this.trace && !this.data.field.iceAt(x, z)) { this.trace.crater(x, z, s, Math.min(0.4, 0.1 + s * 0.08)); return; } const m = new THREE.Matrix4().compose(new THREE.Vector3(x, this.data.field.heightAt(x, z) + 0.05, z), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(n.x, n.y, n.z).normalize()).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), R(0, 6))), new THREE.Vector3(s * 2, 1, s * 2)); this.cr.setMatrixAt(this.ci, m); this.ci = (this.ci + 1) % 96; this.cr.count = Math.min(96, this.cr.count + 1); this.cr.instanceMatrix.needsUpdate = true; }
  #debris() { const N = this.dN = Math.round(480 * Math.max(1, this.last)); this.dMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.16, 0), new THREE.MeshStandardMaterial({ roughness: 0.95 }), N); this.dMesh.castShadow = true; this.dMesh.frustumCulled = false; this.dMesh.setColorAt(0, new THREE.Color()); this.dMesh.count = N; const z = new THREE.Matrix4().makeScale(0, 0, 0); for (let i = 0; i < N; i++) this.dMesh.setMatrixAt(i, z); this.deb = Array.from({ length: N }, () => ({ life: 0 })); this.di = 0; this.scene.add(this.dMesh); }
  throwDebris(x, y, z, n, color, v, dir = { x: 0, y: 1, z: 0 }, spread = 0.3) { const c = new THREE.Color(color); for (let i = 0; i < n; i++) { const d = this.deb[this.di]; Object.assign(d, { x: x + R(-1, 1) * spread, y: y + R(-0.3, 0.5), z: z + R(-1, 1) * spread, vx: dir.x * v * 0.6 + R(-1, 1) * v * 0.5, vy: R(0.3, 1) * v, vz: dir.z * v * 0.6 + R(-1, 1) * v * 0.5, s: R(0.4, 1.7), life: R(30, 55) * this.last, a: R(0, 6), w: R(-9, 9), rest: false }); this.dMesh.setColorAt(this.di, c); this.di = (this.di + 1) % this.dN; } this.dMesh.instanceColor.needsUpdate = true; }
  #shells() { this.sh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6).scale(1, 1, 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 4.6, 1.8), toneMapped: true }), 32); this.sh.count = 0; this.sh.frustumCulled = false; this.scene.add(this.sh); }

  /** Rozežene kouř a oheň kolem místa, aby byl vidět zásah */
  /** Kouřová clona. Hustota je všude stejná, na nízké kvalitě by jinak bylo skrz vidět. */
  veil(clouds, time, dt) {
    for (const c of clouds) {
      if (time < c.from || time > c.until - 1) continue; if (!c.pop) { c.pop = true; this.flash(c.x, c.y + 0.8, c.z, 0.9, 0.06, 10); for (let i = 0; i < 14; i++) this.#puff(c, 0.75); }
      c.acc = (c.acc || 0) + dt * 16; while (c.acc > 1) { c.acc--; this.#puff(c, Math.min(1, 0.6 + time - c.from)); }
    }
  }
  #puff(c, k) { const a = R(0, 6.28), r = Math.sqrt(Math.random()) * c.r * 0.95 * k, g = R(0.8, 0.95); this.soft.spawn({ x: c.x + Math.cos(a) * r, y: c.y + R(0.5, 2.9), z: c.z + Math.sin(a) * r, vx: R(-0.4, 0.4), vy: R(0.1, 0.6), vz: R(-0.4, 0.4), s0: 2.4 + 2.2 * k, s1: R(5.2, 6.6), life: R(1.8, 2.6), r: g, g, b: g * 1.01, a: 0.95, drag: 0.6, fadeIn: 0.14 }); }
  clearSmoke() { this.soft.n = this.add.n = this.fire.n = 0; this.fires.length = this.trails.length = this.rings.length = 0; }
  dispose() { this.markMesh.material.map.dispose(); this.cr.material.map.dispose(); }

  update(dt, cam, projectiles, alpha) {
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
    for (const l of this.lights) l.intensity *= Math.exp(-22 * dt); for (const g of this.glow.value) g.w *= Math.exp(-3.4 * dt);
    for (const w of this.rings) { w.t += dt; const k = w.t / 0.42; w.r = w.max * (1 - (1 - Math.min(1, k)) ** 2); w.a = 0.016 * Math.max(0, 1 - k); } this.rings = this.rings.filter((w) => w.t < 0.42);
    for (const c of this.trails) { c.t += dt; c.vy -= 13 * dt; c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt; if (c.y < this.data.field.heightAt(c.x, c.z)) { c.t = c.life; this.dirt(c.x, c.y + 0.1, c.z, 2, { up: 1.4, s1: 1.2 }); } const k = 1 - c.t / c.life; c.acc += dt; while (c.acc > 0.028) { c.acc -= 0.028; this.smoke(c.x, c.y, c.z, 1 / this.k, { tone: 0.16, s0: 0.3, s1: 1.5, life: 1.3, a: 0.5 * k + 0.08, spread: 0.05, v: 0.15, up: 0.3 }); if (k > 0.35) this.fire.spawn({ x: c.x, y: c.y, z: c.z, s0: 0.5 * k + 0.15, s1: 0.2, life: 0.22, r: 1, drag: 0, fadeIn: 0.01 }); } } this.trails = this.trails.filter((c) => c.t < c.life);
    for (const f of this.fires) { f.t += dt; f.acc += dt; const burn = BURN * this.last; if (f.t > burn) continue; const fade = 1 - f.t / burn, gap = f.t < 40 ? 0.075 : 0.14; while (f.acc > gap) { f.acc -= gap; if (Math.random() < fade + 0.2) this.smoke(f.x, f.y + 0.3, f.z, 1, { tone: 0.09, s0: 1, s1: 6.5, life: 4.5, up: 3.2, v: 0.4, a: 0.62 * (0.4 + fade * 0.6), drag: 0.35, vx: 0.8 }); if (Math.random() < 0.25 + fade) this.flames(f.x, f.y - 0.2, f.z, fade); if (Math.random() < fade * 0.16) this.sparks(f.x, f.y + 0.4, f.z, 2, { x: 0.1, y: 1, z: 0 }, 5); } }
    let any = false;
    this.deb.forEach((d, i) => { if (d.life <= 0) return; d.life -= dt; if (d.rest && d.life > 0.6) return; any = true; if (!d.rest) { d.vy -= 14 * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.a += d.w * dt; const g = this.data.field.heightAt(d.x, d.z) + 0.05; if (d.y < g) { d.y = g; if (Math.abs(d.vy) < 2) d.rest = true; d.vy *= -0.3; d.vx *= 0.5; d.vz *= 0.5; } } this.dMesh.setMatrixAt(i, m.compose(p.set(d.x, d.y, d.z), q.setFromEuler(e.set(d.a, d.a * 0.7, 0)), s.set(1, 0.55 + (i % 5) * 0.13, 0.7 + (i % 3) * 0.3).multiplyScalar(d.s * 0.72 * Math.min(1, Math.max(0, d.life) * 2)))); });
    if (any) this.dMesh.instanceMatrix.needsUpdate = true;
    if (this.dirty) { this.mPos.needsUpdate = this.mUv.needsUpdate = true; this.markMesh.geometry.setDrawRange(0, this.mCount * 6); this.dirty = false; }
    let n = 0;
    for (const pr of projectiles) { if (n >= 32) break; p.copy(pr.pos).addScaledVector(pr.vel, (alpha - 1) * TICK); if (pr.muzzle && (p.x - pr.muzzle.x) * pr.vel.x + (p.z - pr.muzzle.z) * pr.vel.z < 0) continue; const d = p.distanceTo(cam); this.sh.setMatrixAt(n++, m.compose(p, q.setFromUnitVectors(Z, s.copy(pr.vel).normalize()), new THREE.Vector3(1 + d * 0.012, 1 + d * 0.012, 12)));
      // rychlou střelu oko zachytí hlavně podle stopy: kouř po celé dráze uražené za snímek
      const back = Math.min(pr.vel.length() * dt, pr.muzzle ? p.distanceTo(pr.muzzle) : 0), n2 = Math.min(8, Math.ceil(back / 2.5)); for (let i = 0; i < n2; i++) { const k = back * (i + Math.random()) / n2; this.smoke(p.x - s.x * k, p.y - s.y * k, p.z - s.z * k, 1 / this.k, { tone: 0.8, s0: 0.14, s1: 0.6, life: 0.5, a: 0.22, spread: 0, v: 0.1, up: 0.1 }); } }
    this.sh.count = n; this.sh.instanceMatrix.needsUpdate = true;
    this.soft.update(dt, cam); this.fire.update(dt, cam); this.add.update(dt, cam);
  }
}
