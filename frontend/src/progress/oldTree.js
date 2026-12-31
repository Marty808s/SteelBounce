// Převod postupu ze staré výroby (5 sérií) na novou (8 stupňů). Hráči nesmí nic ztratit:
// tanky, ocel i vylepšení zůstanou, zkušenosti se přepočítají tak, aby měl tank stejnou úroveň i stejný kus cesty k další.
// Starý strom je tu napevno opsaný, už se nemění.
const OLD_XP = [0, 1, 1.6, 2.4, 3.2, 4.2], LEVELS = [0, 600, 1800, 3600, 6200];
/** tank: [stará série, předchůdce, druhý předchůdce] */
const OLD = {
  vosa: [1], rys: [2, 'vosa'], vichr: [2, 'vosa'], cep: [2, 'vosa'], kroupa: [2, 'vosa'], boure: [3, 'vichr', 'rys'], kladivo: [3, 'cep', 'rys'], tvrz: [3, 'vichr'], krupobiti: [3, 'kroupa'], hradba: [4, 'tvrz', 'boure'], bivoj: [5, 'hradba'], jantar: [3],
  spatz: [1], habicht: [2, 'spatz'], dogge: [2, 'spatz'], schutze: [2, 'spatz'], hagel: [2, 'spatz'], sturmwind: [3, 'dogge'], eber: [3, 'dogge'], lanze: [3, 'schutze'], frettchen: [3, 'dogge'], gewitter: [3, 'hagel'], donner: [4, 'eber'], koloss: [5, 'donner'], saphir: [3],
  zajac: [1], veter: [2, 'zajac'], volk: [2, 'zajac'], kopjo: [2, 'zajac'], grom: [2, 'zajac'], sokol: [3, 'volk'], medved: [3, 'volk'], buran: [3, 'volk'], sekira: [3, 'kopjo'], vulkan: [3, 'grom'], utes: [4, 'medved'], taran: [5, 'utes'], rubin: [4],
  cricket: [1], coyote: [2, 'cricket'], bison: [2, 'cricket'], rattler: [2, 'cricket'], thunder: [2, 'cricket'], maverick: [3, 'bison'], kodiak: [3, 'bison'], viper: [3, 'rattler'], avalanche: [3, 'thunder'], titan: [4, 'kodiak'], snapper: [5, 'titan'], topaz: [2],
  wren: [1], kestrel: [2, 'wren'], lancer: [2, 'wren'], fletcher: [2, 'wren'], tempest: [2, 'wren'], warden: [3, 'lancer'], bulwark: [3, 'lancer'], longbow: [3, 'fletcher'], leviathan: [3, 'tempest'], sovereign: [4, 'bulwark'], dreadnought: [5, 'sovereign'], opal: [2],
};
/** Tehdejší ceny */
const OLD_PRICE = { bivoj: 190000, koloss: 195000, taran: 192000, snapper: 190000, dreadnought: 188000, buran: 48000, frettchen: 46000, coyote: 13000, bison: 15000, maverick: 44000, kodiak: 47000, titan: 97000, rattler: 14000, viper: 47000, thunder: 16000, avalanche: 50000, boure: 42000, veter: 13000, volk: 15000, sokol: 44000, medved: 47000, utes: 96000, kopjo: 13500, sekira: 46000, grom: 16000, vulkan: 49000, rys: 14000, kroupa: 16500, vichr: 15000, cep: 14000, tvrz: 47000, krupobiti: 50000, kestrel: 13000, lancer: 15000, warden: 45000, bulwark: 47500, sovereign: 98000, fletcher: 14500, longbow: 46500, tempest: 16000, leviathan: 51000, kladivo: 46000, habicht: 13000, dogge: 15000, sturmwind: 45000, eber: 48000, donner: 98000, schutze: 14000, lanze: 47000, hagel: 16000, gewitter: 50000, hradba: 95000 };
/** Číslo podoby výroby, ukládá se k postupu */
export const TREE_VERSION = 8;

/** Zkušenosti v nové stupnici; need(úroveň) = kolik jich tank potřebuje dnes */
function convertXp(xp, tier, need) {
  const old = LEVELS.map((v) => Math.round(v * OLD_XP[tier])); let l = 0; while (l < old.length - 1 && xp >= old[l + 1]) l++;
  if (l === old.length - 1) return need(l + 1) + Math.round((xp - old[l]) * need(l + 1) / old[l]);
  const a = need(l + 1), b = need(l + 2); return Math.min(b - 1, a + Math.round((xp - old[l]) / (old[l + 1] - old[l]) * (b - a)));
}

/**
 * Upraví převzatý postup na místě. parentOf(id) = dnešní předchůdce, xpFor(id, úroveň) = dnešní potřeba.
 * Tanky, které už měl odemčené, si pořád koupí za starou cenu (`deal`), šetřil přece na ni.
 * Kdo měl rozdělanou cestu, která dnes už nevede (třeba z těžkého tanku na stíhač), může ji dokončit: zapíše se do `via`.
 */
export function convert(data, parentOf, xpFor, openLevel) {
  const via = {}, deal = [];
  for (const [id, t] of Object.entries(data.tanks)) if (OLD[id]) t.xp = convertXp(t.xp, OLD[id][0], (l) => xpFor(id, l));
  for (const [id, [, ...from]] of Object.entries(OLD)) { const open = from.filter((p) => data.tanks[p] && p !== parentOf(id)); if (!data.tanks[id] && open.length) via[id] = open; if (!data.tanks[id] && from.some((p) => data.tanks[p] && data.tanks[p].xp >= xpFor(p, openLevel))) deal.push(id); }
  if (Object.keys(via).length) data.via = via; if (deal.length) data.deal = deal; data.tree = TREE_VERSION; return data;
}
/** Rozdělané staré cesty převezme jen tehdy, když mohly opravdu vzniknout */
export const cleanVia = (via, owns) => Object.fromEntries(Object.entries(via && typeof via === 'object' ? via : {}).filter(([id]) => OLD[id] && !owns(id)).map(([id, l]) => [id, OLD[id].slice(1).filter((p) => Array.isArray(l) && l.includes(p) && owns(p))]).filter(([, l]) => l.length));
export const cleanDeal = (deal, owns) => (Array.isArray(deal) ? Object.keys(OLD_PRICE).filter((id) => deal.includes(id) && !owns(id)) : []);
export const oldPrice = (id) => OLD_PRICE[id] ?? Infinity;
