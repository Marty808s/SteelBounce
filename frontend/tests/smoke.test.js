// Kouřové granáty: clona skryje tank z obou stran, dojde, a online je u všech stejná.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, TICK } from '../src/game/Match.js';
import { makeCommand } from '../src/tank/TankSim.js';
import { AIController, DIFFICULTY } from '../src/ai/AIController.js';
import { makeRng } from '../src/utils/math.js';
import { sees } from '../src/game/spotting.js';
import { SMOKES, SMOKE_TIME, smoked } from '../src/game/smoke.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getMap } from '../src/environment/maps/index.js';

const make = () => { const m = new Match({ map: buildMapData(getMap('udoli')), humans: [{ id: 'a', tank: 'boure' }, { id: 'b', tank: 'rys', team: 1 }], enemies: 0, allies: 0, mode: 'pvp', seed: 2 }), a = m.byId.get('a'), b = m.byId.get('b'); m.world.collision = Object.assign(Object.create(Object.getPrototypeOf(m.world.collision)), m.world.collision, { raycast: () => ({ type: null, trees: 0 }) }); b.pos.set(a.pos.x + Math.sin(a.yaw) * 60, a.pos.y, a.pos.z + Math.cos(a.yaw) * 60); b.speed = 9; a.speed = 9; return { m, a, b }; };
const run = (m, T, cmd = {}) => { for (let t = 0; t < T; t += TICK) m.step(new Map([['a', { ...makeCommand(), ...cmd }]])); };

test('kouř: skryje oba tanky, po chvíli zmizí a granáty dojdou', () => {
  const { m, a, b } = make(); assert.ok(sees(a, b, m) && sees(b, a, m)); m.step(new Map([['a', { ...makeCommand(), smoke: true }]])); assert.equal(a.smokes, SMOKES - 1); assert.equal(m.drain().filter((e) => e.type === 'smoke').length, 1);
  run(m, 0.5, { smoke: true }); assert.equal(a.smokes, SMOKES - 1, 'držení klávesy nevypálí oba'); run(m, 2); assert.ok(!sees(a, b, m) && !sees(b, a, m)); m.step(new Map([['b', { ...makeCommand(), smoke: false }]]));
  run(m, SMOKE_TIME); assert.ok(sees(a, b, m)); for (let i = 0; i < 4; i++) { m.step(new Map([['a', { ...makeCommand(), smoke: true }]])); run(m, 5); } assert.equal(a.smokes, 0);
});
test('kouř: druhý zápas (hráč online) postaví z události stejnou clonu', () => {
  const A = make(), B = make(); A.m.time = B.m.time = 50; A.m.step(new Map([['a', { ...makeCommand(), smoke: true }]])); const e = JSON.parse(JSON.stringify(A.m.drain().find((q) => q.type === 'smoke'))); B.m.time = A.m.time; B.m.addSmoke(e); assert.deepEqual(B.m.clouds, A.m.clouds); assert.equal(B.a.smokes, SMOKES - 1);
  const p = A.a.pos, s = Math.sin(e.yaw), c = Math.cos(e.yaw), far = (k) => ({ x: p.x + s * k, y: p.y + 1, z: p.z + c * k }); assert.ok(smoked(B.m.clouds, 53, far(0), far(60))); assert.ok(!smoked(B.m.clouds, 53, far(0), far(-60)), 'dozadu clona není');
});
test('rentgen: událost zásahu řekne, co se rozbilo', () => {
  const { m, a, b } = make(); const old = m.rng; let n = 0; for (let i = 0; i < 40; i++) { b.hp = b.maxHp; for (const k in b.modules) b.modules[k] = b.guard[k] = 0; const e0 = m.drain(); m.projectiles.push({ id: i + 1000, owner: 'a', team: 0, pos: b.pos.clone().setY(b.pos.y + 0.7).add({ x: Math.cos(b.yaw) * 5, y: 0, z: -Math.sin(b.yaw) * 5 }), vel: b.pos.clone().set(-Math.cos(b.yaw), 0, Math.sin(b.yaw)).multiplyScalar(500), g: 0, life: 1, born: 0, shell: 0 }); m.step(); const L = m.drain(), h = L.find((e) => e.type === 'impact' && e.target); if (!h) continue; assert.ok(Array.isArray(h.parts)); assert.deepEqual([...h.parts].sort(), L.filter((e) => e.type === 'module' && e.on).map((e) => e.module).sort()); n += h.parts.length; } assert.ok(n > 3, `rozbito ${n}`);
});
test('kouř: bot pálí naslepo na poslední známé místo, ale jen chvíli', () => {
  for (const [name, d] of Object.entries(DIFFICULTY)) {
    let shots = 0, hits = 0, late = 0, n = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const { m, a, b } = make(), ai = new AIController(b, m, d, makeRng(seed), 'guard'); a.hp = a.maxHp = 1e6; b.speed = 0; b.yaw = a.yaw + Math.PI;
      const step = (T, cmd = {}) => { for (let t = 0; t < T; t += TICK) m.step(new Map([['a', { ...makeCommand(), ...cmd }], ['b', { ...ai.update(TICK), throttle: 0 }]])); };
      step(5); m.step(new Map([['a', { ...makeCommand(), smoke: true }]])); step(1.6); if (sees(b, a, m)) continue; n++; m.drain();
      const s0 = b.stats.shots, h0 = a.hp; step(8); shots += b.stats.shots - s0; hits += a.hp < h0; const s1 = b.stats.shots; step(1.8); late += b.stats.shots - s1;
    }
    assert.ok(n > 6, `${name}: clona nefunguje (${n})`); assert.ok(shots >= n * 0.5, `${name}: ${shots} ran z ${n}`); assert.ok(late <= n * 0.6, `${name}: pálí moc dlouho (${late})`); if (process.env.VYPIS) console.log(name, { n, shots, hits, late });
  }
});
test('kouř: po výstřelech bot clonu objede ze strany', () => {
  let away = 0, n = 0;
  for (let seed = 1; seed <= 10; seed++) {
    const { m, a, b } = make(), ai = new AIController(b, m, DIFFICULTY.veteran, makeRng(seed), 'flank'); a.hp = a.maxHp = 1e6; b.speed = 0; b.yaw = a.yaw + Math.PI;
    const step = (T, cmd = {}) => { for (let t = 0; t < T; t += TICK) m.step(new Map([['a', { ...makeCommand(), ...cmd }], ['b', ai.update(TICK)]])); };
    step(2); m.step(new Map([['a', { ...makeCommand(), smoke: true }]])); step(1.6); if (sees(b, a, m)) continue; n++;
    const dir = () => Math.atan2(b.pos.x - a.pos.x, b.pos.z - a.pos.z), d0 = dir(); let most = 0; for (let i = 0; i < 11; i++) { step(1); const d = dir() - d0; most = Math.max(most, Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))); } if (most > 0.25) away++;
  }
  if (process.env.VYPIS) console.log('objelo', away, 'z', n); assert.ok(n > 5); assert.ok(away >= n * 0.6, `objelo ${away} z ${n}`);
});
