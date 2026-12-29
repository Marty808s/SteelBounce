// Odhalování tanků. Jak daleko je tank vidět, záleží na velikosti, pohybu, výstřelu a porostu kolem něj.
// Stejná pravidla platí pro hráče, počítač i online.
import { Vector3 } from 'three';
import { clamp } from '../utils/math.js';
import { smoked } from './smoke.js';

export const SPOT_MAX = 280; // dál není odhalený nikdo
const NEAR = 40; // zblízka porost ani velikost nepomůže
const FOLIAGE = 15; // porost kryje, jen když je u tanku
const FLASH = 4; // jak dlouho po výstřelu je tank nápadnější (s)
const _o = new Vector3(), _d = new Vector3();

/** Z jaké dálky je vidět jedoucí tank bez krytí (m): nejmenší asi 170, střední 220, největší 280 */
export const spotBase = (c) => (c.boss ? SPOT_MAX : Math.round(clamp(170 + (Math.cbrt(c.dims.length * c.dims.width * c.dims.height) - 2.6) * 55, 165, SPOT_MAX)));

/** Keře a stromy v okruhu r kolem místa: [{ x, z, r, k }], k = jak dobře kryjí */
export function foliage(world, x, z, r = FOLIAGE) {
  const map = world.map, out = [];
  if (map?.bushes) {
    if (!map.bushGrid) { const g = map.bushGrid = new Map(); for (const b of map.bushes) { const k = `${Math.floor(b.x / 16)},${Math.floor(b.z / 16)}`; if (!g.has(k)) g.set(k, []); g.get(k).push(b); } }
    const c = (v) => Math.floor(v / 16); for (let i = c(x - r); i <= c(x + r); i++) for (let j = c(z - r); j <= c(z + r); j++) for (const b of map.bushGrid.get(`${i},${j}`) || []) if (Math.hypot(b.x - x, b.z - z) < r) out.push({ x: b.x, z: b.z, r: 0.6 + b.s * 0.95, k: b.s > 1.6 ? 0.8 : 0.35 });
  }
  world.collision.query(x, z, r, (c) => { if (c.tree && c.active !== false && Math.hypot(c.x - x, c.z - z) < r) out.push({ x: c.x, z: c.z, r: 1.7, k: 0.45 }); });
  return out;
}

/** Kolik porostu stojí mezi tankem a pozorovatelem ve směru (ux, uz); 0 = nic, 2,5 = víc už nepomůže */
export function coverOf(t, world, ux, uz) {
  let F = t.foliage; if (!F || Math.hypot(F.x - t.pos.x, F.z - t.pos.z) > 1 || world.time - F.t > 2 || F.world !== world) F = t.foliage = { x: t.pos.x, z: t.pos.z, t: world.time || 0, world, list: foliage(world, t.pos.x, t.pos.z) };
  let s = 0; for (const b of F.list) { const x = b.x - t.pos.x, z = b.z - t.pos.z, along = x * ux + z * uz; if (along > -1.5 && Math.abs(x * uz - z * ux) < b.r) s += b.k; }
  return Math.min(2.5, s);
}

/** Z jaké dálky je teď tank vidět ze směru (ux, uz) */
export function spotRange(t, match, ux, uz) {
  match.world.time = match.time;
  const flash = match.time - (t.firedAt ?? -99) < FLASH, moving = 0.75 + 0.25 * Math.min(1, Math.abs(t.speed) / 3);
  const cover = 0.68 ** (coverOf(t, match.world, ux, uz) * (flash ? 0.3 : 1));
  return Math.min(SPOT_MAX, (t.boss ? SPOT_MAX : spotBase(t.config)) * (flash ? 1.35 : moving) * cover) * match.weather.view;
}

/** Je tank ve směru (ux, uz) za kouřem? */
export const veiled = (t, match, ux, uz) => smoked(match.clouds, match.time, t.pos, { x: t.pos.x + ux * 40, y: t.pos.y, z: t.pos.z + uz * 40 });

/** Vidí pozorovatel tank? skill = bystrost posádky (1 = nejlepší), trees = kolik stromů v cestě ještě nevadí */
export function sees(eye, t, match, skill = 1, trees = 6) {
  const o = eye.gunPivot(_o); o.y += 0.7; _d.copy(t.pos); _d.y += t.config.dims.height * 0.75; _d.sub(o);
  const dist = _d.length(); if (dist > SPOT_MAX * match.weather.view) return false;
  const h = Math.hypot(_d.x, _d.z) || 1; if (dist > NEAR && dist > spotRange(t, match, -_d.x / h, -_d.z / h) * skill) return false;
  if (dist > 12 && smoked(match.clouds, match.time, o, t.pos)) return false; // kouřová clona
  _d.divideScalar(dist); const r = match.world.collision.raycast(o, _d, dist - 2, { trees: 'count', step: 2.5 });
  return r.type === null && (r.trees < trees || dist < 50); // hustý les skryje úplně, zblízka však nepomůže
}
