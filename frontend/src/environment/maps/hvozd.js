// Tichý hvozd: starý borový les, paseky spojené lesními cestami, mělké bažiny, skalní hřeben a pila uprostřed.
import { smoothstep } from '../../utils/math.js';

const Q = Math.PI / 2;
/** Paseky bez stromů: [x, z, poloměr] */
const CLEAR = [[0, 0, 58], [-236, 10, 34], [236, -10, 34], [-118, 118, 34], [126, -122, 36], [-120, -128, 30], [118, 124, 32], [4, 214, 34], [-6, -222, 32]];
/** Bažiny: mělké, projet se dají, ale pomalu */
const BOG = [[-62, -78, 26, 18], [70, 74, 24, 20], [-196, -62, 22, 26], [190, 66, 22, 22], [58, -196, 26, 16], [-60, 196, 24, 18]];

const forests = [];
for (let i = -5; i <= 5; i++) for (let j = -5; j <= 5; j++) {
  const x = i * 56 + (j % 2) * 24, z = j * 54 + (i % 2) * 14; if (Math.abs(x) > 292 || Math.abs(z) > 292) continue; const r = 36 - Math.max(0, ...CLEAR.map(([a, b, c]) => Math.min(36, c + 36 - Math.hypot(a - x, b - z)))) * 0.75; if (r < 12) continue;
  const birch = (i * 7 + j * 3 + 40) % 5, wet = BOG.some(([a, b]) => Math.hypot(a - x, b - z) < 45); forests.push({ x, z, r, density: 0.0125, kinds: wet ? ['briza', 'briza', 'borovice'] : birch === 0 ? ['smrk', 'smrk', 'borovice'] : birch === 1 ? ['buk', 'borovice', 'borovice'] : ['borovice', 'borovice', 'borovice', 'borovice', 'smrk'] });
}

export default {
  id: 'hvozd', name: 'Tichý hvozd', subtitle: 'Staletý les, bažiny a pila',
  desc: 'Mezi kmeny se střílí na desítky metrů a každá paseka je past. Stromy porazíte, ale prozradí vás to. V bažinách tank zpomalí.',
  seed: 137, size: 600, cells: 256, water: 0,
  height(x, z, n) {
    let h = 5.2 + n.fbm(x * 0.0075 + 5, z * 0.0075, 4) * 17 + n.fbm(x * 0.045, z * 0.045 + 3, 3) * 1.9;
    // skalní hřeben na severozápadě a návrší na jihovýchodě
    const a = z - 74 - x * 0.34, ridge = Math.exp(-((a / 20) ** 2)) * smoothstep(-226, -160, x) * (1 - smoothstep(-66, -24, x)), b = z + 78 - x * 0.3, hill = Math.exp(-((b / 26) ** 2)) * smoothstep(36, 90, x) * (1 - smoothstep(170, 226, x));
    h += ridge * (10 + n.fbm(x * 0.05, z * 0.05, 3) * 9) + hill * 8;
    for (const [cx, cz, r] of CLEAR) h += (4.6 + (h - 4.6) * 0.45 - h) * (1 - smoothstep(r * 0.65, r * 1.35, Math.hypot(x - cx, z - cz)));
    h = Math.max(h, 1.5); for (const [cx, cz, rx, rz] of BOG) { const d = Math.hypot((x - cx) / rx, (z - cz) / rz) + n.fbm(x * 0.06, z * 0.06, 2) * 0.45; h += (-0.62 + n.fbm(x * 0.12, z * 0.12, 2) * 0.9 - h) * (1 - smoothstep(0.72, 1.3, d)); }
    const r = Math.max(Math.abs(x), Math.abs(z)); return h + smoothstep(276, 420, r) * (20 + 24 * n.fbm(x * 0.008, z * 0.008, 3));
  },
  surface: { rock: [0.87, 0.74], dirt: [0.02, 0.36], grip: 0.97 },
  roads: [
    { width: 6, points: [[-300, 16], [-236, 10], [-176, 18], [-110, 4], [-52, 10], [0, 4], [56, -8], [116, 2], [178, -14], [236, -10], [300, -18]] },
    { width: 5, points: [[-236, 10], [-206, 62], [-164, 104], [-118, 118], [-68, 142], [-30, 190], [4, 214], [52, 186], [88, 146], [118, 124], [168, 104], [212, 44], [236, -10]] },
    { width: 5, points: [[-236, 10], [-222, -30], [-170, -104], [-120, -128], [-66, -140], [-30, -190], [-6, -222], [44, -160], [90, -128], [126, -122], [176, -92], [216, -52], [236, -10]] },
    { width: 4.5, points: [[4, 300], [4, 214], [-10, 150], [16, 96], [6, 40], [0, 4], [-8, -46], [14, -100], [-4, -160], [-6, -222], [-10, -300]] },
  ],
  objects(rng) {
    const o = [], add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, ...extra });
    // pila a sklad dřeva
    add('sawmill', -14, 24, 0.12); add('sawmill', 26, -26, 1.7); add('barn', 40, 22, 0.3); add('house', -42, -24, 1.2, { v: 3 }); add('chimney', -30, 40, 0);
    for (const [x, z, r] of [[-34, 12, 0.1], [-36, 4, 0.05], [12, 20, 1.5], [20, 21, 1.6], [6, -22, 0.2], [-10, -20, 1.4], [-20, -34, 0.6], [44, -8, 1.5], [46, 2, 1.6], [2, 44, 0.1], [22, 40, 0.5], [-48, 22, 1.4]]) add('timber', x, z, r);
    // hájovny, vojenské úkryty a posedy na pasekách
    add('farmhouse', -118, 128, 0.4, { v: 1 }); add('barn', -138, 108, 1.2); add('house', 134, -128, 1.9, { v: 2 }); add('barn', 112, -138, 0.4); add('bunker', -124, -138, 0.5); add('bunker', 124, 136, 3.5); add('bunker', 4, 228, 3.1); add('bunker', -6, -236, 0); add('ruin', -130, -112, 0.7); add('ruin', 104, 118, 0.2); add('house', 18, 204, 1.4, { v: 0 }); add('house', -22, -212, 1.7, { v: 4 });
    for (const [x, z] of [[-88, 96], [96, -96], [-150, -44], [152, 36], [34, 128], [-34, -128]]) add('tower', x, z, rng() * 6);
    for (const [cx, cz] of [[-118, 118], [126, -122], [-120, -128], [118, 124], [4, 214], [-6, -222]]) { for (let i = 0; i < 2; i++) { const a = rng() * 6.283; add('timber', cx + Math.cos(a) * 23, cz + Math.sin(a) * 23, rng() * 3); } for (let i = 0; i < 5; i++) add('stump', cx + rng.range(-24, 24), cz + rng.range(-24, 24), rng() * 6); }
    for (let i = 0; i < 26; i++) { const a = rng() * 6.283, r = rng.range(30, 56); add('stump', Math.cos(a) * r, Math.sin(a) * r, rng() * 6); }
    for (const [x, z, r] of [[-64, 14, Q], [66, -12, Q], [2, 66, 0], [-6, -64, 0], [-200, 14, Q], [200, -14, Q], [-104, 100, 0.8], [108, -104, 0.8]]) add('sandbags', x, z, r);
    // padlé kmeny přes cesty a mezi stromy
    for (const [x, z, r] of [[-86, 6, 0.3], [88, -4, 0.2], [-190, 82, 0.9], [192, -74, 0.8], [10, 118, 1.5], [-2, -130, 1.6], [-78, -136, 0.4], [76, 154, 0.7]]) add('log', x, z, r); for (let i = 0; i < 34; i++) { const x = rng.range(-250, 250), z = rng.range(-250, 250); if (CLEAR.every(([a, b, c]) => Math.hypot(a - x, b - z) > c * 0.7)) add('log', x, z, rng() * 3); }
    add('wreck', -70, -8, 0.8); add('wreck', 76, 10, 2.1); add('wreck', 20, 160, 1.2); add('wreck', -20, -168, 0.3); for (const [x, z] of [[-26, 14], [34, -14], [30, 28], [-126, 112], [120, -130], [-10, 208]]) add('crates', x, z, rng() * 3);
    for (let i = 0; i < 5; i++) { add('fence', -140 + i * 6.05, 142, 0); add('fence', 108 + i * 6.05, -150, 0); }
    return o.filter((a) => a.type !== 'stump' || !o.some((b) => b !== a && Math.hypot(a.x - b.x, a.z - b.z) < (['sawmill', 'barn', 'farmhouse'].includes(b.type) ? 13 : ['house', 'ruin', 'bunker'].includes(b.type) ? 9 : 6)));
  },
  forests,
  scatter: { trees: 240, kinds: ['borovice', 'smrk', 'borovice', 'briza'], bushes: 620, rocks: 330, rockMax: 3.4, decor: 1200 },
  base: [0, 0],
  spawns: {
    player: [[-248, 12, 1.6], [-240, -8, 1.6], [-240, 30, 1.6], [-222, 14, 1.6]],
    enemy: [[248, -12, -1.6], [240, 10, -1.6], [240, -30, -1.6], [222, -12, -1.6], [118, 108, -2.2], [126, -106, -0.9], [4, 198, 3.1], [-6, -204, 0], [164, 104, -2], [172, -94, -1.1]],
  },
  look: {
    sun: { elev: 31, azim: 212, color: '#ffe6bd', intensity: 3.9 }, sky: { top: '#4a7cae', horizon: '#d3dcd6', ground: '#6c7560', cloud: 0.42 },
    fog: { color: '#b4c2b8', density: 0.0031 }, envIntensity: 0.72, exposure: 1.08,
    ground: { grass: ['#434a26', '#6c6e3a'], dirt: ['#54402a', '#7c6040'], rock: ['#666a5e', '#969a8a'], road: ['#5f5040', '#8a7860'] },
    grassTint: ['#4a5a2c', '#7f8a48'], grass: 0.78, water: '#2a3226', paper: { base: [206, 212, 178], hi: [180, 172, 128], line: [118, 104, 66] },
  },
};
