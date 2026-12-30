// Předvolby grafiky.
// pixel = nejvyšší hustota bodů (víc, než má monitor, se nekreslí), detail = od jaké dálky se ubírají drobnosti tanků (větší číslo = dřív)
export const QUALITY = {
  low: { name: 'Nízká', pixel: 1.25, detail: 3.2, shadow: 1024, shadowRange: 55, grass: 0, grassRange: 30, treeNear: 26, rock: 2, decor: 0.4, particles: 0.5 },
  medium: { name: 'Střední#grafika', pixel: 1.5, sharp: true, detail: 1.9, shadow: 2048, shadowRange: 65, grass: 16000, grassRange: 38, far: [15000, 115], haze: [39000, 230], treeNear: 70, rock: 5, decor: 0.7, particles: 0.8, trace: 2048 },
  high: { name: 'Vysoká', pixel: 1.5, shadow: 2048, shadowRange: 75, grass: 42000, grassRange: 55, far: [36000, 175], haze: [54000, 280], treeNear: 105, rock: 8, particles: 1, post: true, detail: 1, trace: 2048 },
  // vše na maximum: hloubka povrchů, paprsky a mlha, odrazy, stíny mraků, rozmazání pohybu
  ultra: { name: 'Ultra', pixel: 2, shadow: 4096, shadowRange: 95, grass: 76000, grassRange: 68, far: [70000, 240], haze: [75000, 300], treeNear: 130, rock: 11, particles: 1.5, post: true, detail: 1, trace: 4096, ultra: true },
};

// rock = jemnost kamenů, decor = podíl stromů v kulise za hranicí mapy (na hru vliv nemají)
// grass, far, haze = [počet trsů, dosah v metrech]: hustá tráva u tanku, řidší do dálky, hrubé trsy až k obzoru
/**
 * Dohled z nastavení: view (0,5 až 2,5) = kam až sahá tráva, podrobné stromy a drobnosti na tancích,
 * near (m) = do jaké vzdálenosti je tráva hustá a ostrá, last = kolikrát déle vydrží kouř, oheň, trosky a stopy
 */
export function qualityOf(s) {
  const q = QUALITY[s.quality] || QUALITY.medium, v = Math.min(2.5, Math.max(0.5, s.view || 1)), R = Math.min(120, Math.max(20, s.near || q.grassRange)), k = R / q.grassRange;
  // počet trsů roste s plochou, aby delší dohled trávu neředil
  const grow = ([n, r], to, max) => [Math.min(max, Math.round(n * (to / r) ** 2)), to], far = q.far && grow(q.far, Math.max(q.far[1] * (1 + (v - 1) * 0.25), R * 1.7), 150000), haze = q.haze && grow(q.haze, Math.min(750, Math.max(q.haze[1] * v, far[1] * 1.15)), 300000);
  return { ...q, view: v, shadowRange: q.shadowRange * (1 + (v - 1) * 0.3), last: Math.min(4, Math.max(0.5, s.last || 1)), grass: Math.min(200000, Math.round(q.grass * k * k)), grassRange: R, far, haze, treeNear: q.treeNear * v, detail: q.detail / v };
}
/** Kam až sahá tráva (m), pro posuvník v nastavení */
export const reachOf = (s) => { const q = qualityOf(s); return Math.round(q.haze?.[1] || q.treeNear); };

/**
 * Pružné rozlišení, volá se 2x za sekundu. Při nízkých FPS ubere po desetině až na 70 %, po klidné době zase přidá.
 * max > 1 (Ultra): když je výkonu nazbyt, kreslí se jemněji, než má monitor, a obraz je ostřejší. Jakmile to ubere FPS, vrátí se zpět.
 */
export function adaptScale(s, fps, max = 1) {
  s.peak = Math.max((s.peak || 0) * 0.9995, fps);
  if (s.scale > max) s.scale = max;
  if (s.scale > 1 || (s.scale === 1 && max > 1 && fps >= 58)) {
    if (s.scale > 1 && fps < Math.min(s.peak * 0.88, 105)) { s.drop = (s.drop || 0) + 1; s.calm = 0; if (s.drop >= 3) { s.scale = Math.round((s.scale - 0.1) * 10) / 10; s.drop = 0; s.hold = Math.min(240, (s.hold || 6) * 4); } }
    else { s.drop = 0; s.calm = (s.calm || 0) + 1; if (s.calm >= (s.hold || 6) && fps >= Math.min(s.peak * 0.94, 115) && s.scale < max) { s.scale = Math.round(Math.min(max, s.scale + 0.1) * 10) / 10; s.calm = 0; } }
    return s.scale;
  }
  if (fps < 52) { s.low = (s.low || 0) + 1; s.ok = 0; } else { s.low = 0; s.ok = fps >= 58 ? (s.ok || 0) + 1 : 0; }
  if (s.low >= 3 && s.scale > 0.7) { s.scale = Math.round((s.scale - 0.1) * 10) / 10; s.low = 0; s.wait = Math.min(120, (s.wait || 10) * 2); } // po každém propadu čeká na návrat déle, aby obraz neskákal
  else if (s.ok >= (s.wait || 20) && s.scale < 1) { s.scale = Math.round((s.scale + 0.1) * 10) / 10; s.ok = 0; }
  return s.scale;
}
