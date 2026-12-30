// Budovy a vojenské objekty. Pevné objekty se slučují podle materiálu do několika
// velkých sítí, zničitelné jsou instancované, aby šly jednotlivě odstranit.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { snowy, patchSnow } from '../utils/snow.js';
import { OBJECTS, stubs } from './objectDefs.js';
import { surfaceTile } from '../utils/textures.js';
import { box, cyl, at, ring } from '../tank/kit.js';
import { makeRng } from '../utils/math.js';

const SCALE = { plaster: 0.25, brick: 0.45, stone: 0.4, tiles: 0.32, wood: 0.5, concrete: 0.22, metal: 0.35, plate: 0.5, paint: 0.2, bark: 0.5, adobe: 0.2, burlap: 0.55, plain: 1, glass: 1 };
const kits = {}; let deep = false; // deep = kvalita Ultra: spáry a cihly mají hloubku
const DEPTH = { brick: 0.028, stone: 0.05, wood: 0.022, tiles: 0.05, adobe: 0.03, plaster: 0.02, burlap: 0.05 };
/** Posune texturu podle úhlu pohledu, takže spáry opravdu ustupují do zdi */
function relief(m, k) {
  const d = (DEPTH[k] * SCALE[k]).toFixed(5), sw = (s) => s.replace(/vMapUv|vNormalMapUv|vRoughnessMapUv/g, 'pUv');
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `vec2 pUv = vMapUv; float pCav = 1.;
      if (length(vViewPosition) < 40.) { vec3 fN = normalize(vNormal); mat3 pT = getTangentFrame(-vViewPosition, fN, vMapUv); vec3 pV = normalize(vViewPosition) * pT; vec2 gx = dFdx(vMapUv), gy = dFdy(vMapUv), st = -pV.xy / max(abs(pV.z), .28) * ${d}; float z = 0., h = 1., n = 14.;
        for (float i = 0.; i < n; i++) { h = textureGrad(map, pUv, gx, gy).a; if (z >= 1. - h) break; z += 1. / n; pUv = vMapUv + st * z; } pCav = mix(1., .5 + h * .72, 1. - smoothstep(25., 40., length(vViewPosition))); }
      ` + sw(THREE.ShaderChunk.map_fragment) + '\ndiffuseColor.rgb *= pCav;')
      .replace('#include <normal_fragment_maps>', sw(THREE.ShaderChunk.normal_fragment_maps)).replace('#include <roughnessmap_fragment>', sw(THREE.ShaderChunk.roughnessmap_fragment)); patchSnow(s);
  };
  m.customProgramCacheKey = () => `relief${k}`; return m;
}
function mats() {
  if (kits[deep]) return kits[deep];
  const materials = kits[deep] = {};
  for (const k of Object.keys(SCALE)) {
    if (k === 'plain') { materials[k] = snowy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, metalness: 0.1 })); continue; }
    if (k === 'glass') { materials[k] = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.07, metalness: 0.55, envMapIntensity: 1.7 }); continue; } // sklo odráží oblohu
    const t = surfaceTile(k, deep ? 512 : 256);
    if (deep && DEPTH[k]) { materials[k] = relief(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, vertexColors: true, metalness: 0 }), k); continue; }
    materials[k] = snowy(new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.roughnessMap, vertexColors: true, metalness: k === 'metal' ? 0.5 : k === 'plate' ? 0.7 : 0 }));
  }
  return materials;
}

function dress(g, mat, color) {
  const round = g.userData.round; // poloměr válcové stěny: U běží po obvodu
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const P = g.attributes.position, N = g.attributes.normal, n = P.count, uv = new Float32Array(n * 2), col = new Float32Array(n * 3), c = new THREE.Color(color), s = SCALE[mat];
  for (let i = 0; i < n; i++) {
    let ax = Math.abs(N.getX(i)), ay = Math.abs(N.getY(i)), az = Math.abs(N.getZ(i));
    if (!round && Math.abs(ax - az) < 0.15) { // šikmé stěny: osu textury určí skutečná plocha, ne zaoblená normála
      const t = i - i % 3, [x0, y0, z0, x1, y1, z1, x2, y2, z2] = [0, 1, 2].flatMap((k) => [P.getX(t + k), P.getY(t + k), P.getZ(t + k)]), u = [x1 - x0, y1 - y0, z1 - z0], v = [x2 - x0, y2 - y0, z2 - z0], a = Math.abs(u[1] * v[2] - u[2] * v[1]), b = Math.abs(u[2] * v[0] - u[0] * v[2]), c2 = Math.abs(u[0] * v[1] - u[1] * v[0]), l = Math.hypot(a, b, c2) || 1; ax = a / l; ay = b / l; az = c2 / l;
    }
    // střechy: V běží po spádu
    if (mat === 'tiles' && ay > 0.3) { const alongX = ax > az; uv[i * 2] = (alongX ? P.getZ(i) : P.getX(i)) * s; uv[i * 2 + 1] = (P.getY(i) / Math.max(0.35, Math.sqrt(1 - ay * ay))) * s; }
    else { uv[i * 2] = (ax > ay && ax > az ? P.getZ(i) : P.getX(i)) * s; uv[i * 2 + 1] = (ay > ax && ay > az ? P.getZ(i) : P.getY(i)) * s; }
    if (round && ay < 0.5) { let a = Math.atan2(N.getX(i), N.getZ(i)); if (i % 3 && a - uv[(i - i % 3) * 2] / (round * s) > 3) a -= 6.2832; if (i % 3 && a - uv[(i - i % 3) * 2] / (round * s) < -3) a += 6.2832; uv[i * 2] = a * round * s; uv[i * 2 + 1] = P.getY(i) * s; }
    const ao = 0.72 + 0.28 * Math.min(1, Math.max(0, P.getY(i) / 1.4)); // zašpinění u země
    col[i * 3] = c.r * ao; col[i * 3 + 1] = c.g * ao; col[i * 3 + 2] = c.b * ao;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return g;
}

const B = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const gable = (w, eave, ridge, d) => { const s = new THREE.Shape([new THREE.Vector2(-w / 2, -0.8), new THREE.Vector2(w / 2, -0.8), new THREE.Vector2(w / 2, eave), new THREE.Vector2(0, ridge), new THREE.Vector2(-w / 2, eave)]); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false }); g.translate(0, 0, -d / 2); return g; };
/** Sedlová střecha s přesahem */
function roof(b, w, eave, ridge, d, over = 0.5, mat = 'tiles', color = '#ffffff', z = 0) {
  const run = w / 2, rise = ridge - eave, a = Math.atan2(rise, run), len = Math.hypot(run, rise) + over;
  for (const s of [-1, 1]) { const g = B(len, 0.16, d + over * 2); g.translate(-len / 2 + 0.04, 0.09, 0); if (s < 0) g.rotateY(Math.PI); g.rotateZ(-s * -a); b(mat, g.translate(0, ridge, z), color); }
}
/** Záclony a zatažené závěsy v části oken, ať nejsou všechna stejná */
function curtain(b, x, y, z, ry, w, h) {
  const q = Math.abs(Math.sin(x * 12.9 + y * 78.2 + z * 37.7)) * 10 % 1; if (q > 0.62) return; const c = Math.cos(ry * Math.PI / 180), s = Math.sin(ry * Math.PI / 180), col = ['#cfc8b6', '#b9ad96', '#a8b0ac', '#c2b08c'][q * 40 % 4 | 0], T = 0.146;
  if (q < 0.2) b('plain', at(B(w * 0.98, h * 0.45, T), x, y + h * 0.27, z, 0, ry), col); else for (const e of [-1, 1]) b('plain', at(B(w * 0.2, h * 0.98, T), x + c * e * w * 0.39, y, z - s * e * w * 0.39, 0, ry), col);
}
function windowAt(b, x, y, z, ry, w = 0.9, h = 1.15, shutter = null) {
  b('plain', at(B(w + 0.2, h + 0.2, 0.09), x, y, z, 0, ry), '#d8d0bd'); b('glass', at(B(w, h, 0.12), x, y, z, 0, ry), '#39444a'); curtain(b, x, y, z, ry, w, h);
  b('plain', at(B(0.06, h, 0.15), x, y, z, 0, ry), '#cfc7b4'); b('plain', at(B(w, 0.06, 0.15), x, y + h * 0.12, z, 0, ry), '#cfc7b4'); b('concrete', at(B(w + 0.4, 0.09, 0.3), x, y - h / 2 - 0.12, z, 0, ry), '#cfc8ba');
  if (shutter) { const c = Math.cos(ry * Math.PI / 180), s = Math.sin(ry * Math.PI / 180); for (const e of [-1, 1]) b('wood', at(B(w * 0.52, h + 0.1, 0.07), x + c * e * (w * 0.82), y, z - s * e * (w * 0.82), 0, ry), shutter); }
}
const doorAt = (b, x, z, ry, w = 1.1, h = 2.1, c = '#8a6a48') => { b('concrete', at(B(w + 0.34, h + 0.2, 0.12), x, h / 2 + 0.06, z, 0, ry), '#b5ad9c'); b('wood', at(B(w, h, 0.2), x, h / 2, z, 0, ry), c); b('concrete', at(B(w + 0.6, 0.24, 1.1), x, 0.02, z, 0, ry), '#b0a898'); };

const WALL = ['#f0e6d0', '#e8d2a6', '#d9dccb', '#e6c4a4', '#f2ede2'], SHUT = ['#5f7a5a', '#6f4c3a', '#5a6d7d', null, '#7a6a3c'], ROOF = ['#ffffff', '#d9b8a8', '#f0d8c8'];

const BUILD = {
  house(b, o) {
    const v = o.v || 0, c = WALL[v % 5], s = SHUT[(v * 2 + 1) % 5];
    b('plaster', gable(7.6, 3.3, 6.6, 9.6), c); b('stone', at(B(7.75, 1.4, 9.75), 0, -0.2, 0)); roof(b, 7.6, 3.3, 6.6, 9.6, 0.55, 'tiles', ROOF[v % 3]);
    for (const e of [-1, 1]) { for (const z of [-3, 0, 3]) windowAt(b, e * 3.81, 1.85, z, 90, 0.9, 1.15, s); windowAt(b, -1.7, 1.85, e * 4.81, 0, 0.9, 1.15, s); windowAt(b, 0, 4.6, e * 4.81, 0, 0.8, 0.95, s); if (e < 0) windowAt(b, 1.8, 1.85, -4.81, 0, 0.9, 1.15, s); }
    doorAt(b, 1.7, 4.85, 0); b('brick', at(B(0.7, 2.4, 0.7), 1.2, 6.6, -2)); b('concrete', at(B(0.9, 0.14, 0.9), 1.2, 7.85, -2));
    b('wood', at(B(2, 0.1, 1.3), 1.7, 2.55, 5.4, 14)); b('wood', at(B(1.4, 1.1, 0.8), -4.1, 0.55, 3.2), '#b09a80');
  },
  farmhouse(b, o) {
    const v = o.v || 0, c = WALL[(v + 1) % 5];
    b('plaster', gable(7.1, 3, 6.2, 14.6), c); b('stone', at(B(7.3, 1.2, 14.8), 0, -0.2, 0)); roof(b, 7.1, 3, 6.2, 14.6, 0.5, 'tiles', ROOF[(v + 1) % 3]);
    for (const e of [-1, 1]) { for (const z of [-5.4, -2.7, 2.4, 5.2]) windowAt(b, e * 3.56, 1.7, z, 90, 0.85, 1.05, SHUT[v % 5]); windowAt(b, 0, 4.3, e * 7.31, 0, 0.75, 0.9); windowAt(b, 1.5, 1.7, e * 7.31, 0, 0.85, 1.05); }
    doorAt(b, 3.6, -0.2, 90); doorAt(b, -3.6, -0.2, 90); for (const z of [-3.4, 4]) { b('brick', at(B(0.7, 2, 0.7), -0.7, 6.2, z)); b('concrete', at(B(0.88, 0.12, 0.88), -0.7, 7.25, z)); }
  },
  barn(b) {
    b('wood', gable(9.7, 3.9, 7.4, 15.7), '#c7a98a'); b('stone', at(B(9.9, 1.9, 15.9), 0, -0.1, 0)); roof(b, 9.7, 3.9, 7.4, 15.7, 0.6, 'tiles', '#b99a88');
    for (const e of [-1, 1]) { b('wood', at(B(3.6, 3.7, 0.16), 0, 1.85, e * 7.98), '#8c6a4e'); for (const x of [-0.95, 0.95]) b('wood', at(B(0.16, 4, 0.24), x, 1.85, e * 8, 0, 0, e * x > 0 ? 24 : -24), '#6f523c'); b('plain', at(B(1.1, 1.1, 0.12), 0, 5.4, e * 7.9), '#17130f'); }
  },
  shed(b) {
    b('wood', gable(4, 2.1, 2.95, 5), '#a98f72'); roof(b, 4, 2.1, 2.95, 5, 0.3, 'metal', '#8d8276'); for (const x of [-1.98, 1.98]) for (const z of [-2.45, 2.45]) b('wood', at(B(0.16, 2.9, 0.16), x, 0.7, z), '#6f5a45');
    b('wood', at(B(1.5, 1.9, 0.12), 0, 0.95, 2.53), '#7f6348'); for (const y of [0.45, 1.5]) b('wood', at(B(1.4, 0.14, 0.18), 0, y, 2.55), '#5f4a36'); for (const e of [-1, 1]) b('plain', at(B(0.1, 0.5, 0.7), e * 2.0, 1.45, 0.6), '#1b1713');
  },
  church(b) {
    const g = gable(8.6, 6.2, 11, 14.6); b('plaster', g.translate(0, 0, 2), '#f3ead6'); b('stone', at(B(8.8, 1.6, 14.8), 0, 0, 2)); roof(b, 8.6, 6.2, 11, 14.6, 0.4, 'tiles', '#e8cbb8', 2);
    b('plaster', at(B(5.2, 15, 5.2), 0, 6.7, -8), '#f3ead6'); b('stone', at(B(5.5, 1.8, 5.5), 0, 0.1, -8)); b('concrete', at(B(5.6, 0.3, 5.6), 0, 14.2, -8)); b('concrete', at(B(5.5, 0.22, 5.5), 0, 9.4, -8));
    const sp = new THREE.ConeGeometry(3.9, 6.4, 4); sp.rotateY(Math.PI / 4); b('metal', at(sp, 0, 17.5, -8), '#6d8478'); b('plain', at(B(0.1, 1.7, 0.1), 0, 21.4, -8), '#c2a24a'); b('plain', at(B(0.8, 0.1, 0.1), 0, 21.7, -8), '#c2a24a');
    for (const e of [-1, 1]) { for (const z of [-2.5, 1, 4.5, 7.6]) { b('plain', at(B(0.14, 2.8, 0.95), e * 4.3, 3.7, z), '#22292c'); b('concrete', at(B(0.1, 3.1, 1.25), e * 4.3, 3.7, z), '#d6cdba'); b('stone', at(B(0.7, 4.6, 0.7), e * 4.5, 2, z + 1.7)); } b('plain', at(B(1.1, 2, 0.14), 0, 12, -8 + e * 2.6), '#191a18'); b('plain', at(B(0.14, 2, 1.1), e * 2.6, 12, -8), '#191a18'); }
    doorAt(b, 0, -10.65, 0, 1.7, 3); b('plain', at(cyl(0.85, 0.85, 0.12, 'z', 24), 0, 8, -10.62), '#ece4cf');
  },
  ruin(b, o) {
    const r = makeRng(o.index * 9 + 3), m = o.v ? 'adobe' : 'brick';
    let part = 0; const wall = (x, z, len, h, ry) => { b.part = part++; const n = Math.round(len / 0.62); let y = h; for (let i = 0; i < n; i++) { y = Math.max(0.5, Math.min(h + 0.4, y + (r() - 0.52) * 0.9)); const t = (i + 0.5) / n - 0.5, c = ry ? 0 : t * len, d = ry ? t * len : 0; const hole = i % 5 === 2 && y > 2.2; if (hole) { b(m, at(B(ry ? 0.46 : 0.63, 1.7, ry ? 0.63 : 0.46), x + c, 0.05, z + d)); b(m, at(B(ry ? 0.46 : 0.63, y - 2, ry ? 0.63 : 0.46), x + c, 2 + (y - 2) / 2, z + d)); } else b(m, at(B(ry ? 0.46 : 0.63, y + 0.8, ry ? 0.63 : 0.46), x + c, (y - 0.8) / 2, z + d)); } };
    wall(-4.3, 0, 11, 3.6, 1); wall(0, -5.3, 9, 4.2, 0); wall(4.3, -3.2, 4.6, 2.6, 1); wall(2.6, 5.3, 3.8, 2, 0); b.part = -1; // suť zůstává
    for (let i = 0; i < 34; i++) { const s = 0.15 + r() * 0.4; b(m, at(box(s * 1.5, s, s, 0.04), (r() - 0.5) * 8, s * 0.3, (r() - 0.5) * 10, r() * 60, r() * 360, r() * 60)); }
    for (let i = 0; i < 4; i++) b('wood', at(B(0.2, 0.2, 4 + r() * 2), -2 + i * 1.3, 0.8 + r(), -2.5 + r() * 2, -25 + r() * 20, r() * 50), '#7a6654');
  },
  bunker(b) {
    const p = new THREE.Shape([[-4.5, -0.8], [4.5, -0.8], [4.1, 2.1], [3.3, 2.7], [-3.3, 2.7], [-4.1, 2.1]].map((q) => new THREE.Vector2(...q))), g = new THREE.ExtrudeGeometry(p, { depth: 6.2, bevelEnabled: true, bevelSize: 0.25, bevelThickness: 0.35, bevelSegments: 2, bevelOffset: -0.25 });
    b('concrete', g.translate(0, 0, -3.1)); for (const x of [-2, 2]) { b('plain', at(B(1.7, 0.4, 0.3), x, 1.55, 3.4), '#090a09'); b('concrete', at(B(2.3, 0.22, 0.7), x, 1.9, 3.55), '#d5d0c4'); }
    b('metal', at(B(1.1, 1.9, 0.2), 0, 0.95, -3.45), '#6d7360'); b('metal', at(cyl(0.12, 0.12, 0.7), 2.4, 3, -1.5), '#7d8270'); b('metal', at(cyl(0.2, 0.2, 0.12), 2.4, 3.35, -1.5), '#7d8270');
    b('concrete', at(cyl(1, 0.8, 0.5, 'y', 20), -1.6, 2.9, 0)); b('plain', at(cyl(0.7, 0.7, 0.1, 'y', 20), -1.6, 3.18, 0), '#454b3c');
  },
  tower(b) {
    for (const x of [-1.5, 1.5]) for (const z of [-1.5, 1.5]) b('wood', at(B(0.24, 8, 0.24), x * 0.98, 3.4, z * 0.98), '#a58c70');
    for (const y of [1.6, 4.2]) for (const e of [-1, 1]) for (const f of [-1, 1]) { b('wood', at(B(3.7, 0.12, 0.1), 0, y, e * 1.55, 0, 0, f * 34), '#8c755c'); b('wood', at(B(0.1, 0.12, 3.7), e * 1.55, y, 0, f * 34), '#8c755c'); }
    b('wood', at(B(4, 0.18, 4), 0, 6.7, 0)); for (const e of [-1, 1]) { b('wood', at(B(4, 1, 0.1), 0, 7.3, e * 1.95), '#9c8468'); b('wood', at(B(0.1, 1, 4), e * 1.95, 7.3, 0), '#9c8468'); }
    for (const x of [-1.8, 1.8]) for (const z of [-1.8, 1.8]) b('wood', at(B(0.14, 2.4, 0.14), x, 8, z)); const r = new THREE.ConeGeometry(3.4, 1.3, 4); r.rotateY(Math.PI / 4); b('metal', at(r, 0, 9.8, 0), '#8c9482');
    for (let i = 0; i < 14; i++) b('wood', at(B(0.7, 0.06, 0.06), 0, 0.4 + i * 0.46, 1.75)); for (const x of [-0.35, 0.35]) b('wood', at(B(0.07, 6.8, 0.07), x, 3.4, 1.75));
  },
  adobe(b, o) {
    const w = 8.8, d = 7.8, h = 3.6, v = o.v || 0, c = ['#ffffff', '#efd9c0', '#f8e8d4'][v % 3]; const g = new THREE.CylinderGeometry(0.965 * Math.SQRT1_2, Math.SQRT1_2, h + 0.8, 4, 3); g.rotateY(Math.PI / 4); g.scale(w, 1, d); b('adobe', at(g, 0, (h - 0.8) / 2, 0), c);
    for (const e of [-1, 1]) { b('adobe', at(B(w * 0.97, 0.7, 0.35), 0, h + 0.2, e * (d * 0.482 - 0.17)), c); b('adobe', at(B(0.35, 0.7, d * 0.97), e * (w * 0.482 - 0.17), h + 0.2, 0), c); for (let i = 0; i < 6; i++) b('wood', at(cyl(0.09, 0.09, 0.8, 'z', 8), -3.4 + i * 1.36, h - 0.35, e * d * 0.5), '#8c7054'); b('plain', at(B(0.3, 0.75, 0.6), e * w * 0.488, 2, 1.4), '#15110d'); b('plain', at(B(0.3, 0.75, 0.6), e * w * 0.488, 2, -1.8), '#15110d'); }
    doorAt(b, 1.4, d * 0.495, 0, 1.1, 2.1, '#6f8a86'); b('plain', at(B(0.7, 0.75, 0.3), -1.8, 2, d * 0.488), '#15110d'); b('burlap', at(B(3, 0.06, 2), -1.9, 2.75, d / 2 + 0.9, 12), '#c98f6a'); for (const x of [-3.3, -0.5]) b('wood', at(cyl(0.05, 0.05, 2.6, 'y', 6), x, 1.25, d / 2 + 1.8));
  },
  adobeTall(b, o) {
    BUILD.adobe((m, g, c) => b(m, g.scale(0.78, 1, 0.86), c), o); const g = new THREE.CylinderGeometry(0.95 * Math.SQRT1_2, Math.SQRT1_2, 3.6, 4, 2); g.rotateY(Math.PI / 4); g.scale(5, 1, 4.6); b('adobe', at(g, 0.4, 5.2, -0.6));
    for (const e of [-1, 1]) { b('adobe', at(B(4.8, 0.6, 0.3), 0.4, 7.1, -0.6 + e * 2.05)); b('adobe', at(B(0.3, 0.6, 4.4), 0.4 + e * 2.25, 7.1, -0.6)); b('plain', at(B(0.6, 0.9, 0.3), 0.4 + e, 5.4, 1.55), '#15110d'); }
  },
  fortWall(b, o) {
    b('stone', at(B(15.6, 5, 1.9), 0, 1.7, 0), '#e8c9a4'); b('stone', at(B(15.6, 1.4, 2.5), 0, -0.1, 0), '#d6b48e'); for (let i = 0; i < 9; i++) b('stone', at(B(1.05, 0.85, 0.7), -7.1 + i * 1.77, 4.6, o.x * Math.sin(o.rot) + o.z * Math.cos(o.rot) > 0 ? 0.6 : -0.6), '#e8c9a4'); b('stone', at(B(15.6, 0.18, 2.05), 0, 4.15, 0), '#cfae88');
  },
  fortTower(b) {
    const g = new THREE.CylinderGeometry(2.75, 3.3, 8, 16, 3); g.userData.round = 3; b('stone', at(g, 0, 3, 0), '#e8c9a4'); b('stone', at(new THREE.CylinderGeometry(3.1, 2.9, 0.6, 12), 0, 7, 0), '#cfae88');
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283; b('stone', at(B(1.1, 0.9, 0.6), Math.sin(a) * 2.75, 7.7, Math.cos(a) * 2.75, 0, a * 57.3), '#e8c9a4'); } for (let i = 0; i < 5; i++) { const a = i / 5 * 6.283; b('plain', at(B(0.22, 1.2, 0.3), Math.sin(a) * 2.95, 4.6, Math.cos(a) * 2.95, 0, a * 57.3), '#15110d'); }
  },
  hangar(b) {
    const n = 14; for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * Math.PI; b('metal', at(B(0.14, 1.86, 19.8), Math.cos(a) * 7.9, Math.sin(a) * 7.4 - 0.1, 0, 0, 0, a * 57.3 + (Math.cos(a) > 0 ? 0 : 0)), '#a3ab94'); }
    for (const z of [-9.4, -3.1, 3.1, 9.4]) b('metal', at(new THREE.TorusGeometry(7.75, 0.14, 6, 24, Math.PI).scale(1, 0.94, 1), 0, -0.1, z), '#6f7566');
    const s = new THREE.Shape(); s.absarc(0, 0, 7.8, 0, Math.PI); b('metal', at(new THREE.ShapeGeometry(s, 20).scale(1, 0.94, 1), 0, -0.1, -9.7), '#8f9781'); b('metal', at(new THREE.ShapeGeometry(s, 20).scale(1, 0.94, 1).rotateY(Math.PI), 0, -0.1, -9.75), '#8f9781'); b('concrete', at(B(16, 0.5, 20.5), 0, -0.2, 0));
    for (let i = 0; i < 6; i++) b('plain', at(cyl(0.3, 0.3, 0.88, 'y', 14), -6.3 + (i % 3) * 0.7, 0.5, -8 + Math.floor(i / 3) * 0.7), ['#6b3a2a', '#4c5a3c', '#47525a'][i % 3]);
  },
  container(b, o) {
    const c = ['#6f7d58', '#8a4a34', '#5a7080'][(o.v || 0) % 3]; b('metal', at(B(2.38, 2.46, 6), 0, 1.33, 0), c);
    for (const x of [-1.2, 1.2]) { for (const z of [-3, 3]) b('metal', at(B(0.16, 2.6, 0.16), x, 1.3, z), c); for (const y of [0.08, 2.55]) b('metal', at(B(0.14, 0.16, 6.1), x, y, 0), c); } for (const y of [0.08, 2.55]) for (const z of [-3, 3]) b('metal', at(B(2.4, 0.16, 0.14), 0, y, z), c); for (const x of [-0.7, -0.3, 0.3, 0.7]) b('plain', at(cyl(0.025, 0.025, 2.3), x, 1.3, 3.08), '#77766e');
  },
  barrier(b) { const g = new THREE.ExtrudeGeometry(new THREE.Shape([[-0.35, -0.5], [0.35, -0.5], [0.35, 0.1], [0.14, 0.35], [0.09, 1], [-0.09, 1], [-0.14, 0.35], [-0.35, 0.1]].map((q) => new THREE.Vector2(...q))), { depth: 3, bevelEnabled: false }); g.translate(0, 0, -1.5); g.rotateY(Math.PI / 2); b('concrete', g); for (const x of [-0.8, 0.8]) b('plain', at(B(0.5, 0.18, 0.24), x, 0.8, 0), '#a8442e'); },
  sandbags(b, o) { const r = makeRng(o.index + 5); for (let y = 0; y < 5; y++) for (let i = 0; i < 9 - (y > 3 ? 2 : 0); i++) for (const z of y < 3 ? [-0.24, 0.24] : [0]) { const g = new THREE.SphereGeometry(0.5, 8, 6); g.scale(0.68, 0.26, 0.42); b('burlap', at(g, -2.2 + (i + (y > 3 ? 1 : 0)) * 0.55 + (y % 2) * 0.25, 0.08 + y * 0.215, z + (r() - 0.5) * 0.05, (r() - 0.5) * 8, (r() - 0.5) * 14)); } },
  hedgehog(b) { // tři navzájem kolmé ocelové profily
    for (let i = 0; i < 3; i++) for (const g of [at(B(0.17, 2.0, 0.03), 0, 0, 0.075), at(B(0.17, 2.0, 0.03), 0, 0, -0.075), B(0.03, 2.0, 0.14)]) { g.translate(0, 0, 0.1); g.rotateX(0.9553); g.rotateY(i * 2.0944 + 0.3); b('plain', g.translate(0, 0.6, 0), '#7a5a48'); }
    b('plain', at(box(0.42, 0.42, 0.42, 0.04), 0, 0.6, 0, 35, 20, 0), '#6b4e40');
  },
  wreck(b, o) {
    const m = '#a08a7c', r = makeRng(o.index); b('plate', at(box(2, 0.7, 4.6, 0.12), 0, 0.72, 0, 3, 0, 4), m); b('plate', at(box(2.5, 0.12, 4.4), 0, 0.95, 0, 3, 0, 4), '#8a7468'); b('plate', at(cyl(0.95, 0.72, 0.55, 'y', 12), 0.3, 1.36, -0.2, 6, 30, 9), m); b('plate', at(cyl(0.09, 0.075, 2.6, 'z', 10), 1.3, 1.28, 1.3, 11, 40), '#7d6a60');
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) if (r() > 0.2) b('plate', at(cyl(0.36, 0.36, 0.24, 'x', 16), e * 1.08, 0.36, -1.6 + i * 1.06, 0, 0, r() * 8), '#6a5a52'); for (let i = 0; i < 9; i++) b('plate', at(B(0.42, 0.05, 0.13), 1.2 + r() * 0.8, 0.06, 2.4 + i * 0.16, r() * 12, r() * 20), '#6a5a50');
  },
  tenement(b, o) {
    const v = o.v || 0, c = ['#e8d9b8', '#d9c0a0', '#cfd0c0', '#dcb9a0', '#e6dccb', '#c9b8a8'][v % 6];
    b('plaster', gable(10.6, 10.4, 13.8, 15.6), c); b('stone', at(B(10.9, 2, 15.9), 0, -0.1, 0)); for (const y of [3.6, 10.2]) b('concrete', at(B(11, 0.26, 16), 0, y, 0), '#d8d0be'); roof(b, 10.6, 10.4, 13.8, 15.6, 0.35, 'tiles', ['#d8c0b0', '#b9a8a0', '#ffffff'][v % 3]);
    const win = (x, y, z, ry, w = 1.05, h = 1.6) => { b('plain', at(B(w + 0.24, h + 0.24, 0.1), x, y, z, 0, ry), '#d6cdb8'); b('glass', at(B(w, h, 0.14), x, y, z, 0, ry), '#39444a'); curtain(b, x, y, z, ry, w, h); b('plain', at(B(0.07, h, 0.17), x, y, z, 0, ry), '#cfc7b4'); b('plain', at(B(w, 0.07, 0.17), x, y + h * 0.18, z, 0, ry), '#cfc7b4'); };
    for (const e of [-1, 1]) { for (const z of [-6, -3, 0, 3, 6]) { if (z) win(e * 5.31, 1.95, z, 90, v % 2 ? 1.9 : 1.05, 1.7); win(e * 5.31, 5.5, z, 90); win(e * 5.31, 8.6, z, 90); } doorAt(b, e * 5.35, 0, 90, 1.4, 2.5, '#6b4c36'); for (const x of [-3, 0, 3]) { win(x, 5.5, e * 7.81, 0); win(x, 8.6, e * 7.81, 0); if (x) win(x, 1.95, e * 7.81, 0); } win(0, 11.8, e * 7.81, 0, 0.8, 1); }
    for (const z of [-4.6, 4.6]) { b('brick', at(B(1.3, 2.6, 0.75), 1.6, 13.2, z)); b('concrete', at(B(1.5, 0.14, 0.95), 1.6, 14.5, z)); }
    if (v % 2) for (const z of [-3, 3]) { b('concrete', at(B(1.1, 0.16, 2.6), 5.8, 4.5, z), '#c9c1b0'); for (const q of [-1.2, -0.6, 0, 0.6, 1.2]) b('plain', at(B(0.05, 0.9, 0.05), 6.3, 5, z + q), '#33352f'); b('plain', at(B(0.07, 0.07, 2.6), 6.3, 5.45, z), '#33352f'); }
  },
  townhall(b) {
    b('plaster', at(B(17.6, 11.4, 13.6), 0, 4.6, 0), '#ead9b4'); b('stone', at(B(18, 2.4, 14), 0, 0.2, 0)); for (const y of [4.6, 10.1]) b('concrete', at(B(18.1, 0.34, 14.1), 0, y, 0), '#d8cfba'); const g = gable(14.2, 0, 4.4, 17.6); g.rotateY(Math.PI / 2); b('plaster', g.translate(0, 10.3, 0), '#ead9b4'); for (const s of [-1, 1]) { const q = B(18.4, 0.18, 8.5); q.translate(0, 0, s * 4.15); q.rotateX(s * 0.556); b('tiles', q.translate(0, 14.8, 0), '#c9b0a2'); }
    for (const e of [-1, 1]) for (const x of [-7, -4.6, 4.6, 7]) for (const [y, h] of [[2.7, 2.2], [7.2, 3]]) { b('concrete', at(B(1.7, h + 0.5, 0.12), x, y, e * 6.84), '#d8cfba'); b('plain', at(B(1.2, h, 0.16), x, y, e * 6.86), '#1b2125'); }
    for (const e of [-1, 1]) for (const z of [-4, 0, 4]) for (const [y, h] of [[2.7, 2.2], [7.2, 3]]) b('plain', at(B(0.16, h, 1.2), e * 8.83, y, z), '#1b2125');
    b('plaster', at(B(5.2, 19, 5.2), 0, 8.6, 7.6), '#ead9b4'); b('stone', at(B(5.5, 3.4, 5.5), 0, 0.8, 7.6)); b('concrete', at(B(5.7, 0.4, 5.7), 0, 18.2, 7.6), '#d8cfba'); const sp = new THREE.CylinderGeometry(0.2, 3.7, 5.4, 4); sp.rotateY(Math.PI / 4); b('metal', at(sp, 0, 21, 7.6), '#6d8478'); b('plain', at(B(0.1, 2, 0.1), 0, 24.4, 7.6), '#c2a24a'); doorAt(b, 0, 10.2, 0, 2, 3.4, '#5e4330');
    for (const [x, z, ry] of [[0, 10.24, 0], [2.64, 7.6, 90], [-2.64, 7.6, 90]]) { b('plain', at(cyl(1.25, 1.25, 0.12, 'z', 28), x, 15.4, z, 0, ry), '#f0ead6'); b('plain', at(B(0.1, 0.95, 0.18), x, 15.8, z, 0, ry), '#1b1b18'); b('plain', at(B(0.7, 0.1, 0.18), x + (ry ? 0 : 0.3), 15.4, z + (ry ? 0.3 : 0), 0, ry), '#1b1b18'); }
  },
  factory(b) {
    b('brick', at(B(19.6, 8.4, 31.6), 0, 3.4, 0), '#e0cfc4'); b('concrete', at(B(19.9, 1.2, 31.9), 0, 0, 0)); b('concrete', at(B(19.9, 0.35, 31.9), 0, 7.6, 0));
    for (let i = 0; i < 5; i++) { const s = new THREE.ExtrudeGeometry(new THREE.Shape([[-3.1, 0], [3.1, 0], [3.1, 2.7]].map((q) => new THREE.Vector2(...q))), { depth: 19.4, bevelEnabled: false }); s.translate(0, 0, -9.7); s.rotateY(Math.PI / 2); const z = -12.6 + i * 6.3; b('metal', s.translate(0, 7.7, z), '#8a8f88'); b('plain', at(B(18, 1.9, 0.08), 0, 9.1, z - 3.14), '#39464a'); }
    for (const e of [-1, 1]) { for (let i = 0; i < 8; i++) { const z = -13.5 + i * 3.85; b('brick', at(B(0.3, 8, 0.7), e * 9.9, 3.4, z - 1.9), '#cdb8ac'); b('plain', at(B(0.14, 3.8, 2.1), e * 9.82, 4.5, z), '#2a3336'); for (const y of [3.6, 4.5, 5.4]) b('plain', at(B(0.2, 0.06, 2.1), e * 9.84, y, z), '#8c8a7c'); } b('metal', at(B(5, 5, 0.2), 0, 2.5, e * 15.86), '#5f6a58'); for (const x of [-6, 6]) b('plain', at(B(3, 2.4, 0.14), x, 4.8, e * 15.83), '#2a3336'); }
  },
  chimney(b) { b('brick', at(new THREE.CylinderGeometry(1.15, 1.75, 27, 18, 4), 0, 12.5, 0), '#d8c4b8'); b('concrete', at(new THREE.CylinderGeometry(1.35, 1.25, 0.9, 18), 0, 25.6, 0)); b('stone', at(new THREE.CylinderGeometry(2.05, 2.2, 2.6, 18), 0, 0.5, 0)); for (const y of [8, 15, 21]) b('metal', at(new THREE.CylinderGeometry(1.78 - y * 0.0225, 1.78 - y * 0.0225, 0.18, 18), 0, y, 0), '#7a5a48'); },
  tram(b) {
    b('metal', at(box(2.4, 2.1, 11.6, 0.18), 0, 1.75, 0), '#a8402f'); b('metal', at(box(2.44, 0.5, 11.7, 0.1), 0, 1.0, 0), '#d9cda8'); b('metal', at(box(2.2, 0.28, 10.8, 0.12), 0, 2.92, 0), '#c9c4b2'); for (const e of [-1, 1]) { for (let i = 0; i < 7; i++) b('plain', at(B(0.08, 0.85, 1.2), e * 1.2, 2.1, -4.6 + i * 1.53), '#1b2125'); b('plain', at(B(1.8, 0.9, 0.08), 0, 2.1, e * 5.8), '#1b2125'); b('plain', at(cyl(0.14, 0.14, 0.1, 'z', 12), 0, 1.1, e * 5.86), '#e8dfc0'); for (const z of [-3.6, -2.4, 2.4, 3.6]) b('metal', at(cyl(0.36, 0.36, 0.14, 'x', 16), e * 0.72, 0.36, z), '#4a423c'); } for (const s of [-1, 1]) b('plain', at(B(0.05, 0.05, 1.9), 0, 3.5, s * 0.75, s * 32), '#33352f'); for (const x of [-0.72, 0.72]) b('metal', at(B(0.08, 0.1, 17), x, 0.05, 0), '#6b6660');
  },
  monument(b) { b('stone', at(new THREE.CylinderGeometry(2.7, 2.9, 1.3, 8), 0, 0.2, 0)); b('stone', at(new THREE.CylinderGeometry(1.9, 2.1, 0.8, 8), 0, 1.1, 0)); b('concrete', at(B(1.7, 2.4, 1.7), 0, 2.5, 0), '#d6cfbf'); b('concrete', at(B(2.1, 0.25, 2.1), 0, 3.75, 0), '#d6cfbf'); const g = new THREE.ConeGeometry(0.75, 5.2, 4); g.rotateY(Math.PI / 4); b('concrete', at(g, 0, 6.4, 0), '#c9c2b2'); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b('plain', at(cyl(0.09, 0.09, 0.9), Math.sin(a) * 2.5, 1.2, Math.cos(a) * 2.5), '#33352f'); } },
  // --- les ---
  timber(b, o) { const r = makeRng((o.index || 0) * 31 + 7), R = 0.34; for (const [n, y] of [[5, 0.3], [4, 0.88], [3, 1.46], [2, 2.02]]) for (let i = 0; i < n; i++) { const z = (i - (n - 1) / 2) * 0.67, q = R * (0.86 + r() * 0.2), L = 7 + r() * 0.8, x = (r() - 0.5) * 0.5; const g = cyl(q, q * 0.92, L, 'x', 11); g.userData.round = q; b('bark', at(g, x, y, z), ['#a8835e', '#98765a', '#b08c66'][r() * 3 | 0]); for (const e of [-1, 1]) { b('plain', at(cyl(q * 0.9, q * 0.9, 0.03, 'x', 11), x + e * L / 2, y, z), '#c9a878'); b('plain', at(cyl(q * 0.42, q * 0.42, 0.036, 'x', 9), x + e * L / 2, y, z), '#b08a58'); } } for (const x of [-2.9, 2.9]) for (const e of [-1, 1]) b('wood', at(B(0.14, 1.7, 0.14), x, 0.75, e * 1.78, e * 6), '#6d5540'); },
  log(b) { const g = cyl(0.36, 0.25, 8.4, 'x', 11); g.userData.round = 0.33; b('bark', at(g, 0, 0.3, 0), '#8f7458'); b('plain', at(cyl(0.33, 0.33, 0.03, 'x', 11), -4.2, 0.3, 0), '#c2a272'); for (const [x, a, q] of [[1.2, 50, 1.1], [2.4, -40, 0.9], [-0.6, 20, 0.7], [3.3, 65, 0.6]]) b('bark', at(cyl(0.07, 0.03, q, 'y', 6), x, 0.5 + q * 0.3, Math.sin(a / 57) * 0.3, a, 0, -20), '#7d664e'); b('plain', at(box(2.6, 0.05, 0.3, 0.02), -1.2, 0.63, 0.02), '#5e7038'); },
  stump(b) { const g = cyl(0.46, 0.34, 0.62, 'y', 12); g.userData.round = 0.4; b('bark', at(g, 0, 0.26, 0), '#8f7458'); b('plain', at(cyl(0.33, 0.33, 0.03, 'y', 12), 0, 0.575, 0), '#c9a878'); b('plain', at(cyl(0.17, 0.17, 0.036, 'y', 10), 0.02, 0.576, 0.01), '#b48f5e'); for (let i = 0; i < 5; i++) b('bark', at(cyl(0.13, 0.05, 0.7, 'z', 7), Math.sin(i * 1.26) * 0.45, 0.06, Math.cos(i * 1.26) * 0.45, 14, i * 72), '#7d664e'); },
  /** Pila: otevřená kůlna na sloupech, pod kterou se dá zajet */
  sawmill(b) {
    for (const z of [-9.6, -3.2, 3.2, 9.6]) { for (const e of [-1, 1]) { b('wood', at(B(0.34, 5.2, 0.34), e * 5.6, 2.5, z), '#7d654c'); b('stone', at(B(0.7, 0.5, 0.7), e * 5.6, 0.1, z)); for (const s of [-1, 1]) if (Math.abs(z + s * 1.2) < 10) b('wood', at(B(0.18, 1.9, 0.18), e * 5.6, 4.4, z + s * 0.62, s * 42), '#7d654c'); } b('wood', at(B(11.6, 0.3, 0.26), 0, 5.05, z), '#75604a'); b('wood', at(B(0.22, 2.5, 0.22), 0, 6.3, z), '#75604a'); }
    for (const e of [-1, 1]) b('wood', at(B(0.28, 0.3, 21.6), e * 5.6, 5.05, 0), '#75604a'); roof(b, 11.8, 5.1, 7.7, 21.4, 0.7, 'wood', '#6b5a48'); for (const z of [-10.75, 10.75]) for (let i = 0; i < 11; i++) { const x = (i - 5) * 1.05; b('wood', at(B(0.9, Math.max(0.3, 2.45 * (1 - Math.abs(x) / 6)), 0.07), x, 5.2 + 1.225 * (1 - Math.abs(x) / 6), z), i % 2 ? '#8a7055' : '#7d6650'); }
    // katr: stůl s kolejnicemi, kotouč, kláda na vozíku, hromada pilin
    b('wood', at(B(1.5, 0.9, 9), -3.2, 0.45, 0), '#84694c'); for (const x of [-3.7, -2.7]) b('metal', at(B(0.09, 0.12, 9.2), x, 0.96, 0), '#77756c'); b('metal', at(cyl(0.95, 0.95, 0.03, 'x', 30), -3.2, 1.1, 1.2), '#a5a39a'); const g = cyl(0.36, 0.34, 4.4, 'z', 12); g.userData.round = 0.35; b('bark', at(g, -3.2, 1.4, -2), '#98765a'); for (const z of [-4.2, 0.2]) b('plain', at(cyl(0.33, 0.33, 0.03, 'z', 12), -3.2, 1.4, z), '#c9a878');
    b('plain', at(new THREE.ConeGeometry(1.5, 0.9, 14), -4.4, 0.4, 4.6), '#c9a56c'); for (let i = 0; i < 5; i++) b('wood', at(B(1.2, 0.09, 4.6), 4.6, 0.2 + i * 0.16, -6 + (i % 2) * 0.12, 0, i % 2 ? 1.5 : -1.2), '#c0a074');
  },
  // --- přístav ---
  quay(b, o) { const y = o.top - o.y; b('concrete', at(B(16, 9, 1.5), 0, y - 4.55, 0), '#a9a69b'); b('concrete', at(B(16, 0.3, 2.2), 0, y - 0.1, -0.2), '#c4c0b2'); b('concrete', at(B(16, 0.42, 0.55), 0, y + 0.2, 0.5), '#d2c79a'); for (const x of [-5.5, 0, 5.5]) b('plain', at(cyl(0.42, 0.42, 2.6, 'y', 10), x, y - 2.2, 0.95), '#1a1b1a'); b('plain', at(cyl(0.17, 0.2, 0.5, 'y', 10), 2.8, y + 0.25, -0.5), '#3a3c38'); b('plain', at(cyl(0.28, 0.24, 0.14, 'y', 10), 2.8, y + 0.54, -0.5), '#3a3c38'); },
  ship(b, o) {
    const hull = ['#40566e', '#84443a', '#4a6b58'][(o.v || 0) % 3], S = new THREE.Shape([[-5.2, -30], [5.2, -30], [5.4, -24], [5.4, 18], [3.6, 27], [0, 32.5], [-3.6, 27], [-5.4, 18], [-5.4, -24]].map(([x, z]) => new THREE.Vector2(x, -z)));
    const lay = (h, y, k = 1) => { const g = new THREE.ExtrudeGeometry(S, { depth: h, bevelEnabled: false }); g.rotateX(-Math.PI / 2); g.scale(k, 1, k); return g.translate(0, y, 0); }; // dno je ve výšce 0, hladina v šesti metrech
    b('paint', lay(5.4, 0, 0.94), '#96402f'); b('paint', lay(4.6, 5.4), hull); b('paint', lay(0.16, 10, 1.012), '#d8d2c2'); b('wood', lay(0.1, 9.96, 0.985), '#9a8468');
    // nákladové prostory, nástavba a komín
    for (const z of [-7, 4, 15]) { b('paint', at(B(7, 1.1, 8), 0, 10.6, z), '#6c6f64'); b('paint', at(B(7.3, 0.18, 8.3), 0, 11.2, z), '#8b8d80'); }
    b('paint', at(B(9, 3.2, 11), 0, 11.6, -19), '#ece6d8'); b('paint', at(B(8, 2.8, 8.6), 0, 14.6, -19.4), '#ece6d8'); b('paint', at(B(8.8, 2.3, 4.6), 0, 17.1, -17.6), '#ece6d8'); b('plain', at(B(8.9, 0.9, 4.7), 0, 17.5, -17.5), '#1b2427'); b('paint', at(B(9.6, 0.16, 5.6), 0, 18.35, -17.6), '#c9c4b4');
    const f = new THREE.CylinderGeometry(1.25, 1.5, 5, 16); b('paint', at(f, 0, 18.4, -22.6, -6), hull); b('paint', at(new THREE.CylinderGeometry(1.3, 1.34, 1, 16), 0, 20, -22.8, -6), '#d9a23c');
    for (const e of [-1, 1]) { for (let i = 0; i < 5; i++) b('plain', at(B(0.12, 0.7, 0.8), e * 4.5, 12, -23 + i * 2), '#1b2427'); for (let z = -28; z <= 22; z += 2.5) b('plain', at(B(0.05, 0.95, 0.05), e * 5.2, 10.6, z), '#d8d2c2'); b('plain', at(B(0.05, 0.05, 51), e * 5.2, 11.1, -3), '#d8d2c2'); b('paint', at(box(1.3, 1, 4.6, 0.3), e * 4.6, 14.2, -21), '#d06a2c'); }
    for (const z of [-1.5, 9.5, 21]) { b('paint', at(cyl(0.22, 0.3, 11, 'y', 10), 0, 15.4, z), '#c9b27a'); for (const s of [-1, 1]) b('paint', at(cyl(0.1, 0.13, 8.4, 'y', 8), 0, 14.7, z + s * 2.9, s * 44), '#c9b27a'); }
    b('plain', at(cyl(0.06, 0.08, 6, 'y', 6), 0, 21, -16.5), '#4a4c46');
  },
  crane(b) {
    const c = '#d3a43e', d = '#94733a'; for (const x of [-5, 5]) { for (const z of [-4, 4]) { b('paint', at(B(0.8, 9.8, 0.8), x, 4.7, z), c); b('plain', at(B(1, 0.7, 1.7), x, 0.35, z), '#33352f'); } b('paint', at(B(0.7, 0.8, 8.4), x, 9.3, 0), c); b('paint', at(B(0.5, 0.5, 8.4), x, 2.2, 0), d); for (const s of [-1, 1]) b('paint', at(B(0.24, 0.24, 9.6), x, 5.8, 0, s * 42), d); }
    for (const z of [-4, 4]) b('paint', at(B(10.6, 0.9, 0.8), 0, 9.3, z), c); b('paint', at(B(11, 0.3, 9), 0, 9.9, 0), d); b('paint', at(cyl(2.1, 2.3, 1, 'y', 20), 0, 10.5, 0), d);
    b('paint', at(box(4, 3.2, 5.6, 0.15), 0, 12.6, -1), '#c9c2aa'); b('plain', at(B(3, 1.3, 0.1), 0, 13, 1.85), '#1b2427'); b('concrete', at(B(3.6, 2, 1.8), 0, 12, -4.4), '#8a877c');
    // příhradové rameno nad vodou
    const L = 25, a = 0.72, Y = (t) => 13.4 + Math.sin(a) * L * t, Z = (t) => 1.6 + Math.cos(a) * L * t, dg = -a * 180 / Math.PI; for (const [x, k] of [[-0.75, 0], [0.75, 0], [0, 1.1]]) b('paint', at(B(0.2, 0.2, L), x * 0.8, Y(0.5) + k, Z(0.5), dg), c); for (let i = 0; i < 12; i++) { const t = (i + 0.5) / 12; b('paint', at(B(1.3, 0.12, 0.12), 0, Y(t), Z(t)), d); for (const s of [-1, 1]) b('paint', at(B(0.1, 1.35, 0.1), s * 0.33, Y(t) + 0.55, Z(t), i % 2 ? 24 : -60, 0, s * 26), d); }
    b('plain', at(cyl(0.05, 0.05, Y(1) - 5.5, 'y', 6), 0, (Y(1) + 5.5) / 2, Z(1)), '#22241f'); b('paint', at(box(0.7, 1, 0.5, 0.1), 0, 5.2, Z(1)), '#33352f'); b('plain', at(cyl(0.05, 0.05, 15, 'y', 6), 0, 18.6, 1.6 + Math.cos(a) * L * 0.27, 90 + dg - 34), '#22241f');
  },
  stack(b, o) { const r = makeRng((o.v || 0) * 17 + 3); for (const x of [-1.29, 1.29]) for (const y of [0, 2.6]) BUILD.container((m, g, c) => b(m, g.translate(x, y, (r() - 0.5) * 0.06), c), { v: r.int(0, 2) }); },
  depot(b, o) {
    const c = ['#d9b8a4', '#c9b9a8', '#e0c8b0'][(o.v || 0) % 3]; b('brick', gable(13.6, 5.2, 7.4, 29.6), c); b('concrete', at(B(13.9, 1.6, 29.9), 0, 0, 0)); roof(b, 13.6, 5.2, 7.4, 29.6, 0.5, 'metal', '#7f8a86');
    for (const e of [-1, 1]) { for (const z of [-10, 0, 10]) { b('metal', at(B(0.2, 3.8, 4.2), e * 6.85, 1.9, z), ['#5f6a58', '#7a5a3c', '#56666f'][(o.v || 0) % 3]); b('concrete', at(B(0.3, 0.3, 4.8), e * 6.86, 4, z), '#b5ad9c'); b('concrete', at(B(1.6, 0.9, 5), e * 7.3, 0.1, z), '#a39e92'); } for (const z of [-5, 5]) b('plain', at(B(0.12, 1, 2.4), e * 6.84, 3.7, z), '#22292c'); b('metal', at(B(4.4, 4.2, 0.2), 0, 2.1, e * 14.86), '#5f6a58'); b('plain', at(B(2.2, 1, 0.12), 0, 5.6, e * 14.84), '#22292c'); }
  },
  cistern(b, o) {
    const c = ['#d5d0c2', '#c2c8c4', '#cdbfa8'][(o.v || 0) % 3], g = new THREE.CylinderGeometry(6.6, 6.6, 8.6, 32); g.userData.round = 6.6; b('paint', at(g, 0, 3.8, 0), c); b('paint', at(new THREE.CylinderGeometry(1, 6.7, 1.1, 32), 0, 8.6, 0), c); b('concrete', at(new THREE.CylinderGeometry(7, 7.2, 1, 32), 0, 0, 0)); for (const y of [2.6, 5.4, 8]) b('paint', at(ring(6.65, 0.08, 'y', 36), 0, y, 0), '#8d8a7c');
    for (let i = 0; i < 16; i++) { const a = i * 0.13 + 0.4; b('plain', at(B(1, 0.08, 0.7), Math.sin(a) * 7.05, 0.7 + i * 0.5, Math.cos(a) * 7.05, 0, a * 57.3), '#5c5f55'); } for (let i = 0; i < 20; i++) { const a = i / 20 * 6.283; b('plain', at(B(0.05, 0.9, 0.05), Math.sin(a) * 6.4, 8.8, Math.cos(a) * 6.4), '#5c5f55'); } b('plain', at(ring(6.4, 0.04, 'y', 36), 0, 9.25, 0), '#5c5f55'); b('paint', at(cyl(0.2, 0.2, 4, 'z', 10), 3, 0.7, 7.5), '#8a4a34');
  },
  lighthouse(b) {
    for (let i = 0; i < 5; i++) { const g = new THREE.CylinderGeometry(2.3 - (i + 1) * 0.17, 2.3 - i * 0.17, 3.6, 20); g.userData.round = 2; b('paint', at(g, 0, 1.6 + i * 3.6, 0), i % 2 ? '#b8402c' : '#f0ead8'); } b('stone', at(new THREE.CylinderGeometry(2.7, 3.2, 2, 20), 0, 0, 0)); b('concrete', at(new THREE.CylinderGeometry(2.3, 1.9, 0.5, 20), 0, 18, 0), '#d6cfbf');
    b('plain', at(new THREE.CylinderGeometry(1.1, 1.1, 2, 12), 0, 19.2, 0), '#f3e6a8'); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b('plain', at(B(0.1, 2, 0.1), Math.sin(a) * 1.25, 19.2, Math.cos(a) * 1.25), '#33352f'); b('plain', at(B(0.06, 0.9, 0.06), Math.sin(a) * 2.1, 18.7, Math.cos(a) * 2.1), '#33352f'); } b('paint', at(new THREE.ConeGeometry(1.7, 1.5, 16), 0, 20.9, 0), '#8a2f22'); b('plain', at(ring(2.1, 0.04, 'y', 24), 0, 19.15, 0), '#33352f');
  },
  // --- zničitelné (instancované) ---
  lamp(b) { b('plain', at(new THREE.CylinderGeometry(0.06, 0.11, 5.2, 8), 0, 2.4, 0), '#2e332c'); b('plain', at(B(0.08, 0.08, 1.1), 0, 4.95, 0.45), '#2e332c'); b('plain', at(new THREE.CylinderGeometry(0.1, 0.26, 0.3, 8), 0, 4.8, 0.95), '#2e332c'); b('plain', at(new THREE.SphereGeometry(0.15, 8, 6), 0, 4.64, 0.95), '#efe6c4'); },
  barricade(b) { const r = makeRng(12); for (let i = 0; i < 26; i++) { const q = 0.3 + r() * 0.5; b(r() < 0.5 ? 'stone' : 'brick', at(box(q * 1.5, q, q, 0.04), (r() - 0.5) * 5.8, 0.15 + r() * 0.7, (r() - 0.5) * 1.3, r() * 60, r() * 360, r() * 60)); } for (let i = 0; i < 9; i++) b('wood', at(B(0.2, 0.14, 2.2 + r() * 1.6), (r() - 0.5) * 5, 0.9 + r() * 0.5, (r() - 0.5) * 0.7, (r() - 0.5) * 60, r() * 360), '#8a7258'); for (const x of [-2, 0.4, 2.3]) { const t = new THREE.TorusGeometry(0.42, 0.16, 8, 16); b('plain', at(t, x, 0.95, 0.5, -70, x * 40), '#1c1b1a'); } b('wood', at(B(2.2, 1.2, 0.8), -1.3, 0.75, -0.3, 8, 14, 6), '#9a7a58'); },
  logs(b) { for (let j = 0; j < 4; j++) for (let i = 0; i < 5 - j; i++) { const x = (i - (4 - j) / 2) * 0.44; b('wood', at(cyl(0.21, 0.21, 5.1, 'x', 10), 0, 0.2 + j * 0.37, x), ['#a58a68', '#8f7656', '#b39a78'][(i + j) % 3]); } for (const x of [-2, 2]) for (const e of [-1, 1]) b('wood', at(B(0.14, 1.7, 0.14), x, 0.6, e * 1.12), '#7a6248'); },
  stonewall(b) { const r = makeRng(3); b('stone', at(B(7.9, 1.5, 0.55), 0, 0.25, 0)); for (let i = 0; i < 13; i++) b('stone', at(box(0.6, 0.18 + r() * 0.12, 0.66, 0.05), -3.6 + i * 0.6, 1.08, 0, 0, r() * 9, (r() - 0.5) * 7)); },
  fence(b) { for (const x of [-3, 0, 3]) b('wood', at(B(0.13, 1.5, 0.13), x, 0.45, 0)); for (const y of [0.45, 0.95]) b('wood', at(B(6.1, 0.13, 0.05), 0, y, 0.07, 0, 0, y > 0.5 ? 1 : -1)); },
  haybale(b) { b('burlap', at(cyl(0.75, 0.75, 1.3, 'x', 20), 0, 0.7, 0), '#f0d488'); for (const x of [-0.3, 0.3]) b('burlap', at(ring(0.76, 0.02, 'x'), x, 0.7, 0), '#8a7444'); },
  crates(b) { for (const [x, y, z, s, ry] of [[-0.55, 0.42, 0, 0.84, 6], [0.5, 0.36, 0.1, 0.72, -12], [-0.2, 1.1, 0, 0.6, 24]]) { b('wood', at(box(s, s, s, 0.02), x, y, z, 0, ry), '#b7b488'); for (const e of [-1, 1]) b('wood', at(B(s * 1.04, 0.07, s * 1.04), x, y + e * s * 0.42, z, 0, ry), '#8c8a64'); } },
};

export class Buildings {
  constructor(scene, data, quality = {}) { deep = !!quality.ultra;
    this.group = new THREE.Group(); scene.add(this.group);
    const M = mats(), batch = {}, inst = {}; this.slots = new Map(); this.ranges = new Map(); this.objects = data.objects; this.anims = []; this.extra = new Map();
    for (const o of data.objects) {
      if (OBJECTS[o.type].breakable) { (inst[o.type] ||= []).push(o); continue; }
      const m4 = new THREE.Matrix4().makeRotationY(o.rot).setPosition(o.x, o.y, o.z);
      const cell = `${Math.floor(o.x / 200)},${Math.floor(o.z / 200)}`;
      const put = (mat, g, c = '#ffffff') => { const d = dress(g, mat, c); d.applyMatrix4(m4); d.userData.key = `${o.index}:${put.part ?? 0}`; ((batch[cell] ||= {})[mat] ||= []).push(d); }; BUILD[o.type](put, o);
    }
    for (const byMat of Object.values(batch)) for (const [mat, list] of Object.entries(byMat)) {
      const m = new THREE.Mesh(mergeGeometries(list), M[mat]); m.castShadow = m.receiveShadow = true; this.group.add(m);
      // rozsahy vrcholů: díky nim jde z velké sítě odstranit jednotlivý dům nebo stěnu
      let at0 = 0; for (const g of list) { const n = g.attributes.position.count, k = g.userData.key; if (!this.ranges.has(k)) this.ranges.set(k, []); this.ranges.get(k).push([m.geometry.attributes.position, at0, n]); at0 += n; }
    }
    const mm = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
    for (const [type, list] of Object.entries(inst)) {
      const by = {}; BUILD[type]((mat, g, c = '#ffffff') => (by[mat] ||= []).push(dress(g, mat, c)), { index: 1 });
      const meshes = Object.entries(by).map(([mat, l]) => { const m = new THREE.InstancedMesh(mergeGeometries(l), M[mat], list.length); m.castShadow = m.receiveShadow = true; this.group.add(m); return m; });
      list.forEach((o, i) => {
        // ploty a zídky kopírují sklon terénu
        const dx = Math.cos(o.rot) * 2.5, dz = -Math.sin(o.rot) * 2.5, slope = Math.atan2(data.field.heightAt(o.x + dx, o.z + dz) - data.field.heightAt(o.x - dx, o.z - dz), 5);
        mm.compose(new THREE.Vector3(o.x, o.y, o.z), q.setFromEuler(e.set(0, o.rot, slope, 'YXZ')), new THREE.Vector3(1, 1, 1));
        meshes.forEach((m) => m.setMatrixAt(i, mm)); this.slots.set(o.index, { meshes, i, type });
      });
      meshes.forEach((m) => m.computeBoundingSphere());
    }
  }
  #erase(key) {
    for (const [a, start, n] of this.ranges.get(key) || []) { for (let i = start; i < start + n; i++) a.setXYZ(i, 0, -500, 0); a.addUpdateRange(start * 3, n * 3); a.needsUpdate = true; }
    this.ranges.delete(key);
  }
  /** Samostatná kopie objektu pro animaci pádu */
  #standalone(o, build) {
    const g = new THREE.Group(), by = {}; build((mat, q, c = '#ffffff') => (by[mat] ||= []).push(dress(q, mat, c)));
    for (const [mat, l] of Object.entries(by)) { const m = new THREE.Mesh(mergeGeometries(l), mats()[mat]); m.castShadow = m.receiveShadow = true; g.add(m); }
    g.position.set(o.x, o.y, o.z); g.rotation.set(0, o.rot, 0, 'YXZ'); this.group.add(g); return g;
  }
  /** Budova se propadne do prachu a zůstanou zbytky stěn se sutí. */
  collapse(index) {
    const o = this.objects[index], def = OBJECTS[o.type], mat = def.collapse.mat, r = makeRng(index * 13 + 5);
    const old = this.#standalone(o, (b) => BUILD[o.type](b, o)); this.#erase(`${index}:0`); this.anims.push({ g: old, kind: 'sink', t: 0, tilt: (r() - 0.5) * 0.16 });
    stubs(def).forEach(([x, z, w, d, h], i) => this.extra.set(`${index}:${i}`, this.#standalone(o, (b) => {
      const along = w > d, len = along ? w : d, n = Math.max(3, Math.round(len / 0.55)); let y = h * 0.8;
      for (let k = 0; k < n; k++) { y = Math.max(0.35, Math.min(h * 1.15, y + (r() - 0.5) * 0.8)); const t = ((k + 0.5) / n - 0.5) * len; b(mat, at(B(along ? len / n + 0.02 : 0.42, y + 0.8, along ? 0.42 : len / n + 0.02), x + (along ? t : 0), (y - 0.8) / 2, z + (along ? 0 : t), 0, 0, (r() - 0.5) * 3), mat === 'wood' ? '#7d6750' : '#e6dccb'); }
    })));
    this.#standalone(o, (b) => {
      const { w, d } = def;
      for (let i = 0; i < 70; i++) { const s = 0.14 + r() * 0.34, u = (r() + r() - 1) * w * 0.62, v = (r() + r() - 1) * d * 0.6; b(r() < 0.6 ? mat : def.collapse.mat === 'adobe' ? 'adobe' : 'tiles', at(box(s * 1.6, s * 0.7, s * 1.1, 0.03), u, 0.06 + r() * 0.2, v, (r() - 0.5) * 50, r() * 360, (r() - 0.5) * 50)); }
      for (let i = 0; i < 9; i++) b('wood', at(B(0.17, 0.17, 2 + r() * 3), (r() - 0.5) * w * 0.8, 0.25 + r() * 0.25, (r() - 0.5) * d * 0.7, (r() - 0.5) * 16, r() * 360), '#6a5644');
      b('concrete', at(B(w * 0.96, 0.1, d * 0.96), 0, 0.0, 0), '#8f877a');
    });
  }
  update(dt) {
    for (const a of this.anims) {
      a.t += dt;
      if (a.kind === 'sink') { const k = Math.min(1, a.t / 0.85); a.g.position.y -= dt * (2 + k * 14); a.g.rotation.z = a.tilt * k; if (k === 1) { this.#drop(a.g); a.done = true; } }
      else { a.v += Math.sin(Math.min(a.a + 0.05, 1.5)) * 2.6 * dt; a.a += a.v * dt; if (a.a >= 1.5) { a.a = 1.5; a.done = true; if (a.shatter) this.#shatter(a); } a.g.quaternion.setFromAxisAngle(a.axis, a.a).multiply(a.q0); }
    }
    if (this.anims.length) this.anims = this.anims.filter((a) => !a.done);
  }
  /** Tovární komín se po dopadu rozpadne na pruh suti. */
  #shatter({ g, shatter: o, dir }) {
    this.#drop(g); const r = makeRng(o.index + 77), c = Math.cos(-o.rot), s = Math.sin(-o.rot), dx = dir[0] * c + dir[1] * s, dz = -dir[0] * s + dir[1] * c;
    this.#standalone(o, (b) => { for (let i = 0; i < 150; i++) { const t = r() * 25, u = (r() + r() - 1) * 2.2, q = 0.2 + r() * 0.45; b('brick', at(box(q * 1.5, q * 0.8, q, 0.03), dx * t - dz * u, 0.08 + r() * 0.3, dz * t + dx * u, r() * 60, r() * 360, r() * 60)); } });
    this.onShatter?.(o, dir);
  }
  #drop(g) { g.removeFromParent(); g.traverse((m) => m.geometry?.dispose()); }

  /** Odstraní zničený objekt nebo jeho část; vrací typ kvůli efektu. */
  /** Komín padá co nejblíž směru zásahu, ale ne skrz okolní budovy. */
  #freeFall(o, dx, dz) {
    const a0 = Math.atan2(dx, dz), big = this.objects.filter((q) => q !== o && !q.collapsed && OBJECTS[q.type].w > 5 && Math.hypot(q.x - o.x, q.z - o.z) < 45);
    for (const d of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.2, -2.2, 3.1]) {
      const x = Math.sin(a0 + d), z = Math.cos(a0 + d);
      if ([5, 9, 13, 17, 21, 25].every((t) => !big.some((q) => { const X = o.x + x * t - q.x, Z = o.z + z * t - q.z, c = Math.cos(q.rot), s = Math.sin(q.rot); return Math.abs(X * c - Z * s) < OBJECTS[q.type].w / 2 + 1 && Math.abs(X * s + Z * c) < OBJECTS[q.type].d / 2 + 1; }))) return [x, z];
    }
    return [dx, dz];
  }
  remove(index, part = 0, stub = false, dx = 0, dz = 1) {
    if (stub) { const k = `${index}:${part}`, g = this.extra.get(k); if (!g) return null; this.#drop(g); this.extra.delete(k); return 'stub'; }
    const o = this.objects[index];
    if (OBJECTS[o.type].pieces) {
      this.#erase(`${index}:${part}`); if (!OBJECTS[o.type].fall) return o.type;
      if (OBJECTS[o.type].fall === 'shatter') [dx, dz] = this.#freeFall(o, dx, dz);
      const g = this.#standalone(o, (b) => BUILD[o.type](b, o)), l = Math.hypot(dx, dz) || 1; this.anims.push({ g, kind: 'fall', shatter: OBJECTS[o.type].fall === 'shatter' ? o : null, dir: [dx / l, dz / l], a: 0.02, v: OBJECTS[o.type].fall === 'shatter' ? 0.12 : 0.35, axis: new THREE.Vector3(dz / l, 0, -dx / l), q0: g.quaternion.clone() }); return o.type;
    }
    const s = this.slots.get(index); if (!s) return null;
    const z = new THREE.Matrix4().makeScale(0, 0, 0);
    s.meshes.forEach((m) => { m.setMatrixAt(s.i, z); m.instanceMatrix.needsUpdate = true; }); this.slots.delete(index);
    return s.type;
  }
}
