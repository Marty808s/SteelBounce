// Prémiové tanky: korba jednoho projektu, věž druhého, vlastní nátěr a doplňky.
import { box, cyl, ring, at, C } from '../kit.js';
import * as cesko from './cesko.js';
import * as doplnky from './doplnky.js';
import * as nemecko from './nemecko.js';
import * as sssr from './sssr.js';
import * as usa from './usa.js';
import * as britanie from './britanie.js';
const H = 'hull', T = 'turret', GOLD = '#b8923c';
const hybrid = (hull, turret, extra) => (k) => {
  const gear = k.from(hull, H); k.from(turret, T, 'gun', 'barrel'); extra(k); return gear;
};
/** Zlatý pruh na hlavni: poznávací znamení prémiových tanků */
const band = (k, z, r) => { for (const o of [0, 0.12]) k.metal('barrel', at(cyl(r, r, 0.06, 'z', 18), 0, 0, z + o), GOLD); };
const net = (k, x, y, z, w, r = 0.13) => { k.metal(T, at(cyl(r, r, w, 'x', 12), x, y, z), '#5c5a3e'); for (const s of [-0.32, 0, 0.32]) k.metal(T, at(ring(r * 1.05, 0.014, 'x'), x + s * w, y, z), C.dark); };

export const topaz = { paint: { seed: 811, style: 'splinter', colors: ['#8c7a4a', '#5a5f38', '#3f4230'], mud: '#6b5a40' }, build: hybrid(usa.coyote, usa.rattler, (k) => { band(k, 1.7, 0.085); k.both((s) => k.jerrycan(H, s * 0.5, 1.0, -2.55)); }) };
export const opal = { paint: { seed: 823, style: 'stripe', colors: ['#7d8a86', '#4d5a5c', '#a9ab98'], mud: '#5f5748' }, build: hybrid(britanie.bulwark, britanie.lancer, (k) => { band(k, 1.8, 0.08); net(k, 0, 0.45, -1.35, 1.3); }) };
export const jantar = { paint: { seed: 837, style: 'blob', colors: ['#6b5a34', '#a07a3a', '#3f3d2a'], mud: '#665640' }, build: hybrid(cesko.tvrz || doplnky.tvrz, cesko.boure, (k) => { band(k, 2.3, 0.1); k.both((s) => k.paint(T, at(box(0.05, 0.42, 1.5, 0.015), s * 1.12, 0.36, -0.6))); }) };
export const saphir = { paint: { seed: 851, style: 'splinter', colors: ['#5d6a72', '#3c464e', '#87908c'], mud: '#5d5446' }, build: hybrid(nemecko.eber, nemecko.sturmwind, (k) => { band(k, 2.6, 0.1); net(k, 0, 0.5, -1.75, 1.4); }) };
export const rubin = { paint: { seed: 867, style: 'blob', colors: ['#4a4f38', '#6a3a30', '#33372a'], mud: '#5f513c' }, build: hybrid(sssr.medved, sssr.utes, (k) => { band(k, 2.7, 0.12); k.both((s) => k.metal(H, at(cyl(0.2, 0.2, 0.9, 'z', 16), s * 1.45, 1.35, -2.2), '#54573f')); }) };
