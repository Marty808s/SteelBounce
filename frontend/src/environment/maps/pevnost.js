// Rudá pevnost – vyprahlá náhorní krajina se stolovými horami a starou pevností.
import { smoothstep } from '../../utils/math.js';

export default {
  id: 'pevnost', name: 'Rudá pevnost', subtitle: 'Poušť, stolové hory a zdi pevnosti',
  desc: 'Otevřené duny přejí dalekonosným dělům, skalní průsmyky a pevnost uprostřed boji zblízka.',
  seed: 29, size: 600, cells: 256, water: null,
  height(x, z, n) {
    let h = 5 + n.fbm(x * 0.007, z * 0.007 + 4, 3) * 9;
    // duny
    const dune = 1 - Math.abs(n.get(x * 0.016 + n.get(z * 0.01, 3) * 0.8, z * 0.007));
    h += dune * dune * 3.6 + n.fbm(x * 0.08, z * 0.08, 2) * 0.5;
    // stolové hory s terasami
    const c = Math.hypot(x, z);
    const m = n.fbm(x * 0.0085 + 20, z * 0.0085 + 7, 4) - 0.08 - 0.55 * (1 - smoothstep(60, 115, c))
      - 0.3 * (1 - smoothstep(18, 55, Math.abs(z - 12 * Math.sin(x * 0.015)))) - 0.25 * (1 - smoothstep(14, 40, Math.abs(x))) - 0.3 * smoothstep(215, 250, Math.abs(x));
    h += smoothstep(0.17, 0.21, m) * 10 + smoothstep(0.27, 0.31, m) * 9 + smoothstep(0.37, 0.4, m) * 8;
    const fort = 1 - smoothstep(48, 90, c);
    h = h * (1 - fort) + fort * 9;
    const r = Math.max(Math.abs(x), Math.abs(z));
    return h + smoothstep(280, 340, r) * (16 + 30 * Math.max(0, n.fbm(x * 0.01, z * 0.01, 3) + 0.3));
  },
  surface: { rock: [0.87, 0.76], dirt: [0.02, 0.35], grip: 0.93 },
  roads: [
    { width: 7, points: [[-300, -20], [-210, -30], [-130, -10], [-70, 0], [-20, 0], [20, 0], [70, 0], [130, 18], [210, 30], [300, 10]] },
    { width: 5.5, points: [[0, 0], [2, 60], [-20, 130], [10, 200], [0, 300]] },
    { width: 5.5, points: [[0, 0], [-4, -60], [24, -130], [-6, -210], [10, -300]] },
  ],
  objects(rng) {
    const o = [], add = (type, x, z, rot = 0, extra) => o.push({ type, x, z, rot, ...extra });
    const L = { level: 9 }, R = 42;
    // hradby se čtyřmi branami
    for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
      add('fortTower', sx * R, sz * R, 0, L);
      add('fortWall', sx * 31, sz * R, 0, L); add('fortWall', sx * R, sz * 31, Math.PI / 2, L);
      if (!(sx === 1 && sz === -1)) { add('fortWall', sx * 15.5, sz * R, 0, L); add('fortWall', sx * R, sz * 15.5, Math.PI / 2, L); }
    }
    add('adobeTall', 20, 20, 0, { ...L, v: 0 }); add('adobe', -20, 21, 0.05, { ...L, v: 1 }); add('adobe', -21, -20, 1.6, { ...L, v: 2 }); add('ruin', 21, -21, 0.2, { ...L, v: 1 });
    // osady
    [[-118, 66, 0.3], [-104, 78, 1.2], [-128, 84, 0.8], [140, -40, 0.4], [156, -30, 1.5], [148, -58, 0.1]].forEach(([x, z, r], i) => add(i % 3 === 2 ? 'adobeTall' : 'adobe', x, z, r, { v: i }));
    add('ruin', -112, 98, 0.4, { v: 1 }); add('ruin', 166, -52, 0.9, { v: 1 });
    add('hangar', 206, 60, -1.4); add('hangar', -206, -62, 1.7);
    for (const [x, z, r, v] of [[188, 74, 0.3, 0], [184, 66, 0.34, 2], [-188, -44, 0.2, 1], [-192, -84, 1.2, 0], [60, 110, 0.9, 2], [-64, -112, 0.4, 1], [70, -92, 2, 0], [-58, 118, 1.2, 1]]) add('container', x, z, r, { v });
    add('bunker', 118, 84, -2.2); add('bunker', -112, -92, 0.9); add('tower', 130, 96, 0); add('tower', -126, -104, 0);
    for (const [x, z, r] of [[62, 10, 1.5], [62, -12, 1.6], [-62, 10, 1.5], [-62, -12, 1.6], [10, 62, 0.1], [-12, 62, 0], [10, -62, 0.1], [-14, -62, 0], [106, 70, -2.2], [-100, -80, 0.9]]) add('sandbags', x, z, r);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.28 + 0.2; add('hedgehog', Math.cos(a) * 78 + rng.range(-4, 4), Math.sin(a) * 78 + rng.range(-4, 4), rng() * 3); }
    for (const [x, z, r] of [[88, 6, 1.5], [90, -8, 1.4], [-88, 8, 1.6], [-90, -8, 1.7]]) add('barrier', x, z, r);
    for (const [x, z] of [[30, 6], [-30, -8], [6, 30], [198, 44], [-198, -78], [-116, 74], [150, -46]]) add('crates', x, z, rng() * 3);
    add('wreck', 92, 34, 1); add('wreck', -76, -44, 2.2); add('wreck', 26, -98, 0.3); add('wreck', -150, 20, 1.8);
    return o;
  },
  forests: [
    { x: -150, z: 60, r: 22, density: 0.012, kinds: ['palma'] },
    { x: 120, z: -70, r: 24, density: 0.012, kinds: ['palma'] },
  ],
  scatter: { trees: 130, kinds: ['suchy', 'suchy', 'palma'], bushes: 520, rocks: 520, rockMax: 4.2, decor: 160 },
  base: [0, 0],
  spawns: {
    player: [[-250, -28, 1.6], [-246, -8, 1.6], [-246, -50, 1.6], [-224, -14, 1.6]],
    enemy: [[250, 22, -1.6], [215, -20, -1.6], [10, 235, 3.1], [6, -240, 0], [240, 44, -1.6], [120, 40, -1.7], [130, -100, -1], [90, 150, -2.4], [225, 5, -1.6], [60, -170, -0.8]],
  },
  look: {
    sun: { elev: 26, azim: 300, color: '#ffd9a8', intensity: 3.9 },
    sky: { top: '#5b86b0', horizon: '#ecd6b4', ground: '#b08a5e', cloud: 0.22 },
    fog: { color: '#e2c9a4', density: 0.0017 }, envIntensity: 0.6, exposure: 0.88,
    ground: { grass: ['#a08058', '#c6a478'], dirt: ['#86603f', '#a98058'], rock: ['#7d5542', '#ad8468'], road: ['#99754d', '#c4a377'] },
    grassTint: ['#8d7a42', '#c4ad6a'], grass: 0.16, water: '#446',
  },
};
