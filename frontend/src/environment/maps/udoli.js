// Zelené údolí – letní krajina: vesnice v údolí potoka, lesy a návrší.
import { smoothstep } from '../../utils/math.js';

const creek = (z) => 38 * Math.sin(z * 0.0125 + 0.6) + 14 * Math.sin(z * 0.031);

export default {
  id: 'udoli', name: 'Zelené údolí', subtitle: 'Vesnice, brody a zalesněná návrší',
  desc: 'Potok dělí mapu napůl a dá se přejet kdekoli. Kopce po stranách nabízejí výhled, vesnice uprostřed krytí.',
  seed: 11, size: 600, cells: 256, water: 0,
  height(x, z, n) {
    const d = Math.abs(x - creek(z));
    let h = 1.7 + smoothstep(18, 230, d) * 25 * (0.55 + 0.75 * n.fbm(x * 0.006 + 3, z * 0.006, 3));
    h += n.fbm(x * 0.013, z * 0.013 + 9, 4) * 11 * smoothstep(12, 90, d);
    h += n.fbm(x * 0.06, z * 0.06, 3) * 0.9;
    const village = 1 - smoothstep(55, 100, Math.hypot(x - 45, z - 5));
    h = h * (1 - village * 0.75) + village * 0.75 * 3.2;
    h = Math.max(h, 1.1) ;
    h += (-0.65 - h) * (1 - smoothstep(4, 15, d));
    const lake = Math.hypot((x - creek(-190)) / 1.5, z + 190);
    h += (-3.6 - h) * (1 - smoothstep(14, 40, lake));
    const r = Math.max(Math.abs(x), Math.abs(z));
    return h + smoothstep(275, 420, r) * (26 + 26 * n.fbm(x * 0.008, z * 0.008, 3));
  },
  surface: { rock: [0.86, 0.72], dirt: [0.16, 0.42], grip: 1 },
  roads: [
    { width: 6.5, points: [[-300, 70], [-220, 62], [-140, 38], [-70, 22], [0, 10], [45, 4], [110, -8], [180, -30], [240, -22], [300, -30]] },
    { width: 5, points: [[45, 4], [52, 60], [70, 120], [60, 190], [85, 250], [95, 300]] },
    { width: 4.5, points: [[52, -2], [72, -60], [120, -120], [135, -200], [120, -300]] },
    { width: 4.5, points: [[-140, 38], [-165, -30], [-150, -110], [-185, -190], [-175, -300]] },
  ],
  objects(rng) {
    const o = [];
    const add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, ...extra });
    add('church', 78, 34, 1.75);
    [[28, 24, 0.2], [66, -14, -1.45], [92, -24, -1.4], [38, 40, 1.6], [34, 66, 1.5], [70, 74, -1.6], [122, 6, 1.65]].forEach(([x, z, r], i) => add('house', x, z, r, { v: i }));
    add('farmhouse', 24, -16, 1.45, { v: 1 }); add('farmhouse', 88, 98, 0.4, { v: 2 }); add('farmhouse', 100, -52, 0.5, { v: 0 });
    add('barn', 118, -32, 1.4); add('barn', -196, 40, 1.45); add('barn', 82, 214, 0.3); add('barn', -178, -84, 0.15);
    add('farmhouse', -190, 84, 1.7, { v: 3 }); add('house', -174, -128, 0.2, { v: 4 }); add('ruin', 52, -38, 0.3); add('ruin', -34, 34, 1.2); add('ruin', 150, 84, 0.6);
    // vojenské postavení na východním návrší
    add('bunker', 196, 60, -1.5); add('bunker', 190, -96, -1.7); add('tower', 212, 34, 0); add('bunker', -120, 128, 1.9); add('tower', -138, 140, 0);
    add('container', 214, -60, 0.4, { v: 0 }); add('container', 218, -66, 0.45, { v: 1 }); add('hangar', 236, -78, -1.4);
    for (const [x, z, r] of [[182, 50, -1.5], [184, 70, -1.6], [176, -86, -1.6], [178, -108, -1.8], [-108, 118, 1.9], [-106, 138, 1.8], [12, -2, 1.4], [0, 26, 1.4]]) add('sandbags', x, z, r);
    for (let i = 0; i < 9; i++) add('hedgehog', 158 + rng.range(-3, 3), 20 - i * 5.5, rng() * 3);
    for (let i = 0; i < 6; i++) add('hedgehog', -84 + rng.range(-3, 3), 62 - i * 5.5 + (i > 3 ? -10 : 0), rng() * 3);
    for (const [x, z, r] of [[136, -14, 1.3], [140, -4, 1.7], [-92, 32, 1.3], [-88, 22, 1.8]]) add('barrier', x, z, r);
    for (const [x, z, r] of [[26, 40, 1.6], [26, 48, 1.6], [104, 40, 0.1], [104, 49, 1.7], [86, 52, 0.15], [82, -34, -1.4], [48, 82, 0.2], [40, 82, 0.1]]) add('stonewall', x, z, r);
    for (let i = 0; i < 7; i++) add('fence', -210 + i * 6.05, 20 - i * 0.2, 0.03);
    for (let i = 0; i < 6; i++) add('fence', 100 + i * 6.05, 74 + i * 0.4, -0.07);
    for (let i = 0; i < 5; i++) add('fence', 60 + i * 6.05, 228, 0);
    for (let i = 0; i < 16; i++) add('haybale', 118 + rng.range(-16, 22), 62 + rng.range(-12, 10), rng() * 3);
    for (let i = 0; i < 9; i++) add('haybale', -160 + rng.range(-14, 14), 86 + rng.range(-12, 12), rng() * 3);
    for (const [x, z] of [[104, -36], [110, -48], [206, 52], [206, -56], [-128, 136], [38, 14], [84, 20]]) add('crates', x, z, rng() * 3);
    add('wreck', -46, -14, 0.8); add('wreck', 134, 34, 2.4); add('wreck', -20, 118, 1.2);
    return o;
  },
  forests: [
    { x: -110, z: -30, r: 46, density: 0.030, kinds: ['smrk', 'smrk', 'buk'] },
    { x: -70, z: 190, r: 62, density: 0.028, kinds: ['smrk'] },
    { x: 170, z: 160, r: 58, density: 0.028, kinds: ['buk', 'buk', 'smrk'] },
    { x: 60, z: -160, r: 40, density: 0.028, kinds: ['buk', 'briza'] },
    { x: 215, z: -190, r: 60, density: 0.028, kinds: ['smrk'] },
    { x: -235, z: -40, r: 38, density: 0.028, kinds: ['smrk', 'briza'] },
    { x: -100, z: -220, r: 48, density: 0.028, kinds: ['buk', 'smrk'] },
    { x: -230, z: 190, r: 55, density: 0.026, kinds: ['smrk', 'smrk', 'buk'] },
    { x: 130, z: 60, r: 0, density: 0, kinds: ['buk'] },
  ],
  scatter: { trees: 190, kinds: ['buk', 'briza', 'smrk'], bushes: 420, rocks: 260, rockMax: 3, decor: 900 },
  base: [-10, 10],
  spawns: {
    player: [[-245, 62, 1.6], [-238, 40, 1.6], [-240, 84, 1.6], [-215, 15, 1.6]],
    enemy: [[236, -24, -1.6], [205, 90, -1.7], [160, -150, -1.2], [92, 236, -2.8], [228, 20, -1.6], [150, -210, -0.8], [215, 118, -1.9], [240, -120, -1.5], [70, 150, -2.6], [170, -70, -1.6]],
  },
  look: {
    sun: { elev: 34, azim: 235, color: '#fff0d6', intensity: 3.6 },
    sky: { top: '#3f76b8', horizon: '#c9d9e2', ground: '#7f8a72', cloud: 0.5 },
    fog: { color: '#bccdd6', density: 0.00165 }, envIntensity: 0.62, exposure: 1.02,
    ground: { grass: ['#535a2c', '#828247'], dirt: ['#5b4730', '#806647'], rock: ['#6b6a62', '#97948a'], road: ['#756652', '#a08e74'] },
    grassTint: ['#5c6330', '#a09c56'], grass: 1, water: '#2d4238',
  },
};
