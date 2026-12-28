// Padající sníh, vánice, déšť a písek kolem kamery; pohyb počítá grafická karta.
import * as THREE from 'three';
const KIND = {
  snow: { n: 1, fall: '2.2+aR*1.6', wind: 1.5, col: '.93,.95,.98', a: 0.85 },
  blizzard: { n: 2.4, fall: '3.2+aR*2.2', wind: 13, col: '.93,.95,.98', a: 0.9 },
  sand: { n: 2.6, fall: '.5+aR*.7', wind: 19, col: '.78,.58,.36', a: 0.75 },
};
export class Snowfall {
  constructor(scene, count = 3500, kind = 'snow') {
    if (kind === 'rain') { this.#rain(scene, count); return; }
    const K = KIND[kind]; count = Math.round(count * K.n);
    const p = new Float32Array(count * 3), r = new Float32Array(count); for (let i = 0; i < p.length; i++) p[i] = Math.random(); for (let i = 0; i < count; i++) r[i] = Math.random();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    this.u = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 1 } };
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute float aR; uniform float uT,uPx; uniform vec3 uCam; varying float vA; const vec3 B=vec3(56.,34.,56.);
        void main(){ vec3 p=position*B; p.y-=uT*(${K.fall}); p.x+=uT*${K.wind.toFixed(1)}*(.8+aR*.4)+sin(uT*.9+aR*40.)*.7; p.z+=cos(uT*.7+aR*30.)*.7; p=mod(p-uCam+B*.5,B)-B*.5+uCam;
          vec4 v=modelViewMatrix*vec4(p,1.); float d=-v.z; vA=smoothstep(.6,3.,d)*(1.-smoothstep(18.,28.,d))*${K.a}; gl_Position=projectionMatrix*v; gl_PointSize=clamp(uPx*(.035+aR*.03)/max(d,.1),1.2,9.); }`,
      fragmentShader: `varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; float a=(1.-smoothstep(.4,1.,r))*vA; if(a<.01) discard; gl_FragColor=vec4(${K.col},a); }` }));
    this.points.frustumCulled = false; this.points.renderOrder = 7; scene.add(this.points);
  }
  /** Déšť: šikmé čárky */
  #rain(scene, count) {
    const n = Math.round(count * 1.3), p = new Float32Array(n * 6), e = new Float32Array(n * 2), r = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const q = [Math.random(), Math.random(), Math.random()], w = Math.random(); p.set([...q, ...q], i * 6); e[i * 2 + 1] = 1; r[i * 2] = r[i * 2 + 1] = w; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    this.u = { uT: { value: 0 }, uCam: { value: new THREE.Vector3() }, uPx: { value: 1 } };
    this.points = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute float aE,aR; uniform float uT; uniform vec3 uCam; varying float vA; const vec3 B=vec3(44.,30.,44.); const vec3 V=vec3(3.2,-26.,1.4);
        void main(){ vec3 p=position*B+V*uT*(.85+aR*.3); p=mod(p-uCam+B*.5,B)-B*.5+uCam; float d=length(p-uCam); p-=normalize(V)*aE*(.55+aR*.5); vA=smoothstep(1.,4.,d)*(1.-smoothstep(13.,21.,d))*(1.-aE)*.42; gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.); }`,
      fragmentShader: 'varying float vA; void main(){ if(vA<.01) discard; gl_FragColor=vec4(.78,.84,.9,vA); }' }));
    this.points.frustumCulled = false; this.points.renderOrder = 7; scene.add(this.points);
  }
  update(dt, camera) { this.u.uT.value += dt; this.u.uCam.value.copy(camera.position); this.u.uPx.value = innerHeight * devicePixelRatio / Math.tan(camera.fov * Math.PI / 360) / 2; }
}
