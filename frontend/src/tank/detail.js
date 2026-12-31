// Věrné drobnosti podle školy jednotlivých zemí: závěsná oka, lana, madla, zvedák, servisní dvířka, šrouby, odlité značky…
// Místa se hledají na skutečném povrchu modelu (výškové mapy boků, čela, zádi a střechy), takže nic nevisí ve vzduchu.
import * as THREE from 'three';
import { box, cyl, ring, tube, at, C } from './kit.js';
import { makeRng } from '../utils/math.js';

const S = 0.02, V = (x, y, z) => new THREE.Vector3(x, y, z);
/** Pohledy: osy obrazu u (doprava), v (nahoru) a směr ven n */
const VIEW = {
  left: { n: V(1, 0, 0), u: V(0, 0, -1), v: V(0, 1, 0) }, right: { n: V(-1, 0, 0), u: V(0, 0, 1), v: V(0, 1, 0) },
  front: { n: V(0, 0, 1), u: V(1, 0, 0), v: V(0, 1, 0) }, rear: { n: V(0, 0, -1), u: V(-1, 0, 0), v: V(0, 1, 0) },
  top: { n: V(0, 1, 0), u: V(-1, 0, 0), v: V(0, 0, 1) },
};
class Face {
  constructor(k, node, view) {
    this.k = k; this.node = node; Object.assign(this, VIEW[view]); this.N = 460; this.M = 460; this.c = this.N / 2; this.D = new Float32Array(this.N * this.M).fill(-9); this.used = new Uint8Array(this.N * this.M);
    const a = V(), { N, M, c, D } = this, W = new Uint8Array(N * M); // W: povrch není plech, ale mřížka, pás, výfuk… tam se nic nemontuje
    for (const [id, list] of k.parts) if (id.startsWith(`${node}|`)) for (const g of list) { const P = g.attributes.position; for (let t = 0; t < P.count; t += 3) {
      const X = [], Y = [], Z = []; for (let i = 0; i < 3; i++) { a.fromBufferAttribute(P, t + i); X.push(a.dot(this.u) / S + c); Y.push(a.dot(this.v) / S + c); Z.push(a.dot(this.n)); }
      const d = (Y[1] - Y[2]) * (X[0] - X[2]) + (X[2] - X[1]) * (Y[0] - Y[2]); if (Math.abs(d) < 1e-6) continue;
      for (let j = Math.max(0, Math.ceil(Math.min(...Y))); j <= Math.min(M - 1, Math.max(...Y)); j++) for (let i = Math.max(0, Math.ceil(Math.min(...X))); i <= Math.min(N - 1, Math.max(...X)); i++) {
        const p = ((Y[1] - Y[2]) * (i - X[2]) + (X[2] - X[1]) * (j - Y[2])) / d, q = ((Y[2] - Y[0]) * (i - X[2]) + (X[0] - X[2]) * (j - Y[2])) / d, r = 1 - p - q; if (p < -0.01 || q < -0.01 || r < -0.01) continue; const h = p * Z[0] + q * Z[1] + r * Z[2]; if (h > D[j * N + i]) { D[j * N + i] = h; W[j * N + i] = id.includes('|paint') ? 0 : 1; } } } }
    this.used.set(W);
  }
  depth(u, v) { const i = Math.round(u / S + this.c), j = Math.round(v / S + this.c); return i < 0 || j < 0 || i >= this.N || j >= this.M ? -9 : this.D[j * this.N + i]; }
  /** Rovné volné místo w × h se středem v (u, v)? Vrátí matici: Z ven z plochy, Y nahoru. */
  spot(u, v, w, h, { tol = 0.013, lean = 1.1, min = -8 } = {}) {
    const d0 = this.depth(u, v); if (d0 < min) return null; const nu = Math.min(13, Math.max(3, Math.ceil(w / 0.05) + 1)), nv = Math.min(13, Math.max(3, Math.ceil(h / 0.05) + 1)); let su = 0, sv = 0, uu = 0, vv = 0, m = 0; const q = [];
    for (let a = 0; a < nu; a++) for (let b = 0; b < nv; b++) { const x = (a / (nu - 1) - 0.5) * w, y = (b / (nv - 1) - 0.5) * h, i = Math.round((u + x) / S + this.c), j = Math.round((v + y) / S + this.c); if (i < 0 || j < 0 || i >= this.N || j >= this.M || this.used[j * this.N + i]) return null; const d = this.D[j * this.N + i]; if (d < min || Math.abs(d - d0) > 1.2 * Math.max(w, h)) return null; q.push([x, y, d]); m += d; }
    m /= q.length; for (const [x, y, d] of q) { su += x * (d - m); sv += y * (d - m); uu += x * x; vv += y * y; } const gu = su / uu, gv = sv / vv; if (Math.hypot(gu, gv) > lean) return null; for (const [x, y, d] of q) if (Math.abs(d - m - gu * x - gv * y) > tol) return null;
    const n = this.n.clone().addScaledVector(this.u, -gu).addScaledVector(this.v, -gv).normalize(), y = this.v.clone().addScaledVector(this.n, gv).addScaledVector(n, 0); y.addScaledVector(n, -y.dot(n)).normalize(); const x = V().crossVectors(y, n), o = V().addScaledVector(this.u, u).addScaledVector(this.v, v).addScaledVector(this.n, m);
    return new THREE.Matrix4().makeBasis(x, y, n).setPosition(o);
  }
  take(u, v, w, h) { const i0 = Math.max(0, Math.round((u - w / 2) / S + this.c)), i1 = Math.min(this.N - 1, Math.round((u + w / 2) / S + this.c)), j0 = Math.max(0, Math.round((v - h / 2) / S + this.c)), j1 = Math.min(this.M - 1, Math.round((v + h / 2) / S + this.c)); for (let j = j0; j <= j1; j++) this.used.fill(1, j * this.N + i0, j * this.N + i1 + 1); }
  /** Najde nejbližší vhodné místo k bodu (u, v) v dosahu R a postaví na něm díl */
  put(u, v, w, h, make, { R = 0.5, Ru = R, Rv = R, step = 0.05, gap = 0.03, ...o } = {}) {
    const L = []; for (let a = -Ru; a <= Ru + 1e-6; a += step) for (let b = -Rv; b <= Rv + 1e-6; b += step) L.push([u + a, v + b, Math.hypot(a, b)]); L.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of L) { const m = this.spot(x, y, w, h, o); if (!m) continue; this.take(x, y, w + gap, h + gap); make(new Pen(this.k, this.node, m), x, y); return true; } return false;
  }
}
/** Kreslí v rovině nalezené plochy: x doprava, y nahoru, z ven */
class Pen {
  constructor(k, node, m) { this.k = k; this.node = node; this.m = m; }
  p(g, c) { this.k.paint(this.node, g.applyMatrix4(this.m), c); return this; }
  s(g, c) { this.k.metal(this.node, g.applyMatrix4(this.m), c); return this; }
  g(g, c) { this.k.add(this.node, 'glass', g.applyMatrix4(this.m), c); return this; }
  bolt(x, y, z = 0, r = 0.015) { const g = cyl(r, r * 0.95, r * 0.9, 'z', 6); g.userData.soft = true; return this.p(at(g, x, y, z + r * 0.4), '#d6d0c2'); }
  strap(x, y, h, w = 0.035, z = 0.045, vertical = true) { this.s(at(vertical ? box(w, h, 0.01, 0.003) : box(h, w, 0.01, 0.003), x, y, z), '#33322c'); for (const e of [-1, 1]) this.s(at(vertical ? box(w, 0.012, z, 0.003) : box(0.012, w, z, 0.003), x + (vertical ? 0 : e * h / 2), y + (vertical ? e * h / 2 : 0), z / 2), '#33322c'); this.s(at(box(0.02, 0.02, 0.014, 0.003), x, y, z + 0.008), '#6b675c'); return this; }
}

// ---------- jednotlivé díly ----------
const D = {
  /** Vlečné lano podél boku: spletené pramény, oka a příchytky */
  cable: (L) => (q) => { const n = Math.round(L / 0.12), a = [], b = []; for (let i = 0; i <= n; i++) { const x = (i / n - 0.5) * (L - 0.24), s = Math.sin(i / n * Math.PI) * -0.018; a.push([x, s + Math.sin(i * 2.1) * 0.004, 0.034]); }
    q.s(tube(a, 0.0185, n * 3, 7), '#5b5449'); for (let i = 0; i < n * 5; i++) { const t = i / (n * 5), x = (t - 0.5) * (L - 0.26), s = Math.sin(t * Math.PI) * -0.018; if (i % 1 === 0) q.s(at(box(0.006, 0.036, 0.004, 0.001), x, s, 0.053, 0, 0, 38), '#3d382f'); }
    for (const e of [-1, 1]) { q.s(at(cyl(0.026, 0.026, 0.09, 'x', 10), e * (L / 2 - 0.13), 0, 0.034), '#45413a'); q.s(at(ring(0.042, 0.014, 'z', 16), e * (L / 2 - 0.05), 0, 0.03), '#45413a'); } for (const o of L > 1.6 ? [-0.32, 0, 0.32] : [-0.25, 0.25]) q.p(at(box(0.05, 0.075, 0.014, 0.004), o * L, -0.012, 0.058)).p(at(box(0.05, 0.02, 0.06, 0.004), o * L, 0.03, 0.03)).bolt(o * L, -0.04, 0.06, 0.011); },
  /** Tyče na čištění hlavně v držácích */
  rods: (L) => (q) => { for (let i = 0; i < 4; i++) { q.s(at(cyl(0.013, 0.013, L * (0.99 - i * 0.03), 'x', 8), i * 0.012, (i - 1.5) * 0.03, 0.03), i % 2 ? '#6b5136' : '#77593a'); q.s(at(cyl(0.0155, 0.0155, 0.05, 'x', 8), L * (0.49 - i * 0.015), (i - 1.5) * 0.03, 0.03), C.brass); } for (const o of [-0.33, 0, 0.33]) q.strap(o * L, 0, 0.14, 0.03, 0.05); },
  sledge: (q) => { q.s(at(cyl(0.014, 0.017, 0.72, 'x', 8), -0.04, 0, 0.035), C.wood).s(at(box(0.07, 0.17, 0.065, 0.012), 0.31, 0, 0.035), '#4a4942'); q.strap(-0.2, 0, 0.09).strap(0.12, 0, 0.09); },
  axe: (q) => { q.s(at(cyl(0.013, 0.016, 0.7, 'x', 8), -0.05, 0, 0.03), C.wood).s(at(box(0.075, 0.1, 0.026, 0.006), 0.28, 0.02, 0.03), '#4a4942').s(at(box(0.05, 0.08, 0.012, 0.004), 0.28, 0.1, 0.03), '#8b877c'); q.strap(-0.2, 0, 0.09).strap(0.1, 0, 0.09); },
  spade: (q) => { q.s(at(cyl(0.016, 0.016, 0.74, 'x', 8), -0.14, 0, 0.03), C.wood).s(at(box(0.27, 0.2, 0.014, 0.006), 0.36, 0, 0.026), '#504e46').s(at(cyl(0.02, 0.013, 0.14, 'x', 8), 0.24, 0, 0.032), '#504e46').s(at(cyl(0.013, 0.013, 0.13, 'y', 8), -0.51, 0, 0.03), C.wood); q.strap(-0.32, 0, 0.09).strap(0.02, 0, 0.09); },
  crow: (q) => { q.s(at(cyl(0.013, 0.013, 1.02, 'x', 8), 0, 0, 0.026), '#3b3a36').s(at(box(0.1, 0.03, 0.013, 0.003), 0.53, 0.008, 0.03, 0, -14), '#4b4a44'); q.strap(-0.3, 0, 0.07).strap(0.28, 0, 0.07); },
  saw: (q) => { q.s(at(box(0.92, 0.12, 0.005, 0.002), 0, 0, 0.02), '#77736a'); for (let i = 0; i < 30; i++) q.s(at(box(0.012, 0.016, 0.005, 0.001), -0.45 + i * 0.031, -0.064, 0.02), '#8e8a80'); for (const e of [-1, 1]) q.s(at(cyl(0.015, 0.015, 0.14, 'y', 8), e * 0.47, 0.05, 0.02), C.wood); q.strap(-0.25, 0, 0.16, 0.03, 0.032).strap(0.25, 0, 0.16, 0.03, 0.032); },
  cutters: (q) => { for (const e of [-1, 1]) { q.s(at(cyl(0.012, 0.014, 0.44, 'x', 8), -0.1, e * 0.03, 0.026, 0, 0, e * 4), '#7a2f22'); q.s(at(box(0.12, 0.028, 0.02, 0.004), 0.19, e * 0.016, 0.026, 0, 0, e * -8), '#4b4a44'); } q.bolt(0.12, 0, 0.034, 0.014); q.strap(-0.16, 0, 0.13, 0.03, 0.045); },
  extinguisher: (q, c = '#7d2a20') => { q.s(at(cyl(0.055, 0.055, 0.3, 'y', 18), 0, 0, 0.065), c).s(at(new THREE.SphereGeometry(0.055, 14, 7, 0, 6.2832, 0, 1.5708), 0, 0.15, 0.065), c).s(at(cyl(0.017, 0.017, 0.06, 'y', 8), 0, 0.22, 0.065), C.brass).s(at(box(0.09, 0.012, 0.02, 0.003), 0.03, 0.245, 0.065), C.brass); for (const y of [-0.08, 0.08]) q.s(at(ring(0.058, 0.007, 'y', 18), 0, y, 0.065), '#2b2a26'); q.p(at(box(0.14, 0.32, 0.012, 0.004), 0, 0, 0.004)); },
  /** Šnekový zvedák naležato na konzolách */
  jack: (q) => { q.s(at(box(0.2, 0.17, 0.15, 0.02), -0.27, 0, 0.1), '#3f3e38').s(at(cyl(0.05, 0.045, 0.5, 'x', 14), 0.05, 0, 0.1), '#4b4a43').s(at(cyl(0.028, 0.028, 0.2, 'x', 10), 0.36, 0, 0.1), '#8a8578').s(at(box(0.05, 0.13, 0.1, 0.01), 0.45, 0, 0.1), '#3f3e38').s(at(cyl(0.012, 0.012, 0.13, 'z', 8), -0.27, 0.04, 0.17), '#77736a'); for (let i = 0; i < 7; i++) q.s(at(ring(0.03, 0.005, 'x', 12), 0.3 + i * 0.018, 0, 0.1), '#6b675c'); for (const x of [-0.12, 0.2]) { q.p(at(box(0.05, 0.16, 0.05, 0.006), x, 0, 0.025)); q.s(at(ring(0.055, 0.008, 'x', 16), x, 0, 0.1), '#2b2a26'); } },
  jackBlock: (q) => { q.s(at(box(0.34, 0.22, 0.09, 0.01), 0, 0, 0.055), '#6d5237'); for (let i = -1; i <= 1; i++) q.s(at(box(0.34, 0.005, 0.004, 0.001), 0, i * 0.06, 0.101), '#4a3724'); for (const e of [-0.1, 0.1]) q.s(at(box(0.03, 0.235, 0.1, 0.004), e, 0, 0.055), '#33322c'); },
  handle: (w = 0.22) => (q) => { q.s(tube([[-w / 2, 0, 0], [-w / 2, 0, 0.05], [-w / 2 + 0.03, 0, 0.07], [w / 2 - 0.03, 0, 0.07], [w / 2, 0, 0.05], [w / 2, 0, 0]], 0.009, 20, 6), '#5a584d'); for (const e of [-1, 1]) q.p(at(cyl(0.019, 0.019, 0.01, 'z', 10), e * w / 2, 0, 0.004)); },
  /** Zábradlí pro výsadek */
  rail: (L) => (q) => { q.s(tube([[-L / 2, 0, 0], [-L / 2 + 0.01, 0, 0.07], [-L / 2 + 0.05, 0, 0.09], [0, 0, 0.09], [L / 2 - 0.05, 0, 0.09], [L / 2 - 0.01, 0, 0.07], [L / 2, 0, 0]], 0.012, 36, 7), '#4d5140'); q.s(at(cyl(0.01, 0.01, 0.09, 'z', 7), 0, 0, 0.045), '#4d5140'); for (const e of [-1, 0, 1]) q.p(at(cyl(0.024, 0.024, 0.012, 'z', 10), e * L / 2, 0, 0.005)); },
  liftHook: (q) => { q.p(at(box(0.07, 0.13, 0.03, 0.01), 0, 0, 0.012)).p(at(box(0.055, 0.045, 0.09, 0.012), 0, -0.03, 0.055)).p(at(box(0.055, 0.08, 0.03, 0.01), 0, 0.005, 0.09)); },
  liftRing: (q) => { q.p(at(box(0.11, 0.05, 0.03, 0.01), 0, 0, 0.012)); q.p(at(new THREE.TorusGeometry(0.045, 0.014, 7, 16, Math.PI), 0, 0.0, 0.02, 90)); },
  plug: (r = 0.1) => (q) => { q.p(at(cyl(r * 1.25, r * 1.15, 0.025, 'z', 26), 0, 0, 0.01)).p(at(cyl(r * 0.85, r * 0.7, 0.05, 'z', 22), 0, 0, 0.035)).s(at(cyl(0.02, 0.02, 0.01, 'z', 10), 0, 0, 0.062), '#171715').s(at(ring(r * 0.95, 0.007, 'z', 26), 0, 0, 0.023), '#23221e'); },
  /** Kulatá servisní dvířka na závěsech s věncem šroubů */
  access: (r = 0.2) => (q) => { q.p(at(cyl(r, r * 0.97, 0.03, 'z', 34), 0, 0, 0.012)).s(at(ring(r * 1.005, 0.007, 'z', 34), 0, 0, 0.004), '#23221e'); for (let i = 0; i < 12; i++) q.bolt(Math.sin(i / 12 * 6.283) * r * 0.85, Math.cos(i / 12 * 6.283) * r * 0.85, 0.027, 0.014); for (const e of [-0.45, 0.45]) q.p(at(box(0.05, 0.1, 0.02, 0.006), e * r, r * 1.02, 0.028)).s(at(cyl(0.013, 0.013, 0.07, 'x', 8), e * r, r * 1.13, 0.022)); D.handle(0.14)(q); },
  door: (w, h) => (q) => { q.p(at(box(w, h, 0.028, 0.012), 0, 0, 0.012)).s(at(box(w + 0.02, h + 0.02, 0.006, 0.002), 0, 0, 0.001), '#23221e'); for (const a of [-1, 1]) for (const b of [-1, 1]) q.bolt(a * (w / 2 - 0.04), b * (h / 2 - 0.04), 0.026, 0.014); for (const e of [-0.28, 0.28]) q.s(at(cyl(0.013, 0.013, 0.1, 'x', 8), e * w, h / 2 + 0.008, 0.02)).p(at(box(0.08, 0.06, 0.01, 0.003), e * w, h / 2 - 0.035, 0.03)); q.s(at(box(0.03, 0.09, 0.02, 0.005), 0, -h / 2 + 0.06, 0.035), '#4a4840'); },
  /** Tažný hák s pojistkou */
  pintle: (q) => { q.p(at(box(0.26, 0.24, 0.03, 0.015), 0, 0, 0.012)); for (const a of [-0.1, 0.1]) for (const b of [-0.09, 0.09]) q.bolt(a, b, 0.027, 0.016); q.s(at(cyl(0.04, 0.035, 0.11, 'z', 12), 0, 0, 0.07)).s(at(ring(0.055, 0.02, 'x', 14), 0, 0, 0.16)).s(at(box(0.035, 0.03, 0.12, 0.008), 0, 0.075, 0.13)).s(at(cyl(0.012, 0.012, 0.13, 'x', 8), 0, 0.075, 0.08), '#8a8578'); },
  tailLight: (q) => { q.p(at(box(0.1, 0.07, 0.05, 0.012), 0, 0, 0.03)).g(at(cyl(0.02, 0.02, 0.008, 'z', 12), -0.022, 0, 0.056), '#7d1712').g(at(cyl(0.012, 0.012, 0.008, 'z', 10), 0.025, 0, 0.056), '#c9b98a').p(at(box(0.11, 0.01, 0.075, 0.003), 0, 0.038, 0.035)).s(tube([[0, -0.03, 0.02], [0, -0.07, 0.02], [0.04, -0.12, 0.006]], 0.006, 8, 5), C.dark); },
  shackle: (q) => { q.p(at(box(0.05, 0.16, 0.12, 0.012), -0.05, 0, 0.055)).p(at(box(0.05, 0.16, 0.12, 0.012), 0.05, 0, 0.055)).s(at(cyl(0.022, 0.022, 0.19, 'x', 10), 0, 0.01, 0.08), '#726e63').s(at(cyl(0.034, 0.034, 0.02, 'x', 6), 0.1, 0.01, 0.08), '#55524a'); q.s(at(new THREE.TorusGeometry(0.075, 0.02, 8, 18, Math.PI), 0, 0, 0.1, 90, 0, 180), '#55524a'); },
  vent: (r = 0.13) => (q) => { q.p(at(cyl(r * 1.25, r * 1.2, 0.02, 'z', 26), 0, 0, 0.008)); for (let i = 0; i < 8; i++) q.bolt(Math.sin(i * 0.7854) * r * 1.1, Math.cos(i * 0.7854) * r * 1.1, 0.015, 0.011); q.s(at(cyl(r * 0.85, r * 0.85, 0.05, 'z', 20), 0, 0, 0.03), '#20201d').p(at(new THREE.SphereGeometry(r, 22, 8, 0, 6.2832, 0, 1.15).scale(1, 0.55, 1), 0, 0, 0.03, 90)); },
  cap: (r = 0.07) => (q) => { q.p(at(cyl(r * 1.3, r * 1.2, 0.018, 'z', 22), 0, 0, 0.007)).p(at(cyl(r, r * 0.94, 0.035, 'z', 20), 0, 0, 0.03)).p(at(box(r * 1.7, 0.02, 0.02, 0.005), 0, 0, 0.055)).s(at(cyl(0.012, 0.012, r * 0.8, 'x', 8), 0, r * 1.2, 0.02)); for (let i = 0; i < 6; i++) q.bolt(Math.sin(i * 1.047 + 0.5) * r * 1.14, Math.cos(i * 1.047 + 0.5) * r * 1.14, 0.014, 0.009); },
  signal: (q) => { q.p(at(cyl(0.075, 0.07, 0.03, 'z', 20), 0, 0, 0.012)).s(at(cyl(0.03, 0.03, 0.03, 'z', 14), 0, 0, 0.022), '#121211').p(at(box(0.09, 0.05, 0.012, 0.005), 0.03, 0.05, 0.045, 24)); },
  /** Vystouplé číslo odlitku */
  cast: (txt) => (q) => { const G7 = { 0: 'abcdef', 1: 'bc', 2: 'abged', 3: 'abgcd', 4: 'fgbc', 5: 'afgcd', 6: 'afgedc', 7: 'abc', 8: 'abcdefg', 9: 'abcdfg' }, h = 0.055, w = 0.03; [...txt].forEach((ch, i) => { const x = (i - (txt.length - 1) / 2) * 0.048; if (ch === '-') { q.p(at(box(0.022, 0.008, 0.008, 0.002), x, 0, 0.004)); return; } for (const s of G7[ch] || '') { const [a, b, v] = { a: [0, h / 2, 0], g: [0, 0, 0], d: [0, -h / 2, 0], b: [w / 2, h / 4, 1], c: [w / 2, -h / 4, 1], f: [-w / 2, h / 4, 1], e: [-w / 2, -h / 4, 1] }[s]; q.p(at(v ? box(0.008, h / 2, 0.009, 0.002) : box(w, 0.008, 0.009, 0.002), x + a, b, 0.004)); } }); },
  notek: (q) => { q.s(at(cyl(0.016, 0.016, 0.1, 'z', 8), 0, 0, 0.05)).p(at(new THREE.SphereGeometry(0.075, 18, 9, 0, 6.2832, 0, 1.5708).scale(1, 0.75, 1.35), 0, 0.02, 0.1, 90)).g(at(box(0.1, 0.012, 0.03, 0.003), 0, 0.105, 0.105), '#e0d6b4').p(at(cyl(0.03, 0.03, 0.01, 'z', 12), 0, 0, 0.004)); },
  horn: (q) => { q.s(at(cyl(0.03, 0.055, 0.07, 'y', 16), 0, 0.03, 0.06), '#2c2b28').s(at(cyl(0.034, 0.034, 0.05, 'y', 14), 0, -0.03, 0.06), '#3a3934').p(at(box(0.05, 0.05, 0.05, 0.006), 0, -0.03, 0.02)); },
  siren: (q) => { q.p(at(cyl(0.07, 0.07, 0.09, 'y', 20), 0, 0, 0.085)).s(at(cyl(0.06, 0.06, 0.012, 'y', 18), 0, 0.048, 0.085), '#1b1b19').p(at(box(0.07, 0.05, 0.06, 0.006), 0, -0.01, 0.025)); for (let i = 0; i < 8; i++) q.s(at(box(0.008, 0.012, 0.055, 0.002), Math.sin(i * 0.785) * 0.03, 0.057, 0.085 + Math.cos(i * 0.785) * 0.03, 0, i * 45), '#6b675c'); },
  /** Tenká spára mezi pláty / krycími deskami se šrouby */
  seam: (L, n = 0, vertical = false) => (q) => { q.s(at(vertical ? box(0.007, L, 0.004, 0.001) : box(L, 0.007, 0.004, 0.001), 0, 0, 0.0005), '#1d1c19'); for (let i = 0; i < n; i++) { const o = ((i + 0.5) / n - 0.5) * L; if (vertical) { q.bolt(-0.03, o, 0, 0.012); q.bolt(0.03, o, 0, 0.012); } else { q.bolt(o, -0.03, 0, 0.012); q.bolt(o, 0.03, 0, 0.012); } } },
  bolts: (L, n, r = 0.017) => (q) => { for (let i = 0; i < n; i++) q.bolt((i / (n - 1) - 0.5) * L, 0, 0, r); },
  hatchPlate: (w, h) => (q) => { q.p(at(box(w, h, 0.018, 0.008), 0, 0, 0.008)).s(at(box(w + 0.016, h + 0.016, 0.004, 0.001), 0, 0, 0.0005), '#23221e'); const a = Math.max(2, Math.round(w / 0.16)), b = Math.max(2, Math.round(h / 0.16)); for (let i = 0; i < a; i++) for (const e of [-1, 1]) q.bolt(((i + 0.5) / a - 0.5) * w, e * (h / 2 - 0.025), 0.017, 0.011); for (let i = 0; i < b; i++) for (const e of [-1, 1]) q.bolt(e * (w / 2 - 0.025), ((i + 0.5) / b - 0.5) * h, 0.017, 0.011); for (const e of [-1, 1]) q.s(tube([[e * w * 0.2 - 0.05, 0, 0.016], [e * w * 0.2 - 0.05, 0, 0.045], [e * w * 0.2 + 0.05, 0, 0.045], [e * w * 0.2 + 0.05, 0, 0.016]], 0.007, 12, 5), '#5a584d'); },
  tins: (n) => (q) => { q.s(at(box(n * 0.19 + 0.03, 0.02, 0.2, 0.004), 0, -0.15, 0.1), '#3c3b35'); for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * 0.19; q.p(at(box(0.17, 0.27, 0.17, 0.02), x, 0, 0.095), '#cbc6b2').p(at(box(0.11, 0.18, 0.185, 0.01), x, -0.01, 0.095), '#b7b29f').s(at(cyl(0.022, 0.022, 0.025, 'y', 10), x + 0.04, 0.145, 0.095), C.brass).s(tube([[x - 0.06, 0.135, 0.095], [x - 0.05, 0.165, 0.095], [x + 0.0, 0.165, 0.095], [x + 0.01, 0.135, 0.095]], 0.007, 10, 5)); } q.s(at(box(n * 0.19 + 0.03, 0.022, 0.012, 0.003), 0, 0.02, 0.19), '#33322c'); },
};

const NATION = {
  de: { tools: ['axe', 'spade', 'cutters', 'crow', 'sledge'], rods: 1, jack: 1, tail: 1, lift: 'liftHook', notek: 1, shackle: 1 },
  su: { tools: ['saw', 'crow', 'axe', 'spade'], rail: 1, access: 1, horn: 1, cast: 1, lift: 'liftHook', tail: 1 },
  us: { tools: ['spade', 'axe', 'sledge', 'crow'], siren: 1, cast: 1, lift: 'liftRing', tail: 2, pintle: 1, door: 1, shackle: 1 },
  gb: { tools: ['spade', 'crow', 'axe'], tins: 1, tail: 1, lift: 'liftRing', door: 1, ext: '#8d7a3c' },
  cs: { tools: ['axe', 'spade', 'crow', 'sledge'], jack: 1, access: 1, tail: 1, lift: 'liftHook', horn: 1 },
};

export function detail(k, gear, model) {
  const own = model.own, ownHull = own || model.ownHull, cfg = k.config, r = makeRng([...cfg.id].reduce((s, c) => s * 33 + c.charCodeAt(0) | 0, 11) >>> 0), N = NATION[cfg.nation], W = cfg.dims.width / 2, L = cfg.dims.length / 2, T = cfg.turret.pivot;
  k.fine(() => {
    suspension(k, gear);
    const hull = Object.fromEntries(['left', 'right', 'front', 'rear', 'top'].map((v) => [v, new Face(k, 'hull', v)])), tower = Object.fromEntries(['left', 'right', 'rear', 'top'].map((v) => [v, new Face(k, 'turret', v)]));
    // místa pro čísla a znaky zůstanou volná
    for (const d of k.decals) for (const [set, node] of [[hull, 'hull'], [tower, 'turret']]) if (d.node === node) for (const f of Object.values(set)) { const p = V(d.x, d.y, d.z); if (Math.sin(d.ry / 57.3) * f.n.x + Math.cos(d.ry / 57.3) * f.n.z > 0.35) f.take(p.dot(f.u), p.dot(f.v), d.size * 2, d.size * 1.7); }
    // horní část trupu v dosahu věže a hlavně zůstane volná
    let R = 0; for (const [id, list] of k.parts) if (id.startsWith('turret')) for (const g of list) { const P = g.attributes.position; for (let i = 0; i < P.count; i++) R = Math.max(R, Math.min(2.2, Math.hypot(P.getX(i), P.getZ(i)))); }
    { const f = hull.top; for (let j = 0; j < f.M; j++) for (let i = 0; i < f.N; i++) { const x = (i - f.c) * S, z = (j - f.c) * S, h = f.D[j * f.N + i]; if ((Math.hypot(x, z - T[2]) < R + 0.04 && h > T[1] - 0.2) || h < 0.5) f.used[j * f.N + i] = 1; } for (const q of k.keep) f.take(-q[0], q[1], q[2] * 2.3, q[2] * 2.3); }
    const low = gear.wheels[0].y + gear.wheels[0].r * 0.9, outer = gear.trackX - gear.trackWidth * 0.2, sideOk = { min: outer };
    for (const [name, s] of [['left', 1], ['right', -1]]) { const f = hull[name], U = (z) => -s * z; // na levém boku míří u dozadu
      if (!ownHull) {
        const mid = T[1] - 0.3; if (s > 0 || cfg.tier > 4) for (const len of [3.2, 2.7, 2.2, 1.7]) if (f.put(U(0.1), mid, len, 0.13, D.cable(len), { Ru: 1, Rv: 0.4, ...sideOk })) break;
        if (N.rods && s < 0) for (const len of [2.4, 1.9, 1.5]) if (f.put(U(-0.2), mid - 0.1, len, 0.17, D.rods(len), { Ru: 1, Rv: 0.4, ...sideOk })) break;
        for (const [i, t] of N.tools.entries()) if ((i % 2 ? -1 : 1) === s) f.put(U(L * (0.45 - i * 0.28)), mid, t === 'crow' ? 1.16 : t === 'spade' ? 1.06 : t === 'saw' ? 1.02 : t === 'cutters' ? 0.6 : 0.8, t === 'spade' || t === 'saw' ? 0.23 : 0.2, D[t], { Ru: 1.3, Rv: 0.45, ...sideOk });
        if (N.tins && s > 0) f.put(U(-L * 0.4), mid, 0.6, 0.34, D.tins(3), { Ru: 1.2, Rv: 0.4, ...sideOk });
        if (N.ext || r() < 0.6) f.put(U(L * (s > 0 ? 0.5 : -0.5)), mid, 0.16, 0.46, (q) => D.extinguisher(q, N.ext), { Ru: 1.4, Rv: 0.4, ...sideOk });
      }
      for (const z of [0.62, -0.2, -0.78]) f.put(U(z * L), T[1] - 0.25, 0.03, 0.34, D.seam(0.34, 0, true), { Ru: 0.4, Rv: 0.25, ...sideOk });
      f.put(U(0), low + 0.1, 1.6, 0.05, D.bolts(1.5, 13, 0.014), { Ru: 0.8, Rv: 0.5, ...sideOk });
      if (own) continue;
      // bok věže
      const t = tower[name];
      if (N.rail) for (const len of [1.2, 0.95, 0.7]) if (t.put(U(-0.15), 0.42, len, 0.07, D.rail(len), { R: 0.5, tol: 0.05 })) break;
      t.put(U(0.55), 0.5, 0.1, 0.16, D[N.lift], { R: 0.6, tol: 0.03 }); t.put(U(-0.75), 0.5, 0.1, 0.16, D[N.lift], { R: 0.6, tol: 0.03 });
      if (s < 0 || cfg.type === 'heavy') t.put(U(-0.35), 0.38, 0.24, 0.24, D.plug(0.085), { R: 0.5, tol: 0.035 });
      if (N.cast && s > 0) t.put(U(0.35), 0.18, 0.3, 0.08, D.cast(`${100 + (r() * 800 | 0)}-${10 + (r() * 89 | 0)}`), { R: 0.4, tol: 0.03 });
      t.put(U(0.1), 0.62, 0.26, 0.06, D.handle(0.2), { R: 0.5, tol: 0.03 });
    }
    // záď
    const b = hull.rear, y = T[1] * 0.62;
    if (!ownHull) {
      if (N.access || N.door) b.put(0, y, N.access ? 0.5 : 0.72, N.access ? 0.52 : 0.5, N.access ? D.access(0.2) : D.door(0.68, 0.44), { Ru: 0.6, Rv: 0.35, tol: 0.02, lean: 1.4 });
      b.put(0, y - 0.35, 0.28, 0.26, D.pintle, { Ru: 0.2, Rv: 0.4, lean: 1.2 });
      if (N.jack) b.put(0.3, y, 1.04, 0.22, D.jack, { Ru: 0.6, Rv: 0.5, lean: 1.3 }) || hull.top.put(0.6, -L * 0.6, 1.04, 0.22, D.jack, { Ru: 0.6, Rv: 0.8 });
      b.put(-0.4, y, 0.4, 0.26, D.jackBlock, { Ru: 0.7, Rv: 0.4, lean: 1.2 });
      for (const s of N.tail > 1 ? [-1, 1] : [1]) b.put(s * W * 0.8, y + 0.15, 0.13, 0.12, D.tailLight, { Ru: 0.5, Rv: 0.5, lean: 1.5 });
      if (N.shackle) for (const s of [-1, 1]) b.put(s * W * 0.42, 0.72, 0.18, 0.2, D.shackle, { Ru: 0.3, Rv: 0.3, lean: 1.4 });
    }
    b.put(0, y + 0.25, 1.2, 0.05, D.bolts(1.1, 9, 0.016), { Ru: 0.4, Rv: 0.5, lean: 1.6 });
    // čelo
    const c = hull.front; c.put(0, 0.95, 1.5, 0.05, D.bolts(1.4, 12, 0.017), { Ru: 0.2, Rv: 0.35, lean: 2.2 }); if (N.shackle && !ownHull) for (const s of [-1, 1]) c.put(s * W * 0.38, 0.72, 0.18, 0.18, D.shackle, { Ru: 0.25, Rv: 0.2, lean: 1.8 });
    if (N.cast) c.put(0.45, 1.05, 0.34, 0.08, D.cast(`${cfg.tier}${(r() * 90 | 0) + 10}-${(r() * 900 | 0) + 100}`), { Ru: 0.5, Rv: 0.4, lean: 2.4 });
    // střecha trupu: víčka nádrží, krycí desky, světlo, houkačka, spáry
    const h = hull.top, rear = -L * 0.62, front = L * 0.62;
    if (!ownHull) { if (N.notek) h.put(W * 0.78, L * 0.72, 0.17, 0.2, D.notek, { R: 0.6 }); if (N.horn) h.put(W * 0.72, L * 0.74, 0.13, 0.15, D.horn, { R: 0.7, lean: 0.9 }); if (N.siren) h.put(W * 0.72, L * 0.74, 0.17, 0.17, D.siren, { R: 0.7, lean: 0.9 }); h.put(0, rear, 0.62, 0.5, D.hatchPlate(0.58, 0.46), { R: 0.7 }); if (!k.cased) h.put(0, T[2] + R + 0.2, 0.32, 0.32, D.vent(0.12), { Ru: 0.5, Rv: 0.5 }); }
    for (const s of [-1, 1]) { h.put(s * W * 0.45, rear + 0.3, 0.2, 0.2, D.cap(0.07), { R: 0.7 }); h.put(s * W * 0.5, rear, 0.12, 0.17, D.liftRing, { R: 0.8 }); h.put(s * W * 0.5, front, 0.12, 0.17, D.liftRing, { R: 0.8, lean: 0.8 }); h.put(s * W * 0.3, rear, 0.03, 0.8, D.seam(0.8, 4, true), { R: 0.6 }); }
    h.put(0, T[2] - R - 0.12, 1.3, 0.09, D.seam(1.3, 7), { Ru: 0.4, Rv: 0.4 });
    if (own) return;
    // střecha a záď věže
    const t = tower.top; t.put(0, 0.35, 0.34, 0.34, D.vent(0.12), { R: 0.7, tol: 0.03 }); for (const [u, v] of [[-0.55, 0.5], [0.55, 0.5], [0, -0.85]]) t.put(u, v, 0.12, 0.17, D.liftRing, { R: 0.45, tol: 0.035, lean: 0.8 }); t.put(0.4, 0.1, 0.17, 0.17, D.signal, { R: 0.7, tol: 0.02 }); t.put(0, 0.7, 0.9, 0.04, D.bolts(0.85, 9, 0.013), { Ru: 0.2, Rv: 0.4, tol: 0.02 }); t.put(-0.35, -0.45, 0.24, 0.05, D.handle(0.18), { R: 0.5, tol: 0.03 });
    const a = tower.rear; a.put(0.25, 0.4, 0.26, 0.26, D.plug(0.095), { R: 0.5, tol: 0.035 }); a.put(-0.35, 0.4, 0.26, 0.06, D.handle(0.2), { R: 0.5, tol: 0.03 });
    mantlet(k);
  });
}
/** Výkyvná ramena, dorazy a čepy mezi pojezdovými koly a vanou */
function suspension(k, g) {
  const x = g.trackX - g.trackWidth * 0.62, dark = '#8d887a';
  for (const w of g.wheels) if (w.kind === 'road' || w.kind === 'inner') k.both((s) => { const b = w.z > 0 ? -1 : 1; k.metal('hull', at(box(0.07, 0.11, 0.4, 0.02), s * x, w.y + 0.07, w.z + b * -0.17, b * 22), '#4a4840'); k.metal('hull', at(cyl(0.085, 0.085, 0.13, 'x', 14), s * (x - 0.03), w.y + 0.14, w.z - b * 0.34), '#55524a'); k.metal('hull', at(cyl(0.045, 0.045, g.trackWidth * 0.5, 'x', 10), s * (x + g.trackWidth * 0.2), w.y, w.z), '#4a4840'); k.metal('hull', at(box(0.24, 0.07, 0.07, 0.01), s * (x - 0.07), w.y + 0.33, w.z), dark); });
  const d = g.wheels.find((w) => w.kind === 'drive'); if (d) k.both((s) => { k.paint('hull', at(cyl(d.r * 0.72, d.r * 0.6, 0.16, 'x', 24), s * (x - 0.02), d.y, d.z, 0, s < 0 ? 180 : 0)); for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283; k.bolt('hull', s * (x + 0.06), d.y + Math.sin(a) * d.r * 0.52, d.z + Math.cos(a) * d.r * 0.52, [s, 0, 0], 0.017); } });
}
/** Šrouby masky a spára kolem děla: na čelní ploše štítu, kde je místo */
function mantlet(k) {
  const f = new Face(k, 'gun', 'front'); for (const s of [-1, 1]) for (const v of [-1, 1]) f.put(s * 0.42, v * 0.18, 0.045, 0.045, (q) => q.bolt(0, 0, 0, 0.022), { R: 0.28, lean: 1.4, tol: 0.02 });
  f.put(0.38, 0.02, 0.07, 0.07, (q) => q.s(at(cyl(0.022, 0.022, 0.014, 'z', 14), 0, 0, 0.004), '#070707').p(at(ring(0.028, 0.008, 'z', 16), 0, 0, 0.006)), { R: 0.3, lean: 1, tol: 0.03 }); f.put(0, 0.3, 0.12, 0.16, D.liftRing, { R: 0.35, lean: 1.4, tol: 0.03 });
}
