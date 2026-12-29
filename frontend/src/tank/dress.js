// Dovybavení tanků pro vyšší kvality: svary na hranách plátů a nářadí na volných rovných místech korby.
// Místa se hledají v půdorysu modelu, takže se nic nepřekrývá s poklopy, mřížkami ani dosahem věže.
import * as THREE from 'three';
import { box, cyl, ring, tube, at, C } from './kit.js';
import { makeRng } from '../utils/math.js';

const key = (x, y, z) => Math.round(x * 500) * 73856093 ^ Math.round(y * 500) * 19349663 ^ Math.round(z * 500) * 83492791;
/** Vzdálenost bodů trojúhelníku od ostrých vypuklých hran (3 složky na vrchol, 9 = žádná hrana). Kreslí odřený kov. */
export function edgeDistances(g) {
  const P = g.attributes.position.array, n = P.length / 9, out = new Float32Array(n * 9).fill(9), nor = new Float32Array(n * 3), map = new Map(), seams = [];
  const v = (t, k) => [P[t * 9 + k * 3], P[t * 9 + k * 3 + 1], P[t * 9 + k * 3 + 2]];
  for (let t = 0; t < n; t++) { const a = v(t, 0), b = v(t, 1), c = v(t, 2), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], x = u[1] * w[2] - u[2] * w[1], y = u[2] * w[0] - u[0] * w[2], z = u[0] * w[1] - u[1] * w[0], l = Math.hypot(x, y, z) || 1; nor.set([x / l, y / l, z / l], t * 3); }
  for (let t = 0; t < n; t++) for (let e = 0; e < 3; e++) { const a = key(...v(t, e)), b = key(...v(t, (e + 1) % 3)), k = a < b ? a * 4294967.3 + b : b * 4294967.3 + a; const o = map.get(k); if (o === undefined) { map.set(k, t * 3 + e); continue; }
    const s = (o / 3) | 0, f = o % 3, d = nor[t * 3] * nor[s * 3] + nor[t * 3 + 1] * nor[s * 3 + 1] + nor[t * 3 + 2] * nor[s * 3 + 2]; if (d > 0.88) continue;
    const p = v(t, e), q = v(s, (f + 2) % 3), side = nor[t * 3] * (q[0] - p[0]) + nor[t * 3 + 1] * (q[1] - p[1]) + nor[t * 3 + 2] * (q[2] - p[2]); if (side > -1e-4) continue;
    const p2 = v(t, (e + 1) % 3), L = Math.hypot(p2[0] - p[0], p2[1] - p[1], p2[2] - p[2]); if (L < 1e-4) continue;
    for (const [tt, ee] of [[t, e], [s, f]]) { const r = v(tt, (ee + 2) % 3), ux = (p2[0] - p[0]) / L, uy = (p2[1] - p[1]) / L, uz = (p2[2] - p[2]) / L, m = (r[0] - p[0]) * ux + (r[1] - p[1]) * uy + (r[2] - p[2]) * uz, h = Math.hypot(r[0] - p[0] - ux * m, r[1] - p[1] - uy * m, r[2] - p[2] - uz * m); out[tt * 9 + ee * 3 + ee] = 0; for (let c = 0; c < 3; c++) out[tt * 9 + c * 3 + ee] = c === (ee + 2) % 3 ? h : 0; }
    if (L > 0.42) seams.push([p, p2, L]); }
  g.setAttribute('aE', new THREE.BufferAttribute(out, 3)); return seams;
}

function bead(a, b, r, rnd) { // housenka svaru
  const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), n = Math.min(46, Math.max(6, Math.round(L / 0.045))), g = new THREE.CylinderGeometry(r, r, L, 5, n, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const row = (i / 6) | 0, k = 0.88 + 0.22 * (row % 2) + rnd() * 0.16; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
  g.applyMatrix4(new THREE.Matrix4().compose(A.addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); g.computeVertexNormals(); g.userData.soft = true; return g;
}

export function dress(k, gear) { k.fine(() => dressUp(k, gear)); return gear; }
function dressUp(k, gear) {
  const cfg = k.config, rnd = makeRng([...cfg.id].reduce((s, c) => s * 31 + c.charCodeAt(0) | 0, 7) >>> 0);
  // svary jen u svařovaných tanků; nýtované mají na hranách nýty
  if ((k.rivets || 0) < 40) { const used = []; for (const [node, p, q, L] of k.seams.sort((a, b) => b[3] - a[3]).slice(0, 90)) { const m = p.map((x, i) => (x + q[i]) / 2); if (used.some((u) => u.node === node && Math.hypot(...u.m.map((x, i) => x - m[i])) < 0.075) || used.length > 34) continue; used.push({ node, m }); k.paint(node, bead(p, q, 0.0115, rnd), '#d3ccbd'); } }

  // půdorys korby: nejvyšší bod v každém čtverečku 2,5 cm
  const S = 0.025, NX = 180, NZ = 420, H = new Float32Array(NX * NZ).fill(-9), T = cfg.turret.pivot; let R = 0;
  for (const [id, list] of k.parts) for (const g of list) { const P = g.attributes.position; if (id.startsWith('turret')) { for (let i = 0; i < P.count; i++) R = Math.max(R, Math.min(2.4, Math.hypot(P.getX(i), P.getZ(i)))); continue; } if (!id.startsWith('hull')) continue;
    for (let t = 0; t < P.count; t += 3) { const x = [0, 1, 2].map((i) => P.getX(t + i) / S + NX / 2), y = [0, 1, 2].map((i) => P.getY(t + i)), z = [0, 1, 2].map((i) => P.getZ(t + i) / S + NZ / 2), D = (z[1] - z[2]) * (x[0] - x[2]) + (x[2] - x[1]) * (z[0] - z[2]); if (Math.abs(D) < 1e-5) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(...z) - 0.5)); j <= Math.min(NZ - 1, Math.max(...z) + 0.5); j++) for (let i = Math.max(0, Math.ceil(Math.min(...x) - 0.5)); i <= Math.min(NX - 1, Math.max(...x) + 0.5); i++) { const a = ((z[1] - z[2]) * (i - x[2]) + (x[2] - x[1]) * (j - z[2])) / D, b = ((z[2] - z[0]) * (i - x[2]) + (x[0] - x[2]) * (j - z[2])) / D, c = 1 - a - b; if (a < -0.02 || b < -0.02 || c < -0.02) continue; const h = a * y[0] + b * y[1] + c * y[2]; if (h > H[j * NX + i]) H[j * NX + i] = h; } } }
  /** Vejde se sem předmět w × l výšky h? Vrátí výšku podkladu. */
  const fit = (x, z, w, l, h) => {
    const i0 = Math.round((x - w / 2) / S + NX / 2), i1 = Math.round((x + w / 2) / S + NX / 2), j0 = Math.round((z - l / 2) / S + NZ / 2), j1 = Math.round((z + l / 2) / S + NZ / 2); if (i0 < 0 || j0 < 0 || i1 >= NX || j1 >= NZ) return null; let lo = 9, hi = -9;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const v = H[j * NX + i]; if (v < lo) lo = v; if (v > hi) hi = v; if (hi - lo > 0.014) return null; }
    if (lo < 0.45) return null; const near = Math.hypot(Math.max(0, Math.abs(x - T[0]) - w / 2), Math.max(0, Math.abs(z - T[2]) - l / 2)); if (near < R + 0.05 && lo + h > T[1] - 0.03) return null; if (lo + h > T[1] + 0.2 || (h > 0.3 && lo > T[1] - 0.35)) return null;
    for (const q of k.keep) if (Math.abs(q[0] - x) < w / 2 + q[2] && Math.abs(q[1] - z) < l / 2 + q[2]) return null;
    for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) if (i >= 0 && i < NX && j >= 0 && j < NZ) H[j * NX + i] = 9; return lo;
  };
  const strap = (x, y, z, w) => { k.metal('hull', at(box(w, 0.012, 0.035, 0.004), x, y + 0.045, z), '#33322c'); k.both((s) => k.metal('hull', at(box(0.012, 0.05, 0.035, 0.004), x + s * w / 2, y + 0.022, z), '#33322c')); };
  const items = [
    ['lopata', 0.2, 1.22, 0.06, (x, y, z) => { k.metal('hull', at(cyl(0.017, 0.017, 0.86, 'z', 7), x, y + 0.03, z - 0.16), C.wood); k.metal('hull', at(box(0.17, 0.016, 0.25, 0.006), x, y + 0.028, z + 0.42, 4), '#57564f'); k.metal('hull', at(ring(0.045, 0.011, 'y', 10), x, y + 0.03, z - 0.6), C.wood); strap(x, y, z - 0.3, 0.12); strap(x, y, z + 0.18, 0.12); }],
    ['sekera', 0.24, 0.92, 0.06, (x, y, z) => { k.metal('hull', at(cyl(0.015, 0.019, 0.84, 'z', 7), x - 0.04, y + 0.028, z), C.wood); k.metal('hull', at(box(0.17, 0.03, 0.09, 0.008), x + 0.03, y + 0.028, z + 0.37), '#4d4c47'); strap(x - 0.04, y, z - 0.1, 0.1); }],
    ['pacidlo', 0.08, 1.3, 0.05, (x, y, z) => { k.metal('hull', at(cyl(0.014, 0.014, 1.2, 'z', 7), x, y + 0.026, z), '#3a3936'); k.metal('hull', at(box(0.035, 0.014, 0.1, 0.004), x, y + 0.026, z + 0.6, 12), '#3a3936'); strap(x, y, z - 0.35, 0.07); strap(x, y, z + 0.3, 0.07); }],
    ['lano', 0.2, 2.1, 0.07, (x, y, z) => { const p = []; for (let i = 0; i <= 10; i++) p.push([x + Math.sin(i * 1.1) * 0.045, y + 0.026, z - 0.92 + i * 0.184]); k.metal('hull', tube(p, 0.021, 40, 7), '#5a5348'); for (const s of [-1, 1]) k.metal('hull', at(ring(0.05, 0.017, 'y', 12), x + (s > 0 ? Math.sin(11) * 0.045 : 0), y + 0.028, z + s * 0.97), '#46423a'); for (const o of [-0.5, 0, 0.5]) strap(x, y, z + o, 0.17); }],
    ['clanky', 0.36, 0.66, 0.09, (x, y, z) => { for (let i = 0; i < 4; i++) { k.metal('hull', at(box(0.33, 0.045, 0.145, 0.01), x, y + 0.028, z - 0.24 + i * 0.16), C.track); k.metal('hull', at(box(0.31, 0.04, 0.035, 0.008), x, y + 0.062, z - 0.24 + i * 0.16), C.track); } k.metal('hull', at(box(0.03, 0.014, 0.66, 0.004), x, y + 0.088, z), '#33322c'); }],
    ['tram', 0.2, 1.7, 0.2, (x, y, z) => { k.metal('hull', at(cyl(0.085, 0.075, 1.62, 'z', 11), x, y + 0.085, z), '#6d5237'); for (const o of [-0.5, 0.5]) k.metal('hull', at(ring(0.092, 0.01, 'z', 14), x, y + 0.085, z + o), '#2c2b27'); }],
    ['bedna', 0.36, 0.56, 0.24, (x, y, z) => { k.paint('hull', at(box(0.34, 0.2, 0.52, 0.015), x, y + 0.1, z), '#c9c2ae'); k.paint('hull', at(box(0.355, 0.025, 0.535, 0.006), x, y + 0.2, z)); for (const o of [-0.15, 0.15]) k.metal('hull', at(box(0.36, 0.05, 0.025, 0.004), x, y + 0.16, z + o), '#33322c'); }],
    ['kanystr', 0.37, 0.52, 0.18, (x, y, z) => k.canFlat('hull', x, y, z), true], // jen vzadu
    ['kladivo', 0.16, 0.8, 0.09, (x, y, z) => { k.metal('hull', at(cyl(0.016, 0.018, 0.74, 'z', 7), x, y + 0.04, z), C.wood); k.metal('hull', at(box(0.15, 0.065, 0.065, 0.01), x, y + 0.04, z + 0.34), '#47463f'); strap(x, y, z - 0.1, 0.09); }],
  ].map((q) => [rnd(), q]).sort((a, b) => a[0] - b[0]).map((q) => q[1]);
  const W = cfg.dims.width / 2, LZ = cfg.dims.length / 2; let n = 0;
  for (const [, w, l, h, make, rear] of items) { if (n > 7) break; const first = rnd() < 0.5 ? 1 : -1; let ok = false; for (let q = 0.04; q < W * 0.75 && !ok; q += 0.05) for (const s of [first, -first]) { if (ok) break; for (let t = 0; t < LZ * 1.7 && !ok; t += 0.1) for (const zz of [t, -t]) { if (rear && zz > -0.2) continue; const x = s * (W - q - w / 2), y = fit(x, zz, w, l, h); if (y != null) { make(x, y, zz); ok = true; n++; break; } } } }
  k.extras = n; return gear;
}
