// Výroba: který tank je na kterém stupni (1 až 8) a ve kterém řádku. Jediné místo, kde se to mění.
// V řádku je každý druh sám, pořadí určuje stupeň. Předchůdce a cena se dopočítají, prázdné stupně se zaplatí s dalším tankem.
export const TIERS = 8;
/** Společný začátek každé země */
export const START = { cs: 'vosa', de: 'spatz', su: 'zajac', us: 'cricket', gb: 'wren' };
/** stupeň a doladění síly proti zápisu v configs: [životy, poškození, průbojnost, pancíř] */
export const ROWS = {
  cs: { light: { rys: 2 }, medium: { vichr: 3, boure: 6 }, heavy: { tvrz: 5, hradba: 7, bivoj: 8 }, td: { cep: 4, kladivo: 6 }, spg: { kroupa: 3, krupobiti: 6 } },
  de: { light: { habicht: 4 }, medium: { dogge: 3, sturmwind: 6 }, heavy: { eber: 5, donner: 7, koloss: 8 }, td: { schutze: 3, frettchen: 4, lanze: 6 }, spg: { hagel: 3, gewitter: 5, grobian: 7 } },
  su: { light: { veter: 3 }, medium: { volk: 3, sokol: 6 }, heavy: { medved: 5, buran: 6, utes: 7, taran: 8 }, td: { kopjo: 2, sekira: 5 }, spg: { grom: 2, vulkan: 6 } },
  us: { light: { coyote: 4 }, medium: { bison: 3, maverick: 5, condor: 7 }, heavy: { kodiak: 5, titan: 7 }, td: { rattler: 3, viper: 6, snapper: 8 }, spg: { thunder: 3, avalanche: 5 } },
  gb: { light: { kestrel: 2 }, medium: { lancer: 4, warden: 6 }, heavy: { bulwark: 5, sovereign: 7, dreadnought: 8 }, td: { fletcher: 3, longbow: 5 }, spg: { tempest: 2, leviathan: 6 } },
};
export const PREMIUM_TIER = { topaz: 3, opal: 3, saphir: 5, jantar: 6, rubin: 7 };
const TUNE = {
  rys: [0.85, 0.85, 0.92], kopjo: [1.15], kestrel: [0.9, 0.92, 0.93], grom: [0.95, 0.86], tempest: [0.95, 0.92],
  frettchen: [0.9, 0.86, 0.95], lancer: [1.12, 1.08, 1.1, 1.1], coyote: [1.16, 1.1, 1.1, 1.1], habicht: [1.2, 1.14, 1.08, 1.1], cep: [1.28, 1.14, 1.1, 1.1],
  maverick: [1.08, 1.06, 1.02], longbow: [1.12, 1.06], medved: [1.04, 1.07, 1.06], bulwark: [0.97, 0.96],
  boure: [1.18, 1.11, 1.09, 1.1], sturmwind: [1.18, 1.11, 1.06, 1.08], sokol: [1.14, 1.08, 1.08, 1.06], warden: [1.17, 1.12, 1.07, 1.1], jantar: [1.14, 1.1, 1.08, 1.08],
  kladivo: [1.18, 1.05, 1, 1.08], viper: [1.08, 1.05, 1.02], lanze: [1.2, 1.08, 1.04, 1.1], buran: [1.12, 1, 1.12, 1.08], krupobiti: [1.1, 1.08, 1.06], vulkan: [1.08, 1.03, 1.04], leviathan: [1.06, 1.04, 1.04],
  hradba: [1.03, 1.03, 1.03], donner: [1.02, 1.05], koloss: [0.94, 0.95],
};

/** Kolik oceli stojí celá cesta od začátku na daný stupeň, v každém řádku stejně */
export const ROAD = [0, 0, 5500, 17000, 35000, 65000, 135000, 260000, 470000];

/** Doplní tanku stupeň, předchůdce, cenu a doladěnou sílu */
export function ranked(t) {
  t.parent = null; t.price = 0;
  if (t.premium) t.tier = PREMIUM_TIER[t.id];
  else if (START[t.nation] === t.id) t.tier = 1;
  else {
    const row = ROWS[t.nation][t.type]; t.tier = row[t.id]; if (!t.tier) throw new Error(`Tank ${t.id} nemá místo ve výrobě`);
    const before = Object.entries(row).filter(([, k]) => k < t.tier).sort((a, b) => b[1] - a[1])[0]; t.parent = before?.[0] ?? START[t.nation]; t.price = ROAD[t.tier] - ROAD[before?.[1] ?? 1];
  }
  const [hp = 1, damage = 1, pen = 1, armor = 1] = TUNE[t.id] || []; t.stats.hp = Math.round(t.stats.hp * hp / 10) * 10; t.gun.damage = Math.round(t.gun.damage * damage); t.gun.penetration = Math.round(t.gun.penetration * pen);
  if (armor !== 1) for (const p of [t.armor.hull, t.armor.turret]) for (const k in p) p[k] = Math.round(p[k] * armor);
  if (t.gun.splash) t.gun.splash = (5.6 + t.tier * 0.65) * (t.gun.blast || 1); return t;
}
