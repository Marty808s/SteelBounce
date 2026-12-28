// Zamrzlé jezero – zimní horské údolí: led uprostřed, vesnice na břehu, pila v lesích.
import { smoothstep } from '../../utils/math.js';

export default {
  id: 'zima', name: 'Zamrzlé jezero', subtitle: 'Sníh, led a horské lesy',
  desc: 'Jezero jde přejet, ale na ledě to klouže a není se tam za co schovat. Bezpečnější cesty vedou lesem po obou březích.',
  seed: 47, size: 600, cells: 256, water: null, ice: 2,
  height(x, z, n) {
    const e = Math.hypot((x - 8) / 1.45, z + 14) + n.fbm(x * 0.014, z * 0.014, 3) * 26;
    let h = 3.2 + smoothstep(70, 250, e) * 24 * (0.6 + 0.8 * n.fbm(x * 0.006 + 8, z * 0.006, 3));
    h += n.fbm(x * 0.013 + 5, z * 0.013, 4) * 12 * smoothstep(66, 130, e) + n.fbm(x * 0.05, z * 0.05, 3) * 0.8;
    const village = 1 - smoothstep(38, 74, Math.hypot(x + 118, z - 20)); h = h * (1 - village * 0.85) + village * 0.85 * 5;
    const saw = 1 - smoothstep(30, 62, Math.hypot(x - 132, z + 6)); h = h * (1 - saw * 0.85) + saw * 0.85 * 5;
    h = Math.max(h, 2.6); h += (-1.4 - h) * (1 - smoothstep(44, 60, e));
    const r = Math.max(Math.abs(x), Math.abs(z));
    return h + smoothstep(272, 400, r) * (44 + 46 * Math.max(-0.4, n.fbm(x * 0.009, z * 0.009, 4)));
  },
  surface: { rock: [0.84, 0.7], dirt: [0.34, 0.62], grip: 0.95 },
  roads: [
    { width: 6, points: [[-300, 24], [-220, 26], [-150, 22], [-105, 40], [-62, 76], [0, 92], [62, 78], [104, 40], [140, 2], [210, -14], [300, -20]] },
    { width: 4.5, points: [[-118, 34], [-104, -40], [-62, -92], [6, -112], [76, -92], [122, -44], [134, -4]] },
    { width: 4.5, points: [[0, 92], [-14, 150], [6, 214], [0, 300]] },
    { width: 4.5, points: [[6, -112], [20, -170], [-6, -230], [0, -300]] },
  ],
  objects(rng) {
    const o = [], add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, ...extra });
    add('church', -146, 46, 1.4); [[-134, 4, 0.2], [-112, 6, -0.1], [-150, -6, 0.3], [-90, 30, 0.9], [-126, 62, 1.5], [-100, 66, 1.0]].forEach(([x, z, r], i) => add('house', x, z, r, { v: i })); add('farmhouse', -168, 10, 0.1, { v: 1 }); add('barn', -164, -22, 1.5); add('farmhouse', -88, -20, 0.35, { v: 2 });
    // pila na východním břehu
    add('barn', 152, 18, 0.2); add('barn', 128, 24, 1.5); add('farmhouse', 160, -28, 1.4, { v: 3 }); add('hangar', 186, 14, -1.5); for (let i = 0; i < 9; i++) add('logs', 112 + (i % 3) * 7.5, -14 - Math.floor(i / 3) * 5.5, rng.range(-0.1, 0.1)); add('logs', 170, 0, 1.2); add('logs', 104, 14, 0.7);
    add('bunker', 74, 112, 3.4); add('bunker', -70, -122, 0.3); add('tower', 90, 124, 0); add('tower', -86, -132, 0); add('bunker', 200, 80, -1.9); add('bunker', -196, 88, 1.8); add('ruin', 10, 128, 0.3); add('ruin', 34, -140, 1.1); add('ruin', -30, 110, 0.8); add('ruin', 212, -70, 0.4);
    // zátarasy na ledě
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.28; add('hedgehog', 8 + Math.cos(a) * 26 + rng.range(-5, 5), -14 + Math.sin(a) * 18 + rng.range(-4, 4), rng() * 3); }
    add('wreck', -14, -8, 0.6); add('wreck', 34, -26, 2.1); add('wreck', 18, 12, 1.3); add('wreck', -48, 96, 0.4); add('container', 172, 36, 0.3, { v: 2 }); add('container', 178, 40, 0.4, { v: 0 });
    for (const [x, z, r] of [[-74, 52, 1.1], [-78, 66, 0.9], [92, 58, -0.9], [98, 28, 1.5], [-84, -60, 0.6], [100, -72, -0.7], [-34, 84, 0.3], [40, 86, -0.2]]) add('sandbags', x, z, r);
    for (const [x, z, r] of [[-20, 98, 0.2], [30, 98, -0.1], [-10, -104, 0], [22, -118, 0.1]]) add('barrier', x, z, r);
    for (const [x, z, r] of [[-122, -14, 0.1], [-114, -14.5, 0.1], [-150, 24, 1.5], [-78, 12, 1.4], [-140, 76, 0.2]]) add('stonewall', x, z, r); for (let i = 0; i < 6; i++) add('fence', -186 + i * 6.05, 36, 0); for (let i = 0; i < 5; i++) add('fence', 118 + i * 6.05, 40, 0);
    for (const [x, z] of [[-128, 18], [-96, 48], [146, 32], [166, 24], [180, -8], [76, 118]]) add('crates', x, z, rng() * 3); return o;
  },
  forests: [
    { x: -40, z: 178, r: 56, density: 0.028, kinds: ['smrk'] }, { x: 70, z: 190, r: 58, density: 0.028, kinds: ['smrk', 'smrk', 'holy'] }, { x: -200, z: 170, r: 62, density: 0.027, kinds: ['smrk'] }, { x: 200, z: 170, r: 60, density: 0.027, kinds: ['smrk'] },
    { x: -70, z: -190, r: 58, density: 0.028, kinds: ['smrk'] }, { x: 84, z: -180, r: 54, density: 0.028, kinds: ['smrk', 'holy'] }, { x: -205, z: -120, r: 62, density: 0.027, kinds: ['smrk'] }, { x: 212, z: -140, r: 52, density: 0.027, kinds: ['smrk'] }, { x: -30, z: -140, r: 24, density: 0.028, kinds: ['smrk'] }, { x: 130, z: 86, r: 30, density: 0.028, kinds: ['smrk', 'holy'] },
  ],
  scatter: { trees: 230, kinds: ['smrk', 'smrk', 'holy'], bushes: 160, rocks: 260, rockMax: 3.2, decor: 1000 },
  base: [0, 30],
  spawns: {
    player: [[-248, 24, 1.6], [-240, 4, 1.6], [-240, 48, 1.6], [-222, 26, 1.6]],
    enemy: [[246, -16, -1.6], [236, 40, -1.7], [232, 6, -1.6], [6, 232, 3.1], [6, -236, 0], [240, -44, -1.5], [150, 60, -1.8], [100, -120, -1.3], [40, 160, -2.6], [224, 110, -2]],
  },
  look: {
    sun: { elev: 21, azim: 222, color: '#ffe6cc', intensity: 2.9 }, sky: { top: '#6d8fb4', horizon: '#dfe5ea', ground: '#c2cad2', cloud: 0.72 },
    fog: { color: '#cfd8e0', density: 0.0024 }, envIntensity: 0.66, exposure: 0.84, snow: 0.95, snowfall: true,
    ground: { grass: ['#c3cbd6', '#e4e9f0'], dirt: ['#8d8377', '#c4c2c0'], rock: ['#5f6468', '#969ca2'], road: ['#8b867f', '#c3c3c4'] },
    grassTint: ['#8d8562', '#c9c3a6'], grass: 0.13, water: '#456', paper: { base: [229, 233, 234], hi: [176, 190, 200], line: [92, 116, 140] },
  },
};
