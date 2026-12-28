// SD-12 Kladivo – stíhač tanků: nízká šikmá korba, litá věž až na zádi a velmi dlouhé dělo.
export default {
  id: 'kladivo', type: 'td', nation: 'cs', tier: 3, parent: 'cep', alt: 'rys', price: 46000, name: 'SD-12 Kladivo', cls: 'Stíhač tanků',
  desc: 'Dlouhé dělo s největší průbojností. Nízká silueta a věž vzadu přejí palbě ze zálohy, boky však nevydrží nic.',
  dims: { length: 6.8, width: 3.3, height: 2.05 },
  stats: { hp: 1050, speed: 12, reverse: 6.5, accel: 4.8, brake: 11, turnRate: 0.78, mass: 36 },
  turret: { pivot: [0, 1.32, -1.2], traverse: 0.52 },
  gun: { pivot: [0, 0.34, 1.15], length: 5.9, dispersion: 0.0032, aimTime: 2.3, moveSpread: 3.2, turnSpread: 2.2, reload: 9, damage: 410, penetration: 245, velocity: 1000, elevation: 0.4, minPitch: -0.09, maxPitch: 0.32 },
  armor: { hull: { front: 92, side: 38, rear: 30 }, turret: { front: 120, side: 45, rear: 32 } },
  hitbox: { hull: { w: 3.2, h: 1.05, l: 6.6, y: 0.8 }, turret: { w: 2.5, h: 0.7, l: 3.3, y: 1.68, z: -0.2 } },
  ai: { range: 150, angle: 0.25, stopToShoot: true },
  sound: { engine: 40, rough: 0.6, shot: 0.8 },
};
