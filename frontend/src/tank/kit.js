// Stavebnice pro modely tanků. Nedělá „univerzální tank" – nabízí jen díly
// (pláty, odlitky, poklopy, periskopy…), ze kterých si každý model staví vlastní konstrukci.
// Souřadnice: +Z vpřed, +X vlevo, +Y nahoru, jednotky metry.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { edgeDistances } from './dress.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = { steel: '#4a4a48', dark: '#1d1d1c', rubber: '#1b1a19', wood: '#7a5a38', rust: '#6b4530', brass: '#8a7440', canvas: '#6f6a4c', track: '#403a34' };
const D = Math.PI / 180;

export const box = (w, h, d, b = 0.02) => Math.min(w, h, d) < 0.022 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, 1, Math.min(b, w / 2.01, h / 2.01, d / 2.01));
/** Válec s osou x | y | z */
export const cyl = (r0, r1, len, axis = 'y', seg = 16, open = false) => {
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1, open);
  if (axis === 'z') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateZ(-Math.PI / 2);
  return g;
};
export const ring = (r, t, axis = 'y', seg = 20) => { const g = new THREE.TorusGeometry(r, t, 6, seg); if (axis === 'y') g.rotateX(Math.PI / 2); if (axis === 'x') g.rotateY(Math.PI / 2); return g; };
export const tube = (pts, r, seg = 20, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)), false, 'catmullrom', 0.2), seg, r, rs);
export const at = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
  g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx * D, ry * D, rz * D, 'YXZ')), new THREE.Vector3(1, 1, 1)));
  return g;
};
/** Bočnice: profil [[z,y],…] vytažený do šířky */
export function prism(profile, width, bevel = 0.03) {
  const s = new THREE.Shape(profile.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: width - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 1, steps: 1 });
  g.translate(0, 0, -(width - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  return g;
}
/** Plášť z půdorysných řezů: rings = [{y, pts:[[x,z],…]}, …] */
export function loft(rings, crease = 0.5) {
  const pos = [], c = new THREE.Vector3();
  rings.forEach((r) => r.pts.forEach(([x, z]) => c.add(new THREE.Vector3(x, r.y, z))));
  c.divideScalar(rings.length * rings[0].pts.length);
  const a = new THREE.Vector3(), b = new THREE.Vector3(), d = new THREE.Vector3(), n = new THREE.Vector3(), m = new THREE.Vector3();
  const tri = (p, q, r, want) => {
    a.set(...p); b.set(...q); d.set(...r);
    n.crossVectors(b.clone().sub(a), d.clone().sub(a));
    m.copy(a).add(b).add(d).divideScalar(3).sub(c);
    const ok = want ? n.y * want > 0 : n.dot(m) > 0;
    pos.push(...p, ...(ok ? q : r), ...(ok ? r : q));
  };
  for (let k = 0; k < rings.length - 1; k++) {
    const A = rings[k], B = rings[k + 1], N = A.pts.length;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N, p = (R, q) => [R.pts[q][0], R.y, R.pts[q][1]];
      tri(p(A, i), p(A, j), p(B, j)); tri(p(A, i), p(B, j), p(B, i));
    }
  }
  for (const [R, s] of [[rings[0], -1], [rings.at(-1), 1]])
    for (const f of THREE.ShapeUtils.triangulateShape(R.pts.map(([x, z]) => new THREE.Vector2(x, z)), []))
      tri(...f.map((q) => [R.pts[q][0], R.y, R.pts[q][1]]), s);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return crease ? toCreasedNormals(g, crease) : g;
}
export const mirror = (half) => [...half, ...half.slice().reverse().filter(([x]) => x > 0.001).map(([x, z]) => [-x, z])];
export const scalePts = (pts, sx, sz = sx, oz = 0) => pts.map(([x, z]) => [x * sx, z * sz + oz]);
export const superellipse = (a, b, n, seg = 32, oz = 0) => Array.from({ length: seg }, (_, i) => {
  const t = (i / seg) * Math.PI * 2, c = Math.cos(t), s = Math.sin(t);
  return [Math.sign(c) * Math.abs(c) ** (2 / n) * a, Math.sign(s) * Math.abs(s) ** (2 / n) * b + oz];
});

const _bq = new THREE.Quaternion(), _bn = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
export class Kit {
  constructor(config) {
    this.config = config;
    this.parts = new Map(); // `${uzel}|${materiál}` -> geometrie[]
    this.decals = []; this.seams = []; this.keep = []; this.rivets = 0; this.guns = []; this.size = 1; this.wide = this.long = this.reach = 1;
    const t = config.turret.pivot, g = config.gun.pivot;
    this.baseY = { hull: 0, turret: t[1], gun: t[1] + g[1], barrel: t[1] + g[1] };
  }
  /** Přidá díl do uzlu hull | turret | gun | barrel */
  add(node, mat, geo, color = '#ffffff') {
    if (this.only && !this.only.includes(node)) return this;
    if (this.isFine && !geo.userData.soft) { geo.computeBoundingSphere(); if (geo.boundingSphere.radius < 0.09) geo.userData.soft = true; } // šroubek není celý odřený
    let g = geo.index ? geo.toNonIndexed() : geo.clone(); if (this.size !== 1 || this.wide !== 1 || this.long !== 1 || this.reach !== 1) { const q = this.size, h = node === 'hull'; g.scale(q * (h ? this.wide : 1), q, q * (h ? this.long : node === 'barrel' ? this.reach : 1)); }
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    const n = g.attributes.position.count, P = g.attributes.position, Nn = g.attributes.normal;
    const uv = new Float32Array(n * 2), col = new Float32Array(n * 3), hh = new Float32Array(n), c = new THREE.Color(color);
    for (let i = 0; i < n; i += 3) {
      let ax = 0, ay = 0, az = 0;
      for (let k = i; k < i + 3; k++) { ax += Nn.getX(k); ay += Nn.getY(k); az += Nn.getZ(k); }
      ax = Math.abs(ax); ay = Math.abs(ay); az = Math.abs(az);
      for (let k = i; k < i + 3; k++) {
        const x = P.getX(k), y = P.getY(k), z = P.getZ(k);
        uv[k * 2] = ax > ay && ax > az ? z : x; uv[k * 2 + 1] = ay >= ax && ay >= az ? z : y;
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        hh[k] = y + this.baseY[node];
      }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aH', new THREE.BufferAttribute(hh, 1));
    const soft = geo.userData.soft, seams = soft ? [] : edgeDistances(g); if (soft) g.setAttribute('aE', new THREE.BufferAttribute(new Float32Array(n * 3).fill(9), 3));
    if (mat === 'paint' && (node === 'hull' || node === 'turret') && (geo.type === 'ExtrudeGeometry' || geo.type === 'BufferGeometry')) for (const s of seams) this.seams.push([node, ...s]);
    g.morphAttributes = {};
    const key = `${node}|${mat}${this.isFine ? '~' : ''}`;
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }
  /** Drobnosti, které jsou vidět jen zblízka: v dálce se nekreslí a v nižší kvalitě se nestaví */
  fine(fn) { if (!this.rich) return this; const was = this.isFine; this.isFine = true; fn(); this.isFine = was; return this; }
  /** Šestihranná hlava šroubu na ploše s normálou n */
  bolt(node, x, y, z, n = [0, 1, 0], r = 0.018, mat = 'paint') { const g = new THREE.CylinderGeometry(r, r * 1.08, r * 0.9, 6); g.applyQuaternion(_bq.setFromUnitVectors(_up, _bn.set(...n).normalize())); g.translate(x + _bn.x * r * 0.4, y + _bn.y * r * 0.4, z + _bn.z * r * 0.4); g.userData.soft = true; this.add(node, mat, g, mat === 'paint' ? '#d6d0c2' : C.steel); }
  boltRing(node, x, y, z, R, n, r = 0.016, a0 = 0) { for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832; this.bolt(node, x + Math.sin(a) * R, y, z + Math.cos(a) * R, [0, 1, 0], r); } }
  paint(node, geo, color) { return this.add(node, 'paint', geo, color); }
  metal(node, geo, color = C.steel) { return this.add(node, 'metal', geo, color); }
  both(fn) { fn(1); fn(-1); return this; }

  // ----- detaily -----
  hatch(node, x, y, z, r = 0.27, { ry = 0, tilt = 0 } = {}) {
    if (node === 'hull') this.keep.push([x * this.size * this.wide, z * this.size * this.long, r * 1.25 * this.size]);
    this.paint(node, at(cyl(r * 1.12, r * 1.12, 0.05, 'y', 20), x, y + 0.02, z, tilt)); this.paint(node, at(cyl(r, r * 0.95, 0.05, 'y', 20), x, y + 0.065, z, tilt));
    const a = ry * D;
    this.metal(node, at(box(0.16, 0.05, 0.08), x - Math.sin(a) * r, y + 0.07, z - Math.cos(a) * r, tilt, ry));
    this.metal(node, at(tube([[-0.07, 0, 0], [-0.06, 0.06, 0], [0.06, 0.06, 0], [0.07, 0, 0]], 0.012, 8, 5), x + Math.sin(a) * r * 0.5, y + 0.08, z + Math.cos(a) * r * 0.5, tilt, ry));
    if (!tilt) this.fine(() => { // závěs se dvěma rameny a čepem, zámek, těsnicí obruba, šrouby
      const S = Math.sin(a), Q = Math.cos(a), P = (u, v) => [x + Q * u - S * v, z - S * u - Q * v];
      for (const u of [-0.055, 0.055]) { const [px, pz] = P(u, r * 0.86); this.paint(node, at(box(0.035, 0.028, r * 0.62, 0.008), px, y + 0.1, pz, 0, ry)); }
      { const [px, pz] = P(0, r * 1.16); this.metal(node, at(cyl(0.017, 0.017, 0.2, 'x', 8), px, y + 0.085, pz, 0, ry)); for (const u of [-0.085, 0.085]) { const [qx, qz] = P(u, r * 1.16); this.paint(node, at(box(0.03, 0.09, 0.07, 0.008), qx, y + 0.05, qz, 0, ry)); } }
      this.metal(node, at(ring(r * 1.02, 0.008, 'y', 28), x, y + 0.045, z), '#26251f'); this.paint(node, at(ring(r * 1.13, 0.01, 'y', 28), x, y + 0.004, z), '#cfc8b8');
      for (let i = 0; i < 4; i++) { const [px, pz] = P(Math.sin(0.8 + i * 1.57) * r * 0.62, Math.cos(0.8 + i * 1.57) * r * 0.62); this.bolt(node, px, y + 0.09, pz, [0, 1, 0], 0.013); }
      this.metal(node, at(cyl(0.028, 0.028, 0.014, 'y', 10), x, y + 0.095, z), '#2e2d29'); this.metal(node, at(box(0.012, 0.012, 0.034, 0.002), x, y + 0.104, z, 0, ry + 40), '#0d0d0c');
    });
  }
  cupola(node, x, y, z, r = 0.32, h = 0.2, n = 7) {
    this.paint(node, at(cyl(r * 1.08, r, h, 'y', 24), x, y + h / 2, z)); { const g = this.parts.get(`${node}|paint`)?.at(-1); if (g) { g.computeBoundingBox(); (this.cups ||= []).push({ node, box: g.boundingBox.clone() }); } } // z toho je zásahová plocha, viz tools/make-cupolas.mjs
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.metal(node, at(box(0.17, 0.075, 0.07), x + Math.sin(a) * r * 1.02, y + h * 0.62, z + Math.cos(a) * r * 1.02, 0, a / D), C.dark);
      this.paint(node, at(box(0.2, 0.025, 0.12), x + Math.sin(a) * r * 1.02, y + h * 0.62 + 0.05, z + Math.cos(a) * r * 1.02, 0, a / D));
    }
    this.fine(() => { this.paint(node, at(cyl(r * 1.17, r * 1.13, 0.03, 'y', 30), x, y + 0.015, z)); this.boltRing(node, x, y + 0.03, z, r * 1.125, 14, 0.013);
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, s = Math.sin(a), c = Math.cos(a); this.add(node, 'glass', at(box(0.13, 0.04, 0.012, 0.003), x + s * (r * 1.02 + 0.034), y + h * 0.62, z + c * (r * 1.02 + 0.034), 0, a / D), '#1c2f33'); for (const e of [-0.092, 0.092]) this.bolt(node, x + s * (r * 1.02 + 0.055) + c * e, y + h * 0.62 + 0.064, z + c * (r * 1.02 + 0.055) - s * e, [0, 1, 0], 0.009); }
    });
    this.hatch(node, x, y + h - 0.02, z, r * 0.8, { ry: 180 });
  }
  periscope(node, x, y, z, ry = 0) {
    this.paint(node, at(box(0.2, 0.12, 0.14), x, y + 0.05, z, 0, ry));
    this.add(node, 'glass', at(box(0.15, 0.06, 0.02, 0.005), x + Math.sin(ry * D) * 0.07, y + 0.06, z + Math.cos(ry * D) * 0.07, 0, ry), '#20333a');
    this.fine(() => { const s = Math.sin(ry * D), c = Math.cos(ry * D); this.paint(node, at(cyl(0.15, 0.15, 0.018, 'y', 22), x, y + 0.008, z)); this.boltRing(node, x, y + 0.017, z, 0.13, 8, 0.01, ry * D); this.paint(node, at(box(0.23, 0.014, 0.19, 0.005), x + s * 0.015, y + 0.12, z + c * 0.015, -4, ry)); this.metal(node, at(box(0.172, 0.082, 0.012, 0.003), x + s * 0.066, y + 0.06, z + c * 0.066, 0, ry), '#161614'); });
  }
  /** Plocha čelního plátu v místě (x, y): paprsek zepředu do toho, co už je z korby postavené */
  plate(x, y, z) {
    const S = this.size; x *= S * this.wide; y *= S; z *= S * this.long; let best = null; for (const g of this.parts.get('hull|paint') || []) { const P = g.attributes.position.array;
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i], ay = P[i + 1], bx = P[i + 3] - ax, by = P[i + 4] - ay, cx = P[i + 6] - ax, cy = P[i + 7] - ay, det = bx * cy - by * cx; if (Math.abs(det) < 1e-9) continue;
      const u = ((x - ax) * cy - (y - ay) * cx) / det, v = (bx * (y - ay) - by * (x - ax)) / det; if (u < 0 || v < 0 || u + v > 1) continue;
      const bz = P[i + 5] - P[i + 2], cz = P[i + 8] - P[i + 2], q = P[i + 2] + u * bz + v * cz; if (Math.abs(q - z) > 0.7 || (best && q <= best.z)) continue;
      const n = new THREE.Vector3(by * cz - bz * cy, bz * cx - bx * cz, det).normalize(); if (n.z < 0) n.negate(); best = { z: q, n };
    } } if (best) best.z /= S * this.long; return best;
  }
  headlight(node, x, y, z, r = 0.1, guard = true) {
    if (node === 'hull') { const f = this.plate(x, y - r * 0.6, z), q = f ? f.z - 0.035 : -9; if (q > z && q - z < 0.35) z = q; } // světlo nesmí být utopené v šikmém plátu
    this.paint(node, at(cyl(r * 0.6, r, 0.13, 'z', 14), x, y, z)); this.metal(node, at(cyl(0.02, 0.02, 0.12), x, y - r, z - 0.03));
    this.add(node, 'glass', at(cyl(r * 0.88, r * 0.88, 0.02, 'z', 14), x, y, z + 0.066), '#e8dfc0');
    if (guard) for (const s of [-1, 1]) this.metal(node, tube([[x + s * r * 1.3, y - r * 1.2, z + 0.1], [x + s * r * 1.3, y + r * 1.5, z + 0.12], [x + s * r * 1.3, y + r * 1.5, z - 0.12]], 0.011, 8, 5));
    this.fine(() => { this.metal(node, at(ring(r * 0.95, 0.009, 'z', 22), x, y, z + 0.068), '#8a8778'); for (let i = -2; i <= 2; i++) this.add(node, 'glass', at(box(0.006, r * 1.6 * Math.sqrt(1 - (i / 3) ** 2), 0.006, 0.002), x + i * r * 0.3, y, z + 0.077), '#f4ecd2'); this.paint(node, at(new THREE.SphereGeometry(r * 0.62, 14, 8, 0, 6.2832, 0, 1.5708), x, y, z - 0.06, -90)); this.metal(node, tube([[x, y - r * 0.5, z - 0.09], [x, y - r * 1.2, z - 0.14], [x + 0.03, y - r * 1.5, z - 0.24]], 0.009, 8, 5), C.dark); this.bolt(node, x, y + r * 0.98, z + 0.03, [0, 1, 0], 0.012, 'metal'); });
  }
  antenna(node, x, y, z, h = 1.8, lean = 0.12) {
    this.metal(node, at(cyl(0.045, 0.03, 0.14, 'y', 10), x, y + 0.07, z), C.dark);
    this.metal(node, tube([[x, y + 0.1, z], [x, y + h * 0.5, z - lean * 0.3], [x, y + h, z - lean]], 0.009, 8, 4), C.dark);
  }
  smoke(node, x, y, z, ry, n = 3) {
    this.fine(() => { this.paint(node, at(box(0.13 * n, 0.03, 0.05, 0.006), x, y - 0.045, z, 0, ry)); for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.12, a = ry + (i - (n - 1) / 2) * 13, g = ring(0.052, 0.007, 'z', 14).translate(0, 0, 0.11); this.metal(node, at(g, x + Math.cos(ry * D) * o, y, z - Math.sin(ry * D) * o, -32, a)); const b = cyl(0.03, 0.045, 0.05, 'z', 10).translate(0, 0, -0.15); this.paint(node, at(b, x + Math.cos(ry * D) * o, y, z - Math.sin(ry * D) * o, -32, a)); this.metal(node, tube([[x + Math.cos(ry * D) * o, y - 0.09, z - Math.sin(ry * D) * o], [x + Math.cos(ry * D) * o * 0.6, y - 0.1, z - Math.sin(ry * D) * o * 0.6], [x, y - 0.06, z]], 0.006, 6, 4), C.dark); } });
    for (let i = 0; i < n; i++) {
      const a = ry + (i - (n - 1) / 2) * 13;
      this.paint(node, at(cyl(0.05, 0.05, 0.26, 'z', 10), x + Math.cos(ry * D) * (i - (n - 1) / 2) * 0.12, y, z - Math.sin(ry * D) * (i - (n - 1) / 2) * 0.12, -32, a));
      this.metal(node, at(cyl(0.041, 0.041, 0.27, 'z', 10), x + Math.cos(ry * D) * (i - (n - 1) / 2) * 0.12, y, z - Math.sin(ry * D) * (i - (n - 1) / 2) * 0.12, -32, a), C.dark);
    }
  }
  toolbox(node, x, y, z, w = 0.4, h = 0.24, d = 0.9) {
    this.paint(node, at(box(w, h, d, 0.025), x, y + h / 2, z)); this.paint(node, at(box(w + 0.03, 0.03, d + 0.03, 0.01), x, y + h, z));
    for (const s of [-0.3, 0.3]) this.metal(node, at(box(0.02, 0.1, 0.06, 0.005), x + Math.sign(x || 1) * w * 0.51, y + h * 0.8, z + s * d));
    this.fine(() => { const e = Math.sign(x || 1); // prolisy, panty, visací zámek
      for (const s of [-1, 1]) { this.paint(node, at(box(0.012, h * 0.55, d * 0.36, 0.005), x + s * w / 2, y + h * 0.42, z - d * 0.21)); this.paint(node, at(box(0.012, h * 0.55, d * 0.36, 0.005), x + s * w / 2, y + h * 0.42, z + d * 0.21)); this.paint(node, at(box(w * 0.7, h * 0.55, 0.012, 0.005), x, y + h * 0.42, z + s * d / 2)); }
      for (const s of [-0.32, 0.32]) { this.metal(node, at(cyl(0.012, 0.012, 0.11, 'z', 8), x - e * (w / 2 + 0.018), y + h, z + s * d)); this.paint(node, at(box(0.09, 0.008, 0.07, 0.003), x - e * (w / 2 - 0.04), y + h + 0.018, z + s * d)); } this.metal(node, at(box(0.018, 0.045, 0.04, 0.008), x + e * (w / 2 + 0.03), y + h * 0.72, z), '#7a6a40'); this.metal(node, at(ring(0.014, 0.004, 'x', 8), x + e * (w / 2 + 0.03), y + h * 0.72 + 0.026, z), C.steel); });
  }
  /** Kanystr stojící v držáku s páskou */
  jerrycan(node, x, y, z, ry = 0) {
    this.metal(node, at(box(0.39, 0.05, 0.2, 0.006), x, y + 0.02, z, 0, ry), C.steel); this.metal(node, at(box(0.355, 0.035, 0.165, 0.004), x, y + 0.3, z, 0, ry), '#33322c');
    this.paint(node, at(box(0.34, 0.44, 0.15, 0.03), x, y + 0.22, z, 0, ry), '#c8c8b8'); this.paint(node, at(box(0.24, 0.3, 0.17, 0.02), x, y + 0.2, z, 0, ry), '#b0b0a0');
    this.metal(node, at(box(0.2, 0.03, 0.03, 0.008), x, y + 0.48, z, 0, ry));
  }
  /** Kanystr položený naležato a přitažený dvěma pásky */
  canFlat(node, x, y, z, ry = 0) {
    const c = Math.cos(ry * D), s = Math.sin(ry * D), off = (o) => [x + s * o, z + c * o];
    this.paint(node, at(box(0.33, 0.15, 0.44, 0.03), x, y + 0.077, z, 0, ry), '#c8c8b8'); this.paint(node, at(box(0.22, 0.17, 0.3, 0.02), x, y + 0.077, z, 0, ry), '#b0b0a0');
    { const [a, b] = off(0.235); this.metal(node, at(cyl(0.035, 0.035, 0.05, 'z', 10), a, y + 0.1, b, 0, ry), C.dark); }
    for (const o of [-0.13, 0.13]) { const [a, b] = off(o); this.metal(node, at(box(0.345, 0.168, 0.03, 0.004), a, y + 0.08, b, 0, ry), '#33322c'); }
  }
  grille(node, x, y, z, w, d, n = 8, rx = 0) {
    this.metal(node, at(box(w, 0.03, d), x, y, z, rx), C.dark);
    const c = Math.cos(rx * D), s = Math.sin(rx * D);
    for (let i = 0; i < n; i++) { const k = (i / (n - 1) - 0.5) * d * 0.9; this.paint(node, at(box(w * 0.96, 0.035, d / n * 0.42, 0.006), x, y + 0.03 * c - k * s, z + k * c + 0.03 * s, rx - 25)); }
    for (const e of [-1, 1]) this.paint(node, at(box(0.05, 0.06, d, 0.01), x + e * w / 2, y + 0.02, z, rx));
    this.fine(() => { const N = [0, c, s]; for (const e of [-1, 1]) { this.paint(node, at(box(w + 0.05, 0.06, 0.045, 0.01), x, y + 0.02 * c - e * d / 2 * s, z + e * d / 2 * c, rx)); const m = Math.max(3, Math.round(d / 0.16)); for (let i = 0; i < m; i++) { const k = ((i + 0.5) / m - 0.5) * d; this.bolt(node, x + e * w / 2, y + 0.05 * c - k * s, z + k * c + 0.05 * s, N, 0.012); } }
      const q = Math.max(4, Math.round(w / 0.055)); for (let i = 1; i < q; i++) this.metal(node, at(box(0.006, 0.006, d * 0.96, 0.002), x + (i / q - 0.5) * w, y + 0.062 * c, z + 0.062 * s, rx), '#4e4b42'); const r = Math.max(4, Math.round(d / 0.055)); for (let i = 1; i < r; i++) { const k = (i / r - 0.5) * d; this.metal(node, at(box(w * 0.97, 0.006, 0.006, 0.002), x, y + 0.067 * c - k * s, z + k * c + 0.067 * s, rx), '#4e4b42'); } });
  }
  exhaust(node, x, y, z, len = 0.7, r = 0.09, axis = 'z') {
    this.metal(node, at(cyl(r, r, len, axis, 14), x, y, z), C.rust);
    const e = axis === 'z' ? [0, 0, -1] : [Math.sign(x), 0, 0];
    this.metal(node, at(cyl(r * 0.55, r * 0.55, 0.22, axis, 12), x + e[0] * (len / 2 + 0.08), y, z + e[2] * (len / 2 + 0.08)), C.dark);
    this.metal(node, at(ring(r * 1.03, 0.014, axis), x + e[0] * len * 0.25, y, z + e[2] * len * 0.25)); this.metal(node, at(ring(r * 1.03, 0.014, axis), x - e[0] * len * 0.25, y, z - e[2] * len * 0.25));
    this.fine(() => { for (const k of [-0.5, 0.5]) this.metal(node, at(cyl(r * 1.1, r * 1.1, 0.02, axis, 18), x + (axis === 'x' ? k * len : 0), y + (axis === 'y' ? k * len : 0), z + (axis === 'z' ? k * len : 0)), '#5a3b2a'); for (const k of [-0.25, 0.25]) { const p = [x + (axis === 'x' ? k * len : 0), y, z + (axis === 'z' ? k * len : 0)]; this.metal(node, at(box(0.05, 0.05, 0.05, 0.006), p[0], p[1] + r * 1.08, p[2]), '#4a3528'); this.bolt(node, p[0], p[1] + r * 1.08 + 0.026, p[2], [0, 1, 0], 0.014, 'metal'); } this.metal(node, at(box(axis === 'x' ? len * 0.96 : 0.012, 0.012, axis === 'z' ? len * 0.96 : 0.012, 0.003), x, y - r, z), '#55382a'); });
  }
  hook(node, x, y, z, dir = 1) {
    this.metal(node, at(ring(0.085, 0.026, 'x', 14), x, y, z + dir * 0.07)); this.metal(node, at(box(0.12, 0.14, 0.08), x, y, z));
    this.fine(() => { this.paint(node, at(box(0.2, 0.22, 0.025, 0.008), x, y, z - dir * 0.03)); for (const a of [-0.075, 0.075]) for (const b of [-0.085, 0.085]) this.bolt(node, x + a, y + b, z - dir * 0.017, [0, 0, dir], 0.014); this.metal(node, at(cyl(0.02, 0.02, 0.17, 'x', 10), x, y + 0.005, z + dir * 0.01), '#6a675e'); this.metal(node, at(cyl(0.034, 0.034, 0.02, 'x', 6), x + 0.09, y + 0.005, z + dir * 0.01), '#57544c'); });
  }
  rail(node, pts, r = 0.014) { this.metal(node, tube(pts, r, pts.length * 5, 5), '#55564c'); }
  cable(node, pts, r = 0.022) { this.metal(node, tube(pts, r, pts.length * 7, 6), '#4c463e'); }
  bolts(node, a, b, n, r = 0.022) { this.rivets += n; for (let i = 0; i < n; i++) { const t = n > 1 ? i / (n - 1) : 0; this.paint(node, at(new THREE.IcosahedronGeometry(r, 0), a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t)); } }
  spareLinks(node, x, y, z, n, w, { ry = 0, rx = 0 } = {}) {
    for (let i = 0; i < n; i++) {
      const o = (i - (n - 1) / 2) * 0.17, m = new THREE.Vector3(0, o, 0).applyEuler(new THREE.Euler(rx * D, ry * D, 0, 'YXZ'));
      this.metal(node, at(box(w, 0.15, 0.05, 0.01), x + m.x, y + m.y, z + m.z, rx, ry), C.track); this.metal(node, at(box(w * 0.94, 0.035, 0.09, 0.008), x + m.x, y + m.y, z + m.z, rx, ry), C.track);
    }
  }
  roll(node, x, y, z, w, r = 0.12) { this.metal(node, at(cyl(r, r, w, 'x', 12), x, y, z), C.canvas); for (const s of [-0.3, 0.3]) this.metal(node, at(ring(r * 1.03, 0.012, 'x'), x + s * w, y, z), C.dark); }
  mg(node, x, y, z, len = 0.8) {
    const list = () => ['metal', 'metal~'].map((m) => this.parts.get(`${node}|${m}`) || []), from = list().map((l) => l.length);
    this.metal(node, at(box(0.08, 0.13, 0.42), x, y, z - 0.1), C.dark); this.metal(node, at(cyl(0.022, 0.018, len, 'z', 8), x, y + 0.02, z + len / 2), C.dark); this.metal(node, at(cyl(0.035, 0.035, len * 0.5, 'z', 8), x, y + 0.02, z + len * 0.3), C.steel);
    this.fine(() => { this.metal(node, at(box(0.09, 0.02, 0.24, 0.004), x, y + 0.075, z - 0.08), '#2a2a27'); this.metal(node, at(box(0.012, 0.05, 0.012, 0.002), x, y + 0.08, z + len * 0.52), C.dark); this.metal(node, at(ring(0.02, 0.004, 'z', 10), x, y + 0.11, z - 0.1), C.dark); this.metal(node, at(cyl(0.028, 0.024, 0.07, 'z', 10), x, y + 0.02, z + len + 0.01), '#262623'); for (let i = 0; i < 6; i++) this.metal(node, at(ring(0.037, 0.004, 'z', 10), x, y + 0.02, z + len * (0.1 + i * 0.075)), '#1b1b19'); for (const s of [-1, 1]) this.metal(node, at(box(0.018, 0.1, 0.03, 0.006), x + s * 0.045, y - 0.02, z - 0.33, 12), '#3b3127'); this.metal(node, at(ring(0.06, 0.012, 'y', 14), x, y - 0.23, z)); for (let i = 0; i < 5; i++) this.metal(node, at(cyl(0.007, 0.007, 0.07, 'z', 6), x + 0.055, y + 0.055 - i * 0.004, z - 0.06 + i * 0.018, 0, 0, 0), C.brass); });
    this.metal(node, at(cyl(0.03, 0.03, 0.22), x, y - 0.15, z)); this.metal(node, at(box(0.12, 0.13, 0.16), x + 0.12, y - 0.01, z - 0.02), C.canvas);
    const own = list().flatMap((l, i) => l.slice(from[i])); if (own.length) this.guns.push({ node, x, y: y - 0.26, z, own });
  }
  shovel(node, x, y, z, len = 0.9) { this.metal(node, at(cyl(0.018, 0.018, len, 'z', 6), x, y, z), C.wood); this.metal(node, at(box(0.18, 0.02, 0.26), x, y, z + len / 2 + 0.1)); }
  /** Hlaveň po úsecích [[z, poloměr], …] */
  barrel(sections, seg = 18) {
    for (let i = 0; i < sections.length - 1; i++) { const [z0, r0] = sections[i], [z1, r1] = sections[i + 1]; if (z1 - z0 > 1e-3) this.paint('barrel', at(cyl(r0, r1, z1 - z0, 'z', seg), 0, 0, (z0 + z1) / 2)); }
  }
  bore(z, r) { this.metal('barrel', at(cyl(r, r, 0.02, 'z', 16), 0, 0, z + 0.004), '#050505'); this.fine(() => { this.metal('barrel', at(ring(r * 1.06, r * 0.1, 'z', 28), 0, 0, z + 0.012), '#6e6a60'); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; this.metal('barrel', at(box(r * 0.12, r * 0.12, 0.01, 0.001), Math.sin(a) * r * 0.95, Math.cos(a) * r * 0.95, z + 0.012, 0, 0, -a / D), '#55524a'); } }); }
  /** Převezme z jiného modelu jen některé uzly (např. korbu) */
  from(model, ...nodes) { this.only = nodes; const gear = model.build(this); this.only = null; return gear; }
  decal(node, x, y, z, ry, tilt = 0, size = 0.5, kind = 'number') { if (this.only && !this.only.includes(node)) return; const q = this.size; this.decals.push({ node, x: x * q * (node === 'hull' ? this.wide : 1), y: y * q, z: z * q * (node === 'hull' ? this.long : 1), ry, tilt, size: size * q, kind }); }
  /** Postaví model tanku s úpravou rozměrů z fit.js; kola zůstanou kulatá, jen se rozestoupí */
  model(m) {
    const { w, l, g } = this.config.fit || { w: 1, l: 1, g: 1 }; this.wide = w; this.long = l; this.reach = g; const gear = m.build(this); this.wide = this.long = this.reach = 1;
    if (w !== 1) { gear.trackX *= w; gear.trackWidth *= w; } if (l !== 1) for (const q of gear.wheels) q.z *= l; return gear;
  }
  /** Postaví model zmenšený na `s`, korbu navíc `w`krát širší; fn vrací podvozek */
  scaled(s, w, fn) { this.size = s; this.wide = w; const g = fn(); this.size = this.wide = 1; for (const n of ['trackX', 'trackWidth', 'pitch', 'sag']) g[n] *= s; g.trackX *= w; g.trackWidth *= w; for (const w of g.wheels) for (const n of ['r', 'x', 'y', 'z']) if (w[n]) w[n] *= s; return g; }

  /** Kulomety posadí na střechu pod nimi, ať má věž jakýkoli tvar */
  settle() {
    for (const g of this.guns) {
      let top = -9; for (const [id, list] of this.parts) if (id.startsWith(`${g.node}|`)) for (const geo of list) { if (g.own.includes(geo)) continue; const P = geo.attributes.position;
        for (let t = 0; t < P.count; t += 3) { const [ax, bx, cx] = [0, 1, 2].map((i) => P.getX(t + i)), [az, bz, cz] = [0, 1, 2].map((i) => P.getZ(t + i)), D = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz); if (Math.abs(D) < 1e-7) continue; const u = ((bz - cz) * (g.x - cx) + (cx - bx) * (g.z - cz)) / D, v = ((cz - az) * (g.x - cx) + (ax - cx) * (g.z - cz)) / D, w = 1 - u - v; if (u < 0 || v < 0 || w < 0) continue; const y = u * P.getY(t) + v * P.getY(t + 1) + w * P.getY(t + 2); if (y > top && y < g.y + 0.3) top = y; } }
      const gap = g.y - top; if (top > -5 && Math.abs(gap) > 0.03) for (const geo of g.own) geo.translate(0, -gap - 0.01, 0);
    }
    this.guns = [];
  }
  finish() {
    this.settle();
    const out = {};
    for (const [k, list] of this.parts) { const [node, mat] = k.split('|'); (out[node] ||= {})[mat] = mergeGeometries(list, false); }
    return out;
  }
}
