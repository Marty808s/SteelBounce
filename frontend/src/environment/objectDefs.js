// Definice statických objektů: kolizní tvary v lokálních souřadnicích.
// Vzhled je oddělený v Buildings.js, takže simulace ho nepotřebuje.
// Ničení:
//   breakable – zničitelný objekt; číslo je rychlost (m/s), při které ho prorazí 30t tank
//   pieces    – totéž, ale každá část (stěna) se boří zvlášť
//   collapse  – budova: vydrží `hp` bodů poškození, pak se změní v ruinu (`ram` = projede ji těžký tank)
// Co nemá nic z toho, zničit nejde: kostel, bunkr, hradby, hangár, kontejner, zátaras, ježek, vrak.
// box: [střed x, střed z, šířka, hloubka, výška, spodek=0]
export const OBJECTS = {
  house: { pad: 8, w: 8, d: 10, boxes: [[0, 0, 8, 10, 5.4]], collapse: { hp: 750, mat: 'brick' } },
  farmhouse: { pad: 10, w: 7.5, d: 15, boxes: [[0, 0, 7.5, 15, 5]], collapse: { hp: 850, mat: 'brick' } },
  barn: { pad: 10, w: 10, d: 16, boxes: [[0, 0, 10, 16, 6]], collapse: { hp: 450, mat: 'wood', ram: 5 } },
  church: { pad: 13, w: 9, d: 18, boxes: [[0, 2, 9, 15, 8], [0, -8, 5.4, 5.4, 18]] },
  ruin: { pad: 8, w: 9, d: 11, boxes: [[-4.3, 0, 0.5, 11, 3.6], [0, -5.3, 9, 0.5, 4.2], [4.3, -3.2, 0.5, 4.6, 2.6], [2.6, 5.3, 3.8, 0.5, 2]], pieces: 6.5, hp: 60 },
  bunker: { pad: 7, w: 9, d: 7, boxes: [[0, 0, 9, 7, 2.7]] },
  tower: { pad: 4, w: 4, d: 4, boxes: [[0, 0, 3.4, 3.4, 9.5]], pieces: 5, hp: 60, fall: 'lie' },
  tenement: { pad: 11, w: 11, d: 16, boxes: [[0, 0, 11, 16, 11.4]], collapse: { hp: 1300, mat: 'brick' } },
  townhall: { pad: 15, w: 18, d: 14, boxes: [[0, 0, 18, 14, 10.5], [0, 7.6, 5.4, 5.4, 21]] },
  factory: { pad: 20, w: 20, d: 32, boxes: [[0, 0, 20, 32, 9]] },
  chimney: { pad: 5, w: 4, d: 4, circle: 1.75, h: 26, pieces: 99, hp: 420, fall: 'shatter' },
  tram: { pad: 0, w: 2.6, d: 12, boxes: [[0, 0, 2.5, 12, 3.1]] },
  monument: { pad: 6, w: 6, d: 6, circle: 2.6, h: 5 },
  lamp: { pad: 0, w: 0.6, d: 0.6, circle: 0.16, h: 5.4, breakable: 1 },
  barricade: { pad: 0, w: 6.5, d: 2, boxes: [[0, 0, 6.5, 1.7, 1.7]], breakable: 6.5, hp: 260 },
  logs: { pad: 0, w: 5.5, d: 2.4, boxes: [[0, 0, 5.4, 2.2, 1.6]], breakable: 5, hp: 120 },
  adobe: { pad: 7, w: 9, d: 8, boxes: [[0, 0, 9, 8, 4.2]], collapse: { hp: 600, mat: 'adobe' } },
  adobeTall: { pad: 7, w: 7, d: 7, boxes: [[0, 0, 7, 7, 7.4]], collapse: { hp: 750, mat: 'adobe' } },
  fortWall: { pad: 6, w: 16, d: 2, boxes: [[0, 0, 16, 2, 4.4]] },
  fortTower: { pad: 6, w: 6, d: 6, boxes: [[0, 0, 6, 6, 7.6]] },
  hangar: { pad: 13, w: 16, d: 20, boxes: [[-7.6, 0, 0.8, 20, 5], [7.6, 0, 0.8, 20, 5], [0, -9.7, 16, 0.6, 7.5]] },
  container: { pad: 3, w: 2.5, d: 6.1, boxes: [[0, 0, 2.5, 6.1, 2.6]] },
  barrier: { pad: 2, w: 3, d: 0.7, boxes: [[0, 0, 3, 0.7, 1]] },
  stonewall: { pad: 0, w: 8, d: 0.7, boxes: [[0, 0, 8, 0.7, 1.15]], breakable: 5, hp: 1 },
  sandbags: { pad: 2, w: 5, d: 1.2, boxes: [[0, 0, 5, 1.2, 1.1]], breakable: 5.5, hp: 220 },
  hedgehog: { pad: 0, w: 1.6, d: 1.6, circle: 0.85, h: 1.3 },
  crates: { pad: 0, w: 2.4, d: 2, boxes: [[0, 0, 2.2, 1.6, 1.4]], breakable: 2 },
  haybale: { pad: 0, w: 1.6, d: 1.6, circle: 0.8, h: 1.5, breakable: 2 },
  fence: { pad: 0, w: 6, d: 0.2, boxes: [[0, 0, 6, 0.2, 1.1]], breakable: 1 },
  // les
  timber: { pad: 0, w: 8, d: 3.6, boxes: [[0, 0, 7.6, 3.2, 2.1]] },
  log: { pad: 0, w: 9, d: 1, boxes: [[0, 0, 8.6, 0.7, 0.8]], breakable: 3.4, hp: 12 },
  stump: { pad: 0, w: 1, d: 1, boxes: [[0, 0, 0.8, 0.8, 0.6]], breakable: 2.2, hp: 8 },
  sawmill: { pad: 14, w: 12, d: 22, boxes: [...[-9.6, -3.2, 3.2, 9.6].flatMap((z) => [[-5.6, z, 0.4, 0.4, 5.2], [5.6, z, 0.4, 0.4, 5.2]]), [-3.2, 0, 1.6, 9, 1.4], [0, 0, 12.6, 22.6, 8, 5]] },
  // přístav
  quay: { pad: 0, w: 16, d: 2, boxes: [[0, 0.4, 16, 0.9, 0.42]] },
  ship: { pad: 0, w: 11, d: 62, boxes: [[0, 1, 10.4, 54, 11], [0, 29, 6, 7, 11.6], [0, -19, 9, 11, 19]] },
  crane: { pad: 0, w: 11, d: 9, boxes: [[-5, -4, 0.9, 0.9, 10], [5, -4, 0.9, 0.9, 10], [-5, 4, 0.9, 0.9, 10], [5, 4, 0.9, 0.9, 10], [0, 0, 11, 9, 15, 9.6]] },
  stack: { pad: 0, w: 5.2, d: 6.2, boxes: [[0, 0, 5.1, 6.1, 5.2]] },
  depot: { pad: 0, w: 14, d: 30, boxes: [[0, 0, 14, 30, 7.4]], collapse: { hp: 1100, mat: 'brick' } },
  cistern: { pad: 0, w: 14, d: 14, circle: 6.8, h: 8.6 },
  lighthouse: { pad: 0, w: 6, d: 6, circle: 2.6, h: 22 },
  wreck: { pad: 0, w: 2.8, d: 5.4, boxes: [[0, 0, 2.6, 5, 1.7]] },
};

/** Zbytky stěn po zřícené budově (lokální boxy) */
export const stubs = ({ w, d }) => [[-w / 2, d * 0.31, 0.5, d * 0.3, 1.9], [-w / 2, -d * 0.33, 0.5, d * 0.26, 1.4], [w / 2, d * 0.34, 0.5, d * 0.24, 1.3], [w / 2, -d * 0.28, 0.5, d * 0.34, 2.1], [w * 0.12, -d / 2, w * 0.42, 0.5, 1.7]];

function addBoxes(collision, o, y, boxes, base) {
  const c = Math.cos(o.rot || 0), s = Math.sin(o.rot || 0);
  return boxes.map(([bx, bz, w, d, h, y0 = 0], part) => collision.add({ ...base, part, kind: 'box', x: o.x + bx * c + bz * s, z: o.z - bx * s + bz * c, hw: w / 2, hd: d / 2, rot: o.rot || 0, y0: y + y0 - 1, y1: y + h }));
}
export function addColliders(collision, o, y) {
  const def = OBJECTS[o.type];
  const base = { breakable: def.breakable || def.pieces || 0, hp: def.hp || 1, ref: o.index, type: o.type };
  if (def.collapse) o.hp = def.collapse.hp;
  if (def.circle) collision.add({ ...base, part: 0, kind: 'circle', x: o.x, z: o.z, r: def.circle, y0: y - 1, y1: y + def.h });
  addBoxes(collision, o, o.top ?? y, def.boxes || [], base);
}
/** Budova se zřítí: zmizí její kolize a zůstanou jen nízké zbytky stěn, které jdou prorazit. */
export function collapseObject(collision, o) {
  o.collapsed = true;
  for (const c of collision.colliders) if (c.ref === o.index && !c.tree) c.active = false;
  addBoxes(collision, o, o.y, stubs(OBJECTS[o.type]), { breakable: 5, hp: 60, ref: o.index, type: 'stub', stub: true });
}
