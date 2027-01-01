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

/** Kolo s osou X, vnější strana směřuje na +X. `teeth` = počet zubů hnacího kola podle rozteče pásu */
export function wheelGeometry(style, r, w, paint, rich = false, teeth = 13) { return rich ? richWheel(style, r, w, paint, teeth) : plainWheel(style, r, w, paint); }
const bolts = (p, x, R, n, s = 0.016, a0 = 0, c = '#6b675c') => { for (let i = 0; i < n; i++) { const a = a0 + i / n * 6.2832; p(at(cyl(s, s * 0.95, 0.022, 'x', 6), x, Math.sin(a) * R, Math.cos(a) * R), c); } };
/** Vytočený tvar: profil [[x, poloměr], …] otočený kolem osy X */
const lathe = (pts, seg = 36) => { const g = new THREE.LatheGeometry(pts.map(([x, q]) => new THREE.Vector2(q, x)), seg); g.rotateZ(-Math.PI / 2); return g; };
function richWheel(style, r, w, paint, teeth) {
  const P = [], p = (g, c = paint) => P.push(tint(g, c)), dark = new THREE.Color(paint).multiplyScalar(0.42).getStyle(), dim = new THREE.Color(paint).multiplyScalar(0.72).getStyle(), S = 36;
  const tyre = (x, ww, t = 0.07) => { const e = Math.min(0.014, ww * 0.12), h = ww / 2; p(lathe([[x - h, r - t], [x - h, r - e], [x - h + e, r], [x + h - e, r], [x + h, r - e], [x + h, r - t]], S), C.rubber); for (const s of [-1, 1]) { p(at(ring(r - t, 0.011, 'x'), x + s * h, 0, 0), dim); p(at(cyl(r - t, r - t, 0.012, 'x', S), x + s * (h - 0.012), 0, 0), dark); } p(at(ring(r - t * 0.45, 0.004, 'x'), x + h + 0.001, 0, 0), '#2b2927'); };
  const hub = (x, R, n = 6) => { p(lathe([[x - 0.06, R * 1.25], [x, R * 1.18], [x + 0.012, R], [x + 0.06, R * 0.92], [x + 0.075, R * 0.72], [x + 0.075, 0.001]], 24)); bolts(p, x + 0.082, R * 0.6, n, 0.013); bolts(p, x + 0.012, R * 1.5, n + 2, 0.015, 0.3); p(at(cyl(0.014, 0.01, 0.022, 'x', 8), x + 0.088, 0, 0), C.brass); };
  if (style === 'disc') { tyre(0, w * 0.62); const x = w * 0.31; p(lathe([[x, r * 0.86], [x + 0.03, r * 0.8], [x - 0.005, r * 0.66], [x + 0.015, r * 0.4], [x + 0.05, r * 0.27]], S)); p(at(ring(r * 0.8, 0.016, 'x'), x + 0.022, 0, 0)); for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283, y = Math.sin(a) * r * 0.55, z = Math.cos(a) * r * 0.55; p(at(cyl(r * 0.105, r * 0.105, 0.012, 'x', 14), x + 0.014, y, z), '#0d0d0c'); p(at(torus(r * 0.11, 0.008, 'x', 14), x + 0.018, y, z)); } bolts(p, x + 0.034, r * 0.8, 16, 0.013, 0.1); hub(x + 0.04, r * 0.2); }
  else if (style === 'star') { for (const x of [-w * 0.24, w * 0.24]) tyre(x, w * 0.34); const x = w * 0.41; p(lathe([[x - 0.03, r * 0.84], [x + 0.02, r * 0.82], [x + 0.02, r * 0.74], [x - 0.03, r * 0.72]], S)); for (let i = 0; i < 5; i++) { const a = i / 5 * 360; p(at(box(0.06, r * 0.52, 0.1).translate(0, r * 0.5, 0), x, 0, 0, a)); p(at(box(0.05, r * 0.5, 0.028).translate(0, r * 0.5, 0), x + 0.045, 0, 0, a)); for (const o of [-13, 13]) p(at(box(0.02, r * 0.16, 0.05).translate(0, r * 0.72, 0), x + 0.012, 0, 0, a + o)); } bolts(p, x + 0.03, r * 0.785, 15, 0.012); hub(x + 0.01, r * 0.22); }
  else if (style === 'steel') { // ocelová obruč s gumou uvnitř, dvojitý lisovaný disk
    const h = w * 0.1; p(lathe([[-h, r * 0.88], [-h * 1.15, r * 0.985], [-h * 0.8, r], [h * 0.8, r], [h * 1.15, r * 0.985], [h, r * 0.88]], S), '#565149'); p(at(ring(r * 0.88, 0.013, 'x'), h, 0, 0), C.rubber); p(lathe([[h - 0.01, r * 0.87], [h + 0.012, r * 0.8], [h + 0.004, r * 0.74], [h + 0.05, r * 0.42], [h + 0.075, r * 0.36], [h + 0.075, r * 0.2]], S)); p(lathe([[-h + 0.01, r * 0.87], [-h - 0.012, r * 0.8], [-h - 0.04, r * 0.4], [-h - 0.06, r * 0.2]], S), dark); p(at(ring(r * 0.79, 0.012, 'x'), h + 0.01, 0, 0)); bolts(p, h + 0.016, r * 0.835, 24, 0.0115); bolts(p, h + 0.03, r * 0.66, 12, 0.016, 0.13); p(at(ring(r * 0.41, 0.012, 'x'), h + 0.056, 0, 0), dim); hub(h + 0.07, r * 0.19, 6); return mergeGeometries(P); }
  else if (style === 'double') { for (const x of [-w * 0.27, w * 0.27]) tyre(x, w * 0.36, 0.055); const x = w * 0.45; p(lathe([[x - 0.02, r * 0.78], [x + 0.01, r * 0.74], [x + 0.004, r * 0.6], [x + 0.03, r * 0.42], [x + 0.03, r * 0.2]], S)); bolts(p, x + 0.026, r * 0.52, 8, 0.012); hub(x + 0.02, r * 0.24, 5); }
  else if (style === 'roller') { p(lathe([[-w * 0.3, r * 0.62], [-w * 0.3, r * 0.95], [-w * 0.27, r], [w * 0.27, r], [w * 0.3, r * 0.95], [w * 0.3, r * 0.62]], 24), C.rubber); p(cyl(r * 0.62, r * 0.62, w * 0.62, 'x', 20)); p(at(ring(r * 0.62, 0.007, 'x'), w * 0.31, 0, 0)); bolts(p, w * 0.315, r * 0.42, 6, 0.01); p(at(cyl(r * 0.24, r * 0.2, 0.03, 'x', 12), w * 0.32, 0, 0), dim); return mergeGeometries(P); }
  else if (style === 'spoke') { for (const s of [-1, 1]) { p(lathe([[s * w * 0.18 - 0.03, r * 0.84], [s * w * 0.18 - 0.03, r * 0.98], [s * w * 0.18, r], [s * w * 0.18 + 0.03, r * 0.98], [s * w * 0.18 + 0.03, r * 0.84], [s * w * 0.18 - 0.03, r * 0.84]], S)); p(at(ring(r * 0.9, 0.012, 'x'), s * w * 0.18 + 0.03, 0, 0), '#5a554b'); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 360; for (const s of [-1, 1]) { p(at(box(0.05, r * 0.68, 0.03).translate(0, r * 0.52, 0), s * w * 0.15, 0, 0, a)); p(at(box(0.018, r * 0.66, 0.07).translate(0, r * 0.52, 0), s * w * 0.15, 0, 0, a)); } } p(cyl(r * 0.3, r * 0.3, w * 0.42, 'x', 20)); hub(w * 0.24, r * 0.2); }
  else if (style === 'sprocket') { for (const s of [-1, 1]) { const x = s * w * 0.34; p(lathe([[x - 0.022, r * 0.66], [x - 0.022, r * 0.93], [x + 0.022, r * 0.93], [x + 0.022, r * 0.66], [x - 0.022, r * 0.66]], S)); for (let i = 0; i < teeth; i++) { const g = new THREE.CylinderGeometry(r * 0.045, r * 0.125, r * 0.17, 4, 1); g.rotateY(Math.PI / 4); g.scale(0.042 / (r * 0.18), 1, 1); p(at(g.translate(0, r * 1.0, 0), x, 0, 0, i / teeth * 360), '#6d685d'); } bolts(p, x + 0.026, r * 0.84, teeth, 0.014, 0.16); }
    p(cyl(r * 0.52, r * 0.52, w * 0.66, 'x', 24), dark); const x = w * 0.34; p(lathe([[x, r * 0.68], [x + 0.03, r * 0.62], [x + 0.03, r * 0.5], [x + 0.07, r * 0.34], [x + 0.07, r * 0.2]], S)); for (let i = 0; i < 8; i++) { const a = (i + 0.5) / 8 * 6.283; p(at(cyl(r * 0.07, r * 0.07, 0.01, 'x', 12), x + 0.032, Math.sin(a) * r * 0.56, Math.cos(a) * r * 0.56), '#0f0f0e'); } hub(x + 0.06, r * 0.22, 8); return mergeGeometries(P); }
  else return plainWheel(style, r, w, paint);
  return mergeGeometries(P);
}
function plainWheel(style, r, w, paint) {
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
  else if (['hradba', 'eber', 'grobian', 'donner', 'sturmwind', 'lanze', 'medved', 'utes', 'vulkan', 'warden', 'bulwark', 'sovereign', 'leviathan', 'koloss', 'taran', 'bivoj', 'dreadnought', 'buran', 'frettchen'].includes(style)) { p(at(box(w * 0.98, 0.045, 0.03, 0.008), 0, -0.035, pitch * 0.2), '#57504a'); p(at(box(w * 0.98, 0.03, 0.03, 0.008), 0, -0.03, -pitch * 0.22), '#57504a'); }
  else if (['kladivo', 'cricket', 'coyote', 'bison', 'maverick', 'condor', 'kodiak', 'titan', 'rattler', 'viper', 'thunder', 'avalanche', 'snapper'].includes(style)) for (const x of [-0.25, 0.25]) p(at(box(w * 0.42, 0.045, pitch * 0.62, 0.012), x * w, -0.032, 0), '#262422');
  else { p(at(box(w * 0.94, 0.04, 0.026, 0.006), 0, -0.032, 0), '#57504a'); }
  p(at(box(0.04, 0.085, pitch * 0.4, 0.012), 0, 0.055, 0), '#4c453e');
  return mergeGeometries(P);
}

/** Věrný článek pro pohled zblízka: prokládané závěsy na čepu, záběrové žebro a vodicí zuby podle školy dané země */
export function richLink(w, pitch, nation, light = false) {
  const P = [], p = (g, c = C.track) => P.push(tint(g, c)), hi = '#5f574e', lo = '#2f2a26', q = pitch;
  const horn = (x, h, l, t = 0.03) => { const g = new THREE.CylinderGeometry(0.35, 0.7, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(t, h, l); p(at(g, x, h / 2 + 0.01, 0), '#575047'); };
  const knuckles = (n, r = 0.019) => { for (let i = 0; i < n; i++) p(at(cyl(r, r, w / n * 0.86, 'x', 7), ((i + 0.5) / n - 0.5) * w, 0, (i % 2 ? -1 : 1) * q * 0.47)); p(at(cyl(0.0105, 0.0105, w * 1.03, 'x', 6), 0, 0, q / 2), '#8a8477'); for (const s of [-1, 1]) p(at(cyl(0.017, 0.017, 0.012, 'x', 6), s * w * 0.515, 0, q / 2), '#6c675d'); };
  if (nation === 'us') { // gumové bloky se šípem, koncové spojky s klínem
    for (const s of [-1, 1]) { for (const z of [-0.24, 0.24]) { p(at(box(w * 0.47, 0.05, q * 0.4), s * w * 0.24, -0.012, z * q), '#292624'); p(at(box(w * 0.44, 0.026, q * 0.15), s * w * 0.24, -0.046, z * q + 0.004, 0, s * 17), '#383431'); } p(at(box(0.05, 0.062, q * 1.0), s * w * 0.515, 0, q * 0.5), hi); p(at(cyl(0.015, 0.015, 0.07, 'y', 6), s * w * 0.515, 0, q * 0.5), '#8a8477'); } for (const z of [-0.24, 0.24]) p(at(cyl(0.014, 0.014, w * 1.02, 'x', 6), 0, 0.004, z * q), '#7d776b'); horn(0, 0.095, q * 0.55, 0.05);
  } else if (nation === 'su') { // široký odlitek s mřížkou žeber a jedním velkým zubem
    p(box(w, 0.018, q * 0.84)); for (const z of [-0.36, -0.02, 0.33]) p(at(box(w * 0.98, 0.034, 0.016), 0, -0.022, z * q), hi); for (let i = 0; i < 6; i++) p(at(box(0.015, 0.027, q * 0.72), (i / 5 - 0.5) * w * 0.95, -0.019, -0.01 * q), hi); for (const x of [-0.26, 0.26]) p(at(cyl(0.021, 0.021, 0.006, 'y', 8), x * w, 0.011, 0), lo); knuckles(light ? 5 : 7); horn(0, light ? 0.075 : 0.11, q * 0.72, 0.055);
  } else if (nation === 'gb') { // kostra z manganové oceli s otvory
    for (const z of [-0.3, 0.3]) p(at(box(w * 0.98, 0.022, q * 0.24), 0, 0, z * q)); for (let i = 0; i < 5; i++) p(at(box(w * 0.07, 0.022, q * 0.4), (i / 4 - 0.5) * w * 0.9, 0, 0)); p(at(box(w * 0.98, 0.045, 0.02), 0, -0.03, q * 0.1), hi); for (const s of [-1, 1]) p(at(box(w * 0.2, 0.026, 0.018), s * w * 0.38, -0.022, -q * 0.24), hi); knuckles(7); for (const s of [-1, 1]) horn(s * w * 0.13, 0.08, q * 0.5, 0.03);
  } else { // německá a československá škola: plný článek, vysoké příčné žebro, dva zuby
    p(at(box(w * 0.99, 0.02, q * 0.8), 0, 0, 0)); p(at(box(w * 0.98, 0.046, 0.019), 0, -0.032, q * 0.12), hi); p(at(box(w * 0.98, 0.018, 0.015), 0, -0.018, -q * 0.3), hi); for (let i = 0; i < 6; i++) p(at(box(0.014, 0.024, q * 0.4), (i / 5 - 0.5) * w * 0.92, -0.019, -q * 0.1), hi); for (const s of [-1, 1]) { p(at(box(w * 0.1, 0.012, 0.02), s * w * 0.3, -0.056, q * 0.12, 0, s * 24), '#746c61'); p(at(box(w * 0.09, 0.008, q * 0.3), s * w * 0.36, 0.012, 0), lo); } knuckles(nation === 'cs' ? 7 : 9); if (light) horn(0, 0.075, q * 0.5, 0.035); else for (const s of [-1, 1]) horn(s * w * 0.12, 0.09, q * 0.5, 0.034);
  }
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
  for (const [id, list] of parts) if (id.startsWith('hull') && !id.endsWith('~')) for (const geo of list) {
    const P = geo.attributes.position; for (let t = 0; t < P.count; t += 3) {
      const X = [0, 1, 2].map((i) => P.getX(t + i)), Y = [0, 1, 2].map((i) => P.getY(t + i)), Z = [0, 1, 2].map((i) => P.getZ(t + i)), nx = (Y[1] - Y[0]) * (Z[2] - Z[0]) - (Z[1] - Z[0]) * (Y[2] - Y[0]), ny = (Z[1] - Z[0]) * (X[2] - X[0]) - (X[1] - X[0]) * (Z[2] - Z[0]), nz = (X[1] - X[0]) * (Y[2] - Y[0]) - (Y[1] - Y[0]) * (X[2] - X[0]); if (Math.abs(ny) < 0.55 * Math.hypot(nx, ny, nz)) continue; // jen vodorovné plechy
      for (let a = 0; a <= 1.001; a += 0.125) for (let b = 0; a + b <= 1.001; b += 0.125) { const c = 1 - a - b, x = Math.abs(X[0] * c + X[1] * a + X[2] * b); if (Math.abs(x - gear.trackX) > gear.trackWidth * 0.46) continue; const T = top.get(Math.round((Z[0] * c + Z[1] * a + Z[2] * b) / S)); if (T === undefined) continue; const d = Y[0] * c + Y[1] * a + Y[2] * b - T; if (d > -0.14 && d < min) min = d; }
    }
  }
  return Math.min(0.15, need - min);
}
