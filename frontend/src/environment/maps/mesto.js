// Ocelov – průmyslové město: ulice mezi činžáky, náměstí s radnicí a továrna.
import { smoothstep } from '../../utils/math.js';

const SX = [-100, -30, 40, 110], SZ = [-90, -10, 70], L = 6; // osy ulic a výška města

export default {
  id: 'mesto', name: 'Ocelov', subtitle: 'Ulice, náměstí a továrna',
  desc: 'Souboje za rohem na pár metrů. Za činžákem jste v bezpečí, zídky a pytle nevydrží. Objet město jde po okrajových loukách.',
  seed: 83, size: 600, cells: 256, water: null,
  height(x, z, n) {
    const c = Math.max(Math.abs(x - 5) * 0.94, Math.abs(z + 10)), town = 1 - smoothstep(158, 215, c);
    let h = 6 + n.fbm(x * 0.008, z * 0.008 + 2, 3) * 15 + n.fbm(x * 0.03, z * 0.03, 3) * 2.2 + smoothstep(190, 290, c) * 5;
    h = Math.max(h, 1) * (1 - town) + L * town; const r = Math.max(Math.abs(x), Math.abs(z));
    return h + smoothstep(282, 420, r) * (20 + 18 * n.fbm(x * 0.008, z * 0.008, 3));
  },
  surface: { rock: [0.85, 0.7], dirt: [0.04, 0.34], grip: 1 },
  roads: [
    { width: 11, points: [[-300, -14], [-220, -10], [-160, -10], [-100, -10], [-30, -10], [40, -10], [110, -10], [170, -10], [230, -14], [300, -8]] },
    { width: 10, points: [[36, -300], [44, -230], [40, -170], [40, -90], [40, -10], [40, 70], [40, 150], [34, 220], [40, 300]] },
    { width: 10, points: [[-100, -150], [-100, -90], [-100, -10], [-100, 70], [-100, 130]] }, { width: 10, points: [[-30, -150], [-30, -90], [-30, -10], [-30, 70], [-30, 130]] }, { width: 10, points: [[110, -150], [110, -90], [110, -10], [110, 70], [110, 130]] },
    { width: 10, points: [[-160, -90], [-100, -90], [-30, -90], [40, -90], [110, -90], [170, -90]] }, { width: 10, points: [[-160, 70], [-100, 70], [-30, 70], [40, 70], [110, 70], [170, 70]] },
  ],
  objects(rng) {
    const o = [], add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, level: L, ...extra }); let v = 0; const Q = Math.PI / 2;
    /** Blok činžáků kolem dvora; `skip` vynechá domy a otevře průjezdy */
    const block = (i, j, skip = []) => { const x0 = SX[i] + 9, x1 = SX[i + 1] - 9, z0 = SZ[j] + 9, z1 = SZ[j + 1] - 9, xm = (x0 + x1) / 2; [[x0 + 5.5, z0 + 8, Math.PI], [x0 + 5.5, (z0 + z1) / 2, Math.PI], [x0 + 5.5, z1 - 8, Math.PI], [x1 - 5.5, z0 + 8, 0], [x1 - 5.5, (z0 + z1) / 2, 0], [x1 - 5.5, z1 - 8, 0], [xm, z0 + 5.5, Q], [xm, z1 - 5.5, -Q]].forEach(([x, z, r], k) => { if (!skip.includes(k)) add('tenement', x, z, r, { v: v++ }); }); };
    block(0, 0, [1, 6]); block(1, 0, [4, 7]); block(2, 1, [1, 5]);
    // továrna
    add('factory', 66, -50, 0); add('factory', 94, -40, 0); add('chimney', 80, -72, 0); add('chimney', 60, -26, 0); for (const [x, z, r, q] of [[82, -24, 1.5, 0], [90, -72, 0.2, 1], [54, -76, 0.1, 2]]) add('container', x, z, r, { v: q });
    // náměstí s radnicí
    add('townhall', 5, 44, Math.PI); add('monument', 5, 13, 0); for (const [x, z] of [[-10, 6], [20, 6], [-12, 24], [22, 24]]) add('sandbags', x, z, rng() * 3);
    // kostel, park a pár domů
    add('church', -76, 42, 0.0); add('tenement', -50.5, 7, 0, { v: v++ }); add('tenement', -50.5, 52, 0, { v: v++ });
    // předměstí
    [[-118, -60, 0], [-118, -34, 0], [-120, 16, 0], [-118, 44, 0], [128, -60, Math.PI], [128, -34, Math.PI], [130, 18, Math.PI], [128, 46, Math.PI]].forEach(([x, z, r]) => add('tenement', x, z, r, { v: v++ }));
    [[-76, 88, Q], [-52, 90, Q], [-8, 90, Q], [18, 92, Q], [64, 90, Q], [88, 90, Q], [-76, -110, Q], [-52, -112, Q], [-8, -110, Q], [16, -112, Q], [64, -110, Q], [88, -112, Q]].forEach(([x, z, r], i) => add(i % 3 === 1 ? 'farmhouse' : 'house', x, z, r, { v: i }));
    add('ruin', -146, -46, 0.2); add('ruin', 150, 34, 0.5); add('ruin', -74, -48, 0.3); add('ruin', 74, 32, 1.2); add('ruin', 4, -46, 0.9); add('ruin', -146, 40, 1.4);
    // tramvaje, barikády, zátarasy
    add('tram', -58, -10, Q + 0.12); add('tram', 43, 30, 0.1); add('tram', 74, -90, Q - 0.3); for (const [x, z, r] of [[-103, -30, 0], [-97, 26, 0], [-33, -48, 0], [-27, 34, 0], [10, -14, Q], [70, -6, Q], [107, -32, 0], [113, 34, 0], [36, -58, 0], [-66, 73, Q], [4, -87, Q], [76, 67, Q]]) add('barricade', x, z, r);
    for (const [x, z] of [[-130, -12], [-127, -6], [-133, -3], [140, -14], [137, -8], [143, -4], [40, 104], [36, 108], [44, -126], [38, -122], [-30, 100], [110, -118]]) add('hedgehog', x, z, rng() * 3); add('wreck', -30, 10, 0.4); add('wreck', 108, 74, 1.2); add('wreck', -84, -88, 1.8); add('wreck', 24, -10, 1.4);
    for (const x of SX) for (let z = -140; z <= 120; z += 26) if (!SZ.some((q) => Math.abs(q - z) < 9)) { const e = ((z / 26) | 0) % 2 ? 1 : -1; add('lamp', x + e * 6.6, z, e > 0 ? -Q : Q); } for (let x = -150; x <= 150; x += 28) if (!SX.some((q) => Math.abs(q - x) < 9)) add('lamp', x, -17, 0);
    const out = (type, x, z, rot, extra) => o.push({ type, x, z, rot, ...extra }); out('bunker', -206, 60, 1.6); out('bunker', 210, -70, -1.6); out('tower', -212, 76, 0); out('tower', 218, -84, 0); out('barn', -200, -84, 0.3); out('barn', 204, 92, 0.2); out('farmhouse', -218, -64, 1.2, { v: 2 }); out('farmhouse', 222, 70, 1.8, { v: 1 }); out('hangar', -30, 196, 3.1); out('hangar', 96, -206, 0.1); for (let i = 0; i < 10; i++) out('haybale', -196 + rng.range(-16, 16), 122 + rng.range(-12, 12), rng() * 3); for (let i = 0; i < 8; i++) out('crates', rng.pick([-60, 60, -20, 20, -66, 86]) + rng.range(-3, 3), rng.pick([-50, 34, -30]) + rng.range(-4, 4), rng() * 3); return o;
  },
  forests: [
    { x: -67, z: 16, r: 13, density: 0.02, kinds: ['buk', 'briza'] }, { x: -200, z: 190, r: 52, density: 0.026, kinds: ['buk', 'smrk'] }, { x: 190, z: 200, r: 50, density: 0.026, kinds: ['buk', 'briza'] }, { x: -190, z: -190, r: 54, density: 0.026, kinds: ['smrk', 'buk'] }, { x: 208, z: -190, r: 48, density: 0.026, kinds: ['buk'] }, { x: -60, z: -210, r: 36, density: 0.026, kinds: ['briza', 'buk'] }, { x: 100, z: 190, r: 34, density: 0.026, kinds: ['buk'] },
  ],
  scatter: { trees: 170, kinds: ['buk', 'briza', 'buk'], bushes: 260, rocks: 150, rockMax: 2.4, decor: 700 },
  base: [-10, 0],
  spawns: {
    player: [[-250, -10, 1.6], [-244, 12, 1.6], [-244, -34, 1.6], [-226, -10, 1.6]],
    enemy: [[250, -10, -1.6], [244, 16, -1.6], [240, -36, -1.6], [40, 244, 3.1], [44, -246, 0], [170, -120, -1.2], [172, 124, -2], [110, 140, -2.6], [226, -10, -1.6], [-30, 150, 3.1]],
  },
  look: {
    sun: { elev: 29, azim: 118, color: '#ffe9cf', intensity: 3.2 }, sky: { top: '#5f7f9f', horizon: '#d2d2cb', ground: '#77766c', cloud: 0.66 },
    fog: { color: '#c2c5c0', density: 0.0024 }, envIntensity: 0.64, exposure: 0.96,
    ground: { grass: ['#54582f', '#7d7b48'], dirt: ['#5c5346', '#857a68'], rock: ['#66645e', '#8f8c84'], road: ['#4b4a48', '#7c7974'] },
    grassTint: ['#5a5f32', '#98935a'], grass: 0.8, water: '#456', paper: { base: [222, 217, 200], hi: [186, 172, 140], line: [140, 112, 84] },
  },
};
