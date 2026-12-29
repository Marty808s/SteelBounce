// Odhalování: velikost, pohyb, výstřel a křoví.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TANKS, getTank } from '../src/tank/TankRegistry.js';
import { spotBase, spotRange, coverOf, sees, SPOT_MAX } from '../src/game/spotting.js';
import { Match } from '../src/game/Match.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getMap, MAPS } from '../src/environment/maps/index.js';

const match = (tank, map = 'udoli') => { const m = new Match({ map: buildMapData(getMap(map)), humans: [{ id: 'a', tank, team: 0, name: 'a' }, { id: 'b', tank: 'boure', team: 1, name: 'b' }], enemies: 0, allies: 0, mode: 'pvp', seed: 3 }); m.time = 100; return m; };

test('odhalení: malý tank je vidět z menší dálky než velký', () => {
  const b = (id) => spotBase(getTank(id)); assert.ok(b('frettchen') < 180 && b('koloss') > 270); assert.ok(b('vosa') < b('boure') && b('boure') < b('donner'));
  for (const t of TANKS) assert.ok(spotBase(t) >= 165 && spotBase(t) <= SPOT_MAX, t.id);
});

test('odhalení: stojící je hůř vidět, výstřel prozradí, křoví kryje jen ze své strany', () => {
  const m = match('volk'), t = m.byId.get('a'), clear = { ...m, world: { ...m.world, map: { bushes: [] }, collision: { query() {} } } };
  t.speed = 8; const go = spotRange(t, clear, 0, 1); t.speed = 0; const still = spotRange(t, clear, 0, 1); assert.ok(still < go * 0.8);
  t.firedAt = 99; assert.ok(spotRange(t, clear, 0, 1) > go && spotRange(t, clear, 0, 1) <= SPOT_MAX); t.firedAt = 90; assert.equal(spotRange(t, clear, 0, 1), still);
  const hid = { ...clear, world: { ...clear.world, map: { bushes: [-1, 1].map((x) => ({ x: t.pos.x + x, z: t.pos.z + 5, s: 2.2 })) } } };
  assert.ok(spotRange(t, hid, 0, 1) < still * 0.65, 'křoví před tankem'); assert.equal(spotRange(t, hid, 0, -1), still, 'zezadu nekryje');
  const quiet = spotRange(t, hid, 0, 1); t.firedAt = 99; assert.ok(spotRange(t, hid, 0, 1) > quiet * 2, 'po výstřelu křoví skoro nepomůže');
});

test('odhalení: zblízka je vidět každý, za hranicí nikdo a slabší posádka vidí blíž', () => {
  const m = match('frettchen'), t = m.byId.get('a'), eye = m.byId.get('b'); m.world = { ...m.world, map: { bushes: [] }, collision: { query() {}, raycast: () => ({ type: null, trees: 0 }) } };
  const at = (d) => { t.pos.set(eye.pos.x, eye.pos.y, eye.pos.z + d); t.speed = 8; }; at(30); assert.ok(sees(eye, t, m, 0.5)); at(150); assert.ok(sees(eye, t, m) && !sees(eye, t, m, 0.7)); at(200); assert.ok(!sees(eye, t, m)); at(300); t.firedAt = 100; assert.ok(!sees(eye, t, m));
});

test('křoviny: na každé mapě je za co se schovat a rozmístění je pokaždé stejné', () => {
  for (const { id } of MAPS) { const a = buildMapData(getMap(id)).bushes, b = buildMapData(getMap(id)).bushes; const big = a.filter((q) => q.s > 1.8); assert.ok(big.length > 40, `${id}: ${big.length}`); assert.deepEqual(a, b); }
});
