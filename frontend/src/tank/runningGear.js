// Podvozek: kola podle stylu konstrukce a pás z jednotlivých článků vedený kolem kol.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cyl, ring as torus, at, C } from './kit.js';

// drobné díly se kreslí stokrát, proto ostré hrany a málo trojúhelníků
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const ring = (r, t, axis) => torus(r, t, axis, 20);

const tint = (g, color) => {
  g = g.index ? g.toNonIndexed() : g;
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
  const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return g;
};

/** Kolo s osou X, vnější strana směřuje na +X */
export function wheelGeometry(style, r, w, paint) {
  const P = [], p = (g, c = paint) => P.push(tint(g, c));
  const dark = new THREE.Color(paint).multiplyScalar(0.45).getStyle(), seg = 22;
  const tyre = (x, ww, t = 0.07) => { p(at(cyl(r, r, ww, 'x', seg), x, 0, 0), C.rubber); p(at(cyl(r - t, r - t, ww + 0.02, 'x', seg), x, 0, 0), dark); };
  if (style === 'disc') {
    tyre(0, w * 0.62);
    p(at(cyl(r * 0.78, r * 0.62, 0.05, 'x', seg), w * 0.33, 0, 0)); p(at(ring(r * 0.8, 0.018, 'x', seg), w * 0.34, 0, 0));
    for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p(at(cyl(0.05, 0.06, 0.02, 'x', 10), w * 0.375, Math.sin(a) * r * 0.5, Math.cos(a) * r * 0.5), '#0e0e0d'); }
  } else if (style === 'star') {
    for (const x of [-w * 0.24, w * 0.24]) tyre(x, w * 0.34);
    for (let i = 0; i < 5; i++) { const a = i / 5 * 360; p(at(box(0.07, r * 0.5, 0.11).translate(0, r * 0.52, 0), w * 0.43, 0, 0, a)); }
    p(at(ring(r * 0.8, 0.035, 'x', seg), w * 0.43, 0, 0));
  } else if (style === 'steel') {
    p(cyl(r, r, w * 0.2, 'x', seg), '#4b4741'); p(at(cyl(r * 0.9, r * 0.5, 0.07, 'x', seg), w * 0.12, 0, 0)); p(at(ring(r * 0.93, 0.022, 'x', seg), w * 0.1, 0, 0), '#5a554c');
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; p(at(cyl(0.02, 0.02, 0.03, 'x', 6), w * 0.16, Math.sin(a) * r * 0.68, Math.cos(a) * r * 0.68), C.steel); }
  } else if (style === 'double') {
    for (const x of [-w * 0.27, w * 0.27]) tyre(x, w * 0.36, 0.055);
    p(at(cyl(r * 0.7, r * 0.42, 0.06, 'x', seg), w * 0.45, 0, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; p(at(cyl(0.018, 0.018, 0.02, 'x', 6), w * 0.49, Math.sin(a) * r * 0.48, Math.cos(a) * r * 0.48), C.steel); }
  } else if (style === 'roller') { p(cyl(r, r, w * 0.6, 'x', 16), C.rubber); p(cyl(r * 0.6, r * 0.6, w * 0.64, 'x', 12)); return mergeGeometries(P); }
  else if (style === 'spoke') {
    p(at(ring(r * 0.9, r * 0.1, 'x', seg), w * 0.18, 0, 0)); p(at(ring(r * 0.9, r * 0.1, 'x', seg), -w * 0.18, 0, 0));
    for (let i = 0; i < 7; i++) p(at(box(w * 0.4, r * 0.86, 0.045, 0.01), 0, 0, 0, i / 7 * 360).translate(0, Math.cos(i / 7 * 6.283) * r * 0.43, Math.sin(i / 7 * 6.283) * r * 0.43));
  } else if (style === 'sprocket') {
    for (const x of [-w * 0.34, w * 0.34]) {
      p(at(cyl(r * 0.9, r * 0.9, 0.045, 'x', seg), x, 0, 0));
      for (let i = 0; i < 13; i++) { const a = i / 13 * 6.283; p(at(box(0.04, r * 0.26, r * 0.2, 0.01), x, Math.cos(a) * r * 0.98, Math.sin(a) * r * 0.98, i / 13 * 360), C.steel); }
    }
    p(cyl(r * 0.5, r * 0.5, w * 0.7, 'x', 16), dark); p(at(cyl(r * 0.62, r * 0.4, 0.06, 'x', seg), w * 0.38, 0, 0));
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; p(at(cyl(0.02, 0.02, 0.03, 'x', 6), w * 0.38, Math.sin(a) * r * 0.72, Math.cos(a) * r * 0.72), C.steel); }
  }
  p(at(cyl(r * 0.26, r * 0.2, 0.1, 'x', 14), w * 0.42 * (style === 'steel' ? 0.45 : 1), 0, 0)); p(at(cyl(r * 0.12, r * 0.12, 0.03, 'x', 10), w * (style === 'steel' ? 0.27 : 0.53), 0, 0), C.steel);
  return mergeGeometries(P);
}

/** Jeden článek: podélně osa Z, vnější (terénní) strana -Y */
export function linkGeometry(w, pitch, style) {
  const P = [], p = (g, c = C.track) => P.push(tint(g, c));
  p(box(w, 0.035, pitch * 0.86, 0.008)); p(at(cyl(0.018, 0.018, w * 1.02, 'x', 5, true), 0, 0, pitch / 2), '#2c2824');
  if (['boure', 'lancer', 'kestrel', 'volk', 'sokol', 'sekira', 'zajac'].includes(style)) { p(at(box(w * 0.96, 0.03, 0.035, 0.008), 0, -0.028, 0), '#57504a'); for (const x of [-0.3, 0, 0.3]) p(at(box(0.035, 0.028, pitch * 0.7, 0.008), x * w, -0.026, 0), '#57504a'); }
  else if (['hradba', 'eber', 'donner', 'sturmwind', 'lanze', 'medved', 'utes', 'vulkan', 'warden', 'bulwark', 'sovereign', 'leviathan'].includes(style)) { p(at(box(w * 0.98, 0.045, 0.03, 0.008), 0, -0.035, pitch * 0.2), '#57504a'); p(at(box(w * 0.98, 0.03, 0.03, 0.008), 0, -0.03, -pitch * 0.22), '#57504a'); }
  else if (['kladivo', 'cricket', 'coyote', 'bison', 'maverick', 'kodiak', 'titan', 'rattler', 'viper', 'thunder', 'avalanche'].includes(style)) for (const x of [-0.25, 0.25]) p(at(box(w * 0.42, 0.045, pitch * 0.62, 0.012), x * w, -0.032, 0), '#262422');
  else { p(at(box(w * 0.94, 0.04, 0.026, 0.006), 0, -0.032, 0), '#57504a'); }
  p(at(box(0.04, 0.085, pitch * 0.4, 0.012), 0, 0.055, 0), '#4c453e');
  return mergeGeometries(P);
}

/** Uzavřená dráha pásu: konvexní obal kol + průvěs horní větve. Vrací stejnoměrné body [z, y, úhel]. */
export function trackPath(gear) {
  const pts = [], T = 0.028;
  for (const w of gear.wheels) for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, r = w.r + T; pts.push([w.z + Math.cos(a) * r, w.y + Math.sin(a) * r]); }
  pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list) => { const h = []; for (const p of list) { while (h.length > 1 && cross(h.at(-2), h.at(-1), p) <= 1e-9) h.pop(); h.push(p); } h.pop(); return h; };
  const hull = [...half(pts), ...half(pts.slice().reverse())];
  // zjemnění
  const fine = [];
  hull.forEach((a, i) => { const b = hull[(i + 1) % hull.length], n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.05)); for (let k = 0; k < n; k++) fine.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); });
  // průvěs mezi horními podpěrami
  const sup = (gear.restOnWheels ? gear.wheels.filter((w) => w.kind === 'road') : gear.wheels.filter((w) => w.kind === 'return')).map((w) => ({ z: w.z, y: w.y + w.r + T }));
  const ends = gear.wheels.filter((w) => w.kind === 'drive' || w.kind === 'idler');
  const zs = ends.map((w) => w.z), z0 = Math.min(...zs), z1 = Math.max(...zs), mid = ends.reduce((s, w) => s + w.y, 0) / 2;
  const S = [z0, ...sup.map((s) => s.z).sort((a, b) => a - b), z1];
  for (const p of fine) {
    if (p[1] < mid || p[0] < z0 || p[0] > z1) continue;
    for (let i = 0; i < S.length - 1; i++) if (p[0] >= S[i] && p[0] <= S[i + 1]) {
      const t = (p[0] - S[i]) / (S[i + 1] - S[i]);
      let y = p[1] - gear.sag * 4 * t * (1 - t);
      if (gear.restOnWheels) { // horní větev leží na kolech
        const ya = i ? sup.find((s) => s.z === S[i]).y : p[1], yb = i < S.length - 2 ? sup.find((s) => s.z === S[i + 1]).y : p[1];
        y = Math.min(p[1], ya + (yb - ya) * t) - gear.sag * 0.6 * 4 * t * (1 - t);
      }
      p[1] = y;
    }
  }
  let len = 0; const acc = [0];
  fine.forEach((a, i) => { const b = fine[(i + 1) % fine.length]; len += Math.hypot(b[0] - a[0], b[1] - a[1]); acc.push(len); });
  const count = Math.round(len / gear.pitch), pitch = len / count;
  const sample = (s) => {
    s = ((s % len) + len) % len;
    let lo = 0, hi = fine.length;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (acc[m] <= s) lo = m; else hi = m; }
    const a = fine[lo], b = fine[(lo + 1) % fine.length], t = (s - acc[lo]) / (acc[lo + 1] - acc[lo] || 1);
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  };
  // předpočítaná tabulka: poloha a sklon článku
  const N = count * 16, tab = new Float32Array(N * 3);
  for (let i = 0; i < N; i++) {
    const s = i / N * len, p = sample(s), q = sample(s + pitch * 0.5), o = sample(s - pitch * 0.5);
    tab[i * 3] = p[0]; tab[i * 3 + 1] = p[1]; tab[i * 3 + 2] = Math.atan2(q[1] - o[1], q[0] - o[0]);
  }
  return { len, count, pitch, tab, N };
}

/** O kolik je potřeba nadzvednout korbu, aby pás nikde neprostupoval blatníkem (metry) */
export function trackLift(parts, gear, path) {
  const S = 0.05, top = new Map(), need = 0.075; let min = need;
  for (let i = 0; i < path.N; i++) { const z = Math.round(path.tab[i * 3] / S), y = path.tab[i * 3 + 1]; top.set(z, Math.max(top.get(z) ?? -9, y)); }
  for (const [id, list] of parts) if (id.startsWith('hull')) for (const geo of list) {
    const P = geo.attributes.position; for (let t = 0; t < P.count; t += 3) {
      const X = [0, 1, 2].map((i) => P.getX(t + i)), Y = [0, 1, 2].map((i) => P.getY(t + i)), Z = [0, 1, 2].map((i) => P.getZ(t + i)), nx = (Y[1] - Y[0]) * (Z[2] - Z[0]) - (Z[1] - Z[0]) * (Y[2] - Y[0]), ny = (Z[1] - Z[0]) * (X[2] - X[0]) - (X[1] - X[0]) * (Z[2] - Z[0]), nz = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(ny) < 0.55 * Math.hypot(nx, ny, nz)) continue; // jen vodorovné plechy
      for (let a = 0; a <= 1.001; a += 0.125) for (let b = 0; a + b <= 1.001; b += 0.125) { const c = 1 - a - b, x = Math.abs(X[0] * c + X[1] * a + X[2] * b); if (Math.abs(x - gear.trackX) > gear.trackWidth * 0.46) continue; const T = top.get(Math.round((Z[0] * c + Z[1] * a + Z[2] * b) / S)); if (T === undefined) continue; const d = Y[0] * c + Y[1] * a + Y[2] * b - T; if (d > -0.14 && d < min) min = d; }
    }
  }
  return Math.min(0.15, need - min);
}
