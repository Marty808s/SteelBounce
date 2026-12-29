// Čísla a znaky přilehnou k povrchu tanku, i když je věž zakulacená nebo zkosená.
import * as THREE from 'three';

const NX = 20, NY = 10, REACH = 0.4;

/** Trojúhelníky uzlu v okolí nálepky, převedené do její roviny (z = výška nad ní) */
function nearby(geos, frame, r) {
  const inv = frame.clone().invert(), v = new THREE.Vector3(), out = [];
  for (const g of geos) {
    const P = g.attributes.position;
    for (let t = 0; t < P.count; t += 3) {
      const q = []; for (let i = 0; i < 3; i++) { v.fromBufferAttribute(P, t + i).applyMatrix4(inv); q.push(v.x, v.y, v.z); }
      if (Math.min(q[0], q[3], q[6]) > r || Math.max(q[0], q[3], q[6]) < -r || Math.min(q[1], q[4], q[7]) > r || Math.max(q[1], q[4], q[7]) < -r || Math.max(q[2], q[5], q[8]) < -REACH || Math.min(q[2], q[5], q[8]) > REACH) continue;
      const D = (q[4] - q[7]) * (q[0] - q[6]) + (q[6] - q[3]) * (q[1] - q[7]); if (Math.abs(D) > 1e-9) out.push([q, D]);
    }
  }
  return out;
}
/** Výška povrchu v bodě, nebo null, když tam tank není */
function height(tris, x, y) {
  let best = null;
  for (const [q, D] of tris) {
    const a = ((q[4] - q[7]) * (x - q[6]) + (q[6] - q[3]) * (y - q[7])) / D, b = ((q[7] - q[1]) * (x - q[6]) + (q[0] - q[6]) * (y - q[7])) / D, c = 1 - a - b;
    if (a < -1e-4 || b < -1e-4 || c < -1e-4) continue;
    const z = a * q[2] + b * q[5] + c * q[8]; if (Math.abs(z) < REACH && (best === null || z > best)) best = z;
  }
  return best;
}
const grid = (tris, cx, cy, w, h, nx, ny) => { const z = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) z.push(height(tris, cx + (i / nx - 0.5) * w, cy + (0.5 - j / ny) * h)); return z; };
/** Jak moc je místo nevhodné: díry a výstupky (průzor, poklop, madlo) vadí, plynulé zakřivení ne */
function rough(z, nx, ny) {
  let s = 0; const at = (i, j) => z[j * (nx + 1) + i];
  for (const v of z) if (v === null) s += 1;
  for (let j = 0; j <= ny; j++) for (let i = 1; i < nx; i++) { const a = at(i - 1, j), b = at(i, j), c = at(i + 1, j); if (a !== null && b !== null && c !== null) s += Math.max(0, Math.abs(a + c - 2 * b) - 0.03) * 12; }
  for (let i = 0; i <= nx; i++) for (let j = 1; j < ny; j++) { const a = at(i, j - 1), b = at(i, j), c = at(i, j + 1); if (a !== null && b !== null && c !== null) s += Math.max(0, Math.abs(a + c - 2 * b) - 0.03) * 12; }
  return s;
}

/** Vrátí geometrii v souřadnicích uzlu; když se nálepka nevejde, posune ji nebo trochu zmenší */
export function wrapDecal(plates, all, d) { // plates = pancíř, all = i madla a průzory, kterým se má číslo vyhnout
  const w0 = d.size * (d.kind === 'star' ? 1 : 1.7), h0 = d.size * (d.kind === 'star' ? 1 : 0.85);
  const frame = new THREE.Matrix4().compose(new THREE.Vector3(d.x, d.y, d.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(-d.tilt * Math.PI / 180, d.ry * Math.PI / 180, 0, 'YXZ')), new THREE.Vector3(1, 1, 1));
  const r = Math.max(w0, h0) + 0.5, tris = nearby(plates, frame, r), busy = nearby(all, frame, r); let best = null;
  // číslo samo zabírá jen prostředek plochy, okraje jsou průhledné
  for (const k of [1, 0.85, 0.7]) for (const x of [0, 0.12, -0.12, 0.25, -0.25, 0.4, -0.4, 0.55, -0.55]) for (const y of [0, 0.08, -0.08, 0.16, -0.16]) {
    const s = rough(grid(busy, x, y, w0 * k * 0.78, h0 * k * 0.86, 6, 4), 6, 4) + (1 - k) * 1.2 + Math.abs(x) * 0.6 + Math.abs(y) * 0.8; if (!best || s < best.s) best = { s, k, x, y };
  }
  const w = w0 * best.k, h = h0 * best.k, z = grid(tris, best.x, best.y, w, h, NX, NY), W = NX + 1;
  // mimo povrch se vezme výška od nejbližšího souseda
  for (let n = 0; n < 24 && z.includes(null); n++) { const o = z.slice(); for (let i = 0; i < z.length; i++) if (o[i] === null) { const c = i % W, near = [c > 0 ? o[i - 1] : null, c < NX ? o[i + 1] : null, o[i - W], o[i + W]].filter((q) => q !== null && q !== undefined); if (near.length) z[i] = near.reduce((a, b) => a + b, 0) / near.length; } }
  const g = new THREE.PlaneGeometry(w, h, NX, NY), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { // střed z okolí vyhladí nýty a drobné hrany
    const c = i % W, q = [z[i], c > 0 ? z[i - 1] : z[i], c < NX ? z[i + 1] : z[i], z[i - W] ?? z[i], z[i + W] ?? z[i]].map((v) => v ?? 0).sort((a, b) => a - b);
    P.setXYZ(i, P.getX(i) + best.x, P.getY(i) + best.y, (z[i] !== null && z[i] > q[2] && z[i] - q[2] < 0.05 ? z[i] : q[2]) + 0.011);
  }
  g.applyMatrix4(frame); g.computeVertexNormals(); g.userData.rough = best.s; return g;
}
