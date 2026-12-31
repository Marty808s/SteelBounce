// Osm stupňů v bitvě: kdo se s kým potká a že těžký tank nejde zničit jednou ranou.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE, PREMIUM, getTank, tierSpan, tierBand, fitTank } from '../src/tank/TankRegistry.js';
import { Match, TICK } from '../src/game/Match.js';
import { CAMPAIGN, matchOptions } from '../src/game/campaign.js';
import { getMap } from '../src/environment/maps/index.js';
import { buildMapData } from '../src/environment/MapData.js';
import { bounds } from '../src/utils/bounds.js';

const spread = (m) => { const k = m.tanks.map((t) => t.config.tier); return Math.max(...k) - Math.min(...k); };
test('rozsah soupeřů má nejvýš 2 stupně a hráč je uvnitř', () => {
  for (let t = 1; t <= 8; t++) for (const up of [0, 1]) for (const r of [0, 0.3, 0.6, 0.9]) { const [a, b] = tierSpan(t, up, r); assert.ok(a >= 1 && b <= 8 && b - a <= 2 && a <= t && t <= b, `${t} ${up} ${r}: ${a}–${b}`); if (!up) assert.equal(b, t); }
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map(tierBand), [1, 1, 3, 3, 5, 5, 7, 7]);
});
test('v žádném režimu ani v kampani nejsou tanky dál než 2 stupně od sebe', () => {
  const map = buildMapData(getMap('udoli')), ids = ['vosa', 'rys', 'volk', 'cep', 'tvrz', 'boure', 'utes', 'koloss'];
  for (const tank of ids) for (const difficulty of ['recruit', 'veteran', 'elite']) for (const mode of ['base', 'destroy', 'survival', 'defend']) for (const seed of [1, 2, 3]) {
    const m = new Match({ map, humans: [{ id: 'p', tank }], enemies: 6, allies: 3, difficulty, mode, seed }); assert.ok(spread(m) <= 2, `${tank} ${mode} ${difficulty}`);
    if (mode === 'survival') { const k = [...m.kinds(), getTank(tank)].map((t) => t.tier); assert.ok(Math.max(...k) - Math.min(...k) <= 2); }
  }
  for (const d of CAMPAIGN) if (d.mode !== 'giant') for (const tank of ids) { const m = new Match({ ...matchOptions(d), map: buildMapData(getMap(d.map)), humans: [{ id: 'p', tank }], seed: 4 }); m.step(new Map(), TICK); assert.ok(spread(m) <= 2, `${d.id} ${tank}`); }
  assert.equal(fitTank('grom', [1, 3]), 'grom'); assert.equal(getTank(fitTank('grom', [6, 8])).type, 'spg');
});
test('zdravý těžký tank nejde zničit jednou ranou tankem stejného stupně', () => {
  for (const h of [...TREE, ...PREMIUM].filter((t) => t.type === 'heavy')) for (const t of [...TREE, ...PREMIUM].filter((q) => q.tier === h.tier)) assert.ok(t.gun.damage * 1.15 * 1.5 < h.stats.hp, `${t.id} → ${h.id}`); // i s vylepšeným dělem a zásahem navíc
});
test('výřez obrázku drží celý tank i s dlouhým dělem, ale ne tenkou anténu', () => {
  const W = 60, H = 30, d = new Uint8ClampedArray(W * H * 4).fill(200), dot = (x, y) => { d[(y * W + x) * 4] = 20; }; for (let y = 10; y < 25; y++) for (let x = 20; x < 50; x++) dot(x, y); for (let x = 5; x < 20; x++) dot(x, 14); for (let y = 0; y < 10; y++) dot(40, y);
  assert.deepEqual(bounds(d, W, H, 40, 0), [5, 10, 50, 25]);
});
