// Dílna v hlavním menu: vlastní tovární hala, za vraty základna. Světlo se řídí hodinami hráče, sníh ročním obdobím.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Sky } from './Sky.js';
import { Buildings } from './Buildings.js';
import { Vegetation } from './Vegetation.js';
import { TankView } from '../tank/TankView.js';
import { getTank } from '../tank/TankRegistry.js';
import { surfaceTile, groundTile, canvasTexture } from '../utils/textures.js';
import { makeRng, Noise2D } from '../utils/math.js';

/** den, šero (ráno a večer), nebo noc; v zimě se hranice posunou */
export function dayPhase(d = new Date()) {
  const h = d.getHours() + d.getMinutes() / 60, w = Math.cos((d.getMonth() + d.getDate() / 31 - 0.65) / 12 * Math.PI * 2), rise = 6.3 + w * 1.2, set = 18.9 - w * 2.4;
  return h < rise - 0.6 || h > set + 0.9 ? 'noc' : h < rise + 0.8 || h > set - 0.8 ? 'sero' : 'den';
}
export const isWinter = (d = new Date()) => [11, 0, 1].includes(d.getMonth());

const LOOK = {
  den: { sun: { elev: 27, azim: 293, color: '#fff0d6', intensity: 5.6 }, sky: { top: '#5f8dbb', horizon: '#d3e2ec', ground: '#7a7564', cloud: 0.5 }, fog: { color: '#c4d4df', density: 0.0026 }, envIntensity: 1.35, exposure: 1, lamp: 0.6, glass: '#c9dcea', pane: 0.16, shaft: 0.09, glow: 0.3 },
  sero: { sun: { elev: 14, azim: 288, color: '#ffa766', intensity: 5.2 }, sky: { top: '#46527a', horizon: '#ffae72', ground: '#5a4636', cloud: 0.7 }, fog: { color: '#c08a6c', density: 0.0032 }, envIntensity: 1.05, exposure: 1, lamp: 0.8, glass: '#ffc592', pane: 0.16, shaft: 0.14, glow: 0.5 },
  noc: { night: true, sun: { elev: 34, azim: 300, color: '#9fc0f2', intensity: 1.15 }, sky: { top: '#0b1424', horizon: '#263a56', ground: '#10161f', cloud: 0.6 }, fog: { color: '#1d2b40', density: 0.0085 }, envIntensity: 0.6, exposure: 1.08, lamp: 1, glass: '#6f93c4', pane: 0.12, shaft: 0.05, glow: 0.6 },
};
const W = 16, Z0 = -20, Z1 = 19, H = 7.2, GATE = [-10.5, 1.5, 5.8];

export class Workshop {
  constructor(renderer, { phase = dayPhase(), winter = isWinter(), quality = {} } = {}) {
    const L = this.look = LOOK[phase], s = this.scene = new THREE.Scene(), lite = !quality.sharp && !quality.post, rng = this.rng = makeRng(41); this.t = 0;
    this.sky = new Sky(s, renderer, { ...L, snow: winter ? 0.85 : 0 }, { shadowSize: quality.post ? 4096 : 2048, shadowRange: 46, ultra: !!quality.ultra }); this.air = { mist: 0, y: -1, h: 4, shaft: L.shaft, cloud: 0 };
    this.own = []; this.sides = { l: this.#group(), r: this.#group(), f: this.#group(), b: this.#group(), m: this.#group() }; this.batch = new Map();
    const tile = (kind, o) => { const t = surfaceTile(kind); return this.#mat({ map: t.map, normalMap: t.normalMap, roughness: 0.9, vertexColors: true, ...o }); }, plain = (o) => this.#mat({ vertexColors: true, ...o });
    this.M = { floor: tile('concrete', { roughness: 0.62, normalScale: new THREE.Vector2(0.45, 0.45) }), brick: tile('brick'), wall: tile('plaster'), wood: tile('wood'), steel: plain({ roughness: 0.55, metalness: 0.55 }), paint: plain({ roughness: 0.5, metalness: 0.15 }), matte: plain({ roughness: 0.95 }), brass: plain({ roughness: 0.3, metalness: 0.9 }) };
    this.glowMap = canvasTexture(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.2, 'rgba(255,255,255,.38)'); r.addColorStop(0.5, 'rgba(255,255,255,.1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
    this.#hall(L); this.#inside(rng); this.#lamps(L, lite); this.#outside(L, winter, phase, lite); this.pace = lite ? 0.3 : quality.post ? 0.05 : 0.1; this.slow = lite; this.wait = 0; this.#flush(); this.#weld(); this.#dust(L, lite); if (winter) this.#snow(lite); { const S = this.smoke; this.#points(46, (i, a) => { a[i * 3] = S.x; a[i * 3 + 1] = S.y; a[i * 3 + 2] = S.z; }, 9, L.night ? '#39424f' : phase === 'sero' ? '#8f7a72' : '#a3aab0', '.2', 'float t = fract(uT * .03 + aR); p += vec3(t * 26. + sin(aR * 60.) * 3. * t, t * 20. + sin(aR * 90.) * 2. * t, cos(aR * 70.) * 3. * t); vA *= smoothstep(0., .08, t) * (1. - t);'); }
    // odlesky na pancíři odpovídají dílně, ne venkovní obloze
    const pm = new THREE.PMREMGenerator(renderer), env = this.env = pm.fromScene(s, 0.03, 0.1, 600, { position: new THREE.Vector3(0, 2.2, 0) }); pm.dispose(); s.environment = env.texture; s.environmentIntensity = L.envIntensity;
  }
  #group() { const g = new THREE.Group(); this.scene.add(g); return g; }
  #mat(o) { const m = new THREE.MeshStandardMaterial(o); this.own.push(m); return m; }
  /** Díl do společné sítě; textura se klade podle skutečných rozměrů */
  #put(side, mat, g, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
    g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal, uv = g.attributes.uv, c = new THREE.Color(color), col = new Float32Array(p.count * 3), k = 1 / 2.6;
    for (let i = 0; i < p.count; i++) { const a = Math.abs(n.getX(i)), b = Math.abs(n.getY(i)), px = p.getX(i) + x, py = p.getY(i) + y, pz = p.getZ(i) + z; if (b > a && b > 0.6) uv.setXY(i, px * k, pz * k); else if (a > 0.6) uv.setXY(i, pz * k, py * k); else uv.setXY(i, px * k, py * k); c.toArray(col, i * 3); }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (rx) g.rotateX(rx); if (rz) g.rotateZ(rz); if (ry) g.rotateY(ry); g.translate(x, y, z); const key = `${side}|${mat}`; if (!this.batch.has(key)) this.batch.set(key, []); this.batch.get(key).push(g);
  }
  #box(side, mat, color, w, h, d, x, y, z, ry = 0, rz = 0, rx = 0) { this.#put(side, mat, new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz); }
  #cyl(side, mat, color, r, h, x, y, z, axis = 'y', r2 = r, n = 20) { this.#put(side, mat, new THREE.CylinderGeometry(r2, r, h, n), color, x, y, z, axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0); }
  #flush() { const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); this.own.push(ghost); for (const [key, list] of this.batch) { const [side, mat] = key.split('|'), m = new THREE.Mesh(mergeGeometries(list), this.M[mat]); m.receiveShadow = true; m.castShadow = side === 'm'; this.sides[side].add(m); if (side !== 'm') { const g = new THREE.Mesh(m.geometry, ghost); g.castShadow = true; this.scene.add(g); } } this.batch = null; } // stěna vrhá stín, i když je zrovna schovaná
  #sprite(parent, x, y, z, k, color, o) { const m = new THREE.SpriteMaterial({ map: this.glowMap, color, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), q = new THREE.Sprite(m); this.own.push(m); q.position.set(x, y, z); q.scale.setScalar(k); parent.add(q); return q; }

  #hall(L) {
    const b = this.#box.bind(this), dark = '#2b302d', green = '#46524a', len = Z1 - Z0, mid = (Z0 + Z1) / 2;
    b('m', 'floor', '#a39d90', W * 2 + 26, 0.4, len + 10, 0, -0.2, mid + 5);
    for (const [side, e] of [['l', -1], ['r', 1]]) {
      b(side, 'brick', '#a98a76', 0.5, 3.6, len, e * (W + 0.25), 1.8, mid); b(side, 'wall', '#8f8a7a', 0.45, 1.5, len, e * (W + 0.25), H + 0.35, mid); b(side, 'steel', dark, 0.7, 0.14, len, e * (W + 0.2), 3.66, mid);
      for (let i = 0; i <= 6; i++) { const z = Z0 + i * len / 6; b(side, 'wall', '#8f8a7a', 0.45, 3, 1.3, e * (W + 0.25), 5.15, z); b(side, 'steel', green, 0.5, H + 0.4, 0.5, e * (W - 0.12), H / 2, z); b(side, 'paint', i % 2 ? '#c49a30' : '#2a2a26', 0.54, 1.1, 0.54, e * (W - 0.12), 0.55, z); }
      for (let i = 0; i < 6; i++) { const z = Z0 + (i + 0.5) * len / 6, w = len / 6 - 1.3; for (let k = 0; k <= 4; k++) b(side, 'steel', dark, 0.08, 2.9, 0.07, e * (W + 0.2), 5.15, z - w / 2 + k * w / 4); for (const y of [4.45, 5.15, 5.85]) b(side, 'steel', dark, 0.08, 0.06, w, e * (W + 0.2), y, z); }
      const m = new THREE.MeshBasicMaterial({ color: L.glass, transparent: true, opacity: L.pane, depthWrite: false, side: THREE.DoubleSide }), g = new THREE.Mesh(new THREE.PlaneGeometry(len, 3), m); g.rotation.y = Math.PI / 2; g.position.set(e * (W + 0.24), 5.15, mid); this.own.push(m); this.sides[side].add(g);
    }
    // přední stěna je za zády kamery
    b('f', 'brick', '#a98a76', W * 2 + 1, 3.6, 0.5, 0, 1.8, Z1 + 0.25); b('f', 'wall', '#8f8a7a', W * 2 + 1, 4.5, 0.45, 0, 5.85, Z1 + 0.25);
    // zadní stěna s otevřenými posuvnými vraty
    const [a, c, gh] = GATE; for (const [x0, x1] of [[-W, a], [c, W]]) { const w = x1 - x0, x = (x0 + x1) / 2; b('b', 'brick', '#a98a76', w, 3.6, 0.5, x, 1.8, Z0 - 0.25); b('b', 'wall', '#8f8a7a', w, 4.5, 0.45, x, 5.85, Z0 - 0.25); }
    b('b', 'wall', '#8f8a7a', c - a, H + 0.9 - gh, 0.45, (a + c) / 2, (gh + H + 0.9) / 2, Z0 - 0.25); b('b', 'steel', dark, 26, 0.22, 0.2, -2, gh + 0.12, Z0 + 0.25);
    for (const x of [a - 2.6, c + 3]) { b('b', 'steel', '#55634f', 5.6, gh, 0.14, x, gh / 2 + 0.04, Z0 + 0.2); for (let k = -5; k <= 5; k++) b('b', 'steel', '#4b5846', 0.1, gh, 0.1, x + k * 0.5, gh / 2 + 0.04, Z0 + 0.3); for (const y of [0.35, 2.9, gh - 0.3]) b('b', 'steel', '#3d4839', 5.6, 0.2, 0.08, x, y, Z0 + 0.36); }
    for (let k = 0; k < 9; k++) for (const x of [a, c]) b('b', 'paint', k % 2 ? '#c49a30' : '#26261f', 0.22, gh / 9, 0.62, x, (k + 0.5) * gh / 9, Z0 - 0.2);
    // číslo haly
    const sign = canvasTexture(256, 256, (g) => { g.fillStyle = '#d9cfae'; g.font = '700 210px "Barlow Condensed", Arial Narrow, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('07', 128, 138); g.globalCompositeOperation = 'destination-out'; const r = makeRng(3); for (let i = 0; i < 260; i++) { g.globalAlpha = r() * 0.6; g.fillRect(r() * 256, r() * 256, r() * 9, r() * 5); } }), sm = this.#mat({ map: sign, transparent: true, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }); this.own.push(sign);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 2.6), sm); q.position.set(11, 5.4, Z0 + 0.02); this.sides.b.add(q);
    // střecha a vazníky
    b('m', 'matte', '#3a3a35', W * 2 + 1.4, 0.25, len + 1.4, 0, H + 1.2, mid);
    for (let i = 0; i <= 6; i++) { const z = Z0 + i * len / 6; b('m', 'steel', green, W * 2, 0.24, 0.24, 0, H - 0.1, z); b('m', 'steel', green, W * 2, 0.18, 0.18, 0, H + 0.95, z); for (let k = 0; k < 12; k++) b('m', 'steel', green, 0.11, 1.5, 0.11, -W + 1.4 + k * 2.66, H + 0.42, z, 0, k % 2 ? 0.8 : -0.8); }
    // jeřábová dráha s mostem
    for (const [side, e] of [['l', -1], ['r', 1]]) b(side, 'paint', '#b98a2a', 0.35, 0.42, len, e * (W - 0.6), 6.45, mid); b('m', 'paint', '#c49430', W * 2 - 1.4, 0.6, 0.45, 0, 6.55, -9.5); b('m', 'paint', '#c49430', W * 2 - 1.4, 0.2, 0.75, 0, 6.85, -9.5); b('m', 'paint', '#9c3a26', 1.3, 0.7, 1, 5, 6.1, -9.5);
    // čáry na podlaze
    for (const x of [-3.1, 3.1]) b('m', 'matte', '#b8923a', 0.13, 0.012, 15, x, 0.004, 0); for (const z of [-7.5, 7.5]) b('m', 'matte', '#b8923a', 6.33, 0.012, 0.13, 0, 0.004, z);
    const oil = canvasTexture(256, 256, (g) => { const r = makeRng(9); for (let i = 0; i < 26; i++) { const x = 40 + r() * 176, y = 40 + r() * 176, k = 6 + r() * 34, f = g.createRadialGradient(x, y, 0, x, y, k); f.addColorStop(0, `rgba(12,10,8,${0.25 + r() * 0.4})`); f.addColorStop(1, 'rgba(12,10,8,0)'); g.fillStyle = f; g.fillRect(0, 0, 256, 256); } }), om = this.#mat({ map: oil, transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }); this.own.push(oil);
    for (const [x, z, k] of [[0.4, 0.5, 9], [-8, -7, 6], [8, 6, 7], [-5, -15, 7]]) { const o = new THREE.Mesh(new THREE.PlaneGeometry(k, k), om); o.rotation.set(-Math.PI / 2, 0, x); o.position.set(x, 0.008, z); o.receiveShadow = true; this.scene.add(o); }
  }

  #inside(rng) {
    const b = this.#box.bind(this), c = this.#cyl.bind(this), st = '#4a5257', dk = '#26282a', red = '#8f3424', yel = '#b98a2a', grn = '#4f5d3e', any = (l) => l[Math.floor(rng() * l.length)];
    for (const z of [-11.5, -4.6, 2.3]) { // ponky s nářadím u levé stěny
      const x = -W + 1.35; b('l', 'wood', '#9c7a52', 1.5, 0.12, 4.6, x, 1.02, z); for (const e of [-2.1, 2.1]) b('l', 'steel', st, 1.35, 0.98, 0.1, x, 0.48, z + e); b('l', 'steel', '#3c4347', 1.2, 0.5, 1.5, x, 0.7, z - 1.2); for (const y of [0.55, 0.78]) b('l', 'brass', '#8f9092', 0.03, 0.03, 0.5, x + 0.62, y, z - 1.2);
      b('l', 'wood', '#6f5a41', 0.07, 1.6, 4.4, -W + 0.12, 2.4, z);
      for (let i = 0; i < 13; i++) { const h = 0.25 + rng() * 0.6, zz = z - 1.95 + i * 0.32, y = 3 - h / 2; b('l', 'steel', any(['#6d7478', '#555c60', '#7d8387']), 0.04, h, 0.05, -W + 0.19, y, zz); if (rng() > 0.4) b('l', 'steel', '#6d7478', 0.05, 0.09, 0.17, -W + 0.19, y + h / 2, zz); else b('l', 'paint', any([red, yel, '#2f4d6b']), 0.06, h * 0.45, 0.06, -W + 0.19, y - h * 0.28, zz); }
      b('l', 'steel', '#3f5a6b', 0.5, 0.22, 0.34, x + 0.3, 1.2, z + 1.5); b('l', 'steel', '#3f5a6b', 0.2, 0.28, 0.4, x + 0.48, 1.3, z + 1.5); c('l', 'steel', '#8a8f92', 0.025, 0.4, x + 0.66, 1.2, z + 1.5, 'z'); // svěrák
      for (let i = 0; i < 6; i++) { const r = rng(), zz = z - 1.9 + i * 0.52; if (r < 0.35) c('l', 'paint', any([red, yel, grn, '#5c6468']), 0.09 + rng() * 0.05, 0.24, x - 0.3 + rng() * 0.5, 1.2, zz, 'y', undefined, 14); else if (r < 0.65) b('l', 'paint', any([red, grn, '#3b4a57']), 0.3, 0.22, 0.42, x - 0.2 + rng() * 0.3, 1.19, zz, rng()); else c('l', 'steel', '#6d7478', 0.12, 0.09, x - 0.2 + rng() * 0.4, 1.12, zz, 'y', undefined, 12); }
    }
    // regál s náhradními koly a hlavněmi u pravé stěny
    for (const z of [-13, -9.4, -5.8]) for (const x of [W - 1.9, W - 0.5]) b('r', 'steel', '#3b5068', 0.1, 3.4, 0.1, x, 1.7, z); for (const y of [0.25, 1.4, 2.55]) for (const x of [W - 1.9, W - 0.5]) b('r', 'paint', '#b0622a', 0.08, 0.13, 7.3, x, y, -9.4);
    for (let i = 0; i < 12; i++) for (const y of [0, 1.15]) if (rng() > 0.12) { const z = -12.6 + i * 0.58; c('r', 'matte', '#2a2a29', 0.4, 0.2, W - 1.2, y + 0.73, z, 'z', undefined, 24); c('r', 'steel', grn, 0.27, 0.25, W - 1.2, y + 0.73, z, 'z', undefined, 16); }
    for (let i = 0; i < 4; i++) { c('r', 'steel', any(['#5b6350', '#4c5257']), 0.1, 5.6, W - 1.75 + i * 0.34, 2.73, -9.4, 'z', 0.065, 14); c('r', 'steel', '#3d4245', 0.13, 0.5, W - 1.75 + i * 0.34, 2.73, -12.3, 'z', undefined, 14); }
    // skříň s nářadím, sudy, bedny, granáty
    b('r', 'paint', red, 1, 1.35, 1.7, W - 1.2, 0.85, 0.2); for (let k = 0; k < 5; k++) { b('r', 'steel', '#1d1a19', 0.03, 0.02, 1.6, W - 1.71, 0.45 + k * 0.26, 0.2); b('r', 'brass', '#b9babc', 0.04, 0.03, 0.8, W - 1.72, 0.36 + k * 0.26, 0.2); }
    const barrel = (side, x, z, col, y = 0) => { c(side, 'paint', col, 0.31, 0.92, x, y + 0.46, z, 'y', undefined, 22); for (const h of [0.02, 0.31, 0.61, 0.9]) c(side, 'paint', col, 0.33, 0.035, x, y + h, z, 'y', undefined, 22); }; for (const [x, z, col] of [[12.4, 3.2, grn], [13.2, 3.5, red], [12.8, 4.2, '#4d5b66'], [13.6, 4.3, grn], [13.1, 2.6, yel]]) barrel('r', x, z, col); for (const [x, z, col] of [[-13.2, 6.8, '#4d5b66'], [-12.5, 7.2, grn], [-13.3, 7.6, red]]) barrel('l', x, z, col);
    const crate = (side, x, y, z, w, h, d, ry = 0, col = '#8d7a50') => { b(side, 'wood', col, w, h, d, x, y + h / 2, z, ry); const C = Math.cos(ry), S = Math.sin(ry); for (const e of [-0.36, 0.36]) b(side, 'wood', '#6d5d3d', w * 0.09, h * 1.04, d * 1.05, x + e * w * C, y + h / 2, z - e * w * S, ry); };
    for (const [x, y, z, w, h, d, r] of [[4.6, 0, -17.6, 1.6, 0.8, 1, 0.1], [6.5, 0, -17.9, 1.6, 0.8, 1, -0.05], [5.4, 0.84, -17.8, 1.4, 0.6, 0.9, 0.2], [8.6, 0, -17.4, 1.1, 1.1, 1.1, 0.4], [10.4, 0, -17.8, 1.7, 0.6, 0.9, 0], [10.3, 0.63, -17.8, 1.5, 0.6, 0.9, 0.12]]) crate('b', x, y, z, w, h, d, r);
    b('l', 'wood', '#7d6a48', 2.2, 0.14, 1.5, -11.7, 0.12, -17); for (let i = 0; i < 7; i++) for (let k = 0; k < 4; k++) { const x = -12.55 + i * 0.28, z = -17.5 + k * 0.32; c('l', 'brass', '#b8913f', 0.095, 0.62, x, 0.5, z, 'y', undefined, 14); c('l', 'steel', (i + k) % 3 ? '#5a6165' : '#8c4a30', 0.09, 0.3, x, 0.96, z, 'y', 0.012, 14); }
    // stojan se zvedákem a pásem na zemi
    for (let i = 0; i < 17; i++) b('m', 'steel', i % 2 ? '#4b443e' : '#564d45', 0.5, 0.07, 0.17, 7.4 + Math.sin(i * 0.12) * 0.5, 0.04, -7.2 + i * 0.185, Math.sin(i * 0.12) * 0.2);
    b('r', 'steel', red, 0.5, 0.2, 1.2, 9.6, 0.14, -1.6, 0.5); b('r', 'steel', dk, 0.06, 1.1, 0.06, 9.95, 0.6, -2.1, 0, 0.4); c('r', 'steel', st, 0.13, 0.3, 9.4, 0.3, -1.3);
    // plechová dílna na svařování za závěsem
    b('l', 'steel', '#4b5358', 0.07, 2.2, 0.07, -10.2, 1.1, -8.2); b('l', 'steel', '#4b5358', 0.07, 2.2, 0.07, -8.1, 1.1, -9.6); b('l', 'steel', '#5b6468', 1.5, 0.08, 1, -11, 0.85, -9.4); for (const e of [-0.65, 0.65]) b('l', 'steel', st, 0.08, 0.85, 0.9, -11 + e, 0.42, -9.4); for (const [x, col] of [[-12.4, '#2f5d7d'], [-12.05, '#8a8d8f']]) { c('l', 'paint', col, 0.13, 1.35, x, 0.7, -8.3, 'y', undefined, 16); c('l', 'paint', col, 0.13, 0.16, x, 1.45, -8.3, 'y', 0.05, 16); }
    const cm = new THREE.MeshStandardMaterial({ color: '#7a3a1e', transparent: true, opacity: 0.8, roughness: 0.5, side: THREE.DoubleSide, emissive: '#ff7a30', emissiveIntensity: 0 }), cg = new THREE.PlaneGeometry(2.5, 1.7, 40, 1), p = cg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 13) * 0.05); cg.computeVertexNormals(); const curtain = this.curtain = new THREE.Mesh(cg, cm); this.own.push(cm); curtain.position.set(-9.15, 1.2, -8.9); curtain.rotation.y = 0.588; this.sides.l.add(curtain);
    // hák na řetězu
    const hook = this.hook = new THREE.Group(); hook.position.set(5, 5.8, -9.5); const hm = this.#mat({ color: '#3a3d3f', roughness: 0.5, metalness: 0.7 }), hy = this.#mat({ color: '#c49430', roughness: 0.5 }), add = (g, m, x, y, z) => { const q = new THREE.Mesh(g, m); q.position.set(x, y, z); q.castShadow = true; hook.add(q); return q; }; for (const x of [-0.12, 0.12]) add(new THREE.CylinderGeometry(0.018, 0.018, 2.3, 6), hm, x, -1.1, 0); add(new THREE.BoxGeometry(0.42, 0.5, 0.24), hy, 0, -2.4, 0); add(new THREE.TorusGeometry(0.17, 0.045, 8, 18, 4.4), hm, 0, -2.88, 0).rotation.z = 2.6; this.scene.add(hook);
  }

  #lamps(L, lite) {
    const shade = this.#mat({ color: '#38463d', roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }), bulb = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 3.8, 2.2).multiplyScalar(0.4 + L.lamp * 0.6), fog: false }), cone = new THREE.ConeGeometry(0.62, 0.42, 28, 1, true), ball = new THREE.SphereGeometry(0.16, 14, 10), rod = new THREE.CylinderGeometry(0.02, 0.02, 1.5, 6); this.own.push(bulb);
    const beam = new THREE.ConeGeometry(3, 5.5, 36, 1, true); beam.translate(0, -2.75, 0); const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { o: { value: 0.07 * L.lamp } }, vertexShader: 'varying float y; varying vec3 n, v; void main(){ y = -position.y; vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; v = p.xyz; gl_Position = projectionMatrix * p; }', fragmentShader: 'uniform float o; varying float y; varying vec3 n, v; void main(){ float f = pow(abs(dot(normalize(n), normalize(v))), 2.2); gl_FragColor = vec4(1., .74, .42, o * f * (1. - y / 5.5)); }' }); this.own.push(bm);
    const P = [[4.6, 5], [-4.8, -3.4], [-10.5, 4], [10.5, -9], [-10.5, -11], [10.5, 6], [-1, -13.6], [-3.5, 11]], lit = lite ? 2 : 4;
    P.forEach(([x, z], i) => {
      const g = new THREE.Group(); g.position.set(x, 5.75, z); this.scene.add(g); for (const [q, m, y] of [[cone, shade, 0.15], [ball, bulb, 0.02], [rod, shade, 1.05]]) { const e = new THREE.Mesh(q, m); e.position.y = y; g.add(e); } this.#sprite(g, 0, 0, 0, 2.1, '#ffc47a', L.glow); if (L.lamp > 0.6) g.add(new THREE.Mesh(beam, bm)); if (i >= lit) return;
      const l = new THREE.SpotLight('#ffdcb2', (i === 0 ? 330 : i === 1 ? 240 : 170) * L.lamp, 34, 1.08, 0.7, 1.7); l.position.set(x, 5.7, z); l.target.position.set(i < 2 ? x * 0.35 : x, 0, i < 2 ? z * 0.35 : z); if (i === 0) { l.castShadow = true; l.shadow.mapSize.setScalar(lite ? 1024 : 2048); l.shadow.bias = -0.0005; l.shadow.normalBias = 0.03; l.shadow.camera.near = 0.6; } this.scene.add(l, l.target); (this.lights ||= []).push(l);
    });
  }

  #outside(L, winter, phase, lite) {
    const s = this.scene, N = new Noise2D(23), on = phase !== 'den', rng = makeRng(77), GX = -4.5, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    // terén: rovný dvůr, závěje podél cesty, k lesu se zvedá
    const roadX = (z) => GX - 5 * sm(-55, -100, z), yard = (x, z) => sm(30, 46, Math.abs(x + 9)) + sm(-84, -112, z), H = (x, z) => { const d = Math.abs(x - roadX(z)), bank = z < -23 ? sm(5.6, 7, d) * (1 - sm(7.6, 10.5, d)) * (0.42 + 0.5 * N.fbm(x * 0.13, z * 0.13, 3)) * sm(-23, -27, z) : 0; return (winter ? bank : bank * 0.25) + sm(6, 10, d) * N.fbm(x * 0.06, z * 0.06, 3) * 0.35 * sm(-24, -32, z) + yard(x, z) * (2.2 + 2.4 * N.fbm(x * 0.02, z * 0.02, 3)) + sm(-120, -230, z) * 16; };
    const g = groundTile('grass', winter ? ['#c3cdd7', '#eef3f8'] : ['#535a2c', '#828247']), rt = groundTile('road', winter ? ['#6d6f72', '#a4a9ae'] : ['#5f5040', '#8a7860']), tint = new THREE.Color();
    const mesh = (w, d, nx, nz, x0, z0, y, mat, hue) => { const q = new THREE.PlaneGeometry(w, d, nx, nz); q.rotateX(-Math.PI / 2); q.translate(x0, 0, z0); const p = q.attributes.position, uv = q.attributes.uv, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i) + (hue ? 0 : roadX(p.getZ(i)) - GX), z = p.getZ(i); p.setXYZ(i, x, y(x, z), z); uv.setXY(i, x / 6, z / 6); const k = hue ? 0.86 + 0.26 * N.fbm(x * 0.045 + 9, z * 0.045, 4) : 1 - 0.3 * Math.exp(-(((Math.abs(x - roadX(z)) - 1.5) / 0.55) ** 2)); tint.setRGB(k, k, k).toArray(c, i * 3); } q.setAttribute('color', new THREE.BufferAttribute(c, 3)); q.computeVertexNormals(); const m = new THREE.Mesh(q, mat); m.receiveShadow = true; s.add(m); return m; };
    mesh(520, 260, 200, 150, -9, Z0 - 130.4, (x, z) => H(x, z) - 0.05, this.#mat({ map: g.map, normalMap: g.normalMap, roughness: 0.95, vertexColors: true, color: winter ? '#cfd6de' : '#ffffff' }), true);
    mesh(12.4, 90, 24, 60, GX, Z0 - 45.3, (x, z) => 0.02 + sm(5, 6.2, Math.abs(x - roadX(z))) * -0.12, this.#mat({ map: rt.map, normalMap: rt.normalMap, roughness: 0.85, vertexColors: true }), false);
    const flat = new THREE.Mesh(new THREE.PlaneGeometry(520, 260), this.#mat({ map: g.map, color: winter ? '#cfd6de' : '#ffffff', roughness: 1 })); { const uv = flat.geometry.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 86, uv.getY(i) * 43); } flat.rotation.x = -Math.PI / 2; flat.position.set(0, -0.3, 109); s.add(flat);
    // hřebeny s nepravidelným obrysem, zalesněné úbočí a světlejší vrchol
    const ridge = (r, base, k, seed, low, high) => { const v = [], idx = [], col = [], NN = 260, R = 9, a0 = new THREE.Color(low), a1 = new THREE.Color(high), c = new THREE.Color(), m = new Noise2D(seed); for (let i = 0; i <= NN; i++) for (let j = 0; j <= R; j++) { const a = i / NN * Math.PI * 2, f = j / R, sx = Math.sin(a), cz = Math.cos(a), top = base + k * m.fbm(sx * 3 + 7, cz * 3, 5), rr = r * (1 + f * 0.5), y = top * f ** 1.3 + m.fbm(sx * 14, cz * 14 + f * 3, 4) * k * 0.3 * f; v.push(sx * rr, y - 2, cz * rr); c.copy(a0).lerp(a1, sm(0.35, 0.95, f + m.fbm(sx * 20 + f * 4, cz * 20, 3) * 0.5)); col.push(c.r, c.g, c.b); if (i < NN && j < R) { const q = i * (R + 1) + j; idx.push(q, q + 1, q + R + 1, q + 1, q + R + 2, q + R + 1); } } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); q.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); q.setIndex(idx); q.computeVertexNormals(); s.add(new THREE.Mesh(q, this.#mat({ vertexColors: true, roughness: 1, side: THREE.DoubleSide }))); };
    ridge(235, 40, 26, 5, winter ? '#46544f' : '#39462a', winter ? '#c3ced8' : '#5d6b44'); ridge(400, 105, 70, 11, winter ? '#66757c' : '#465440', winter ? '#e2eaf1' : '#8a9088');
    const O = [['factory', -29, -62, 0.06], ['chimney', -43, -84, 0], ['depot', 13, -62, -0.05, 1], ['tenement', -12, -106, 1.5, 3], ['tenement', 10, -108, 1.62, 4], ['tower', 5.5, -37, 0.1], ['cistern', -51, -48, 0.4, 1], ['stack', -17.5, -34.5, 1.45, 2], ['container', -17, -39, 1.5, 1], ['crates', 3.6, -29, 0.4], ['crates', 5.4, -30.2, 1.2], ['logs', -14.5, -27.5, 0.2], ['sandbags', -12.6, -44, 1.5], ['barrier', 2.6, -45, 1.5], ['barrier', 2.7, -49, 1.55], ['hedgehog', -13, -51, 1], ['hedgehog', 3.4, -53, 2], ...[-31, -49, -67].flatMap((z) => [['lamp', roadX(z) - 6.6, z, Math.PI / 2], ['lamp', roadX(z - 8) + 6.6, z - 8, -Math.PI / 2]]), ...Array.from({ length: 13 }, (_, i) => ['fence', -46 + i * 6, -96, 0])].map(([type, x, z, rot, v], index) => ({ type, x, z, y: H(x, z), rot, v, index }));
    this.yard = new Buildings(s, { objects: O, field: { heightAt: H } });
    // svítící lampy a okna
    if (on) {
      for (const o of O) if (o.type === 'lamp') { const x = o.x + Math.sin(o.rot) * 0.95, z = o.z + Math.cos(o.rot) * 0.95; this.#sprite(s, x, o.y + 4.6, z, 2.8, '#ffd49a', 0.7); this.#sprite(s, x, o.y + 4.6, z, 0.5, '#fff3dc', 1); }
      const w = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.05, 0.5) }); this.own.push(w); const L0 = []; const pane = (o, x, y, z, ry, a, b) => { const q = new THREE.PlaneGeometry(a, b); q.rotateY(ry); q.translate(x, y, z); q.rotateY(o.rot); q.translate(o.x, o.y, o.z); L0.push(q); };
      const f = O[0]; for (const x of [-6, 6]) for (const e of [-0.75, 0.75]) for (const y of [4.2, 5.4]) pane(f, x + e, y, 15.93, 0, 1.36, 1.08); for (let i = 0; i < 8; i++) if (i % 3 !== 1) for (const y of [3.15, 4.05, 4.95, 5.85]) pane(f, 9.92, y, -13.5 + i * 3.85, Math.PI / 2, 1.9, 0.78); for (const o of [O[3], O[4]]) for (const z of [-6, -3, 0, 3, 6]) for (const y of [1.95, 5.5, 8.6]) if (z !== 0 || y > 3) if (rng() > 0.35) for (const e of [-0.27, 0.27]) pane(o, -5.42, y, z + e, -Math.PI / 2, 0.44, 1.5), pane(o, 5.42, y, z + e, Math.PI / 2, 0.44, 1.5); s.add(new THREE.Mesh(mergeGeometries(L0), w));
      this.beacon = this.#sprite(s, 5.5, O[5].y + 10.7, -37, 1.6, '#ff4a2a', 0.9); if (phase === 'noc') { const l = new THREE.SpotLight('#ffe0b4', 420, 90, 0.8, 0.9, 1.3); l.position.set(-1, 19, -22); l.target.position.set(-9, 0, -56); s.add(l, l.target); }
    }
    // les kolem základny a pár holých stromů u dvora
    const trees = [], tree = (x, z, kind, scale) => trees.push({ x, z, y: H(x, z) - 0.15, kind, scale, rot: rng() * 6.28, index: trees.length }); for (let i = 0; i < (lite ? 170 : 330); i++) { const side = rng(), x = side < 0.62 ? -110 + rng() * 190 : side < 0.82 ? -62 - rng() * 45 : 34 + rng() * 45, z = side < 0.62 ? -120 - rng() ** 1.4 * 60 : -38 - rng() * 95; tree(x, z, 'smrk', 0.8 + rng() * 0.75); } for (const [x, z, k] of [[-19, -45, 1], [-15.5, -82, 1.1], [-20, -88, 0.9], [2.5, -88, 1.05], [7, -86, 0.9], [-38, -40, 1.2], [20, -42, 1.1]]) tree(x, z, winter ? 'smrk' : 'briza', k);
    const rocks = Array.from({ length: 14 }, (_, i) => { const x = i % 2 ? -14 - rng() * 14 : 6 + rng() * 14, z = -32 - rng() * 55; return { x, z, y: H(x, z), s: 0.3 + rng() * 0.6, sy: 0.8, rot: rng() * 6, v: i % 3 }; }), bushes = Array.from({ length: 60 }, () => { const x = rng() < 0.5 ? -13 - rng() * 32 : 4 + rng() * 30, z = -76 - rng() * 32; return { x, z, y: H(x, z), s: 0.7 + rng() * 0.8, rot: rng() * 6 }; });
    this.veg = new Vegetation(s, { def: { id: winter ? 'zima' : 'udoli', look: { ground: { rock: ['#5a5c5c', '#8f9294'] } } }, trees, decor: [], bushes, rocks }, { treeNear: lite ? 48 : 62, rock: 2, decor: 1, grass: 0, view: 1 }); this.frustum = new THREE.Frustum(); this.pv = new THREE.Matrix4();
    // odstavený tank na dvoře
    if (!lite) { const t = this.parked = new TankView(getTank('koloss'), { number: '104' }), tx = -13.2, tz = -37; t.group.position.set(tx, H(tx, tz) + 0.02, tz); t.group.rotation.y = 0.9; t.turret.rotation.y = 0.25; t.uni.cap.value = winter ? 0.75 : 0; t.uni.dirt.value = 0.4; t.body.position.y = t.bp.lift; s.add(t.group); t.lod(60); }
    this.smoke = { x: -43, y: H(-43, -84) + 26, z: -84 };
    if (winter) { // sníh navátý do vrat
      const map = canvasTexture(256, 128, (c) => { const r = makeRng(6); for (let i = 0; i < 90; i++) { const x = r() * 256, y = r() ** 2.2 * 110, k = 8 + r() * 24, f = c.createRadialGradient(x, y, 0, x, y, k); f.addColorStop(0, 'rgba(235,242,250,.5)'); f.addColorStop(1, 'rgba(235,242,250,0)'); c.fillStyle = f; c.fillRect(0, 0, 256, 128); } }), q = new THREE.Mesh(new THREE.PlaneGeometry(GATE[1] - GATE[0], 5), this.#mat({ map, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -3 })); this.own.push(map); q.rotation.x = -Math.PI / 2; q.position.set((GATE[0] + GATE[1]) / 2, 0.012, Z0 + 2.3); q.receiveShadow = true; s.add(q);
    }
  }

  #points(n, make, size, color, opacity, move, blending = THREE.NormalBlending) {
    const a = new Float32Array(n * 3), r = new Float32Array(n); for (let i = 0; i < n; i++) { make(i, a); r[i] = this.rng(); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending, uniforms: { uT: { value: 0 }, uK: { value: 1 }, uH: { value: 900 }, map: { value: this.glowMap }, c: { value: new THREE.Color(color) } }, vertexShader: `attribute float aR; uniform float uT, uK, uH; varying float vA; void main(){ vec3 p = position; vA = ${opacity}; ${move} vec4 q = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * q; gl_PointSize = max(1.5, ${size.toFixed(3)} * uH / -q.z); }`, fragmentShader: 'uniform sampler2D map; uniform vec3 c; varying float vA; void main(){ gl_FragColor = vec4(c, texture2D(map, gl_PointCoord).a * vA); #include <tonemapping_fragment>\n#include <colorspace_fragment>\n }'.replace('vA); #', 'vA);\n#') });
    const q = new THREE.Points(g, m); q.frustumCulled = false; this.own.push(m); this.scene.add(q); (this.moving ||= []).push(m); return m;
  }
  #weld() {
    const x = -11, y = 1.0, z = -9.4; this.arc = [this.#sprite(this.scene, x, y, z, 2.6, '#a8d4ff', 0), this.#sprite(this.scene, x, y, z, 0.5, '#ffffff', 0)]; const l = this.arcLight = new THREE.PointLight('#8ec4ff', 0, 15, 1.6); l.position.set(x, y + 0.4, z); this.scene.add(l);
    this.sparks = this.#points(90, (i, a) => { const k = this.rng() * 6.28, r = 0.4 + this.rng() * 1.3; a[i * 3] = Math.cos(k) * r; a[i * 3 + 1] = 0.6 + this.rng() * 2.2; a[i * 3 + 2] = Math.sin(k) * r; }, 0.05, '#ffb45c', '1.', `float t = fract(uT * (1.1 + aR * .5) + aR * 7.); vec3 v = p; p = vec3(${x}., ${y.toFixed(1)}, ${z}) + v * t + vec3(0., -4.2 * t * t, 0.); if (p.y < .05) p.y = .05; vA *= uK * (1. - t);`, THREE.AdditiveBlending);
    this.arcOn = false; this.arcT = 1.5;
  }
  #dust(L, lite) { this.#points(lite ? 90 : 240, (i, a) => { a[i * 3] = (this.rng() - 0.5) * 20; a[i * 3 + 1] = this.rng() * 5.4; a[i * 3 + 2] = (this.rng() - 0.5) * 24; }, 0.022, L.night ? '#ffd9a8' : '#fff0d2', '.34', 'p.y = mod(p.y - uT * (.03 + aR * .05), 5.4); p.x += sin(uT * .2 + aR * 40.) * .6; p.z += cos(uT * .17 + aR * 60.) * .6; vA *= smoothstep(0., .5, p.y) * smoothstep(5.4, 4.6, p.y);', THREE.AdditiveBlending); }
  #snow(lite) { this.#points(lite ? 900 : 2600, (i, a) => { a[i * 3] = -5 + (this.rng() - 0.5) * 70; a[i * 3 + 1] = this.rng() * 16; a[i * 3 + 2] = Z0 - 1.5 - this.rng() * 42; }, 0.075, '#eef4ff', '.8', 'p.y = mod(p.y - uT * (.9 + aR * .7), 16.); p.x += sin(uT * .5 + aR * 50.) * .7;'); }

  /** Stěna, za kterou se dostane kamera, se schová, aby nezakrývala tank */
  update(dt, cam, height) {
    const t = this.t += dt, S = this.sides, p = cam.position; S.l.visible = p.x > -W + 3.4; S.r.visible = p.x < W - 3.4; S.f.visible = p.z < Z1 - 1; S.b.visible = p.z > Z0 + 3.4;
    this.wait -= dt; const sh = this.sky.sun.shadow, ls = this.lights[0].shadow; sh.autoUpdate = false; if (this.slow) ls.autoUpdate = false; if (this.wait < 0) { this.wait = this.pace; sh.needsUpdate = true; if (this.slow) ls.needsUpdate = true; } // stíny se ve stojící scéně nemusí počítat každý snímek
    this.hook.rotation.set(Math.sin(t * 0.9) * 0.035, Math.sin(t * 0.21) * 0.5, Math.sin(t * 1.07 + 1) * 0.045); if (this.beacon) this.beacon.material.opacity = Math.max(0.08, Math.sin(t * 2.2)) * 0.9;
    this.arcT -= dt; if (this.arcT < 0) { this.arcOn = !this.arcOn; this.arcT = this.arcOn ? 1.2 + this.rng() * 2.6 : 2.5 + this.rng() * 5; } this.arcK = Math.max(0, Math.min(1, (this.arcK || 0) + (this.arcOn ? 1 : -1) * dt * 9)); const k = this.arcK * (0.78 + 0.22 * Math.sin(t * 61) * Math.sin(t * 37)), on = S.l.visible ? k : 0;
    this.arc[0].material.opacity = on * 0.85; this.arc[1].material.opacity = on; this.arcLight.intensity = on * 46; this.curtain.material.emissiveIntensity = on * 0.22; this.sparks.uniforms.uK.value = S.l.visible ? this.arcK : 0;
    this.veg.update(dt, cam, this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))); for (const m of this.moving) { m.uniforms.uT.value = t; m.uniforms.uH.value = height; }
  }
  dispose() { this.parked?.dispose(); this.veg.dispose(); this.sky.dispose(); this.env.dispose(); this.scene.traverse((o) => { if (!o.isSprite) o.geometry?.dispose(); if (o.isLight) o.dispose?.(); }); for (const m of this.own) m.dispose(); for (const m of Object.values(this.M)) m.dispose(); this.glowMap.dispose(); }
}
