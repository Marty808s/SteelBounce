// Pomůcky pro zápis podvozku a běžných dílů. Tvary korby a věže si staví každý tank sám.
import { box, cyl, at, C } from '../kit.js';
/** road [r, [z…], styl], drive/idler [r, y, z, styl], ret [r, y, [z…]], inner [[z…]] = druhá, překládaná řada */
export function gear({ x, w, p = 0.145, road, drive, idler, ret, inner, sag = 0.05, rest = false }) {
  const y = road[0] + 0.07;
  return { trackX: x, trackWidth: w, pitch: p, sag, restOnWheels: rest,
    wheels: [...road[1].map((z) => ({ kind: 'road', r: road[0], y, z, x: inner ? w * 0.2 : 0 })), ...(inner || []).map((z) => ({ kind: 'inner', r: road[0], y, z, x: -w * 0.17 })), ...(ret ? ret[2].map((z) => ({ kind: 'return', r: ret[0], y: ret[1], z })) : []), { kind: 'drive', r: drive[0], y: drive[1], z: drive[2] }, { kind: 'idler', r: idler[0], y: idler[1], z: idler[2] }],
    styles: { road: road[2], inner: road[2], return: 'roller', drive: 'sprocket', idler: idler[3] || 'spoke' } };
}
export function fenders(k, x, y, w, z0, z1, flap = 0.4) {
  k.both((s) => { k.paint('hull', at(box(w, 0.03, z1 - z0, 0.008), s * x, y, (z0 + z1) / 2)); if (flap) { k.paint('hull', at(box(w, 0.03, flap, 0.008), s * x, y - 0.09, z1 + flap * 0.44, 26)); k.paint('hull', at(box(w, 0.03, flap * 0.7, 0.008), s * x, y - 0.07, z0 - flap * 0.3, -30)); } });
}
export const mgBall = (k, x, y, z, r = 0.15) => { k.paint('hull', at(cyl(r, r * 0.7, 0.14, 'z', 16), x, y, z)); k.metal('hull', at(cyl(0.026, 0.02, 0.5, 'z', 8), x, y, z + 0.26), C.dark); };
export const visor = (k, x, y, z, rx = 0, w = 0.42) => { k.paint('hull', at(box(w, 0.17, 0.1, 0.025), x, y, z, rx)); k.metal('hull', at(box(w * 0.68, 0.04, 0.02), x, y, z + 0.055, rx), '#0b0b0b'); };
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
