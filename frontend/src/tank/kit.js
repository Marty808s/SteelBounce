// Stavebnice pro modely tanků. Nedělá „univerzální tank" – nabízí jen díly
// (pláty, odlitky, poklopy, periskopy…), ze kterých si každý model staví vlastní konstrukci.
// Souřadnice: +Z vpřed, +X vlevo, +Y nahoru, jednotky metry.
import * as THREE from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { edgeDistances } from './dress.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const C = { steel: '#4a4a48', dark: '#1d1d1c', rubber: '#1b1a19', wood: '#7a5a38', rust: '#6b4530', brass: '#8a7440', canvas: '#6f6a4c', track: '#403a34' };
const D = Math.PI / 180;

export const box = (w, h, d, b = 0.02) => new RoundedBoxGeometry(w, h, d, 1, Math.min(b, w / 2.01, h / 2.01, d / 2.01));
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

export class Kit {
  constructor(config) {
    this.config = config;
    this.parts = new Map(); // `${uzel}|${materiál}` -> geometrie[]
    this.decals = []; this.seams = []; this.keep = []; this.rivets = 0; this.guns = [];
    const t = config.turret.pivot, g = config.gun.pivot;
    this.baseY = { hull: 0, turret: t[1], gun: t[1] + g[1], barrel: t[1] + g[1] };
  }
  /** Přidá díl do uzlu hull | turret | gun | barrel */
  add(node, mat, geo, color = '#ffffff') {
    if (this.only && !this.only.includes(node)) return this;
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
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
    const key = `${node}|${mat}`;
    if (!this.parts.has(key)) this.parts.set(key, []);
    this.parts.get(key).push(g);
    return this;
  }
  paint(node, geo, color) { return this.add(node, 'paint', geo, color); }
  metal(node, geo, color = C.steel) { return this.add(node, 'metal', geo, color); }
  both(fn) { fn(1); fn(-1); return this; }

  // ----- detaily -----
  hatch(node, x, y, z, r = 0.27, { ry = 0, tilt = 0 } = {}) {
    if (node === 'hull') this.keep.push([x, z, r * 1.25]);
    this.paint(node, at(cyl(r * 1.12, r * 1.12, 0.05, 'y', 20), x, y + 0.02, z, tilt)); this.paint(node, at(cyl(r, r * 0.95, 0.05, 'y', 20), x, y + 0.065, z, tilt));
    const a = ry * D;
    this.metal(node, at(box(0.16, 0.05, 0.08), x - Math.sin(a) * r, y + 0.07, z - Math.cos(a) * r, tilt, ry));
    this.metal(node, at(tube([[-0.07, 0, 0], [-0.06, 0.06, 0], [0.06, 0.06, 0], [0.07, 0, 0]], 0.012, 8, 5), x + Math.sin(a) * r * 0.5, y + 0.08, z + Math.cos(a) * r * 0.5, tilt, ry));
  }
  cupola(node, x, y, z, r = 0.32, h = 0.2, n = 7) {
    this.paint(node, at(cyl(r * 1.08, r, h, 'y', 24), x, y + h / 2, z));
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      this.metal(node, at(box(0.17, 0.075, 0.07), x + Math.sin(a) * r * 1.02, y + h * 0.62, z + Math.cos(a) * r * 1.02, 0, a / D), C.dark);
      this.paint(node, at(box(0.2, 0.025, 0.12), x + Math.sin(a) * r * 1.02, y + h * 0.62 + 0.05, z + Math.cos(a) * r * 1.02, 0, a / D));
    }
    this.hatch(node, x, y + h - 0.02, z, r * 0.8, { ry: 180 });
  }
  periscope(node, x, y, z, ry = 0) {
    this.paint(node, at(box(0.2, 0.12, 0.14), x, y + 0.05, z, 0, ry));
    this.add(node, 'glass', at(box(0.15, 0.06, 0.02, 0.005), x + Math.sin(ry * D) * 0.07, y + 0.06, z + Math.cos(ry * D) * 0.07, 0, ry), '#20333a');
  }
  headlight(node, x, y, z, r = 0.1, guard = true) {
    this.paint(node, at(cyl(r * 0.6, r, 0.13, 'z', 14), x, y, z)); this.metal(node, at(cyl(0.02, 0.02, 0.12), x, y - r, z - 0.03));
    this.add(node, 'glass', at(cyl(r * 0.88, r * 0.88, 0.02, 'z', 14), x, y, z + 0.066), '#e8dfc0');
    if (guard) for (const s of [-1, 1]) this.metal(node, tube([[x + s * r * 1.3, y - r * 1.2, z + 0.1], [x + s * r * 1.3, y + r * 1.5, z + 0.12], [x + s * r * 1.3, y + r * 1.5, z - 0.12]], 0.011, 8, 5));
  }
  antenna(node, x, y, z, h = 1.8, lean = 0.12) {
    this.metal(node, at(cyl(0.045, 0.03, 0.14, 'y', 10), x, y + 0.07, z), C.dark);
    this.metal(node, tube([[x, y + 0.1, z], [x, y + h * 0.5, z - lean * 0.3], [x, y + h, z - lean]], 0.009, 8, 4), C.dark);
  }
  smoke(node, x, y, z, ry, n = 3) {
    for (let i = 0; i < n; i++) {
      const a = ry + (i - (n - 1) / 2) * 13;
      this.paint(node, at(cyl(0.05, 0.05, 0.26, 'z', 10), x + Math.cos(ry * D) * (i - (n - 1) / 2) * 0.12, y, z - Math.sin(ry * D) * (i - (n - 1) / 2) * 0.12, -32, a));
      this.metal(node, at(cyl(0.041, 0.041, 0.27, 'z', 10), x + Math.cos(ry * D) * (i - (n - 1) / 2) * 0.12, y, z - Math.sin(ry * D) * (i - (n - 1) / 2) * 0.12, -32, a), C.dark);
    }
  }
  toolbox(node, x, y, z, w = 0.4, h = 0.24, d = 0.9) {
    this.paint(node, at(box(w, h, d, 0.025), x, y + h / 2, z)); this.paint(node, at(box(w + 0.03, 0.03, d + 0.03, 0.01), x, y + h, z));
    for (const s of [-0.3, 0.3]) this.metal(node, at(box(0.02, 0.1, 0.06, 0.005), x + Math.sign(x || 1) * w * 0.51, y + h * 0.8, z + s * d));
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
  }
  exhaust(node, x, y, z, len = 0.7, r = 0.09, axis = 'z') {
    this.metal(node, at(cyl(r, r, len, axis, 14), x, y, z), C.rust);
    const e = axis === 'z' ? [0, 0, -1] : [Math.sign(x), 0, 0];
    this.metal(node, at(cyl(r * 0.55, r * 0.55, 0.22, axis, 12), x + e[0] * (len / 2 + 0.08), y, z + e[2] * (len / 2 + 0.08)), C.dark);
    this.metal(node, at(ring(r * 1.03, 0.014, axis), x + e[0] * len * 0.25, y, z + e[2] * len * 0.25)); this.metal(node, at(ring(r * 1.03, 0.014, axis), x - e[0] * len * 0.25, y, z - e[2] * len * 0.25));
  }
  hook(node, x, y, z, dir = 1) {
    this.metal(node, at(ring(0.085, 0.026, 'x', 14), x, y, z + dir * 0.07)); this.metal(node, at(box(0.12, 0.14, 0.08), x, y, z));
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
    const list = () => this.parts.get(`${node}|metal`) || [], from = list().length;
    this.metal(node, at(box(0.08, 0.13, 0.42), x, y, z - 0.1), C.dark); this.metal(node, at(cyl(0.022, 0.018, len, 'z', 8), x, y + 0.02, z + len / 2), C.dark); this.metal(node, at(cyl(0.035, 0.035, len * 0.5, 'z', 8), x, y + 0.02, z + len * 0.3), C.steel);
    this.metal(node, at(cyl(0.03, 0.03, 0.22), x, y - 0.15, z)); this.metal(node, at(box(0.12, 0.13, 0.16), x + 0.12, y - 0.01, z - 0.02), C.canvas);
    if (list().length > from) this.guns.push({ node, x, y: y - 0.26, z, own: list().slice(from) });
  }
  shovel(node, x, y, z, len = 0.9) { this.metal(node, at(cyl(0.018, 0.018, len, 'z', 6), x, y, z), C.wood); this.metal(node, at(box(0.18, 0.02, 0.26), x, y, z + len / 2 + 0.1)); }
  /** Hlaveň po úsecích [[z, poloměr], …] */
  barrel(sections, seg = 18) {
    for (let i = 0; i < sections.length - 1; i++) { const [z0, r0] = sections[i], [z1, r1] = sections[i + 1]; if (z1 - z0 > 1e-3) this.paint('barrel', at(cyl(r0, r1, z1 - z0, 'z', seg), 0, 0, (z0 + z1) / 2)); }
  }
  bore(z, r) { this.metal('barrel', at(cyl(r, r, 0.02, 'z', 16), 0, 0, z + 0.004), '#050505'); }
  /** Převezme z jiného modelu jen některé uzly (např. korbu) */
  from(model, ...nodes) { this.only = nodes; const gear = model.build(this); this.only = null; return gear; }
  decal(node, x, y, z, ry, tilt = 0, size = 0.5, kind = 'number') { if (this.only && !this.only.includes(node)) return; this.decals.push({ node, x, y, z, ry, tilt, size, kind }); }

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
