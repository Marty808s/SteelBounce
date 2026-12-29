// Doladění rozměrů podle skutečných předloh: w = šířka korby, l = délka korby, g = délka hlavně (násobky proti modelu).
// Jedno místo pro model, zásahovou plochu i ústí děla, takže se nemůžou rozejít.
const FIT = {
  sturmwind: { g: 0.82 }, donner: { g: 0.88 }, koloss: { g: 1.14 },
  utes: { w: 0.9, g: 0.93 }, kopjo: { g: 0.77 }, buran: { g: 0.86 },
  bison: { w: 0.92, l: 1.03 }, coyote: { w: 1.1, l: 1.04, g: 1.38 }, kodiak: { w: 0.92, l: 1.1, g: 0.93 }, titan: { g: 1.12 }, rattler: { l: 1.05, g: 0.92 }, thunder: { l: 1.08 },
  wren: { l: 0.92 }, kestrel: { g: 0.76 }, lancer: { g: 0.74 }, warden: { l: 1.07, g: 0.96 }, bulwark: { w: 0.92, l: 1.12 }, longbow: { g: 0.8 }, dreadnought: { l: 1.04, w: 0.95, g: 0.62 },
  rys: { w: 0.88, l: 0.9, g: 0.56 },
};
/** Upraví konfiguraci; model si úpravu přečte z `config.fit` */
export function fitted(c) {
  const f = FIT[c.id]; if (!f) return c; const { w = 1, l = 1, g = 1 } = f, r = (v) => Math.round(v * 1000) / 1000;
  c.fit = { w, l, g }; c.dims.width = r(c.dims.width * w); c.dims.length = r(c.dims.length * l); c.turret.pivot = [c.turret.pivot[0], c.turret.pivot[1], r(c.turret.pivot[2] * l)]; c.gun.length = r(c.gun.length * g);
  const h = c.hitbox.hull; h.w = r(h.w * w); h.l = r(h.l * l); if (h.z) h.z = r(h.z * l); return c;
}
