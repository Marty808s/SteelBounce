// Stíhač bez věže se natočí za myší sám, ale zaplatí za to přesností.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, TICK } from '../src/game/Match.js';
import { TANKS } from '../src/tank/TankRegistry.js';
import { makeCommand } from '../src/tank/TankSim.js';
import { autoTurn } from '../src/tank/autoTurn.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getMap } from '../src/environment/maps/index.js';

const ride = (tank, side, over = {}, T = 9) => {
  const m = new Match({ map: buildMapData(getMap('pevnost')), humans: [{ id: 'p', tank }, { id: 'q', tank: 'vosa', team: 1 }], enemies: 0, allies: 0, mode: 'pvp', seed: 1 }), p = m.byId.get('p'), st = {}, a = p.yaw + side, aim = p.pos.clone(); aim.x += Math.sin(a) * 150; aim.z += Math.cos(a) * 150; aim.y += 1;
  let wide = 0, flips = 0, last = 0, y0 = p.yaw; for (let t = 0; t < T; t += TICK) { const c = { ...makeCommand(), aim, ...over }; c.steer = autoTurn(p, c, st); if (c.steer && last && Math.sign(c.steer) !== last) flips++; if (c.steer) last = Math.sign(c.steer); m.step(new Map([['p', c]])); wide = Math.max(wide, p.dispersion / p.config.gun.dispersion); }
  return { p, wide, flips, turned: Math.abs(p.yaw - y0) };
};
test('stíhač: ve stoje se natočí na cíl, necuká a zaměřovač se přitom rozevře', () => {
  for (const t of TANKS.filter((q) => q.turret.limit && q.type === 'td')) for (const side of [1.3, -1.3]) { const r = ride(t.id, side); assert.ok(r.p.aimError < 0.02, `${t.id} nemíří: ${r.p.aimError}`); assert.equal(r.flips, 0, t.id); assert.ok(r.wide > 2, `${t.id} bez ceny: ${r.wide}`); }
});
test('stíhač: malý pohyb myší korbu neotočí, mezerník a jízda mají přednost a věžový tank se nemění', () => {
  assert.ok(ride('frettchen', 0.12, {}, 2).turned < 0.03); assert.ok(ride('frettchen', 1.3, { brake: true }, 2).turned < 0.03);
  const st = {}, p = ride('frettchen', 1.3, { brake: true }, 0.2).p, aim = {}; assert.equal(autoTurn(p, { throttle: 1, steer: 0, aim }, st), 0); assert.equal(autoTurn(p, { throttle: 0, steer: -1, aim }, st), -1); assert.equal(autoTurn(ride('boure', 1.3, {}, 0.2).p, { throttle: 0, steer: 0, aim }, st), 0);
});
