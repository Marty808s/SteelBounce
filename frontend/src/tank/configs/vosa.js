// LT-3 Vosa – malý nýtovaný tank z počátku větve.
export default {
  id: 'vosa', type: 'light', nation: 'cs', tier: 1, parent: null, price: 0, name: 'LT-3 Vosa', cls: 'Lehký tank',
  desc: 'Drobný nýtovaný tank, se kterým začínáte. Slabé dělo dohání rychlým nabíjením, před silnějšími soupeři uhýbejte.',
  dims: { length: 4.5, width: 2.2, height: 2.25 },
  stats: { hp: 620, speed: 13.5, reverse: 5, accel: 6.5, brake: 12, turnRate: 1.1, mass: 10 },
  turret: { pivot: [0, 1.42, 0.1], traverse: 0.95 },
  gun: { pivot: [0, 0.32, 0.55], length: 2.0, dispersion: 0.006, aimTime: 1.4, moveSpread: 1.6, turnSpread: 1.0, reload: 2.5, damage: 85, penetration: 68, velocity: 790, elevation: 0.7, minPitch: -0.17, maxPitch: 0.42 },
  armor: { hull: { front: 34, side: 20, rear: 16 }, turret: { front: 38, side: 22, rear: 18 } },
  hitbox: { hull: { w: 2.1, h: 1.1, l: 4.3, y: 0.86 }, turret: { w: 1.35, h: 0.65, l: 1.45, y: 1.74, z: 0 } },
  ai: { range: 75, angle: 0.4, stopToShoot: false },
  sound: { engine: 74, rough: 0.6, shot: 1.75 },
};
