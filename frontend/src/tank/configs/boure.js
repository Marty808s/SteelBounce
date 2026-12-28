// ST-3 Bouře – střední tank: šikmá svařovaná korba a dlouhá věž s nabíjecím bubnem vzadu.
export default {
  id: 'boure', type: 'medium', nation: 'cs', tier: 3, parent: 'vichr', alt: 'rys', price: 42000, name: 'ST-3 Bouře', cls: 'Střední tank',
  desc: 'Poválečný střední tank s protáhlou věží, kde munici podává nabíjecí buben. Všestranný stroj, který šikmým čelem dobře odráží střely.',
  dims: { length: 6.4, width: 3.2, height: 2.4 },
  stats: { hp: 1250, speed: 13.5, reverse: 6, accel: 5.8, brake: 12, turnRate: 0.9, mass: 32 },
  turret: { pivot: [0, 1.5, 0.35], traverse: 0.78 },
  gun: { pivot: [0, 0.4, 0.95], length: 4.3, dispersion: 0.0048, aimTime: 1.9, moveSpread: 2.0, turnSpread: 1.3, reload: 4.8, damage: 215, penetration: 145, velocity: 850, elevation: 0.55, minPitch: -0.12, maxPitch: 0.38 },
  armor: { hull: { front: 105, side: 52, rear: 40 }, turret: { front: 135, side: 72, rear: 48 } },
  hitbox: { hull: { w: 3.1, h: 1.15, l: 6.2, y: 0.92 }, turret: { w: 1.9, h: 0.8, l: 3.2, y: 1.9, z: -0.45 } },
  ai: { range: 105, angle: 0.55, stopToShoot: true },
  sound: { engine: 46, rough: 0.7, shot: 1.0 },
};
