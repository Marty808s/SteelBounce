// Přístav a tanky řízené počítačem v online bitvě.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match } from '../src/game/Match.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getMap } from '../src/environment/maps/index.js';

const go = new Map([['p', { throttle: 1, steer: 0, fire: false, brake: false }]]);
test('z nábřeží ani z mola tank nespadne do vody', () => {
  for (const [x, z, yaw] of [[100, 85, 0], [-81, 190, 0], [71, 185, 0]]) {
    const m = new Match({ map: buildMapData(getMap('pristav')), humans: [{ id: 'p', tank: 'vosa' }], enemies: 1, allies: 0, seed: 2 }), p = m.player; p.pos.set(x, 2.6, z); p.yaw = yaw;
    for (let i = 0; i < 480; i++) m.step(go, 1 / 60);
    assert.ok(p.pos.y > 2.3, `${x}, ${z}: skončil ve výšce ${p.pos.y.toFixed(2)}`);
  }
});
test('spojenec řízený počítačem přijede na zavolání', () => {
  const m = new Match({ map: buildMapData(getMap('pristav')), humans: [{ id: 'a', tank: 'rys', team: 0 }], crews: [{ id: 'b', team: 0, tank: 'rys', name: 'B' }, { id: 'c', team: 1, tank: 'rys', name: 'C' }], enemies: 0, mode: 'pvp', difficulty: 'recruit', seed: 3 });
  const [a, b, c] = ['a', 'b', 'c'].map((id) => m.byId.get(id)); c.pos.set(240, 3, -20); b.pos.set(-150, 2.6, 8); const d = () => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z), from = d();
  m.rally('follow', a); for (let i = 0; i < 60 * 14; i++) m.step(new Map(), 1 / 60);
  assert.ok(d() < Math.min(45, from - 30), `${from.toFixed(0)} m, pak ${d().toFixed(0)} m`);
});
