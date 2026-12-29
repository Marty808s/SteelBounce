import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, TICK } from '../src/game/Match.js';
import { giantConfig } from '../src/game/Rules.js';
import { CAMPAIGN, matchOptions, evalStars, starsOf, FINALE_CAMO } from '../src/game/campaign.js';
import { getMap } from '../src/environment/maps/index.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getTank } from '../src/tank/TankRegistry.js';
import { Profile } from '../src/progress/Profile.js';

const make = (o) => new Match({ humans: [{ id: 'p', tank: 'vosa' }], enemies: 4, allies: 2, difficulty: 'recruit', seed: 7, ...o, map: buildMapData(getMap(o.map || 'udoli')) });
const run = (m, s) => { for (let i = 0; i < s / TICK && m.state === 'running'; i++) m.step(); };
const wipe = (m) => { for (const t of m.tanks) if (t.team === 1) { t.hp = 0; t.alive = false; } };
const safe = (m) => { m.player.maxHp = m.player.hp = 1e9; return m; };

test('přežití: vlny přicházejí po sobě, opraví tank a po poslední je výhra', () => {
  const m = safe(make({ mode: 'survival', rules: { waves: 2 } })); assert.equal(m.alive(1), 0); run(m, 5); assert.equal(m.rules.wave, 1); assert.ok(m.alive(1) > 0);
  m.player.maxHp = 1000; m.player.hp = 100; wipe(m); run(m, 0.1); assert.equal(m.player.hp, 550); m.player.hp = 1000; run(m, 10); assert.equal(m.rules.wave, 2); wipe(m); run(m, 1); assert.equal(m.state, 'won'); assert.equal(m.reason, 'waves');
});
test('obrana: vlastní body nepřibývají, výdrž do konce je výhra, obsazení prohra', () => {
  const m = safe(make({ mode: 'defend', timeLimit: 25, enemies: 1, allies: 0 })); run(m, 24); assert.ok(m.base.owner !== 0 || m.base.points === 0); run(m, 3); assert.deepEqual([m.state, m.reason], ['won', 'held']);
  const q = safe(make({ mode: 'defend' })); run(q, 1); q.base.points = 100; q.base.owner = 1; run(q, 0.1); assert.deepEqual([q.state, q.reason], ['lost', 'capture']);
});
test('obr: čelo je silnější než dělo hráče, bok slabší', () => {
  const P = getTank('boure'), g = giantConfig('hradba', P); assert.ok(g.armor.hull.front > P.gun.penetration * 1.2); assert.ok(g.armor.hull.side < P.gun.penetration * 0.85); assert.ok(g.dims.length > getTank('hradba').dims.length * 1.4);
  const m = safe(make({ mode: 'giant' })); assert.ok(m.rules.boss.boss); m.rules.boss.alive = false; run(m, 0.1); assert.equal(m.reason, 'giant');
});
test('povely spojencům: přijedou k veliteli a povel jde zrušit', () => {
  const m = safe(make({ mode: 'destroy', enemies: 1, allies: 2 })); wipe(m); m.tanks.find((t) => t.team === 1).alive = true; const e = m.tanks.find((t) => t.team === 1); m.botOf(e).wait = 1e9; m.player.spawn(-120, -60, 0, m.world);
  assert.equal(m.order('follow').length, 2); run(m, 45); for (const t of m.tanks) if (t.team === 0 && !t.isHuman && m.botOf(t).role && !m.botOf(t).gunner) assert.ok(t.pos.distanceTo(m.player.pos) < 45, `${t.name} ${t.pos.distanceTo(m.player.pos)}`);
  m.order('free'); assert.ok(m.bots.every((b) => !b.order));
});
test('každá mise jde založit a běží', () => {
  assert.equal(new Set(CAMPAIGN.map((d) => d.id)).size, 12);
  for (const d of CAMPAIGN) { const m = safe(make({ map: d.map, ...matchOptions(d) })); run(m, 8); assert.equal(m.state, 'running', d.id); assert.ok(m.tanks.every((t) => Number.isFinite(t.pos.x)), d.id); m.state = 'won'; assert.ok(evalStars(d, m) & 1); m.state = 'lost'; assert.equal(evalStars(d, m), 0); }
});
test('kampaň: mise se otevírají postupně a hvězda se platí jen jednou', () => {
  const mem = {}, s = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => { mem[k] = v; } }, P = new Profile(s), [a, b] = CAMPAIGN; assert.ok(P.missionOpen(a.id)); assert.ok(!P.missionOpen(b.id));
  assert.equal(P.finishMission(a, 1).credits, a.reward); assert.equal(P.finishMission(a, 1).credits, 0); assert.equal(P.finishMission(a, 3).credits, Math.round(a.reward * 0.4 / 100) * 100); assert.ok(P.missionOpen(b.id)); assert.equal(starsOf(new Profile(s).missionStars(a.id)), 2);
  assert.equal(P.finishMission(b, 0).credits, 0); assert.ok(!P.missionOpen(CAMPAIGN[2].id)); assert.ok(!P.setCamo('vosa', FINALE_CAMO)); let last; for (const m of CAMPAIGN) last = P.finishMission(m, 1); assert.equal(last.camo, FINALE_CAMO); assert.ok(P.setCamo('vosa', FINALE_CAMO));
});
test('obr: míří a střílí na toho, kdo kolem něj krouží, a doprovod mu jede na pomoc', () => {
  const m = new Match({ map: buildMapData(getMap('udoli')), humans: [{ id: 'p', tank: 'boure' }], enemies: 5, mode: 'giant', difficulty: 'elite', seed: 1 }), p = m.player, b = m.rules.boss, D = 55;
  const q = m.freeNear(b.pos.x + D, b.pos.z); p.spawn(q.x, q.z, 0, m.world); p.hp = p.maxHp = b.hp = b.maxHp = 1e6;
  const pals = m.tanks.filter((t) => t.team === 1 && t !== b && !m.botOf(t).gunner); assert.ok(pals.length); pals.forEach((t, i) => { const s = m.freeNear(b.pos.x - 200, b.pos.z + i * 20); t.spawn(s.x, s.z, 0, m.world); });
  const far = pals.map((t) => t.pos.distanceTo(p.pos));
  for (let i = 0; i < 40 / TICK; i++) {
    const a = Math.atan2(p.pos.x - b.pos.x, p.pos.z - b.pos.z) + 0.5, w = Math.atan2(b.pos.x + Math.sin(a) * D - p.pos.x, b.pos.z + Math.cos(a) * D - p.pos.z) - p.yaw, d = Math.atan2(Math.sin(w), Math.cos(w));
    m.step(new Map([['p', { throttle: Math.abs(d) < 1 ? 1 : 0.2, steer: Math.max(-1, Math.min(1, d * 2)), aim: b.pos.clone().setY(b.pos.y + 2), fire: p.aimError < 0.01 }]]));
  }
  assert.ok(b.stats.shots >= 3, `rány: ${b.stats.shots}`); assert.ok(pals.some((t, i) => t.pos.distanceTo(p.pos) < far[i] - 60), 'doprovod se nepřiblížil');
});
