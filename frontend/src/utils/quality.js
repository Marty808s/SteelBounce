// Předvolby grafiky.
// pixel = nejvyšší hustota bodů (víc, než má monitor, se nekreslí), detail = od jaké dálky se ubírají drobnosti tanků (větší číslo = dřív)
export const QUALITY = {
  low: { name: 'Nízká', pixel: 1.25, detail: 3.2, shadow: 1024, shadowRange: 55, grass: 0, grassRange: 30, treeNear: 40, particles: 0.5 },
  medium: { name: 'Střední#grafika', pixel: 1.5, sharp: true, detail: 1.9, shadow: 2048, shadowRange: 65, grass: 16000, grassRange: 38, treeNear: 70, particles: 0.8, trace: 2048 },
  high: { name: 'Vysoká', pixel: 1.5, shadow: 2048, shadowRange: 75, grass: 42000, grassRange: 55, treeNear: 105, particles: 1, post: true, detail: 1, trace: 2048 },
  // vše na maximum: hloubka povrchů, paprsky a mlha, odrazy, stíny mraků, rozmazání pohybu
  ultra: { name: 'Ultra', pixel: 2, shadow: 4096, shadowRange: 95, grass: 76000, grassRange: 68, treeNear: 130, particles: 1.5, post: true, detail: 1, trace: 4096, ultra: true },
};

/**
 * Pružné rozlišení, volá se 2x za sekundu. Při nízkých FPS ubere po desetině až na 70 %, po klidné době zase přidá.
 * max > 1 (Ultra): když je výkonu nazbyt, kreslí se jemněji, než má monitor, a obraz je ostřejší. Jakmile to ubere FPS, vrátí se zpět.
 */
export function adaptScale(s, fps, max = 1) {
  s.peak = Math.max((s.peak || 0) * 0.9995, fps);
  if (s.scale > max) s.scale = max;
  if (s.scale > 1 || (s.scale === 1 && max > 1 && fps >= 58)) {
    if (s.scale > 1 && fps < s.peak * 0.88) { s.drop = (s.drop || 0) + 1; s.calm = 0; if (s.drop >= 3) { s.scale = Math.round((s.scale - 0.1) * 10) / 10; s.drop = 0; s.hold = Math.min(240, (s.hold || 6) * 4); } }
    else { s.drop = 0; s.calm = (s.calm || 0) + 1; if (s.calm >= (s.hold || 6) && fps >= s.peak * 0.94 && s.scale < max) { s.scale = Math.round(Math.min(max, s.scale + 0.1) * 10) / 10; s.calm = 0; } }
    return s.scale;
  }
  if (fps < 52) { s.low = (s.low || 0) + 1; s.ok = 0; } else { s.low = 0; s.ok = fps >= 58 ? (s.ok || 0) + 1 : 0; }
  if (s.low >= 3 && s.scale > 0.7) { s.scale = Math.round((s.scale - 0.1) * 10) / 10; s.low = 0; s.wait = Math.min(120, (s.wait || 10) * 2); } // po každém propadu čeká na návrat déle, aby obraz neskákal
  else if (s.ok >= (s.wait || 20) && s.scale < 1) { s.scale = Math.round((s.scale + 0.1) * 10) / 10; s.ok = 0; }
  return s.scale;
}
