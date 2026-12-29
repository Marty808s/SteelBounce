// Vykreslení terénu: bloky se třemi úrovněmi detailu, míchání čtyř povrchů, vzdálený okraj.
import * as THREE from 'three';
import { groundTile } from '../utils/textures.js';

const CHUNKS = 8;

export function terrainMaterial(data, quality = {}, trace = null) {
  const { def, field, splat, splatN } = data, G = def.look.ground;
  const tiles = ['grass', 'dirt', 'rock', 'road'].map((k) => groundTile(k, G[k], quality.ultra ? 1024 : 512));
  // normály dvou povrchů zabalené do jedné RGBA textury – šetří texturové jednotky
  const pack = (a, b) => {
    const n = Math.sqrt(a.nor.length / 4), d = new Uint8Array(n * n * 4);
    for (let i = 0; i < n * n; i++) { d[i * 4] = a.nor[i * 4]; d[i * 4 + 1] = a.nor[i * 4 + 1]; d[i * 4 + 2] = b.nor[i * 4]; d[i * 4 + 3] = b.nor[i * 4 + 1]; }
    const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = quality.ultra ? 8 : 4; t.needsUpdate = true; return t;
  };
  const sp = new THREE.DataTexture(splat, splatN, splatN); sp.magFilter = sp.minFilter = THREE.LinearFilter; sp.needsUpdate = true;
  const U = { tG: { value: tiles[0].map }, tD: { value: tiles[1].map }, tR: { value: tiles[2].map }, tW: { value: tiles[3].map }, nGD: { value: pack(tiles[0], tiles[1]) }, nRW: { value: pack(tiles[2], tiles[3]) }, tS: { value: sp }, uHalf: { value: field.half }, uWater: { value: field.water ?? -999 }, uPud: { value: def.look.wet ? 1 : 0 }, uRockY: { value: new THREE.Vector2(...def.surface.rock) }, uRain: { value: def.look.fall === 'rain' ? 1 : 0 }, uSoft: { value: def.look.snow ? 1.5 : 1 }, uTime: { value: 0 }, ...(trace ? trace.uni : {}) };
  const DEF = `${trace ? '#define TRACE\n' : ''}${quality.ultra ? '#define ULTRA\n' : ''}`;
  const m = new THREE.MeshStandardMaterial({ roughness: def.look.wet ? 0.58 : 0.95, metalness: 0, color: def.look.wet ? '#b4b4b8' : '#ffffff' });
  m.userData.own = [U.nGD.value, U.nRW.value, sp]; // textury patřící jen tomuto zápasu
  m.userData.uni = U; m.customProgramCacheKey = () => `teren${DEF}`;
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vWN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vWN = normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      ${DEF}
      varying vec3 vW; varying vec3 vWN; uniform float uRain,uSoft,uTime; vec2 gUv; vec4 gT; uniform sampler2D tG,tD,tR,tW,nGD,nRW,tS; uniform float uHalf,uWater,uPud; uniform vec2 uRockY; vec4 gW; float gFar, gP;
      #ifdef TRACE
        uniform sampler2D tT; uniform float uTexel;
        vec4 tr(vec2 p){ return texture2D(tT, p/(2.*uHalf)+.5); }
        float trH(vec2 p){ vec4 t=tr(p); return (t.b*.42-t.r)*.4*uSoft; }
      #endif
      float hsh(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      // kruhy od kapek: sklon hladiny
      vec2 drops(vec2 p){ vec2 s=vec2(0.); for(int k=0;k<2;k++){ vec2 q=p*(2.2+float(k)*1.3)+float(k)*7.3, i=floor(q), f=fract(q)-.5; float h=hsh(i+float(k)*31.), t=fract(uTime*(.8+h*.5)+h*7.); vec2 c=f-(vec2(hsh(i+3.1),hsh(i+8.7))-.5)*.5; float r=length(c), w=r-t*.42; s+=c/max(r,.02)*sin(w*70.)*exp(-w*w*900.)*(1.-t); } return s; }
      vec4 dual(sampler2D t, vec2 p, float f, vec4 g){ return mix(textureGrad(t,p,g.xy,g.zw), textureGrad(t,p*.137+.3,g.xy*.137,g.zw*.137), f); }`)
      .replace('#include <map_fragment>', `
        vec2 p = vW.xz; float dist = length(vW - cameraPosition); gFar = smoothstep(25., 160., dist);
        vec2 suv = (p/uHalf)*.5+.5; vec4 sw;
        if(max(abs(p.x),abs(p.y)) < uHalf-1.) sw = texture2D(tS, suv);
        else sw = vec4(.12, smoothstep(uRockY.x,uRockY.y,vWN.y), 0., 0.);
        float f = .35 + gFar*.45; gT = vec4(0.);
        #ifdef TRACE
          float hard = 1.-clamp(sw.b*.85+sw.g*.9,0.,.92); // na cestě a skále zůstane jen náznak kolejí
          #ifdef ULTRA
            // hloubka: paprsek sestupuje do kolejí, kráterů a nakonec mezi kamínky
            vec3 V = normalize(cameraPosition-vW); vec2 par = -V.xz/max(V.y,.22); float px=length(fwidth(p));
            if (dist < 70. && tr(p+par*.05).r+tr(p+par*.2).r+tr(p).r > .02) { float dd=.4*uSoft/10., z=0.; vec2 q=p; for(int i=0;i<10;i++){ if(z >= -trH(q)*hard) break; z+=dd; q=p+par*z; } p=q; }
            if (dist < 26. && vWN.y > .75) { vec4 wa=vec4(max(0.,1.-sw.r-sw.g-sw.b),sw.rgb); vec2 gx=dFdx(vW.xz), gy=dFdy(vW.xz); float amp=.055*(1.-smoothstep(12.,26.,dist)), z=0.; vec2 q=p;
              for(int i=0;i<11;i++){ float h=0.;
                if(wa.x>.06) h+=wa.x*textureGrad(tG,q*.21,gx*.21,gy*.21).a; if(wa.y>.06) h+=wa.y*textureGrad(tD,q*.19,gx*.19,gy*.19).a;
                if(wa.z>.06) h+=wa.z*textureGrad(tR,q*.11,gx*.11,gy*.11).a; if(wa.w>.06) h+=wa.w*textureGrad(tW,q*.23,gx*.23,gy*.23).a;
                if(z >= (1.-h)*amp) break; z+=amp/11.; q=p+par*z; } p=q; }
          #endif
          gT = tr(p); gT.rb *= hard;
          sw.r = clamp(sw.r + (gT.r*1.7+gT.b*1.3)*(1.-sw.b), 0., 1.); // z kolejí kouká hlína
        #endif
        gUv = p;
        // čtou se jen povrchy, které na místě opravdu jsou
        vec4 a = vec4(max(0., 1.-sw.r-sw.g-sw.b), sw.r, sw.g*1.3, sw.b*1.2), dG = vec4(dFdx(vW.xz), dFdy(vW.xz)), g = vec4(0.), d = g, w = g, r = g;
        if (a.x > .004) g = dual(tG,p*.21,f,dG*.21); if (a.y > .004) d = dual(tD,p*.19,f,dG*.19); if (a.w > .004) w = dual(tW,p*.23,f*.7,dG*.23);
        // skála: průmět ze strany na strmých stěnách
        vec2 rp = abs(vWN.y) > .8 ? p : (abs(vWN.x) > abs(vWN.z) ? vW.zy : vW.xy);
        vec4 dR = abs(vWN.y) > .8 ? dG : (abs(vWN.x) > abs(vWN.z) ? vec4(dFdx(vW.zy), dFdy(vW.zy)) : vec4(dFdx(vW.xy), dFdy(vW.xy)));
        if (a.z > .004) r = dual(tR, rp*.11, f, dR*.11);
        // míchání podle výšky zrnek dá ostré, přirozené přechody
        vec4 hh = vec4(g.a, d.a+.08, r.a+.12, w.a) + a*1.6 - step(a, vec4(.004))*9.;
        float top = max(max(hh.x,hh.y),max(hh.z,hh.w)) - .32;
        gW = max(hh-top, 0.); gW /= dot(gW, vec4(1.));
        vec3 col = g.rgb*gW.x + d.rgb*gW.y + r.rgb*gW.z + w.rgb*gW.w;
        float big = texture2D(tG, p*.0061).a*.5 + texture2D(tD, p*.0023+.5).a*.5;
        col *= .72 + big*.62;
        float wet = 1. - smoothstep(uWater+.05, uWater+.75, vW.y);
        col *= 1. - wet*.5;
        gP = 0.;
        if (uPud > 0.) { float q = texture2D(tD, p*.0173).a*.55 + texture2D(tG, p*.0091+.2).a*.45 + (gW.y+gW.w)*.1; gP = smoothstep(.56, .6, q + gT.r*.35) * smoothstep(.9955, .9993, vWN.y); gP = max(gP, smoothstep(.16,.3,gT.r)*smoothstep(.93,.985,vWN.y)); col *= 1. - gP*.55; } // louže v rovinkách
        col = mix(col, vec3(.018,.014,.011), gT.g*.86); col *= 1.-gT.r*.35;
        #ifdef ULTRA
          float cav = gW.x*g.a+gW.y*d.a+gW.z*r.a+gW.w*w.a; col *= mix(1., .52+cav*.8, (1.-gFar)*.75); // stín v prohlubních
        #endif
        diffuseColor.rgb *= col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness - (1.-smoothstep(uWater+.0,uWater+.6,vW.y))*.45; if (vW.y < uWater-.02) roughnessFactor = .95; roughnessFactor = mix(roughnessFactor, .04, gP);')
      .replace('#include <normal_fragment_maps>', `
        vec4 n1 = vec4(0.), n2 = n1, dN = vec4(dFdx(vW.xz), dFdy(vW.xz));
        if (gW.x > .01) n1 += textureGrad(nGD, gUv*.21, dN.xy*.21, dN.zw*.21)*gW.x*vec4(1,1,0,0); if (gW.y > .01) n1 += textureGrad(nGD, gUv*.19, dN.xy*.19, dN.zw*.19)*gW.y*vec4(0,0,1,1);
        if (gW.z > .01) n2 += textureGrad(nRW, gUv*.11, dN.xy*.11, dN.zw*.11)*gW.z*vec4(1,1,0,0); if (gW.w > .01) n2 += textureGrad(nRW, gUv*.23, dN.xy*.23, dN.zw*.23)*gW.w*vec4(0,0,1,1);
        vec2 nn = (n1.xy+n1.zw+n2.xy+n2.zw)/max(step(.01,gW.x)*gW.x+step(.01,gW.y)*gW.y+step(.01,gW.z)*gW.z+step(.01,gW.w)*gW.w,.01)*2.-1.;
        vec2 sl = vec2(0.);
        #ifdef TRACE
          if (gT.r+gT.b > .004) { float e=uTexel*.9; sl = vec2(trH(gUv-vec2(e,0.))-trH(gUv+vec2(e,0.)), trH(gUv-vec2(0.,e))-trH(gUv+vec2(0.,e)))/(2.*e)*hard*(1.-gP); }
        #endif
        if (uRain > 0. && gP > .05 && length(vW-cameraPosition) < 45.) sl += drops(vW.xz)*.35*gP;
        vec3 wn = normalize(vWN + vec3(nn.x,0.,nn.y)*(1.15-gFar*.75)*(1.-gP*.97)*(1.-.75*smoothstep(.0,.5,uWater-vW.y)) + vec3(sl.x,0.,sl.y)*1.25);
        normal = normalize((viewMatrix*vec4(wn,0.)).xyz);`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>${quality.ultra ? '\ngl_FragColor.a = 1.-gP*.92;' : ''}`); // průhlednost nese informaci, kde se má zrcadlit okolí
  };
  return m;
}

export class Terrain {
  /** Od jaké dálky se terén kreslí hrubší sítí */
  setReach(v) { for (const l of this.chunks) l.levels.forEach((e, i) => (e.distance = [0, 130, 260][i] * v)); }
  constructor(scene, data, quality, trace) {
    this.group = new THREE.Group(); scene.add(this.group); this.ultra = !!quality?.ultra;
    const { field } = data, mat = this.mat = terrainMaterial(data, quality, trace), size = field.size / CHUNKS, cells = field.cells / CHUNKS;
    this.chunks = [];
    for (let cj = 0; cj < CHUNKS; cj++) for (let ci = 0; ci < CHUNKS; ci++) {
      const lod = new THREE.LOD(), cx = -field.half + (ci + 0.5) * size, cz = -field.half + (cj + 0.5) * size;
      lod.position.set(cx, 0, cz);
      [[1, 0], [2, 130], [4, 260]].forEach(([step, dist]) => {
        const mesh = new THREE.Mesh(chunkGeometry(field, ci * cells, cj * cells, cells, step), mat);
        mesh.position.set(-cx, 0, -cz); mesh.receiveShadow = true; mesh.castShadow = false; mesh.renderOrder = 0.4; // až po trávě a domech: co je zakryté, se nepočítá
        
        lod.addLevel(mesh, dist, 0.05);
      });
      this.group.add(lod); this.chunks.push(lod);
    }
    this.#outer(data);
    if (field.water != null) this.#water(data);
    if (field.ice) this.#ice(data);
  }

  /** Hrubý terén za okrajem mapy – jen kulisa do mlhy */
  #outer({ field, raw }) {
    const S = 1800, N = 90, st = S / N, pos = [], idx = [], n = N + 1;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = -S / 2 + i * st, z = -S / 2 + j * st, edge = Math.max(Math.abs(x), Math.abs(z)) <= field.half + 0.1;
      pos.push(x, edge ? field.heightAt(x, z) : raw(x, z), z);
    }
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -S / 2 + (i + 0.5) * st, z = -S / 2 + (j + 0.5) * st;
      if (Math.abs(x) < field.half && Math.abs(z) < field.half) continue;
      const k = j * n + i; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = false; m.renderOrder = 0.4; this.group.add(m);
    // svislý pás zaplní mezeru mezi jemnou a hrubou sítí na hranici mapy
    const wp = [], wi = [], h = field.half, coarse = (x, z) => { const along = Math.abs(x) === h ? z : x, a = Math.floor((along + h) / st) * st - h, t = (along - a) / st, H = (q) => (Math.abs(x) === h ? field.heightAt(x, q) : field.heightAt(q, z)); return H(a) * (1 - t) + H(Math.min(h, a + st)) * t; };
    for (const side of [0, 1, 2, 3]) for (let i = 0; i <= field.cells; i++) {
      const q = -h + i * field.step, x = side < 2 ? (side ? h : -h) : q, z = side < 2 ? q : side === 2 ? -h : h, a = field.heightAt(x, z), b = coarse(x, z), k = wp.length / 3;
      wp.push(x, Math.min(a, b) - 3, z, x, Math.max(a, b), z); if (i < field.cells) wi.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
    const w = new THREE.BufferGeometry(); w.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); w.setAttribute('normal', new THREE.Float32BufferAttribute(wp.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); w.setIndex(wi); this.group.add(new THREE.Mesh(w, this.mat));
  }

  /** Led: lesklá deska s prasklinami a navátým sněhem u břehu */
  #ice({ field }) {
    const n = field.n, pos = [], ad = [], idx = [], map = new Map(), v = (i, j) => { const k = j * n + i; if (!map.has(k)) { map.set(k, map.size); pos.push(-field.half + i * field.step, field.iceLevel + 0.03, -field.half + j * field.step); ad.push(field.ice[k]); } return map.get(k); };
    for (let j = 0; j < field.cells; j++) for (let i = 0; i < field.cells; i++) { if (Math.max(field.ice[j * n + i], field.ice[j * n + i + 1], field.ice[(j + 1) * n + i], field.ice[(j + 1) * n + i + 1]) <= 0) continue; const [a, b, c, d] = [v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)]; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(ad, 1)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.MeshStandardMaterial({ color: '#7f9fae', roughness: 0.16, metalness: 0.05, transparent: true, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
    m.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; attribute float aD; varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vD = aD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying float vD; float gS;
        vec2 h2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }
        float n2(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h2(i).x,h2(i+vec2(1,0)).x,f.x),mix(h2(i+vec2(0,1)).x,h2(i+vec2(1,1)).x,f.x),f.y); }
        float crack(vec2 p){ vec2 i=floor(p),f=fract(p); float a=9.,b=9.; for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ vec2 g=vec2(x,y); vec2 r=g+h2(i+g)-f; float d=dot(r,r); if(d<a){b=a;a=d;}else if(d<b)b=d; } return sqrt(b)-sqrt(a); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 q=vW.xz; q+=vec2(n2(q*.25),n2(q*.25+9.))*2.4; float c1=1.-smoothstep(.0,.03,crack(q*.09)), c2=(1.-smoothstep(.0,.05,crack(q*.31)))*.45;
          float drift=smoothstep(.5,.78,n2(vW.xz*.045)*.7+n2(vW.xz*.4)*.3); gS=max(drift, 1.-smoothstep(.1,1.5,vD));
          diffuseColor.rgb*=.72+.4*n2(vW.xz*.12); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.93,.97),max(c1,c2)*.6); diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.84,.90),gS); diffuseColor.a=smoothstep(.0,.35,vD);`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.9,gS);');
    };
    const w = new THREE.Mesh(g, m); w.receiveShadow = true; this.group.add(w);
  }

  #water({ field, def, raw }) {
    const m = new THREE.MeshStandardMaterial({ color: def.look.water, roughness: this.ultra ? 0.15 : 0.08, metalness: 0.1, transparent: true, opacity: 0.82 });
    this.time = { value: 0 }; this.waves = { value: Array.from({ length: 16 }, () => new THREE.Vector4(0, 0, 99, 0)) }; const rain = def.look.fall === 'rain';
    if (this.ultra) { m.blending = THREE.CustomBlending; m.blendSrc = THREE.SrcAlphaFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.ZeroFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor; } // do průhlednosti obrazu se zapíše, kde je hladina
    const depth = new Float32Array(field.h.length);
    for (let i = 0; i < depth.length; i++) depth[i] = field.h[i];
    m.customProgramCacheKey = () => `voda${rain}`;
    m.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time; s.uniforms.uW = this.waves;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; attribute float aD; varying float vD;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = position; vD = aD;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vW; varying float vD; uniform float uT; uniform vec4 uW[16];
        float hs(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
        float wv(vec2 p){ return sin(p.x*1.7+uT*1.3)*.5+sin(p.y*2.3-uT*1.1+p.x*.7)*.4+sin((p.x+p.y)*4.1+uT*2.2)*.22+sin((p.x*.6-p.y)*7.3-uT*2.7)*.13; }`)
        .replace('#include <normal_fragment_maps>', `vec2 q=vW.xz; float e=.05; float fade=1./(1.+length(vW-cameraPosition)*.03);
          vec3 wn=normalize(vec3((wv(q)-wv(q+vec2(e,0.)))*1.1*fade,1.,(wv(q)-wv(q+vec2(0.,e)))*1.1*fade)); vec2 sl=vec2(0.);
          for(int i=0;i<16;i++){ vec4 w=uW[i]; if(w.z<4.5){ vec2 d=q-w.xy; float r=length(d), k=r-w.z*2.6; sl+=d/max(r,.1)*cos(k*4.)*exp(-k*k*1.1)*w.w*(1.-w.z/4.5); } }
          ${rain ? 'for(int k=0;k<2;k++){ vec2 u=q*(2.+float(k)), i=floor(u), f=fract(u)-.5; float h=hs(i+float(k)*31.), t=fract(uT*(.8+h*.5)+h*7.); vec2 c=f-(vec2(hs(i+3.1),hs(i+8.7))-.5)*.5; float r=length(c), w=r-t*.42; sl+=c/max(r,.02)*sin(w*70.)*exp(-w*w*900.)*(1.-t)*fade*.5; }' : ''}
          wn=normalize(wn+vec3(sl.x,0.,sl.y)*.6); normal=normalize((viewMatrix*vec4(wn,0.)).xyz);`)
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.a = clamp(vD*.95+.12, 0., .93); diffuseColor.rgb = mix(diffuseColor.rgb*1.9, diffuseColor.rgb, smoothstep(0.,1.4,vD));');
    };
    // jen buňky, kde voda opravdu je
    const n = field.n, pos = [], ad = [], idx = [], map = new Map();
    const v = (i, j) => { const k = j * n + i; if (!map.has(k)) { map.set(k, map.size); pos.push(-field.half + i * field.step, field.water, -field.half + j * field.step); ad.push(field.water - field.h[k]); } return map.get(k); };
    for (let j = 0; j < field.cells; j++) for (let i = 0; i < field.cells; i++) {
      if (Math.min(field.at(i, j), field.at(i + 1, j), field.at(i, j + 1), field.at(i + 1, j + 1)) > field.water + 0.02) continue;
      const [a, b, c, d] = [v(i, j), v(i + 1, j), v(i, j + 1), v(i + 1, j + 1)]; idx.push(a, c, b, b, c, d);
    }
    if (def.sea) { // moře pokračuje za okrajem mapy až do mlhy
      const st = field.size / 20, N = 100, k0 = pos.length / 3; for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) { const x = (i - N / 2) * st, z = (j - N / 2) * st; pos.push(x, field.water, z); ad.push(Math.max(0, field.water - raw(x, z))); }
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const inside = i >= 40 && i < 60 && j >= 40 && j < 60, a = k0 + j * (N + 1) + i, q = [a, a + 1, a + N + 1, a + N + 2]; if (!inside && q.some((k) => ad[k] > 0)) idx.push(q[0], q[2], q[1], q[1], q[2], q[3]); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aD', new THREE.Float32BufferAttribute(ad, 1)); g.setIndex(idx); g.computeVertexNormals();
    const w = new THREE.Mesh(g, m); w.receiveShadow = true; w.renderOrder = 1; this.group.add(w);
  }
  dispose() { this.mat.userData.own.forEach((t) => t.dispose()); this.mat.dispose(); }
  /** Tank ve vodě rozhodí vlnu, která se šíří od místa, kudy projel */
  wake(x, z, s) { if (!this.waves) return; const v = this.waves.value[this.wi = ((this.wi || 0) + 1) % 16]; v.set(x, z, 0, s); }
  update(dt) { if (this.time) this.time.value += dt; this.mat.userData.uni.uTime.value += dt; if (this.waves) for (const w of this.waves.value) w.z += dt; }
}

function chunkGeometry(f, i0, j0, cells, step) {
  const m = cells / step + 1, pos = [], nor = [], idx = [];
  const put = (i, j, drop) => {
    const x = -f.half + i * f.step, z = -f.half + j * f.step, y = f.at(i, j);
    const nx = f.at(i - 1, j) - f.at(i + 1, j), nz = f.at(i, j - 1) - f.at(i, j + 1), ny = 2 * f.step, l = Math.hypot(nx, ny, nz);
    pos.push(x, y - drop, z); nor.push(nx / l, ny / l, nz / l);
  };
  for (let j = 0; j < m; j++) for (let i = 0; i < m; i++) put(i0 + i * step, j0 + j * step, 0);
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const k = j * m + i; idx.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); }
  // sukně zakryje spáry mezi úrovněmi detailu
  const edge = [];
  for (let i = 0; i < m; i++) edge.push([i, 0]); for (let j = 1; j < m; j++) edge.push([m - 1, j]);
  for (let i = m - 2; i >= 0; i--) edge.push([i, m - 1]); for (let j = m - 2; j >= 0; j--) edge.push([0, j]);
  const base = pos.length / 3;
  edge.forEach(([i, j]) => put(i0 + i * step, j0 + j * step, step * 0.9));
  for (let k = 0; k < edge.length - 1; k++) { const a = edge[k][1] * m + edge[k][0], b = edge[k + 1][1] * m + edge[k + 1][0]; idx.push(a, b, base + k, b, base + k + 1, base + k); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
  return g;
}
