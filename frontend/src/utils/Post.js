// Dodatečné efekty. Vysoká kvalita: jemné stíny v koutech (SSAO), záře jasných míst a vinětace.
// Ultra navíc: sluneční paprsky, mlha v údolí, stíny mraků, odrazy na vodě, rozmazání pohybu, hloubka ostrosti a tlakové vlny.
import * as THREE from 'three';
import { Noise2D, clamp } from './math.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const vert = 'varying vec2 vU; void main(){ vU=uv; gl_Position=vec4(position.xy,0.,1.); }';
const DEPTH = `uniform highp sampler2D tD; uniform vec2 uNF; uniform vec2 uP;
  float vz(vec2 u){ float d=texture2D(tD,u).x; return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x)); }
  vec3 vp(vec2 u){ float z=vz(u); return vec3((u*2.-1.)*uP*z,-z); }`;

/** Bezešvý šum pro stíny mraků */
let cloudTex;
const clouds = () => cloudTex ||= (() => { const n = 256, N = new Noise2D(21), d = new Uint8Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) d[j * n + i] = clamp((N.fbm(i / n * 4, j / n * 4, 5, 4) * 0.9 + 0.5) * 255, 0, 255); const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; })();
const WORLD = `uniform mat4 uIVP; uniform vec3 uCam; vec3 wp(vec2 u,float d){ vec4 p=uIVP*vec4(vec3(u,d)*2.-1.,1.); return p.xyz/p.w; }`;

const SHARPEN = `{ // doostření: zvýrazní drobnosti, ale nepřekročí okolní jas, takže kolem hran nejsou lemy
          vec2 px=1./vec2(textureSize(tC,0)); vec3 m=sq(c), a=sq(texture2D(tC,vU+vec2(px.x,0.)).rgb), b=sq(texture2D(tC,vU-vec2(px.x,0.)).rgb), d=sq(texture2D(tC,vU+vec2(0.,px.y)).rgb), e=sq(texture2D(tC,vU-vec2(0.,px.y)).rgb);
          vec3 lo=min(m,min(min(a,b),min(d,e))), hi=max(m,max(max(a,b),max(d,e))); m=clamp(m+(m-(a+b+d+e)*.25)*.6,lo,hi); c=m/max(1.-m,1e-3); }`;

/**
 * Vyhlazení hran až po všech efektech. Vyhlazování grafické karty (MSAA) nestačí: stíny v koutech, mlha i velké rozdíly jasu
 * hrany zase rozbijí. Najde hranu, zjistí, kde schod končí, a posune vzorek; osamocené tečky změkčí.
 */
const SMOOTH = `varying vec2 vU; uniform sampler2D tC;
  vec3 at(vec2 u){ vec3 c=max(textureLod(tC,u,0.).rgb,0.); return c/(1.+c); } float lu(vec3 c){ return sqrt(dot(c,vec3(.299,.587,.114))); } float L(vec2 u){ return lu(at(u)); }
  void main(){ vec2 px=1./vec2(textureSize(tC,0)); vec3 c=at(vU); float m=lu(c), n=L(vU+vec2(0.,px.y)), s=L(vU-vec2(0.,px.y)), e=L(vU+vec2(px.x,0.)), w=L(vU-vec2(px.x,0.));
    float hi=max(m,max(max(n,s),max(e,w))), lo=min(m,min(min(n,s),min(e,w))), rg=hi-lo; vec2 u=vU;
    if(rg>max(.025,hi*.1)){ float ne=L(vU+px), sw=L(vU-px), nw=L(vU+vec2(-px.x,px.y)), se=L(vU+vec2(px.x,-px.y));
      bool hz=abs(nw+sw-2.*w)+2.*abs(n+s-2.*m)+abs(ne+se-2.*e)>=abs(nw+ne-2.*n)+2.*abs(w+e-2.*m)+abs(sw+se-2.*s);
      float a=hz?s:w, b=hz?n:e, ga=abs(a-m), gb=abs(b-m), st=hz?px.y:px.x, av; float g=.25*max(ga,gb); if(ga>=gb){ st=-st; av=.5*(a+m); } else av=.5*(b+m);
      vec2 q=vU+(hz?vec2(0.,st*.5):vec2(st*.5,0.)), of=hz?vec2(px.x,0.):vec2(0.,px.y), p1=q-of, p2=q+of; float e1=L(p1)-av, e2=L(p2)-av, k=1.;
      for(int i=0;i<9;i++){ bool r1=abs(e1)>=g, r2=abs(e2)>=g; if(r1&&r2) break; k=i<4?1.:i<7?2.:4.; if(!r1){ p1-=of*k; e1=L(p1)-av; } if(!r2){ p2+=of*k; e2=L(p2)-av; } }
      float d1=hz?vU.x-p1.x:vU.y-p1.y, d2=hz?p2.x-vU.x:p2.y-vU.y, o=((d1<d2?e1:e2)<0.)!=(m<av)?.5-min(d1,d2)/(d1+d2):0.;
      float sb=clamp(abs((2.*(n+s+e+w)+ne+nw+se+sw)/12.-m)/rg,0.,1.); sb=sb*sb*(3.-2.*sb); o=max(o,sb*sb*.7); u+=hz?vec2(0.,o*st):vec2(o*st,0.); c=at(u); }
    gl_FragColor=vec4(c/max(1.-c,1e-3),1.); }`;

/** Střední kvalita: jen doostření, bez stínů v koutech a záře */
export class Sharp {
  constructor(renderer) {
    this.lite = true; this.ultra = false; this.scale = 1; this.maxScale = 1; this.r = renderer; this.size = new THREE.Vector2(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 });
    this.mat = new THREE.ShaderMaterial({ uniforms: { tC: { value: this.main.texture } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform sampler2D tC; vec3 sq(vec3 c){ return c/(1.+c); }
      void main(){ vec3 c=min(texture2D(tC,vU).rgb,vec3(24.)); ${SHARPEN} gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.mat); q.frustumCulled = false; this.scene.add(q);
  }
  render(scene, camera) {
    const r = this.r, s = r.getDrawingBufferSize(this.size); if (this.scale !== 1) s.multiplyScalar(this.scale).floor(); if (this.main.width !== s.x || this.main.height !== s.y) this.main.setSize(s.x, s.y);
    r.setRenderTarget(this.main); r.render(scene, camera); this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(null); r.render(this.scene, this.cam); r.shadowMap.autoUpdate = sh;
  }
  dispose() { this.main.dispose(); this.mat.dispose(); }
}

export class Post {
  constructor(renderer, ultra = false) {
    this.ultra = ultra; this.scale = 1;
    this.r = renderer; this.size = new THREE.Vector2(); this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene = new THREE.Scene(); this.scene.add(this.quad);
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4 }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.ao = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false }); this.ao2 = this.ao.clone();
    this.bloom = new UnrealBloomPass(new THREE.Vector2(4, 4), 0.3, 0.55, 1.15);
    const U = this.U = { tD: { value: this.main.depthTexture }, uNF: { value: new THREE.Vector2() }, uP: { value: new THREE.Vector2() }, uPx: { value: new THREE.Vector2() } };
    this.mAO = new THREE.ShaderMaterial({ uniforms: U, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform vec2 uPx; ${DEPTH}
      void main(){ vec3 p=vp(vU); float far=-p.z; if(far>110.){ gl_FragColor=vec4(1.); return; }
        vec3 r=vp(vU+vec2(uPx.x,0.))-p, l=p-vp(vU-vec2(uPx.x,0.)), t=vp(vU+vec2(0.,uPx.y))-p, b=p-vp(vU-vec2(0.,uPx.y));
        vec3 n=normalize(cross(abs(r.z)<abs(l.z)?r:l, abs(t.z)<abs(b.z)?t:b));
        float R=.95, a0=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*6.2832, o=0.; vec2 s=R/(uP*far)*.5;
        for(int i=0;i<12;i++){ float k=(float(i)+.5)/12., a=a0+float(i)*2.39996; vec3 v=vp(vU+vec2(cos(a),sin(a))*s*k)-p; float d=length(v); o+=max(0.,dot(n,v)/max(d,1e-3)-.12-.004*far)*smoothstep(R*1.6,R*.4,d); }
        float ao=clamp(1.-o/12.*2.1,0.,1.); gl_FragColor=vec4(vec3(mix(ao,1.,smoothstep(60.,110.,far))),1.); }` });
    this.mBlur = new THREE.ShaderMaterial({ uniforms: { ...U, tA: { value: this.ao.texture } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform vec2 uPx; uniform sampler2D tA; ${DEPTH}
      void main(){ float z=vz(vU), s=0., w=0.; for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 u=vU+(vec2(x,y)+.5)*uPx; float k=max(0.,1.-abs(vz(u)-z)/(.25+z*.02))+.001; s+=texture2D(tA,u).r*k; w+=k; } gl_FragColor=vec4(vec3(s/w),1.); }` });
    this.mOut = new THREE.ShaderMaterial({ uniforms: { tC: { value: this.main.texture }, tA: { value: this.ao2.texture } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform sampler2D tC,tA;
      vec3 sq(vec3 c){ return c/(1.+c); }
      void main(){ vec3 c=texture2D(tC,vU).rgb;
        ${SHARPEN}
        ${'float gy=dot(c,vec3(.2126,.7152,.0722)); c=max(mix(vec3(gy),c,1.1),0.); c=mix(c,c*c*(3.-2.*min(c,vec3(1.))),.12*step(gy,1.)); c*=1.+.16*exp(-gy*9.);'} float q=length(vU-.5); c*=1.-smoothstep(.45,.95,q)*.28; gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
    this.mMul = new THREE.ShaderMaterial({ uniforms: { tA: { value: this.ao2.texture } }, vertexShader: vert, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.ZeroFactor, blendDst: THREE.SrcColorFactor, fragmentShader: 'varying vec2 vU; uniform sampler2D tA; void main(){ gl_FragColor=vec4(texture2D(tA,vU).rgb,1.); }' });
    this.flat = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.mCopy = new THREE.ShaderMaterial({ uniforms: { tC: { value: this.main.texture } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: `varying vec2 vU; uniform sampler2D tC; void main(){ vec4 c=texture2D(tC,vU); gl_FragColor=vec4(min(c.rgb,vec3(${ultra ? '9.' : '24.'})),clamp(c.a,0.,1.)); }` }); this.mOut.uniforms.tC.value = this.flat.texture;
    this.fine = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false }); this.mFine = new THREE.ShaderMaterial({ uniforms: { tC: { value: null } }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader: SMOOTH });
    if (ultra) this.#ultra();
  }
  #ultra() {
    const half = { type: THREE.HalfFloatType, depthBuffer: false }; this.vol = new THREE.WebGLRenderTarget(4, 4, half); this.vol2 = this.vol.clone(); this.mix = this.vol.clone(); this.lens = this.vol.clone();
    const W = this.W = { ...this.U, uIVP: { value: new THREE.Matrix4() }, uVP: { value: new THREE.Matrix4() }, uPVP: { value: new THREE.Matrix4() }, uCam: { value: new THREE.Vector3() }, uSM: { value: null }, tSh: { value: null }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uFogC: { value: new THREE.Color() }, uMist: { value: new THREE.Vector4(0, 0, 8, 0) }, uShaft: { value: 0 }, uCl: { value: 0 }, uT: { value: 0 }, tN: { value: clouds() } };
    const M = (uniforms, fragmentShader) => new THREE.ShaderMaterial({ uniforms: { ...W, ...uniforms }, vertexShader: vert, depthTest: false, depthWrite: false, fragmentShader });
    // paprsky: světlo rozptýlené ve vzduchu, kam nedopadá stín. RGB = přidané světlo, A = kolik prosvitne scéna
    this.mVol = M({}, `varying vec2 vU; uniform highp sampler2D tD; uniform highp sampler2DShadow tSh; uniform mat4 uSM; uniform vec3 uSun,uSunC,uFogC; uniform vec4 uMist; uniform float uShaft,uT; uniform sampler2D tN; ${WORLD}
      void main(){ float dp=texture2D(tD,vU).x; vec3 P=wp(vU,dp), D=P-uCam; float L=length(D); D/=L; float Lm=min(L,120.);
        float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), s=0.;
        for(int i=0;i<15;i++){ float t=(float(i)+j)/15.; t*=t; vec3 q=uCam+D*Lm*t; float dt=Lm*(2.*(float(i)+j)/15.)/15.; vec4 c=uSM*vec4(q,1.); c.xyz/=c.w; float l=1.;
          if(all(greaterThan(c.xy,vec2(.002)))&&all(lessThan(c.xy,vec2(.998)))&&c.z<1.) l=texture(tSh,vec3(c.xy,c.z-.0006));
          float dn=.55+.9*exp(-max(q.y-uMist.y,0.)/uMist.z)+.35*texture2D(tN,q.xz*.012+vec2(uT*.004,q.y*.03)).r; s+=l*dn*dt; }
        float g=.72, mu=dot(D,uSun), ph=min((1.-g*g)/pow(1.+g*g-2.*g*mu,1.5)*.3,1.15)+.07; vec3 add=uSunC*uShaft*ph*(1.-exp(-s*.012));
        // přízemní mlha podle výšky, spočítaná pro celý paprsek najednou
        float Lf=min(L,620.), dy=D.y*Lf/uMist.z, h0=exp(-(uCam.y-uMist.y)/uMist.z), m=uMist.x*h0*Lf*(abs(dy)<1e-3?1.:(1.-exp(-dy))/dy); m*=.55+.9*texture2D(tN,P.xz*.0021+uT*.0011).r; float T=exp(-min(m,2.2));
        add+=mix(uFogC,uSunC*.3,.1+.45*pow(max(mu,0.),5.))*(1.-T); gl_FragColor=vec4(add,T); }`);
    this.mVB = M({ tV: { value: this.vol.texture } }, `varying vec2 vU; uniform vec2 uPx; uniform sampler2D tV; ${DEPTH}
      void main(){ float z=vz(vU), w=0.; vec4 s=vec4(0.); for(int x=-2;x<2;x++) for(int y=-2;y<2;y++){ vec2 u=vU+(vec2(x,y)+.5)*uPx*1.5; float k=max(0.,1.-abs(vz(u)-z)/(.6+z*.06))+.002; s+=texture2D(tV,u)*k; w+=k; } gl_FragColor=s/w; }`);
    this.mMix = M({ tC: { value: this.flat.texture }, tV: { value: this.vol2.texture } }, `varying vec2 vU; uniform sampler2D tC,tV,tN; uniform vec3 uSun,uFogC; uniform vec2 uPx; uniform float uCl,uT; uniform mat4 uVP; ${WORLD} ${DEPTH}
      void main(){ vec4 c=texture2D(tC,vU); float dp=texture2D(tD,vU).x; vec3 col=c.rgb;
        if(dp<1.){ vec3 P=wp(vU,dp);
          if(uCl>0.){ vec2 q=(P.xz-uSun.xz/max(uSun.y,.15)*P.y)*.0019+vec2(uT*.0021,uT*.0009); float n=texture2D(tN,q).r*.75+texture2D(tN,q*2.7+.4).r*.25; col*=1.-uCl*smoothstep(.5,.66,n); }
          float mask=1.-c.a;
          if(mask>.05){ vec3 V=normalize(P-uCam); float D=length(P-uCam), rp=.045/(1.+D*.03); vec3 N=normalize(vec3(sin(P.x*1.7+uT*1.3)+sin((P.x+P.z)*4.1+uT*2.2)*.5,1./rp,sin(P.z*2.3-uT*1.1)+sin((P.x*.6-P.z)*5.3-uT*2.7)*.5)); vec3 R=reflect(V,N); R.y=abs(R.y);
            float t=.25, pt=0., j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))); vec2 hit=vec2(-1.); t*=.7+j*.6;
            for(int i=0;i<30;i++){ vec4 h=uVP*vec4(P+R*t,1.); if(h.w<=0.) break; vec2 u=h.xy/h.w*.5+.5; if(u.x<0.||u.x>1.||u.y<0.||u.y>1.) break; float zs=vz(u), df=h.w-zs;
              if(df>0.&&df<(t-pt)*1.5+.35){ float a=pt,b=t; for(int k=0;k<5;k++){ float m=(a+b)*.5; h=uVP*vec4(P+R*m,1.); u=h.xy/h.w*.5+.5; if(h.w>vz(u)) b=m; else a=m; } hit=u; break; } pt=t; t=t*1.2+.08; }
            if(hit.x>=0.&&texture2D(tC,hit).a>.4){ vec2 e=min(hit,1.-hit); float f=.05+.95*pow(1.-max(dot(-V,N),0.),4.), ed=smoothstep(0.,.08,min(e.x,e.y)); vec3 rc=min(texture2D(tC,hit+vec2(uPx.x,0.)).rgb+texture2D(tC,hit-vec2(uPx.x,0.)).rgb,vec3(8.))*.5; col=mix(col,rc,clamp(f*1.15,0.,.92)*smoothstep(.05,.5,mask)*ed); } }
        }
        vec4 v=texture2D(tV,vU); gl_FragColor=vec4(col*v.a+v.rgb,1.); }`);
    this.mLens = M({ tC: { value: this.mix.texture }, uDof: { value: new THREE.Vector3() }, uMo: { value: 0 }, uMe: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, -999, 0, 1)) }, uRing: { value: Array.from({ length: 3 }, () => new THREE.Vector4()) }, uAsp: { value: 1 } }, `varying vec2 vU; uniform sampler2D tC; uniform vec3 uDof; uniform vec4 uMe[6]; // tanky, které zůstanou ostré
      float far(vec3 p){ float k=1.; for(int i=0;i<6;i++) k=min(k,smoothstep(uMe[i].w,uMe[i].w*1.6,distance(p,uMe[i].xyz))); return k; } uniform vec4 uRing[3]; uniform float uMo,uAsp; uniform mat4 uPVP; ${WORLD} ${DEPTH}
      float coc(float z){ return clamp((abs(z-uDof.x)-uDof.y)/z*uDof.z,0.,.011); }
      void main(){ vec2 u=vU; for(int i=0;i<3;i++){ vec4 r=uRing[i]; if(r.w>0.){ vec2 d=(vU-r.xy)*vec2(uAsp,1.); float l=length(d), k=(l-r.z)/(.018+r.z*.12); u-=d/max(l,.001)/vec2(uAsp,1.)*exp(-k*k)*r.w; } }
        vec3 c=texture2D(tC,u).rgb;
        if(uMo>0.){ float dp=texture2D(tD,u).x; vec3 P=wp(u,dp); vec4 q=uPVP*vec4(P,1.); if(q.w>0.){ vec2 v=(u-(q.xy/q.w*.5+.5))*uMo; float l=length(v); v*=min(1.,.022/max(l,1e-5)); v*=far(P); if(l>.0006){ float j=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), w=1.; for(int i=0;i<9;i++){ vec2 s=u+v*((float(i)+j)/9.-.5); float k=step(.02,far(wp(s,texture2D(tD,s).x))); c+=texture2D(tC,s).rgb*k; w+=k; } c/=w; } } }
        if(uDof.z>0.){ float z=vz(u), r=coc(z); vec3 s=c; float w=1.; for(int i=1;i<34;i++){ float a=float(i)*2.39996, q=sqrt(float(i)/34.); vec2 o=vec2(cos(a)/uAsp,sin(a))*q; float big=.011*q; vec2 p=u+o*max(r,.0035*step(.0001,uDof.z)); float zs=vz(p), rs=coc(zs), k=smoothstep(0.,.0015,(zs<z?rs:min(r,rs))-max(r,.0035)*q+.001); s+=min(texture2D(tC,p).rgb,vec3(9.))*k; w+=k; } c=s/w; }
        gl_FragColor=vec4(c,1.); }`);
  }
  /** ctx: { sun, sunDir, fog, night, cloud, mist:{k,y,h}, shaft, time, dt, me, dof:{f,range,k}, rings:[{pos,r,a}], blur } */
  #ultraPasses(camera, x) {
    const r = this.r, W = this.W, sun = x.sky.sun, C = x.sky.uni; W.uCam.value.setFromMatrixPosition(camera.matrixWorld); W.uVP.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); W.uIVP.value.copy(W.uVP.value).invert(); W.uT.value = x.time;
    W.uSun.value.copy(x.sky.sunDir); W.uSunC.value.copy(sun.color).multiplyScalar(sun.intensity); W.uFogC.value.copy(x.fog.color); const m = x.air; W.uMist.value.set(m.mist, m.y, m.h, 0); W.uShaft.value = m.shaft; W.uCl.value = m.cloud; W.uSM.value = sun.shadow.matrix; W.tSh.value = sun.shadow.map?.depthTexture;
    if (!W.tSh.value) { this.mMix.uniforms.tV.value = null; } this.#pass(this.mVol, this.vol); this.#pass(this.mVB, this.vol2); this.#pass(this.mMix, this.mix);
    const L = this.mLens.uniforms, d = x.dof; let on = !!d; L.uDof.value.set(d?.f || 1, d?.range || 0, d?.k || 0); L.uAsp.value = camera.aspect;
    const cut = !this.had || W.uCam.value.distanceTo(this.had) > 6; L.uMo.value = x.blur && !cut && !d ? 0.36 * Math.min(1.5, (1 / 60) / Math.max(x.dt, 0.004)) : 0; if (L.uMo.value) on = true; L.uMe.value.forEach((v, i) => { const t = x.sharp?.[i]; if (t) v.set(t.pos.x, t.pos.y + 1, t.pos.z, t.config.dims.length * 0.72); else v.set(0, -999, 0, 1); });
    let n = 0; const v = new THREE.Vector3(), q = new THREE.Vector3(); for (const w of x.rings || []) { if (n > 2) break; v.copy(w.pos).applyMatrix4(camera.matrixWorldInverse); if (v.z > -1) continue; const R = w.r / -v.z / Math.tan(camera.fov * Math.PI / 360) / 2; q.copy(w.pos).project(camera); L.uRing.value[n++].set(q.x / 2 + 0.5, q.y / 2 + 0.5, R, w.a); on = true; } for (; n < 3; n++) L.uRing.value[n].set(0, 0, 0, 0);
    if (on) this.#pass(this.mLens, this.lens); W.uPVP.value.copy(W.uVP.value); this.had = (this.had || new THREE.Vector3()).copy(W.uCam.value); return on ? this.lens : this.mix;
  }
  /** Nejvýš 1,5násobek rozlišení a nejvýš tolik bodů, kolik má obraz 4K */
  get maxScale() { const s = this.r.getDrawingBufferSize(this.size); return Math.max(1, Math.floor(Math.min(1.5, Math.sqrt(8.3e6 / (s.x * s.y))) * 10) / 10); }
  #resize() {
    const s = this.r.getDrawingBufferSize(this.size); if (this.scale !== 1) s.multiplyScalar(this.scale).floor(); if (this.main.width === s.x && this.main.height === s.y) return;
    this.main.setSize(s.x, s.y); this.flat.setSize(s.x, s.y); this.fine.setSize(s.x, s.y); const w = Math.max(1, s.x >> 1), h = Math.max(1, s.y >> 1); this.ao.setSize(w, h); this.ao2.setSize(w, h); this.bloom.setSize(w, h); this.U.uPx.value.set(1 / w, 1 / h); if (this.ultra) { this.vol.setSize(w, h); this.vol2.setSize(w, h); this.mix.setSize(s.x, s.y); this.lens.setSize(s.x, s.y); }
  }
  #pass(mat, target, clear = true) { this.quad.material = mat; this.r.setRenderTarget(target); const a = this.r.autoClear; this.r.autoClear = clear; this.r.render(this.scene, this.cam); this.r.autoClear = a; }
  render(scene, camera, ctx) {
    const r = this.r; this.#resize(); r.setRenderTarget(this.main); r.render(scene, camera); this.info = { calls: r.info.render.calls, triangles: r.info.render.triangles };
    this.U.uNF.value.set(camera.near, camera.far); const e = camera.projectionMatrixInverse.elements; this.U.uP.value.set(e[0], e[5]);
    const sh = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false;
    this.#pass(this.mAO, this.ao); this.#pass(this.mBlur, this.ao2); this.#pass(this.mCopy, this.flat); this.#pass(this.mMul, this.flat, false);
    let src = this.ultra && ctx ? this.#ultraPasses(camera, ctx) : this.flat; this.mFine.uniforms.tC.value = src.texture; this.#pass(this.mFine, this.fine); src = this.fine; this.mOut.uniforms.tC.value = src.texture;
    this.bloom.render(r, null, src, 0, false); r.shadowMap.autoUpdate = sh; this.#pass(this.mOut, null); r.setRenderTarget(null);
  }
  dispose() { for (const t of [this.main, this.fine, this.flat, this.ao, this.ao2, this.vol, this.vol2, this.mix, this.lens]) t?.dispose(); this.bloom.dispose(); }
}
