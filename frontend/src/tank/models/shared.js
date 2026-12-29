// Pomůcky pro zápis podvozku a běžných dílů. Tvary korby a věže si staví každý tank sám.
import * as THREE from 'three';
import { box, cyl, ring, at, loft, mirror, C } from '../kit.js';
/** road [r, [z…], styl], drive/idler [r, y, z, styl], ret [r, y, [z…]], inner [[z…]] = druhá, překládaná řada */
export function gear({ x, w, p = 0.145, road, drive, idler, ret, inner, sag = 0.05, rest = false }) {
  const y = road[0] + 0.07;
  return { trackX: x, trackWidth: w, pitch: p, sag, restOnWheels: rest,
    wheels: [...road[1].map((z) => ({ kind: 'road', r: road[0], y, z, x: inner ? w * 0.2 : 0 })), ...(inner || []).map((z) => ({ kind: 'inner', r: road[0], y, z, x: -w * 0.17 })), ...(ret ? ret[2].map((z) => ({ kind: 'return', r: ret[0], y: ret[1], z })) : []), { kind: 'drive', r: drive[0], y: drive[1], z: drive[2] }, { kind: 'idler', r: idler[0], y: idler[1], z: idler[2] }],
    styles: { road: road[2], inner: road[2], return: 'roller', drive: 'sprocket', idler: idler[3] || 'spoke' } };
}
export function fenders(k, x, y, w, z0, z1, flap = 0.4) {
  k.both((s) => { k.paint('hull', at(box(w, 0.03, z1 - z0, 0.008), s * x, y, (z0 + z1) / 2)); if (flap) { k.paint('hull', at(box(w, 0.03, flap, 0.008), s * x, y - 0.09, z1 + flap * 0.44, 26)); k.paint('hull', at(box(w, 0.03, flap * 0.7, 0.008), s * x, y - 0.07, z0 - flap * 0.3, -30)); }
    k.fine(() => { // zahnutý okraj, prolisy, vzpěry a panty blatníku
      const L = z1 - z0, e = s * (x + w / 2), n = Math.max(3, Math.round(L / 0.85)); k.paint('hull', at(cyl(0.013, 0.013, L, 'z', 7), e, y - 0.012, (z0 + z1) / 2)); for (let i = 0; i <= n; i++) { const z = z0 + (i / n) * L; if (i && i < n) { k.paint('hull', at(box(w * 0.94, 0.008, 0.02, 0.003), s * x, y + 0.018, z)); k.bolt('hull', s * (x + w * 0.36), y + 0.022, z, [0, 1, 0], 0.012); k.bolt('hull', s * (x - w * 0.3), y + 0.022, z, [0, 1, 0], 0.012); } }
      if (flap) for (const o of [-0.32, 0.32]) k.metal('hull', at(cyl(0.012, 0.012, w * 0.22, 'x', 8), s * x + o * w, y - 0.002, z1 + 0.01)); }); });
}
/** Kulomet v korbě. Na šikmém plátu leží příruba v jeho sklonu, koule je z větší části zapuštěná a hlaveň míří dopředu. */
/** Litá objímka děla bez věže: vyrůstá z čelního plátu, maska se natáčí v jejím ústí. y0/y1 spodek a vrch, z ústí, b zadní konec, w půlka šířky */
export const casing = (k, { y0, y1, z, b, w, lean = 0.3 }) => {
  k.metal('turret', at(cyl(0.12, 0.14, 0.16, 'y', 14), 0, 0, 0), C.steel); // čep lafety uvnitř korby
  k.cased = true; const h = y1 - y0, S = (t, q) => { const f = z - h * t * lean, W = w * q; return { y: y0 + h * t, pts: mirror([[0, f], [W * 0.62, f], [W * 0.9, f - w * 0.12], [W, f - w * 0.34], [W, b], [0, b]]) }; };
  k.paint('hull', loft([S(0, 1.06), S(0.45, 1), S(0.75, 0.92), S(0.92, 0.78), S(1, 0.6)], 0.5));
  k.fine(() => k.both((s) => { for (let i = 0; i < 4; i++) k.bolt('hull', s * w * 1.0, y0 + h * 0.52, z - h * 0.16 - w * 0.45 - i * 0.11, [s, 0.2, 0], 0.018); }));
};
export const mgBall = (k, x, y, z, r = 0.15) => {
  const f = k.plate(x, y, z); if (f && f.n.z < 0.985) {
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.n), M = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), c = new THREE.Vector3(x, y, f.z), on = (g, d) => g.applyMatrix4(M.compose(c.clone().addScaledVector(f.n, d), q, one));
    // hlaveň vychází z viditelného středu koule: její osa jde nad středem a lehce vzhůru
    const lift = Math.min(0.42, (1 - f.n.z) * 0.9), b = c.clone().addScaledVector(f.n, r * lift * 0.6), g0 = b.clone(); g0.y += r * lift * 0.75; const up = 4 + lift * 12, a0 = up / 57.296, bar = (g, d) => at(g, g0.x, g0.y + Math.sin(a0) * d, g0.z + Math.cos(a0) * d, -up);
    k.paint('hull', on(cyl(r * 1.32, r * 1.16, 0.06, 'z', 28), 0.02)); k.paint('hull', at(new THREE.SphereGeometry(r, 28, 18), b.x, b.y, b.z)); k.paint('hull', bar(cyl(r * 0.5, r * 0.4, r * 0.5, 'z', 20), r * 0.95)); k.metal('hull', bar(cyl(0.026, 0.021, 0.3, 'z', 10), r * 1.2 + 0.13), C.dark);
    k.fine(() => { for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283, w = new THREE.Vector3(Math.sin(a) * r * 1.15, Math.cos(a) * r * 1.15, 0.045).applyQuaternion(q).add(c); k.bolt('hull', w.x, w.y, w.z, f.n.toArray(), 0.014); } k.metal('hull', bar(ring(r * 0.36, 0.008, 'z', 22), r * 1.2), '#1c1b19'); k.metal('hull', bar(cyl(0.038, 0.034, 0.14, 'z', 14), r * 1.2 + 0.06), '#2a2a27'); for (let i = 0; i < 4; i++) k.metal('hull', bar(ring(0.037, 0.004, 'z', 10), r * 1.2 + 0.03 + i * 0.03), '#151513'); }); return;
  }
   k.paint('hull', at(cyl(r, r * 0.7, 0.14, 'z', 16), x, y, z)); k.metal('hull', at(cyl(0.026, 0.02, 0.5, 'z', 8), x, y, z + 0.26), C.dark);
  k.fine(() => { k.paint('hull', at(cyl(r * 1.32, r * 1.22, 0.05, 'z', 28), x, y, z - 0.02)); for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283; k.bolt('hull', x + Math.sin(a) * r * 1.17, y + Math.cos(a) * r * 1.17, z + 0.005, [0, 0, 1], 0.015); } k.metal('hull', at(ring(r * 0.72, 0.012, 'z', 24), x, y, z + 0.07), '#1c1b19'); k.metal('hull', at(cyl(0.036, 0.034, 0.26, 'z', 12), x, y, z + 0.18), '#2a2a27'); for (let i = 0; i < 5; i++) k.metal('hull', at(ring(0.036, 0.004, 'z', 10), x, y, z + 0.1 + i * 0.045), '#151513'); k.metal('hull', at(cyl(0.012, 0.012, 0.05, 'z', 8), x + r * 0.4, y + r * 0.3, z + 0.07), '#060606'); }); };
export const visor = (k, x, y, z, rx = 0, w = 0.42) => { k.paint('hull', at(box(w, 0.17, 0.1, 0.025), x, y, z, rx)); k.metal('hull', at(box(w * 0.68, 0.04, 0.02), x, y, z + 0.055, rx), '#0b0b0b');
  k.fine(() => { const c = Math.cos(rx / 57.296), s = Math.sin(rx / 57.296), P = (u, v, d) => [x + u, y + v * c - d * s, z + v * s + d * c]; for (const e of [-1, 1]) for (const v of [-0.055, 0.055]) k.bolt('hull', ...P(e * w * 0.43, v, 0.05), [0, -s, c], 0.012); k.paint('hull', at(box(w * 0.8, 0.02, 0.05, 0.005), ...P(0, 0.034, 0.06), rx)); k.add('hull', 'glass', at(box(w * 0.6, 0.026, 0.008, 0.002), ...P(0, 0, 0.066), rx), '#1b3034'); for (const e of [-0.3, 0.3]) k.metal('hull', at(cyl(0.014, 0.014, w * 0.16, 'x', 8), ...P(e * w, 0.095, 0.03))); k.paint('hull', at(box(w * 1.1, 0.018, 0.08, 0.005), ...P(0, 0.105, 0.03), rx)); }); };
/** Přepravní podpěra hlavně, v boji sklopená dopředu na palubu, aby dělu nepřekážela. rx = sklon paluby (stupně) */
export function lock(k, y, z, len, r, rx = 0) {
  const a = rx / 57.296, P = (o) => [0, y - Math.sin(a) * o + 0.07, z + Math.cos(a) * o]; k.metal('hull', at(cyl(0.05, 0.05, 0.34, 'x', 12), ...P(0)), C.steel); k.metal('hull', at(box(r * 0.62, r * 0.55, len, 0.015), ...P(len / 2), rx), C.steel); k.metal('hull', at(ring(r, r * 0.22, 'y', 20), ...P(len + r * 0.9), rx), C.steel); k.both((s) => k.metal('hull', at(box(0.05, 0.12, 0.12, 0.01), s * 0.15, P(0)[1] - 0.03, z), C.steel));
}
/** Štít s výřezem uprostřed: dělo se v něm může zvedat, aniž by prošlo plechem. w = polovina šířky, gap = polovina výřezu */
export function shield(k, w, gap, y0, y1, z, tilt, th = 0.04) { const h = y1 - y0; k.both((s) => { k.paint('turret', at(box(w - gap, h, th, 0.01), s * (w + gap) / 2, (y0 + y1) / 2, z, tilt)); k.fine(() => { for (const y of [0.15, 0.5, 0.85]) k.bolt('turret', s * (gap + 0.05), y0 + h * y, z + th / 2 - Math.tan(tilt / 57.3) * -h * (y - 0.5) * 1, [0, 0, 1], 0.014); }); }); }
/** Úsťové brzdy */
export function brake(k, z, r, kind = 'double') {
  k.metal('barrel', at(cyl(r * 0.75, r * 0.75, 0.4, 'z', 14), 0, 0, z - 0.22), C.dark);
  if (kind === 'double') { k.barrel([[z - 0.44, r], [z - 0.4, r * 1.65], [z - 0.32, r * 1.65]]); k.barrel([[z - 0.24, r * 1.65], [z - 0.16, r * 1.65]]); k.barrel([[z - 0.08, r * 1.55], [z, r * 1.4]]); }
  else if (kind === 'single') { k.barrel([[z - 0.36, r], [z - 0.32, r * 1.5], [z - 0.24, r * 1.5]]); k.barrel([[z - 0.1, r * 1.5], [z, r * 1.35]]); k.both((s) => k.paint('barrel', at(box(r * 0.5, r * 1.3, 0.32, 0.008), s * r * 1.25, 0, z - 0.17))); }
  else if (kind === 'pepper') { // děrovaná brzda typická pro československá děla
    k.barrel([[z - 0.62, r], [z - 0.58, r * 1.45], [z, r * 1.45]]); for (let i = 0; i < 5; i++) for (let j = 0; j < 8; j++) { const a = (j + (i % 2) / 2) / 8 * 6.283, q = r * 1.42; k.metal('barrel', cyl(r * 0.24, r * 0.24, 0.02, 'y', 7).rotateZ(-a).translate(Math.sin(a) * q, Math.cos(a) * q, z - 0.52 + i * 0.105), '#0a0a0a'); }
  }
  else { k.barrel([[z - 0.4, r * 1.5], [z, r * 1.5]]); for (let i = 0; i < 3; i++) for (const s of [-1, 1]) k.metal('barrel', at(box(0.02, r * 1.5, 0.07), s * r * 1.5, 0, z - 0.32 + i * 0.12), '#0a0a0a'); }
}
/** Otevřený závěr děla viditelný u samohybek */
export function breech(k, r = 0.16, len = 0.7) { k.metal('barrel', at(box(r * 2.4, r * 2.4, len * 0.45, 0.03), 0, 0, -len * 0.55), C.steel); k.metal('barrel', at(cyl(r * 0.7, r * 0.7, len, 'z', 12), 0, r * 1.6, -len * 0.1), C.steel); k.metal('gun', at(cyl(r * 0.6, r * 0.6, len * 1.5, 'z', 12), 0, -r * 1.7, len * 0.25), C.steel); }
