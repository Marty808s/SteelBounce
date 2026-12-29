// Přístav: nábřeží s moly a loděmi, kontejnerové překladiště, sklady a zalesněný kopec nad městem.
import { smoothstep } from '../../utils/math.js';

const Q = Math.PI / 2, TOP = 2.6, EDGE = 100, BED = -6; // výška nábřeží, kde končí, a dno
/** Mola: [od x, do x, konec z] */
const PIERS = [[-96, -66, 206], [56, 86, 206]];
const onPier = (x, z) => PIERS.some(([a, b, e]) => x > a && x < b && z < e);

export default {
  id: 'pristav', name: 'Severní přístav', subtitle: 'Mola, jeřáby a kontejnery',
  desc: 'Uprostřed bludiště kontejnerů, kde se střílí na pár metrů. Z mol je výhled přes vodu, ale není kam couvnout. Kopec na jihu vidí na celé překladiště.',
  seed: 59, size: 600, cells: 256, water: 0, sea: true,
  height(x, z, n) {
    const ax = Math.abs(x), wild = smoothstep(196, 236, ax), shore = EDGE - Math.max(0, ax - 200) * 0.12 + n.fbm(x * 0.02, 7, 3) * 26 * wild, d = z - shore;
    let h = TOP + smoothstep(-92, -215, z) * (15 + 13 * n.fbm(x * 0.009 + 4, z * 0.009, 3)) + n.fbm(x * 0.03, z * 0.03, 3) * 2.4 * Math.max(smoothstep(150, 200, ax) * smoothstep(80, 40, z), smoothstep(-90, -130, z));
    const r = Math.max(ax, Math.abs(z)); h += smoothstep(278, 420, r) * (18 + 20 * n.fbm(x * 0.008, z * 0.008, 3)) * smoothstep(70, -20, z);
    const quay = onPier(x, z) ? h : h + (BED - h) * smoothstep(0, 2.2, d), beach = h + (BED - 1 - h) * smoothstep(-22, 58, d); h = quay + (beach - quay) * wild;
    return Math.max(h, 3.2 - smoothstep(9, 24, Math.hypot(x - 6, (z - 262) * 1.3)) * 14 + n.fbm(x * 0.09, z * 0.09, 2)); // ostrůvek s majákem
  },
  surface: { rock: [0.84, 0.68], dirt: [0.1, 0.4], grip: 1 },
  roads: [
    { width: 9, points: [[-300, 2], [-216, 6], [-100, 8], [0, 7], [100, 8], [216, 6], [300, 2]] },
    { width: 46, points: [[-62, 50], [0, 50], [62, 50]] }, { width: 32, points: [[-196, 86], [-100, 86], [0, 86], [100, 86], [196, 86]] },
    { width: 9, points: [[-216, 6], [-204, 50], [-190, 82]] }, { width: 9, points: [[216, 6], [204, 50], [190, 82]] },
    { width: 30, points: [[-81, 84], [-81, 140], [-81, 194]] }, { width: 30, points: [[71, 84], [71, 140], [71, 194]] },
    { width: 9, points: [[-300, -66], [-215, -58], [-100, -56], [0, -57], [100, -56], [215, -58], [300, -66]] },
    { width: 8, points: [[-88, 84], [-88, 8], [-88, -56]] }, { width: 8, points: [[88, 84], [88, 8], [88, -56]] },
    { width: 6, points: [[-215, -58], [-150, -128], [-70, -166], [10, -176], [90, -160], [156, -126], [215, -58]] }, { width: 5, points: [[10, -176], [0, -240], [6, -300]] },
  ],
  objects(rng) {
    const o = [], add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, ...extra });
    // hrana nábřeží a mol
    const wall = (x, z, rot) => add('quay', x, z, rot, { top: TOP });
    for (let x = -192; x <= 192; x += 16) if (!PIERS.some(([a, b]) => x + 8 > a + 1 && x - 8 < b - 1)) wall(x, EDGE + 1, 0); for (const [a, b] of PIERS) { wall(a - 8, EDGE + 1, 0); wall(b + 8, EDGE + 1, 0); }
    for (const [a, b, e] of PIERS) { for (let z = EDGE + 8; z < e - 6; z += 16) { wall(a, z, -Q); wall(b, z, Q); } wall(a, e - 8, -Q); wall(b, e - 8, Q); wall(a + 8, e, 0); wall(b - 8, e, 0); }
    // lodě: tři u mol, dvě u nábřeží
    add('ship', -59, 156, 0, { v: 0 }); add('ship', 49, 160, Math.PI, { v: 1 }); add('ship', -6, 109, Q, { v: 2 }); add('ship', 134, 109, -Q, { v: 0 }); add('ship', -142, 109, Q, { v: 1 });
    for (const [x, z, r] of [[-34, 90, 0], [14, 90, 0], [116, 90, 0], [-150, 90, 0], [-74, 132, Q], [-74, 176, Q], [64, 126, -Q], [64, 172, -Q]]) add('crane', x, z, r);
    // překladiště: řady kontejnerů s uličkami, schválně nepravidelné
    let v = 0; const rows = [[34, [-52, -40, -28, 0, 12, 36, 48]], [48, [-46, -22, -10, 14, 26, 50]], [62, [-52, -34, -16, 6, 30, 42]]];
    for (const [z, xs] of rows) for (const x of xs) add('stack', x + rng.range(-1, 1), z + rng.range(-0.8, 0.8), rng() < 0.5 ? 0 : Q, { v: v++ });
    for (const [x, z, r] of [[-88, 150, 0.1], [-90, 170, 1.5], [78, 146, 0], [80, 184, 1.4], [-106, 66, 0.2], [108, 64, 1.5], [-60, 74, 1.5], [60, 74, 0.1], [-20, -8, 0.3], [24, 20, 1.2], [162, 58, 0.4], [-156, 46, 1.2]]) add('container', x, z, r, { v: v++ });
    // sklady podél vlečky, továrna a olejové nádrže
    for (const [x, z, r] of [[-62, -26, Q], [-22, -28, Q], [22, -28, Q], [62, -26, Q], [-118, 44, 0], [-138, 44, 0], [120, 42, 0], [142, 42, 0]]) add('depot', x, z, r, { v: v++ });
    add('factory', -140, -24, 0); add('chimney', -122, -42, 0); add('chimney', -160, -40, 0);
    for (const [x, z] of [[130, -18], [148, -18], [166, -18], [139, -36], [157, -36]]) add('cistern', x, z, 0, { v: v++ });
    for (let i = 0; i < 6; i++) { add('stonewall', 122 + i * 8.1, -5, 0); if (i < 5) add('stonewall', 126 + i * 8.1, -48, 0); }
    // čtvrť pod kopcem
    for (const [x, z, r] of [[-60, -78, Q], [-40, -80, Q], [-8, -79, Q], [14, -78, Q], [46, -80, Q], [66, -78, Q]]) add('tenement', x, z, r, { v: v++ }); for (const [x, z, r] of [[-110, -80, 0.1], [-128, -86, -0.1], [108, -80, 0], [126, -84, 0.2], [-24, -106, 1.4], [32, -108, 1.7]]) add('house', x, z, r, { v: v++ });
    add('church', 84, -100, 0.2); add('lighthouse', 6, 262, 0);
    // opevnění na kopci a na okrajích
    add('bunker', -42, -186, 0); add('bunker', 62, -184, 0.1); add('bunker', -196, 84, 1.4); add('bunker', 198, 82, -1.4); add('tower', -58, -196, 0); add('tower', 78, -194, 0); add('hangar', -190, -96, 1.5); add('hangar', 192, -98, -1.5); add('ruin', -160, -86, 0.4); add('ruin', 168, -84, 1.1);
    for (const [x, z, r] of [[-30, 20, 0], [30, -6, 0], [-88, 30, Q], [88, 28, Q], [-46, 8, Q], [48, 6, Q], [-81, 120, 0], [71, 118, 0], [-6, -56, Q], [-150, 6, Q], [150, 6, Q], [0, -166, 0.1]]) add('sandbags', x, z, r);
    for (const [x, z, r] of [[-110, 84, Q], [104, 86, Q], [-8, 76, 0], [34, 76, 0], [-72, -50, 0.1], [74, -50, 0]]) add('barrier', x, z, r); for (let i = 0; i < 8; i++) add('hedgehog', (i < 4 ? -170 : 170) + rng.range(-5, 5), -8 + (i % 4) * 6, rng() * 3);
    for (const [x, z] of [[-70, 94], [-20, 78], [24, 78], [46, 90], [-100, 30], [102, 28], [-84, 160], [74, 160], [-40, -10], [44, -10], [130, 66], [-128, 68], [0, -10]]) add('crates', x + rng.range(-1.5, 1.5), z + rng.range(-1.5, 1.5), rng() * 3);
    for (let x = -180; x <= 180; x += 30) if (Math.abs(x + 81) > 12 && Math.abs(x - 71) > 12) add('lamp', x, 96.5, Math.PI); add('wreck', -12, 24, 0.7); add('wreck', 98, -30, 2.2); add('wreck', -100, -20, 1.2); add('wreck', 58, 100 - 6, 1.7); return o;
  },
  forests: [
    { x: -110, z: -200, r: 48, density: 0.026, kinds: ['smrk', 'buk'] }, { x: 130, z: -205, r: 50, density: 0.026, kinds: ['smrk', 'smrk', 'briza'] }, { x: 10, z: -222, r: 26, density: 0.024, kinds: ['smrk'] }, { x: -226, z: -170, r: 46, density: 0.026, kinds: ['buk', 'smrk'] }, { x: 232, z: -170, r: 44, density: 0.026, kinds: ['buk', 'briza'] }, { x: -10, z: -134, r: 22, density: 0.024, kinds: ['briza', 'buk'] }, { x: -204, z: 40, r: 14, density: 0.02, kinds: ['briza'] }, { x: 206, z: 38, r: 14, density: 0.02, kinds: ['briza'] },
  ],
  scatter: { trees: 130, kinds: ['smrk', 'buk', 'briza'], bushes: 220, rocks: 170, rockMax: 2.8, decor: 700 },
  base: [0, 7],
  spawns: {
    player: [[-248, 4, 1.6], [-240, -20, 1.6], [-240, 28, 1.6], [-224, -56, 1.5]],
    enemy: [[248, 4, -1.6], [240, 28, -1.6], [240, -20, -1.6], [224, -56, -1.5], [2, -240, 0], [160, 78, -1.6], [186, -120, -0.9], [100, -140, -1.2], [-90, -150, 0.8], [71, 180, 3.1]],
  },
  look: {
    sun: { elev: 33, azim: 128, color: '#fff1dc', intensity: 3.3 }, sky: { top: '#4d80ae', horizon: '#cfdbe0', ground: '#6f7d80', cloud: 0.6 },
    fog: { color: '#c0ced4', density: 0.0019 }, envIntensity: 0.66, exposure: 0.98,
    ground: { grass: ['#525a30', '#7d7d4a'], dirt: ['#5f5748', '#8a806b'], rock: ['#62635f', '#8e8e88'], road: ['#565654', '#8a8781'] },
    grassTint: ['#58602f', '#9a9658'], grass: 0.75, water: '#1d4350', paper: { base: [214, 216, 200], hi: [190, 178, 140], line: [128, 108, 80] },
  },
};
