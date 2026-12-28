// Vylepšení tanků. Čistá funkce: ze základní konfigurace a stupňů vyrobí upravenou kopii.
// Simulace o výzkumu nic neví, dostane jen hotové hodnoty (vhodné i pro budoucí server).
export const MAX_STEP = 3;
export const UPGRADES = {
  gun: { name: 'Dělo', effect: 'poškození a průbojnost', apply: (c, l) => { c.gun.damage = Math.round(c.gun.damage * (1 + 0.05 * l)); c.gun.penetration = Math.round(c.gun.penetration * (1 + 0.04 * l)); } },
  loader: { name: 'Nabíjení', effect: 'kratší doba nabíjení', apply: (c, l) => { c.gun.reload = +(c.gun.reload * (1 - 0.06 * l)).toFixed(2); } },
  armor: { name: 'Pancíř', effect: 'životy a tloušťka pancíře', apply: (c, l) => { c.stats.hp = Math.round(c.stats.hp * (1 + 0.05 * l)); for (const p of [c.armor.hull, c.armor.turret]) for (const k in p) p[k] = Math.round(p[k] * (1 + 0.05 * l)); } },
  engine: { name: 'Motor', effect: 'rychlost, zrychlení a zatáčení', apply: (c, l) => { c.stats.speed *= 1 + 0.04 * l; c.stats.reverse *= 1 + 0.05 * l; c.stats.accel *= 1 + 0.08 * l; c.stats.turnRate *= 1 + 0.04 * l; } },
  sight: { name: 'Zaměřovač', effect: 'přesnost, míření a otáčení věže', apply: (c, l) => { c.gun.dispersion *= 1 - 0.08 * l; c.gun.aimTime *= 1 - 0.08 * l; c.turret.traverse *= 1 + 0.05 * l; } },
};
export function applyUpgrades(config, steps = {}) {
  const c = structuredClone(config);
  for (const [k, u] of Object.entries(UPGRADES)) { const l = Math.max(0, Math.min(MAX_STEP, steps[k] | 0)); if (l) u.apply(c, l); }
  return c;
}
