// Kouřové granáty: clona před tankem, přes kterou nikdo nikoho neodhalí. Střela jí proletí.
// Mraky vznikají z jediné události, takže je server i všichni hráči mají na stejném místě.
export const SMOKES = 2; // granátů na bitvu
export const SMOKE_WAIT = 4; // nejkratší odstup mezi nimi (s)
export const SMOKE_TIME = 14; // jak dlouho clona drží (s)
const R = 4.8, AHEAD = 13, FAN = [-0.86, -0.43, 0, 0.43, 0.86];

/** Pět mraků ve vějíři ve směru a */
export function smokeClouds(field, x, z, a, time) {
  return FAN.map((d, i) => { const cx = x + Math.sin(a + d) * AHEAD, cz = z + Math.cos(a + d) * AHEAD; return { x: cx, y: field.heightAt(cx, cz), z: cz, r: R, from: time + 0.25 + Math.abs(i - 2) * 0.12, until: time + SMOKE_TIME }; });
}
/** Jak je mrak velký: rychle naroste, ke konci řídne (0 až 1) */
export const cloudSize = (c, time) => Math.max(0, Math.min(1, (time - c.from) / 1.1, (c.until - time) / 2.5));

/** Stojí mezi body a a b kouř? */
export function smoked(clouds, time, a, b) {
  if (!clouds?.length) return false; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1e-6;
  for (const c of clouds) {
    const r = c.r * cloudSize(c, time) * 0.9; if (r < 1) continue;
    const k = Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / l2)), y = a.y + (b.y - a.y) * k - c.y;
    if (Math.hypot(a.x + dx * k - c.x, a.z + dz * k - c.z) < r && y < c.r * 1.1) return true;
  }
  return false;
}
