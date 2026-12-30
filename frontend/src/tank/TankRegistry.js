// Registr tanků. Nový tank = soubor v configs/, model v models/ a řádek zde a v models/index.js.
// Místo ve výzkumném stromu určuje konfigurace: nation, tier, parent a price.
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
import { CUPOLAS } from './configs/cupolas.js';
import obri from './configs/obri.js';
import premium from './configs/premium.js';

export const TANKS = [vosa, rys, boure, kladivo, hradba, ...nemecko, ...sssr, ...usa, ...britanie, ...doplnky, ...obri, ...premium].map(fitted);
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
/** Soupeři podobného stupně: up = o kolik stupňů smějí být výš */
export const tanksAround = (tier, up = 1) => TREE.filter((t) => t.tier <= tier + up && t.tier >= tier - 1);
