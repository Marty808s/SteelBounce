// LT-7 Rys – nýtovaný lehký tank se čtyřmi velkými koly, pokračovatel předválečné školy.
export default {
  id: 'rys', type: 'light', nation: 'cs', tier: 2, parent: 'vosa', price: 14000, name: 'LT-7 Rys', cls: 'Lehký tank',
  desc: 'Nýtovaný lehký tank na čtyřech velkých kolech, chlouba předválečných továren. Tenký pancíř, rychlá palba: vítězí pohybem a palbou do boků.',
  dims: { length: 5.6, width: 2.7, height: 2.25 },
  stats: { hp: 990, speed: 17.5, reverse: 7, accel: 8.5, brake: 15, turnRate: 1.15, mass: 16 },
  turret: { pivot: [0, 1.42, 0.25], traverse: 1.0 },
  gun: { pivot: [0, 0.36, 0.72], length: 3.05, dispersion: 0.0055, aimTime: 1.3, moveSpread: 1.5, turnSpread: 1.0, reload: 3.0, damage: 130, penetration: 105, velocity: 930, elevation: 0.7, minPitch: -0.17, maxPitch: 0.4 },
  armor: { hull: { front: 58, side: 26, rear: 20 }, turret: { front: 62, side: 30, rear: 22 } },
  hitbox: { hull: { w: 2.6, h: 1.15, l: 5.4, y: 0.88 }, turret: { w: 1.7, h: 0.75, l: 2.2, y: 1.8, z: -0.05 } },
  ai: { range: 85, angle: 0.5, stopToShoot: false },
  sound: { engine: 62, rough: 0.5, shot: 1.45 },
};
