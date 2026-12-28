// TT-9 Hradba – těžký tank: lomená příď, široká litá věž s dlouhým týlem.
export default {
  id: 'hradba', type: 'heavy', nation: 'cs', tier: 4, parent: 'tvrz', alt: 'boure', price: 95000, name: 'TT-9 Hradba', cls: 'Těžký tank',
  desc: 'Pojízdná pevnost s lomenou přídí a mohutnou litou věží. Čelo odolá většině děl, ale pomalý podvozek a zranitelný zadek trestají chyby.',
  dims: { length: 7.2, width: 3.65, height: 2.65 },
  stats: { hp: 1950, speed: 8.6, reverse: 3.6, accel: 3.2, brake: 9, turnRate: 0.6, mass: 62 },
  turret: { pivot: [0, 1.56, 0.3], traverse: 0.46 },
  gun: { pivot: [0, 0.46, 1.4], length: 5.1, dispersion: 0.0042, aimTime: 2.5, moveSpread: 2.6, turnSpread: 1.7, reload: 8.2, damage: 360, penetration: 190, velocity: 800, elevation: 0.38, minPitch: -0.13, maxPitch: 0.3 },
  armor: { hull: { front: 165, side: 88, rear: 70 }, turret: { front: 195, side: 95, rear: 80 } },
  hitbox: { hull: { w: 3.55, h: 1.2, l: 7.0, y: 0.95 }, turret: { w: 2.5, h: 0.9, l: 3.8, y: 2.0, z: -0.45 } },
  ai: { range: 115, angle: 0.6, stopToShoot: true },
  sound: { engine: 33, rough: 0.9, shot: 0.72 },
};
