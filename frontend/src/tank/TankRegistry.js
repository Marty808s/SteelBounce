// Registr tanků. Nový tank = soubor v configs/, model v models/ a řádek zde a v models/index.js.
// Stupeň, předchůdce a cenu určuje ranks.js.
import vosa from './configs/vosa.js';
import rys from './configs/rys.js';
import boure from './configs/boure.js';
import kladivo from './configs/kladivo.js';
import hradba from './configs/hradba.js';
import nemecko from './configs/nemecko.js';
import sssr from './configs/sssr.js';
import usa from './configs/usa.js';
import britanie from './configs/britanie.js';
import doplnky from './configs/doplnky.js';
import { fitted } from './fit.js';
import { ranked, TIERS } from './ranks.js';
import { CUPOLAS } from './configs/cupolas.js';
import obri from './configs/obri.js';
import premium from './configs/premium.js';

export const TANKS = [vosa, rys, boure, kladivo, hradba, ...nemecko, ...sssr, ...usa, ...britanie, ...doplnky, ...obri, ...premium].map(fitted).map(ranked);
for (const t of TANKS) if (CUPOLAS[t.id]) { const [node, x, y, z, w, h, l] = CUPOLAS[t.id]; t.hitbox.cupola = { node, x, y, z, w, h, l }; }
/** Tanky z výzkumného stromu a prémiové tanky za zlaťáky */
export const TREE = TANKS.filter((t) => !t.premium), PREMIUM = TANKS.filter((t) => t.premium);
export const NATIONS = { cs: { name: 'Československo' }, de: { name: 'Německo' }, su: { name: 'SSSR' }, us: { name: 'USA' }, gb: { name: 'Británie' } };
const byId = new Map(TANKS.map((t) => [t.id, t]));
export function getTank(id) {
  const t = byId.get(id);
  if (!t) throw new Error(`Neznámý tank: ${id}`);
  return t;
}
/** Tanky mezi dvěma stupni včetně */
export const tanksBetween = (lo, hi) => TREE.filter((t) => t.tier >= lo && t.tier <= hi);
/**
 * Rozsah stupňů pro bitvu hráče: nejvýš 2 stupně mezi nejslabším a nejsilnějším tankem.
 * up = o kolik smějí být soupeři výš (0 = jen stejně silní a slabší), rnd = náhodné číslo 0 až 1
 */
export function tierSpan(tier, up = 1, rnd = 0.5) {
  const lo = tier - (!up || rnd < 0.25 ? 2 : rnd < 0.75 ? 1 : 0); if (!up) return [Math.max(1, lo), tier];
  const a = Math.max(1, Math.min(TIERS - 2, lo)); return [a, a + 2];
}
/** Tank stejného druhu, který se vejde do rozsahu; když tam žádný není, nejbližší */
export function fitTank(id, [lo, hi]) {
  const t = getTank(id), off = (q) => Math.max(lo - q.tier, q.tier - hi, 0); if (!off(t)) return id;
  return TREE.filter((q) => q.type === t.type).sort((a, b) => off(a) - off(b) || Math.abs(a.tier - t.tier) - Math.abs(b.tier - t.tier) || (a.nation === t.nation ? -1 : 0) - (b.nation === t.nation ? -1 : 0))[0].id;
}
/** Online: dvojice stupňů, které jezdí spolu (1 a 2, 3 a 4, …). Vrací nižší z nich */
export const tierBand = (tier) => tier - (tier + 1) % 2;
