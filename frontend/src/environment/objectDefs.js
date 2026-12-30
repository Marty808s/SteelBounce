// Definice statických objektů: kolizní tvary v lokálních souřadnicích.
// Vzhled je oddělený v Buildings.js, takže simulace ho nepotřebuje.
// Ničení:
//   breakable – drobnost, kterou tank rozdrtí skoro při dotyku; větší číslo = víc odporu a zpomalení
//   pieces    – pevnější stavba po částech; číslo je rychlost (m/s), při které ji prorazí 30t tank
//   tough     – lehký tank se do ní musí opřít nebo rozjet, těžký ji skoro necítí
//   collapse  – budova (jen když HOUSES_FALL): vydrží `hp` bodů poškození, pak se změní v ruinu (`ram` = projede ji těžký tank)
// Co nemá nic z toho, zničit nejde: kostel, bunkr, hradby, hangár, kontejner, zátaras, ježek, vrak.
// shot – přesnější tvar jen pro střely, zaměřovač a výhled (jízda dál počítá s boxes / circle)
// box: [střed x, střed z, šířka, hloubka, výška, spodek=0]
/** Celé domy stojí, i když do nich tank narazí nebo střílí: jsou to stálé kryty. true = zase se po poškození `collapse.hp` zřítí. */
export const HOUSES_FALL = false;
/** Šikmá střecha pro střely a míření: zeď po okap a nad ní schůdky podle sklonu, takže vedle hřebene nestojí neviditelná zeď */
const pitched = (w, eave, ridge, d, z = 0, turned = false, n = 7) => [[w, eave + 0.1], ...Array.from({ length: n }, (_, i) => [w * (1 - (i + 0.5) / n), eave + 0.15 + (ridge - eave) * (i + 1) / n])].map(([k, h]) => (turned ? [0, z, d, k, h] : [0, z, k, d, h]));
export const OBJECTS = {
  house: { pad: 8, w: 8, d: 10, boxes: [[0, 0, 8, 10, 5.4]], shot: pitched(7.8, 3.3, 6.6, 9.8), collapse: { hp: 750, mat: 'brick' } },
  farmhouse: { pad: 10, w: 7.5, d: 15, boxes: [[0, 0, 7.5, 15, 5]], shot: pitched(7.3, 3, 6.2, 14.8), collapse: { hp: 850, mat: 'brick' } },
  shed: { pad: 0, w: 4.4, d: 5.4, boxes: [[0, 0, 4, 5, 2.7]], shot: pitched(4, 2.1, 2.95, 5, 0, false, 3), breakable: 5, tough: true, hp: 90 },
  barn: { pad: 10, w: 10, d: 16, boxes: [[0, 0, 10, 16, 6]], shot: pitched(9.9, 3.9, 7.4, 15.9), collapse: { hp: 450, mat: 'wood', ram: 5 } },
  church: { pad: 13, w: 9, d: 18, boxes: [[0, 2, 9, 15, 8], [0, -8, 5.4, 5.4, 18]], shot: [...pitched(8.8, 6.2, 11, 14.8, 2), [0, -8, 5.4, 5.4, 18]] },
  ruin: { pad: 8, w: 9, d: 11, boxes: [[-4.3, 0, 0.5, 11, 3.6], [0, -5.3, 9, 0.5, 4.2], [4.3, -3.2, 0.5, 4.6, 2.6], [2.6, 5.3, 3.8, 0.5, 2]], pieces: 6.5, tough: true, hp: 60 },
  bunker: { pad: 7, w: 9, d: 7, boxes: [[0, 0, 9, 7, 2.7]] },
  tower: { pad: 4, w: 4, d: 4, boxes: [[0, 0, 3.4, 3.4, 9.5]], pieces: 5, hp: 60, fall: 'lie' },
  tenement: { pad: 11, w: 11, d: 16, boxes: [[0, 0, 11, 16, 11.4]], shot: pitched(10.9, 10.4, 13.8, 15.9), collapse: { hp: 1300, mat: 'brick' } },
  townhall: { pad: 15, w: 18, d: 14, boxes: [[0, 0, 18, 14, 10.5], [0, 7.6, 5.4, 5.4, 21]], shot: [...pitched(14.2, 10.3, 14.7, 18, 0, true), [0, 7.6, 5.4, 5.4, 21]] },
  factory: { pad: 20, w: 20, d: 32, boxes: [[0, 0, 20, 32, 9]] },
  chimney: { pad: 5, w: 4, d: 4, circle: 1.75, h: 26, pieces: 99, hp: 420, fall: 'shatter' },
  tram: { pad: 0, w: 2.6, d: 12, boxes: [[0, 0, 2.5, 12, 3.1]] },
  monument: { pad: 6, w: 6, d: 6, circle: 2.6, h: 5, shot: [[0, 0, 5.2, 3.4, 1.5], [0, 0, 3.4, 5.2, 1.5], [0, 0, 1.8, 1.8, 3.95], [0, 0, 0.95, 0.95, 5]] },
  lamp: { pad: 0, w: 0.6, d: 0.6, circle: 0.16, h: 5.4, breakable: 1 },
  barricade: { pad: 0, w: 6.5, d: 2, boxes: [[0, 0, 6.5, 1.7, 1.7]], breakable: 6.5, tough: true, hp: 260, shot: [[0, 0, 6.2, 1.8, 1.2], [-0.5, 0, 5, 1.6, 1.45]] },
  logs: { pad: 0, w: 5.5, d: 2.4, boxes: [[0, 0, 5.4, 2.2, 1.6]], breakable: 5, hp: 120, shot: [[0, 0, 5.1, 2.18, 0.41], [0, 0, 5.1, 1.74, 0.78], [0, 0, 5.1, 1.3, 1.15], [0, 0, 5.1, 0.86, 1.52]] },
  adobe: { pad: 7, w: 9, d: 8, boxes: [[0, 0, 9, 8, 4.2]], collapse: { hp: 600, mat: 'adobe' } },
  adobeTall: { pad: 7, w: 7, d: 7, boxes: [[0, 0, 7, 7, 7.4]], collapse: { hp: 750, mat: 'adobe' } },
  fortWall: { pad: 6, w: 16, d: 2, boxes: [[0, 0, 16, 2, 4.4]] },
  fortTower: { pad: 6, w: 6, d: 6, boxes: [[0, 0, 6, 6, 7.6]] },
  hangar: { pad: 13, w: 16, d: 20, boxes: [[-7.6, 0, 0.8, 20, 5], [7.6, 0, 0.8, 20, 5], [0, -9.7, 16, 0.6, 7.5]] },
  container: { pad: 3, w: 2.5, d: 6.1, boxes: [[0, 0, 2.5, 6.1, 2.6]] },
  barrier: { pad: 2, w: 3, d: 0.7, boxes: [[0, 0, 3, 0.7, 1]] },
  stonewall: { pad: 0, w: 8, d: 0.7, boxes: [[0, 0, 8, 0.7, 1.15]], breakable: 5, hp: 1 },
  sandbags: { pad: 2, w: 5, d: 1.2, boxes: [[0, 0, 5, 1.2, 1.1]], breakable: 5.5, hp: 220, shot: [[0, 0, 5, 0.84, 0.65], [0.2, 0, 4.7, 0.36, 0.98]] },
  hedgehog: { pad: 0, w: 1.6, d: 1.6, circle: 0.85, h: 1.3, shot: [[0, 0, 0.8, 0.8, 1.2]] },
  crates: { pad: 0, w: 2.4, d: 2, boxes: [[0, 0, 2.2, 1.6, 1.4]], breakable: 2, shot: [[0, 0, 1.9, 0.95, 0.72], [-0.3, 0, 1.4, 0.95, 0.95], [-0.18, 0, 0.75, 0.72, 1.35]] },
  haybale: { pad: 0, w: 1.6, d: 1.6, circle: 0.8, h: 1.5, breakable: 2 },
  fence: { pad: 0, w: 6, d: 0.2, boxes: [[0, 0, 6, 0.2, 1.1]], breakable: 1 },
  // les
  timber: { pad: 0, w: 8, d: 3.6, boxes: [[0, 0, 7.6, 3.2, 2.1]], shot: [[0, 0, 7.2, 3.3, 0.6], [0, 0, 7.2, 2.6, 1.18], [0, 0, 7.2, 1.95, 1.76], [0, 0, 7.2, 1.3, 2.34]] },
  log: { pad: 0, w: 9, d: 1, boxes: [[0, 0, 8.6, 0.7, 0.8]], breakable: 3.4, hp: 12 },
  stump: { pad: 0, w: 1, d: 1, boxes: [[0, 0, 0.8, 0.8, 0.6]], breakable: 2.2, hp: 8 },
  sawmill: { pad: 14, w: 12, d: 22, boxes: [...[-9.6, -3.2, 3.2, 9.6].flatMap((z) => [[-5.6, z, 0.4, 0.4, 5.2], [5.6, z, 0.4, 0.4, 5.2]]), [-3.2, 0, 1.6, 9, 1.4], [0, 0, 12.6, 22.6, 8, 5]] },
  // přístav
  quay: { pad: 0, w: 16, d: 2, boxes: [[0, 0.4, 16, 0.9, 0.42]] },
  ship: { pad: 0, w: 11, d: 62, boxes: [[0, 1, 10.4, 54, 11], [0, 29, 6, 7, 11.6], [0, -19, 9, 11, 19]] },
  crane: { pad: 0, w: 11, d: 9, boxes: [[-5, -4, 0.9, 0.9, 10], [5, -4, 0.9, 0.9, 10], [-5, 4, 0.9, 0.9, 10], [5, 4, 0.9, 0.9, 10], [0, 0, 11, 9, 15, 9.6]] },
  stack: { pad: 0, w: 5.2, d: 6.2, boxes: [[0, 0, 5.1, 6.1, 5.2]] },
  depot: { pad: 0, w: 14, d: 30, boxes: [[0, 0, 14, 30, 7.4]], shot: pitched(13.9, 5.2, 7.4, 29.9), collapse: { hp: 1100, mat: 'brick' } },
  cistern: { pad: 0, w: 14, d: 14, circle: 6.8, h: 8.6 },
  lighthouse: { pad: 0, w: 6, d: 6, circle: 2.6, h: 22 },
  wreck: { pad: 0, w: 2.8, d: 5.4, boxes: [[0, 0, 2.6, 5, 1.7]], shot: [[0, 0, 2.4, 4.6, 1.05], [0.35, 0, 1.6, 2.2, 1.5], [0.45, -0.5, 1, 0.7, 1.75]] },
};

/** Zbytky stěn po zřícené budově (lokální boxy) */
export const stubs = ({ w, d }) => [[-w / 2, d * 0.31, 0.5, d * 0.3, 1.9], [-w / 2, -d * 0.33, 0.5, d * 0.26, 1.4], [w / 2, d * 0.34, 0.5, d * 0.24, 1.3], [w / 2, -d * 0.28, 0.5, d * 0.34, 2.1], [w * 0.12, -d / 2, w * 0.42, 0.5, 1.7]];

const place = (o, y, [bx, bz, w, d, h, y0 = 0]) => {
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
  return { kind: 'box', x: o.x + bx * c + bz * s, z: o.z - bx * s + bz * c, hw: w / 2, hd: d / 2, rot: o.rot || 0, y0: y + y0 - 1, y1: y + h };
};
const addBoxes = (collision, o, y, boxes, base) => boxes.map((b, part) => collision.add({ ...base, part, ...place(o, y, b) }));
export function addColliders(collision, o, y) {
  const def = OBJECTS[o.type];
  const base = { breakable: def.breakable || def.pieces || 0, soft: !!def.breakable || !!def.tough, tough: !!def.tough, hp: def.hp || 1, ref: o.index, type: o.type };
  if (def.shot) base.shape = def.shot.map((b) => ({ ...place(o, o.top ?? y, b), cos: Math.cos(o.rot || 0), sin: Math.sin(o.rot || 0) }));
  if (def.collapse && HOUSES_FALL) o.hp = def.collapse.hp;
  if (def.circle) collision.add({ ...base, part: 0, kind: 'circle', x: o.x, z: o.z, r: def.circle, y0: y - 1, y1: y + def.h });
  addBoxes(collision, o, o.top ?? y, def.boxes || [], base);
}
/** Budova se zřítí: zmizí její kolize a zůstanou jen nízké zbytky stěn, které jdou prorazit. */
export function collapseObject(collision, o) {
  o.collapsed = true;
  for (const c of collision.colliders) if (c.ref === o.index && !c.tree) c.active = false;
  addBoxes(collision, o, o.y, stubs(OBJECTS[o.type]), { breakable: 5, soft: true, hp: 60, ref: o.index, type: 'stub', stub: true });
}
