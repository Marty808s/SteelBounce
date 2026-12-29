// Obloha s oblaky, slunce se stíny a odrazové prostředí odvozené z oblohy.
import * as THREE from 'three';
import { SNOW } from '../utils/snow.js';

const frag = `
varying vec3 vDir; uniform vec3 uTop,uHor,uGnd,uSunCol,uSun; uniform float uCloud,uTime,uDisc,uLit;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float fb3(vec2 p){ float s=0.,a=.5; for(int i=0;i<3;i++){ s+=a*n(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s+.06; }
float fbm(vec2 p){ float s=0.,a=.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(17.3,9.1); a*=.5; } return s; }
void main(){
  vec3 d=normalize(vDir); float y=d.y;
  vec3 c=mix(uHor,uTop,pow(clamp(y,0.,1.),.52));
  float s=max(dot(d,uSun),0.);
  c+=uSunCol*(pow(s,8.)*.12+pow(s,60.)*.25);
  if(y>.01 && uCloud>0.){
    vec2 p=d.xz/(y+.12)*1.15+uTime*.004;
    float f=fbm(p*1.3), f2=fbm(p*1.3+uSun.xz*.22);
    float m=smoothstep(1.-uCloud*.78,1.18-uCloud*.42,f+.18*fbm(p*5.));
    #ifdef ULTRA
      // světlo prochází mrakem směrem od slunce, okraje svítí a spodek tmavne
      vec2 st=normalize(uSun.xz+1e-4)*.055; float th=0.; for(int i=1;i<5;i++) th+=max(0.,fb3(p*1.3+st*float(i))+.09-(1.-uCloud*.6)); float det=fb3(p*9.+uTime*.01); m=smoothstep(1.-uCloud*.78,1.12-uCloud*.42,f+.18*fbm(p*5.)+(det-.5)*.16);
      float lit=clamp(exp(-th*2.1)*1.05+.06+(f-f2)*1.2,0.,1.); lit+=(1.-m)*m*.7;
      float ci=smoothstep(.45,.95,fb3(vec2(p.x*.9+p.y*.35,p.y*3.2-p.x*.6)+uTime*.002))*.3*(1.-m); c=mix(c,uHor*1.12,ci*smoothstep(.05,.4,y));
    #else
    float lit=clamp(.62+(f-f2)*2.6,0.,1.);
    #endif
    vec3 cc=mix(mix(uTop,uHor,.75)*.78,vec3(1.03)*mix(vec3(1.),uSunCol,.35)*uLit,lit)+uSunCol*pow(s,14.)*.35*uLit;
    c=mix(c,cc,m*smoothstep(.01,.2,y)*.93);
  }
  if(uLit<.5 && y>0.){ vec3 q=d*170.; vec3 i=floor(q); float r=fract(sin(dot(i,vec3(12.99,78.23,37.72)))*43758.5); float z=length(fract(q)-.5); c+=vec3(.85,.9,1.)*step(.9965,r)*smoothstep(.32,.05,z)*smoothstep(0.,.25,y)*(.35+r*200.-199.3)*.9; }
  c+=uSunCol*smoothstep(.99965,.9998,dot(d,uSun))*uDisc;
  c=mix(c,uGnd,smoothstep(.0,-.06,y));
  gl_FragColor=vec4(c,1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, renderer, look, { shadowSize = 2048, shadowRange = 70, ultra = false } = {}) {
    this.scene = scene; this.snow = look.snow || 0; this.range = shadowRange;
    const e = look.sun.elev * Math.PI / 180, a = look.sun.azim * Math.PI / 180;
    this.sunDir = new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e));
    this.uni = {
      uTop: { value: new THREE.Color(look.sky.top) }, uHor: { value: new THREE.Color(look.sky.horizon) }, uGnd: { value: new THREE.Color(look.sky.ground) },
      uSunCol: { value: new THREE.Color(look.sun.color) }, uSun: { value: this.sunDir }, uCloud: { value: look.sky.cloud }, uTime: { value: 0 }, uLit: { value: look.night ? 0.13 : 1 }, uDisc: { value: 0 },
    };
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 20), new THREE.ShaderMaterial({
      uniforms: this.uni, defines: ultra ? { ULTRA: 1 } : {}, side: THREE.BackSide, depthWrite: false, fog: false,
      vertexShader: 'varying vec3 vDir; void main(){ vDir=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }', fragmentShader: frag,
    }));
    this.dome.frustumCulled = false; this.dome.renderOrder = 0.6; // naposledy z neprůhledných: počítá se jen viditelný kus oblohy

    const pm = new THREE.PMREMGenerator(renderer), s = new THREE.Scene();
    s.add(this.dome);
    this.env = pm.fromScene(s, 0, 0.1, 2000); pm.dispose();
    this.uni.uDisc.value = 12;
    scene.add(this.dome);
    scene.environment = this.env.texture; scene.environmentIntensity = look.envIntensity;
    scene.fog = new THREE.FogExp2(look.fog.color, look.fog.density);

    const sun = this.sun = new THREE.DirectionalLight(look.sun.color, look.sun.intensity);
    sun.castShadow = shadowSize > 0;
    if (shadowSize) {
      sun.shadow.mapSize.set(shadowSize, shadowSize);
      const c = sun.shadow.camera; c.left = c.bottom = -shadowRange; c.right = c.top = shadowRange; c.near = 1; c.far = 320;
      sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
    }
    scene.add(sun, sun.target);
    this.texel = (shadowRange * 2) / (shadowSize || 1024);
    this.right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this.sunDir).normalize();
    this.up = new THREE.Vector3().crossVectors(this.sunDir, this.right);
  }
  /** Jak daleko sahají stíny */
  setReach(r) { if (!this.sun.castShadow) return; const c = this.sun.shadow.camera; c.left = c.bottom = -r; c.right = c.top = r; c.updateProjectionMatrix(); this.texel = (r * 2) / this.sun.shadow.mapSize.x; }
  /** Stínová mapa následuje střed dění, zaokrouhlená na texely, aby se stíny nechvěly. */
  update(dt, focus) {
    SNOW.value = this.snow;
    this.uni.uTime.value += dt;
    const t = this.texel, f = focus, snap = (v) => Math.round(f.dot(v) / t) * t - f.dot(v);
    this.sun.target.position.copy(f).addScaledVector(this.right, snap(this.right)).addScaledVector(this.up, snap(this.up));
    this.sun.position.copy(this.sun.target.position).addScaledVector(this.sunDir, 160);
  }
  dispose() { this.env.dispose(); this.sun.dispose(); }
}
