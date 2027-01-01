// Zkrácený zápis konfigurace tanku. Doplní vlastnosti typické pro druh vozidla,
// každou z nich může konkrétní tank přepsat přes `extra`.
export const TYPES = {
  light: { name: 'Lehký tank', plural: 'Lehké', aim: 1.4, move: 1.5, turn: 1, range: 85, angle: 0.5, stop: false },
  medium: { name: 'Střední tank', plural: 'Střední', aim: 1.8, move: 2, turn: 1.3, range: 105, angle: 0.5, stop: true },
  heavy: { name: 'Těžký tank', plural: 'Těžké', aim: 2.4, move: 2.5, turn: 1.7, range: 105, angle: 0.55, stop: true },
  td: { name: 'Stíhač tanků', plural: 'Stíhače', aim: 2, move: 3, turn: 2.1, range: 145, angle: 0, stop: true },
  spg: { name: 'Dělostřelectvo', plural: 'Dělostřelectvo', aim: 3.6, move: 4, turn: 3, range: 270, angle: 0, stop: true },
};
export const TYPE_ORDER = ['light', 'medium', 'heavy', 'td', 'spg'];

/**
 * dims [délka, šířka, výška], move [km/h, zrychlení, otáčení, hmotnost], turret [y, z, rychlost, omezení odměru?],
 * gun [y, z, délka, rozptyl, nabíjení, poškození, průbojnost, rychlost střely], armor [korba č/b/z, věž č/b/z],
 * box [šířka, výška, délka, z] věže, elev [min, max] náměr, lob = úprava granátu dělostřelectva (blast = násobek dosahu výbuchu), range = vzdálenost, ze které počítač střílí
 */
export function define({ id, nation, type, name, desc, dims, hp, move, turret, gun, armor, box, elev = [-0.13, 0.38], sound = [50, 0.6, 1], lob, range, extra = {} }) {
  const T = TYPES[type], [L, W, H] = dims, v = move[0] / 3.6, spg = type === 'spg';
  return {
    id, nation, type, name, cls: T.name, desc,
    dims: { length: L, width: W, height: H },
    stats: { hp, speed: v, reverse: v * 0.45, accel: move[1], brake: move[1] * 1.4 + 4, turnRate: move[2], mass: move[3] },
    turret: { pivot: [0, turret[0], turret[1]], traverse: turret[2], ...(turret[3] ? { limit: turret[3] } : {}) },
    gun: {
      pivot: [0, gun[0], gun[1]], length: gun[2], dispersion: gun[3], aimTime: T.aim, moveSpread: T.move, turnSpread: T.turn, reload: gun[4], damage: spg ? Math.round(gun[5] * 1.15 / 5) * 5 : gun[5], penetration: gun[6], velocity: gun[7],
      elevation: spg ? 0.7 : 0.5, minPitch: elev[0], maxPitch: spg ? 1.25 : elev[1], ...(spg ? { arc: 0.9, gravity: 70, direct: 170, maxRange: 420, splash: 8, ...lob } : {}),
    },
    armor: { hull: { front: armor[0], side: armor[1], rear: armor[2] }, turret: { front: armor[3], side: armor[4], rear: armor[5] } },
    hitbox: { hull: { w: W - 0.1, h: turret[0] - 0.32, l: L - 0.2, y: (turret[0] + 0.3) / 2 }, turret: { w: box[0], h: box[1], l: box[2], y: turret[0] + box[1] / 2, z: box[3] || 0 } },
    ai: { range: range || T.range, angle: T.angle, stopToShoot: T.stop },
    sound: { engine: sound[0], rough: sound[1], shot: sound[2] },
    ...extra,
  };
}
