// Vizuální podoba tanku: skládá model, animuje pásy, kola, věž, odpružení a zničení.
import * as THREE from 'three';
import { Kit } from './kit.js';
import { dress } from './dress.js';
import { detail } from './detail.js';
import { MODELS } from './models/index.js';
import { wrapDecal } from './decals.js';
import { wheelGeometry, linkGeometry, richLink, trackPath, trackLift } from './runningGear.js';
import { camoTile, canvasTexture } from '../utils/textures.js';
import { damp, lerpAngle, lerp, clamp } from '../utils/math.js';

// Reflektor dosvítí 120 m; aby nepřepálil věci těsně před tankem, zblízka (pod zhruba 11 m) už nesílí
const FALL = 'max( pow( lightDistance, decayExponent ), 0.01 )', LAMP = 120;
THREE.ShaderChunk.lights_pars_begin = THREE.ShaderChunk.lights_pars_begin.replace(FALL, `max( pow( lightDistance, decayExponent ), cutoffDistance > ${LAMP - 1}.0 ? 45.0 : 0.01 )`);

const cache = new Map();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);

let rich = false;
/** Vysoká kvalita a Ultra: svary, nářadí a drobné vybavení navíc */
export const setTankDetail = (v) => { rich = !!v; };
/** Geometrie se staví jednou pro každý typ tanku a sdílí se. */
export function getBlueprint(config) {
  const id = `${config.id}/${rich}`; if (cache.has(id)) return cache.get(id);
  const model = MODELS[config.id], kit = new Kit(config), full = rich; kit.rich = rich; const gear = kit.model(model), base = model.paint.colors[0]; if (rich) { detail(kit, gear, model); dress(kit, gear); }
  const kinds = {};
  for (const w of gear.wheels) kinds[w.kind] ||= { geo: wheelGeometry(gear.styles[w.kind], w.r, gear.trackWidth * (w.kind === 'return' ? 0.8 : 1), base), near: null, list: [] };
  if (full) for (const w of gear.wheels) kinds[w.kind].near ||= wheelGeometry(gear.styles[w.kind], w.r, gear.trackWidth * (w.kind === 'return' ? 0.8 : 1), base, true, Math.max(9, Math.round(2 * Math.PI * (w.r + 0.03) / gear.pitch)));
  for (const w of gear.wheels) kinds[w.kind].list.push(w);
  const path = trackPath(gear), nodes = kit.finish(), lift = trackLift(kit.parts, gear, path);
  const bp = { config, cups: kit.cups || [], lift, nodes, decals: kit.decals, gear, kinds, path, link: linkGeometry(gear.trackWidth, gear.pitch, config.id), paint: model.paint, tile: camoTile(config.id, model.paint) };
  bp.link.scale(1, 1, bp.path.pitch / gear.pitch); if (full) bp.nearLink = richLink(gear.trackWidth, path.pitch, config.nation, config.tier < 3 && config.type !== 'heavy');
  cache.set(id, bp);
  return bp;
}

/** Bláto odspodu a ohoření po zničení, sdílené všemi materiály tanku. */
function weather(mat, uni, hasH) {
  mat.onBeforeCompile = (s) => {
    s.uniforms.uBurn = uni.burn; s.uniforms.uMud = uni.mud; s.uniforms.uDirt = uni.dirt; s.uniforms.uWet = uni.wet; s.uniforms.uCap = uni.cap;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${hasH ? 'attribute float aH; attribute vec3 aE;' : ''}\nvarying float vH; varying vec3 vE; varying vec3 vL; varying vec3 vON;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvH = ${hasH ? 'aH' : '1.02'}; vL = position; vON = normal; vE = ${hasH ? 'aE' : 'vec3(9.)'};`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform float uBurn,uDirt,uWet,uCap; uniform vec3 uMud; varying vec3 vE; varying float vH; varying vec3 vL; varying vec3 vON;
      float h31(vec3 p){ p=fract(p*.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
      float n3(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f);
        return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
                   mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
      float gMud, gBurn, gEdge, gCap, gN;`)
      // maskování se na oblých odlitcích prolne mezi třemi směry, takže se neláme podle trojúhelníků
      .replace('#include <map_fragment>', `#ifdef USE_MAP
        { vec3 w = abs(normalize(vON)) * vec3(1., .93, .97); w = pow(w, vec3(14.)); w /= w.x + w.y + w.z; vec3 q = vL * .22;
          vec4 tx = texture2D(map, q.zy), ty = texture2D(map, q.xz), tz = texture2D(map, q.xy); diffuseColor *= tx*w.x + ty*w.y + tz*w.z; }
        #endif`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        float nn = n3(vL*3.1)*.6 + n3(vL*9.)*.4; gCap = uCap > 0. ? smoothstep(.55,.85, dot(normalize(vNormal), (viewMatrix*vec4(0.,1.,0.,0.)).xyz) + (nn-.5)*.5) * smoothstep(1.-uCap, 1.35-uCap, nn+.25) * (1.-uBurn) : 0.; // sníh na vodorovných plochách
        // odřené hrany až na kov, kolem nich tmavší podklad
        float fine = length(fwidth(vL)), soft = smoothstep(.005,.016,fine); // kolik metrů má jeden bod obrazovky: co je menší, to by v dálce jen blikalo
        float ed = min(min(vE.x,vE.y),vE.z), en = mix(n3(vL*17.)*.6+n3(vL*43.)*.4, .5, soft*.85); gEdge = smoothstep(.026+fine,.002-fine, ed+(1.-en)*.05-.004) * (1.-.55*soft); float pr = smoothstep(.05+fine,.012-fine, ed+(1.-en)*.05);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.45+vec3(.03,.022,.016), pr*.55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.36,.35,.33)*(.7+en*.5), gEdge*.85);
        // drobná kresba laku zblízka: zrno, škrábance; v dálce zmizí, aby neblikala
        { float px = length(fwidth(vL)), near = smoothstep(.03,.006,px); if (near > 0.) { float g1 = n3(vL*70.), g2 = n3(vL*vec3(24.,170.,24.)), g3 = n3(vL*31.+7.); diffuseColor.rgb *= 1. + near*((g1-.5)*.16 + (g2-.5)*.1*step(.5,g3)); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*.55, near*smoothstep(.8,.86,n3(vL*vec3(9.,9.,9.)+3.)*.55+g1*.45)); } }
        // bláto přibývá odspodu podle toho, kudy tank jezdí
        float mh = vH + (nn-.5)*1.3; gMud = smoothstep(1.2+uDirt*1.25, .1+uDirt*.75, mh) * (.6+.36*uDirt); float spl = smoothstep(.62,.7, n3(vL*11.+3.)+uDirt*.22-vH*.07)*uDirt; gMud = max(gMud, spl*.8);
        diffuseColor.rgb = mix(diffuseColor.rgb, uMud*(.5+nn*.65)*(1.-uWet*.35), gMud); diffuseColor.rgb *= 1.-uWet*.22; gN = nn;
        gBurn = uBurn * smoothstep(.0,.35, nn + uBurn*.6 - .3);
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.018,.016,.015), vec3(.16,.07,.035), smoothstep(.62,.85,nn)), gBurn);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .42, gEdge); roughnessFactor = mix(roughnessFactor, .97, max(gMud, gBurn)); roughnessFactor = mix(roughnessFactor, max(.3,roughnessFactor*.5), uWet*(1.-gBurn)*(.45+.45*smoothstep(.4,.65,gN)));\nif (gCap > 0.) roughnessFactor = mix(roughnessFactor, .92, gCap);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor = mix(metalnessFactor, .85, gEdge); metalnessFactor *= (1. - max(gMud, gBurn)) * (1. - gCap);')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        { vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition); float hb = (gN*gMud*.05 + spl*.004*uDirt - gEdge*.004) * (1.-.85*soft); vec3 r1 = cross(py, normal), r2 = cross(normal, px); float dt = dot(px, r1); vec3 gr = sign(dt)*(dFdx(hb)*r1 + dFdy(hb)*r2); normal = normalize(abs(dt)*normal - gr);
          vec3 nx = dFdx(normal), ny = dFdy(normal); roughnessFactor = sqrt(min(1., roughnessFactor*roughnessFactor + min(.45, .6*(dot(nx,nx)+dot(ny,ny))))); /* kde se plocha láme uvnitř jednoho bodu, lesk se rozptýlí */ } // hroudy bláta mají tvar`)
      .replace('#include <lights_physical_fragment>', 'if (gCap > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8,.84,.9), gCap);\n#include <lights_physical_fragment>');
  };
  mat.customProgramCacheKey = () => `weather${hasH}`;
  return mat;
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _ray = new THREE.Raycaster(), MARK_GEO = new THREE.PlaneGeometry(1, 1), markMats = {};
const MARK = {
  hole: (g) => { const r = g.createRadialGradient(64, 64, 14, 64, 64, 62); r.addColorStop(0, 'rgba(24,18,14,.95)'); r.addColorStop(0.45, 'rgba(46,36,28,.62)'); r.addColorStop(1, 'rgba(40,32,26,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); g.translate(64, 64); for (let i = 0; i < 15; i++) { g.rotate(0.42 + Math.random() * 0.1); g.fillStyle = `rgba(${150 + Math.random() * 60},${140 + Math.random() * 50},${128 + Math.random() * 40},.9)`; g.beginPath(); g.moveTo(13, -4); g.lineTo(24 + Math.random() * 13, 0); g.lineTo(13, 4); g.fill(); } g.fillStyle = '#b3a898'; g.beginPath(); g.arc(0, 0, 19, 0, 7); g.fill(); g.fillStyle = '#060505'; g.beginPath(); g.arc(0, 0, 14.5, 0, 7); g.fill(); },
  scratch: (g) => { for (let i = 0; i < 26; i++) { const x = 64 + (Math.random() - 0.5) * 42 * (1 - i / 60), a = 8 + Math.random() * 34, b = 92 + Math.random() * 30; g.strokeStyle = Math.random() < 0.6 ? `rgba(${172 + Math.random() * 60},${168 + Math.random() * 50},${158 + Math.random() * 45},${0.5 + Math.random() * 0.5})` : 'rgba(34,28,22,.7)'; g.lineWidth = 1 + Math.random() * 4; g.beginPath(); g.moveTo(x, a); g.quadraticCurveTo(x + (Math.random() - 0.5) * 8, 64, x + (Math.random() - 0.5) * 16, b); g.stroke(); } },
  burn: (g) => { for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, d = Math.random() * 30, s = 14 + Math.random() * 20, x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, r = g.createRadialGradient(x, y, 0, x, y, s); r.addColorStop(0, 'rgba(12,10,8,.2)'); r.addColorStop(1, 'rgba(12,10,8,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); } g.translate(64, 64); for (let i = 0; i < 22; i++) { const a = Math.random() * 6.28, d = 8 + Math.random() * 34; g.fillStyle = 'rgba(150,142,130,.75)'; g.beginPath(); g.arc(Math.cos(a) * d, Math.sin(a) * d, 1 + Math.random() * 2.2, 0, 7); g.fill(); } },
};
const markMaterial = (k) => markMats[k] ||= new THREE.MeshStandardMaterial({ map: canvasTexture(128, 128, MARK[k]), transparent: true, depthWrite: false, roughness: 0.6, metalness: k === 'scratch' ? 0.75 : 0.35, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
let glowTex;
const glowTexture = () => glowTex ||= canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.18, 'rgba(255,240,205,.75)'); r.addColorStop(1, 'rgba(255,220,150,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
let starTex;
const starTexture = () => starTex ||= canvasTexture(128, 128, (g) => {
  g.fillStyle = '#e9e4d2'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i / 10 * Math.PI * 2 - Math.PI / 2, r = i % 2 ? 23 : 60; g.lineTo(64 + Math.cos(a) * r, 66 + Math.sin(a) * r); } g.fill();
  g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 70; i++) { g.globalAlpha = Math.random() * 0.8; g.beginPath(); g.arc(Math.random() * 128, Math.random() * 128, Math.random() * 2.6, 0, 7); g.fill(); }
});

export class TankView {
  constructor(config, { number = '101', enemy = false, camo = null } = {}) {
    const bp = this.bp = getBlueprint(config);
    this.config = config;
    this.group = new THREE.Group();        // drží se terénu
    this.body = new THREE.Group();         // odpružená korba
    this.turret = new THREE.Group(); this.gun = new THREE.Group(); this.barrel = new THREE.Group();
    this.uni = { burn: { value: 0 }, mud: { value: new THREE.Color(bp.paint.mud) }, dirt: { value: 0.12 }, wet: { value: 0 }, cap: { value: 0 } };
    const t = camo ? camoTile(`koupena-${camo.id}`, camo.paint) : bp.tile;
    // UV jsou v metrech
    const scaled = (tex, k) => { const c = tex.clone(); c.repeat.set(k, k); c.needsUpdate = true; return c; };
    bp.skins ||= {}; const maps = bp.skins[camo?.id || ''] ||= { map: scaled(t.map, 0.22), normalMap: scaled(t.normalMap, 0.8), roughnessMap: scaled(t.roughnessMap, 0.5) };
    const mats = this.mats = {
      paint: weather(new THREE.MeshStandardMaterial({ ...maps, metalnessMap: maps.roughnessMap, vertexColors: true, metalness: 0.6, roughness: 1, normalScale: new THREE.Vector2(0.6, 0.6) }), this.uni, true),
      metal: weather(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.62 }), this.uni, true),
      glass: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.12 }),
      run: weather(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.35, roughness: 0.75 }), this.uni, false),
    };
    const nodes = { hull: this.body, turret: this.turret, gun: this.gun, barrel: this.barrel };
    for (const [n, byMat] of Object.entries(bp.nodes)) for (const [m, geo] of Object.entries(byMat)) {
      const small = m.endsWith('~'), mesh = new THREE.Mesh(geo, mats[small ? m.slice(0, -1) : m]); if (small) (this.small ||= []).push(mesh); mesh.castShadow = !m.startsWith('glass'); mesh.receiveShadow = true; nodes[n].add(mesh);
    }
    this.turret.position.set(...config.turret.pivot); this.gun.position.set(...config.gun.pivot);
    this.body.position.y = bp.lift; this.gun.add(this.barrel); this.turret.add(this.gun); this.body.add(this.turret); this.group.add(this.body);
    this.#decals(nodes, number, enemy);

    // kola a pásy
    this.wheelSets = Object.values(bp.kinds).map(({ geo, near, list }) => {
      const mesh = new THREE.InstancedMesh(near || geo, mats.run, list.length * 2);
      mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
      return { mesh, list, geo, near };
    });
    this.tracks = new THREE.InstancedMesh(bp.nearLink || bp.link, mats.run, bp.path.count * 2);
    this.tracks.castShadow = true; this.tracks.receiveShadow = true; this.tracks.frustumCulled = false; this.group.add(this.tracks);
    this.lastL = this.lastR = NaN;
    this.lean = { pitch: 0, roll: 0, vp: 0, vr: 0, heave: 0, vh: 0 };
    this.recoil = 0; this.prevSpeed = 0; this.dead = false; this.fly = null;
    this.updateRunning(0, 0);
  }

  /** Podle vzdálenosti (po přepočtu na přiblížení) vypne drobnosti a vymění kola a pásy za jednodušší */
  lod(d) {
    if (!this.bp.nearLink) return; const small = d < (this.isNear ? 52 : 47), run = d < (this.isNearRun ? 30 : 26), dark = d < 24;
    if (small !== this.isNear) { this.isNear = small; for (const m of this.small || []) m.visible = small; }
    if (dark !== this.isDark) { this.isDark = dark; for (const m of this.small || []) m.castShadow = dark && m.material !== this.mats.glass; }
    if (run !== this.isNearRun) { this.isNearRun = run; for (const w of this.wheelSets) w.mesh.geometry = run ? w.near : w.geo; this.tracks.geometry = run ? this.bp.nearLink : this.bp.link; }
  }

  #decals(nodes, number, enemy) {
    const tex = canvasTexture(256, 128, (g) => {
      g.font = '900 104px "Sofia Sans Extra Condensed Variable", Impact, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = enemy ? '#b8402c' : '#e9e4d2'; g.fillText(number, 128, 70);
      g.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 130; i++) { g.globalAlpha = Math.random() * 0.8; g.beginPath(); g.arc(Math.random() * 256, Math.random() * 128, Math.random() * 3.2, 0, 7); g.fill(); }
    });
    const mat = this.decalMat = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false });
    const starMat = this.bp.decals.some((d) => d.kind === 'star') ? (this.starMat = new THREE.MeshStandardMaterial({ map: starTexture(), transparent: true, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, depthWrite: false })) : null;
    for (const d of this.bp.decals) {
      const m = new THREE.Mesh(d.geo ||= wrapDecal([this.bp.nodes[d.node].paint || this.bp.nodes[d.node].metal], Object.values(this.bp.nodes[d.node]), d), d.kind === 'star' ? starMat : mat);
      m.receiveShadow = true; nodes[d.node].add(m);
    }
  }

  /** Natočí kola a posune články pásů podle ujeté dráhy. */
  updateRunning(l, r) {
    // horní část pásu, hnací a napínací kola a kladky visí na korbě, takže se naklánějí s ní; pojezdová kola zůstávají na zemi
    const p = this.body.rotation.x, q = this.body.rotation.z, h = this.body.position.y - this.bp.lift, H = this.hang ||= { p: 0, q: 0, h: 0 }, moved = Math.abs(p - H.p) + Math.abs(q - H.q) + Math.abs(h - H.h) > 0.0015;
    if (l === this.lastL && r === this.lastR && !moved) return; if (moved) { H.p = p; H.q = q; H.h = h; }
    const sway = (x, z) => H.h - z * H.p + x * H.q;
    this.lastL = l; this.lastR = r;
    const { gear, path } = this.bp;
    for (const { mesh, list } of this.wheelSets) {
      list.forEach((w, i) => {
        for (const side of [0, 1]) {
          const s = side ? -1 : 1, d = side ? r : l;
          _q.setFromAxisAngle(_x, d / w.r + i * 0.7);
          if (side) _q.multiply(_qY); // pravá strana: totéž kolo otočené vnější stranou ven
          const x = s * (gear.trackX + (w.x || 0)); _m.compose(_p.set(x - (w.kind === 'road' || w.kind === 'inner' ? 0 : w.y * H.q * 0.7), w.y + (w.kind === 'road' || w.kind === 'inner' ? 0 : sway(x, w.z) * (w.kind === 'return' ? 1 : 0.6)), w.z), _q, _s);
          mesh.setMatrixAt(i * 2 + side, _m);
        }
      });
      mesh.instanceMatrix.needsUpdate = true;
    }
    const e = this.tracks.instanceMatrix.array, { tab, N, count, len } = path;
    // kde leží spodní větev pásu; počítá se jednou pro typ tanku
    const lay = path.lay ||= (() => { let low = 1e9, top = -1e9, rear = 1e9, an = 0; for (let k = 0; k < N; k++) { const y = tab[k * 3 + 1]; if (y < low) { low = y; an = tab[k * 3 + 2]; } top = Math.max(top, y); } for (let k = 0; k < N; k++) if (tab[k * 3 + 1] < low + 0.04) rear = Math.min(rear, tab[k * 3]); return { low, top, mid: low + (top - low) * 0.42, rear, an }; })();
    let o = 0;
    for (const side of [0, 1]) {
      const d = side ? r : l, x = (side ? -1 : 1) * gear.trackX, off = (((-d / len) % 1) + 1) % 1 * N;
      const torn = this.torn && (this.torn > 0) === !side; let laid = 0; // přetržený pás: horní část sjela a leží za tankem
      for (let i = 0; i < count; i++) {
        // sousední vzorky interpolujeme, aby pás běžel plynule i při malé rychlosti
        const f = (off + i * 16) % N, k = f | 0, t = f - k, a = k * 3, b = ((k + 1) % N) * 3;
        let z = lerp(tab[a], tab[b], t), y = lerp(tab[a + 1], tab[b + 1], t), an = lerpAngle(tab[a + 2], tab[b + 2], t), dx = 0;
        if (torn && y > lay.mid) { z = lay.rear - ++laid * path.pitch * 0.97; y = lay.low + 0.015 * Math.sin(laid * 1.3); an = lay.an + 0.05 * Math.sin(laid * 0.9); dx = Math.sin(laid * 0.32) * 0.1 * Math.min(1, laid / 6); }
        else { const k = clamp((y - lay.low - 0.08) / (lay.top - lay.low - 0.2), 0, 1); if (k > 0) { dx -= y * H.q * k; y += sway(x, z) * k; } }
        const c = Math.cos(an), s = Math.sin(an);
        // rotace kolem X: místní Z -> (y: sin, z: cos)
        e[o] = 1; e[o + 1] = 0; e[o + 2] = 0; e[o + 3] = 0; e[o + 4] = 0; e[o + 5] = c; e[o + 6] = -s; e[o + 7] = 0;
        e[o + 8] = 0; e[o + 9] = s; e[o + 10] = c; e[o + 11] = 0; e[o + 12] = x + dx; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
        o += 16;
      }
    }
    this.tracks.instanceMatrix.needsUpdate = true;
  }

  /** Napojí tank na mapu: barva bláta, sníh, déšť. Bez toho zůstane čistý (garáž). */
  setGround(data) { this.ground = data; const L = data.def.look; this.uni.mud.value.lerp(new THREE.Color(L.ground.dirt[0]), 0.55); if (L.wet) this.uni.wet.value = 0.9; this.uni.dirt.value = 0.2; if (L.snow) this.uni.cap.value = 0.3; }
  #soil(sim, dt) {
    const G = this.ground; if (!G || !dt) return; const U = this.uni, sp = Math.abs(sim.speed) + Math.abs(sim.yawRate || 0), L = G.def.look, N = G.splatN, h = G.field.half, i = clamp(((sim.pos.x + h) / (2 * h)) * N | 0, 0, N - 1), j = clamp(((sim.pos.z + h) / (2 * h)) * N | 0, 0, N - 1), k = (j * N + i) * 4, dirt = G.splat[k] / 255, road = G.splat[k + 2] / 255, base = L.wet ? 0.9 : 0;
    if (sim.inWater > 0.2) { U.wet.value = damp(U.wet.value, 1, 2, dt); U.dirt.value = damp(U.dirt.value, 0.12, 0.25, dt); } // voda bláto smyje
    else { U.wet.value += (base - U.wet.value) * Math.min(1, dt * 0.06); U.dirt.value = Math.min(1, U.dirt.value + sp * dt * 0.0011 * (0.45 + dirt * 2.4 - road * 0.25) * (L.wet ? 2.2 : 1)); }
    if (L.snow) U.cap.value = clamp(U.cap.value + dt * (L.fall ? 0.012 : 0.004) - sp * dt * 0.0012, 0.15, 0.95);
  }
  /** Noční svícení: kužel před tankem a svítící skla. Skutečné světlo má jen hráč, ostatní jen záři. */
  headlights(real) {
    const d = this.config.dims, glow = new THREE.SpriteMaterial({ map: glowTexture(), color: '#ffe9b8', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.9 }); this.glow = glow;
    for (const s of [-1, 1]) { const q = new THREE.Sprite(glow); q.scale.setScalar(0.9); q.position.set(s * d.width * 0.32, d.height * 0.42, d.length * 0.49); this.body.add(q); }
    if (!real) return;
    const l = this.lamp = new THREE.SpotLight('#ffe6b4', 900, LAMP, 0.42, 0.6, 1.6); l.position.set(0, d.height * 0.75, d.length * 0.4); l.target.position.set(0, -1.2, 40); this.body.add(l, l.target);
  }
  /** Stopa po zásahu přesně tam, kde střela potkala povrch modelu: průstřel, škrábanec, nebo opálení. */
  mark(e) {
    if (this.dead) return; this.group.updateMatrixWorld(true); const d = _v1.set(e.dir.x, e.dir.y, e.dir.z).normalize(), kind = e.result === 'pen' ? (e.shell === 1 ? 'burn' : 'hole') : e.result === 'he' ? 'burn' : 'scratch';
    _ray.set(_v2.copy(e.pos).addScaledVector(d, -2.2), d); _ray.far = 5.5; const hit = _ray.intersectObjects(this.skin ||= [this.body, this.turret, this.gun].flatMap((n) => n.children.filter((m) => m.isMesh && m.material === this.mats.paint)), false)[0]; if (!hit) return;
    const node = hit.object.parent, n = _v3.copy(hit.face.normal), local = node.worldToLocal(hit.point.clone()), along = d.clone().transformDirection(_m.copy(node.matrixWorld).invert()), t = along.addScaledVector(n, -along.dot(n)); if (t.lengthSq() < 1e-3) t.set(0, 1, 0).addScaledVector(n, -n.y); if (t.lengthSq() < 1e-4) t.set(1, 0, 0); t.normalize();
    const size = kind === 'hole' ? 0.3 : kind === 'burn' ? 0.85 : 0.2, m = new THREE.Mesh(MARK_GEO, markMaterial(kind)); m.scale.set(size, kind === 'scratch' ? 0.62 : size, 1); m.quaternion.setFromRotationMatrix(_m.makeBasis(new THREE.Vector3().crossVectors(t, n), t, n)); m.position.copy(local).addScaledVector(n, 0.012); m.receiveShadow = true; m.renderOrder = 1; node.add(m);
    this.marks ||= []; this.marks.push(m); if (this.marks.length > 16) this.marks.shift().removeFromParent();
  }
  kick() { this.recoil = 1; }
  hit(strength = 1) { this.lean.vp += (Math.random() - 0.5) * strength; this.lean.vr += (Math.random() - 0.5) * strength; }

  /** drown = utopený: zůstane celý, věž neodletí a nehoří */
  destroy(drown = false) {
    this.dead = true; this.wet = drown; if (this.glow) this.glow.opacity = 0; if (this.lamp) this.lamp.intensity = 0;
    if (drown) return;
    if (!this.config.turret.limit && this.ground && Math.random() < 0.6) { const a = Math.random() * 6.283, v = 2.6 + Math.random() * 2.2; this.fly = { far: true, vy: 11 + Math.random() * 3.5, x: Math.cos(a) * v, z: Math.sin(a) * v, spin: (Math.random() - 0.5) * 5, roll: (Math.random() < 0.5 ? -1 : 1) * (2.6 + Math.random() * 3), t: 0 }; }
    else if (!this.config.turret.limit) this.fly = { vy: 7 + Math.random() * 3, spin: (Math.random() - 0.5) * 5, roll: (Math.random() - 0.5) * 3, x: (Math.random() - 0.5) * 2.4, t: 0 };
    this.decalMat.visible = false; if (this.starMat) this.starMat.visible = false;
  }

  /** Převezme stav simulace; alpha = interpolace mezi dvěma kroky. */
  sync(sim, alpha, dt) {
    this.#soil(sim, dt);
    const p = sim.prev;
    this.group.position.lerpVectors(p.pos, sim.pos, alpha);
    this.group.quaternion.slerpQuaternions(p.quat, sim.quat, alpha);
    const L = this.lean, mass = this.config.stats.mass;
    const acc = dt > 0 ? clamp((sim.speed - this.prevSpeed) / dt, -14, 14) : 0;
    this.prevSpeed = sim.speed;
    this.acc = damp(this.acc || 0, acc, 12, dt);
    // tlumené pružiny odpružení
    const steps = Math.max(1, Math.ceil(dt * 30)), part = dt / steps, spring = (x, v, target, k, c) => { for (let i = 0; i < steps; i++) { v += ((target - x) * k - v * c) * part; x += v * part; } return [x, v]; }; // dlouhý snímek po kouskách: v celku se odpružení při 10 FPS rozkmitalo a kamera uletěla nahoru
    const h = Math.min(dt, 0.033);
    if (h > 0) {
      const soft = 1.35 - mass / 90;
      [L.pitch, L.vp] = spring(L.pitch, L.vp, clamp(-this.acc * 0.0055 * soft, -0.07, 0.07), 90, 9);
      [L.roll, L.vr] = spring(L.roll, L.vr, clamp(sim.yawRate * sim.speed * 0.0045 * soft, -0.06, 0.06), 80, 8);
      const buzz = sim.alive ? Math.sin(performance.now() * 0.05) * 0.0012 : 0;
      [L.heave, L.vh] = spring(L.heave, L.vh, buzz - (sim.landing ? 0.12 : 0), 160, 13);
    }
    this.slump = damp(this.slump || 0, sim.alive && sim.modules?.track > 0 ? -0.035 * sim.brokenSide : 0, 6, dt); this.body.rotation.set(L.pitch, 0, L.roll + this.slump); this.body.position.y = L.heave + this.bp.lift;
    if (!this.dead) {
      this.turret.rotation.y = lerpAngle(p.turretYaw, sim.turretYaw, alpha);
      // poškozené dělo poklesne a má vychýlenou hlaveň
      const sag = this.sag = damp(this.sag || 0, sim.modules?.gun > 0 ? 1 : 0, 5, dt); this.gun.rotation.x = -lerp(p.gunPitch, sim.gunPitch, alpha) + sag * 0.075; this.barrel.rotation.y = sag * 0.05; this.barrel.rotation.x = sag * 0.03;
    } else {
      if (!this.wet) this.uni.burn.value = Math.min(1, this.uni.burn.value + dt * 2.2);
      this.gun.rotation.x = damp(this.gun.rotation.x, 0.12, 3, dt);
      const f = this.fly;
      if (this.landed) this.turret.rotation.z = damp(this.turret.rotation.z, this.landed.z, 9, dt);
      if (f) { // odhozená věž
        f.vy -= 18 * dt; const t = this.turret;
        t.position.y += f.vy * dt; t.position.x += f.x * dt; t.rotation.y += f.spin * dt; t.rotation.z += f.roll * dt; if (f.far) { t.position.z += f.z * dt; f.t += dt;
          _p.copy(t.position).applyQuaternion(this.group.quaternion).add(this.group.position); const flip = Math.cos(t.rotation.z) < 0, off = Math.hypot(t.position.x, t.position.z - this.config.turret.pivot[2]) > this.config.dims.width * 0.85, gy = this.ground.field.heightAt(_p.x, _p.z) - this.group.position.y + (flip ? Math.max(0.5, this.config.dims.height - this.config.turret.pivot[1] - 0.15) : 0.12);
          if (f.vy < 0 && off && t.position.y < gy) { t.position.y = gy; const n = Math.round(t.rotation.z / Math.PI) * Math.PI; f.land = n + clamp(t.rotation.z - n, -0.22, 0.22); this.fly = null; this.landed = { z: f.land, pos: _p.clone() }; } }
        const rest = this.config.turret.pivot[1] - 0.02;
        if (this.fly && f.vy < 0 && t.position.y < rest && !(f.far && Math.hypot(t.position.x, t.position.z - this.config.turret.pivot[2]) > this.config.dims.width * 0.85)) { t.position.y = rest; t.rotation.z = clamp(t.rotation.z, -0.22, 0.22); t.rotation.x = 0.05; this.fly = null; }
      }
    }
    if (this.recoil > 0) {
      this.recoil = Math.max(0, this.recoil - dt * 2.4);
      const r = this.recoil; this.barrel.position.z = -0.42 * (r > 0.85 ? (1 - r) / 0.15 : r / 0.85);
    }
    const torn = sim.alive && sim.modules.track > 0 ? sim.brokenSide : 0; if (torn !== (this.torn || 0)) { this.torn = torn; this.lastL = NaN; }
    this.updateRunning(sim.trackL / (this.k || 1), sim.trackR / (this.k || 1));
  }

  /** Zpětný ráz do odpružení podle směru děla. */
  shotImpulse(turretYaw) { const k = 1.5 - this.config.stats.mass / 110; this.lean.vp -= Math.cos(turretYaw) * 0.85 * k; this.lean.vr += Math.sin(turretYaw) * 0.85 * k; this.kick(); }
  muzzleWorld(out) { return this.barrel.localToWorld(out.set(0, 0, this.config.gun.length)); }
  setVisible(v) { this.group.visible = v; }
  dispose() { Object.values(this.mats).forEach((m) => m.dispose()); this.decalMat.map.dispose(); this.decalMat.dispose(); this.starMat?.dispose(); this.glow?.dispose(); this.wheelSets.forEach((w) => w.mesh.dispose()); this.tracks.dispose(); this.group.removeFromParent(); }
}
const _qY = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI);
