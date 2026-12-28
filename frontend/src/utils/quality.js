// Předvolby grafiky.
export const QUALITY = {
  low: { name: 'Nízká', pixel: 0.8, shadow: 1024, shadowRange: 55, grass: 0, grassRange: 30, treeNear: 40, particles: 0.5 },
  medium: { name: 'Střední#grafika', pixel: 1, shadow: 2048, shadowRange: 65, grass: 16000, grassRange: 38, treeNear: 70, particles: 0.8, trace: 2048 },
  high: { name: 'Vysoká', pixel: 1.5, shadow: 2048, shadowRange: 75, grass: 42000, grassRange: 55, treeNear: 105, particles: 1, post: true, trace: 2048 },
  // vše na maximum: hloubka povrchů, paprsky a mlha, odrazy, stíny mraků, rozmazání pohybu
  ultra: { name: 'Ultra', pixel: 2, shadow: 4096, shadowRange: 95, grass: 76000, grassRange: 68, treeNear: 130, particles: 1.5, post: true, trace: 4096, ultra: true },
};

/** Pružné rozlišení: při nízkých FPS ubere po desetině až na 70 %, po klidné době zase přidá. Volá se 2x za sekundu. */
export function adaptScale(s, fps) {
  if (fps < 52) { s.low = (s.low || 0) + 1; s.ok = 0; } else { s.low = 0; s.ok = fps >= 58 ? (s.ok || 0) + 1 : 0; }
  if (s.low >= 3 && s.scale > 0.7) { s.scale = Math.round((s.scale - 0.1) * 10) / 10; s.low = 0; s.wait = Math.min(120, (s.wait || 10) * 2); } // po každém propadu čeká na návrat déle, aby obraz neskákal
  else if (s.ok >= (s.wait || 20) && s.scale < 1) { s.scale = Math.round((s.scale + 0.1) * 10) / 10; s.ok = 0; }
  return s.scale;
}
