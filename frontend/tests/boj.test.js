// Chování v boji: věžička, dělostřelectvo, obrana základny a kouř.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { MAPS } from '../src/environment/maps/index.js';
import { buildMapData } from '../src/environment/MapData.js';
import { Match, TICK } from '../src/game/Match.js';
import { TankSim, makeCommand } from '../src/tank/TankSim.js';
import { applyUpgrades } from '../src/progress/upgrades.js';
import { TANKS, getTank } from '../src/tank/TankRegistry.js';
import { hitChance } from '../src/game/hitChance.js';
import { Hud } from '../src/ui/Hud.js';

const flat = { heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), gripAt: () => 1, water: null, playHalf: 500 };
const open = { field: flat, collision: { query() {}, raycast: () => ({ type: null }) } };
/** Dva tanky proti sobě na rovině, střelec `from` má soupeře `foe` v dálce D */
function duel(from, foe, D, yaw = Math.PI) {
  const m = new Match({ map: buildMapData(MAPS[0]), humans: [{ id: 'player', tank: from }], enemies: 1, seed: 5 }); m.bots = []; const p = m.player, t = m.addTarget('T', foe, [0, 0, 0]);
  m.tanks = [p, t]; m.world.field = flat; m.world.collision = open.collision; p.spawn(0, -D, 0, m.world); t.spawn(0, 0, yaw, m.world); return { m, p, t };
}
const run = (m, cmd, T) => { for (let i = 0; i < T / TICK; i++) m.step(new Map([['player', cmd]])); };

test('věžička: když svítí zelená, rána většinou prorazí, a nikdy se po ní nesveze', () => {
  for (const [a, b] of [['kladivo', 'sturmwind'], ['sturmwind', 'dogge'], ['kladivo', 'dogge']]) for (const D of [50, 90]) {
    const { m, p, t } = duel(a, b, D, Math.PI * 0.9), c = t.config.hitbox.cupola, aim = new Vector3(c.x, c.y, c.z + (c.node === 'turret' ? t.config.turret.pivot[2] : 0)).applyQuaternion(t.quat).add(t.pos), cmd = { ...makeCommand(), aim }; run(m, cmd, 8);
    let good = 0, n = 0, green = 0;
    for (let k = 0; k < 40; k++) {
      t.hp = t.maxHp = 1e6; for (let i = 0; i < 400; i++) { p.reload = 0; m.step(new Map([['player', cmd]])); } const o = p.gunPivot(), d = p.gunDirection(), h = t.intersect(o, d, 400); if (h && hitChance(p, t, h, o.clone().addScaledVector(d, h.t), d, h.t) > 0.8) green++;
      m.drain(); m.step(new Map([['player', { ...cmd, fire: true }]])); let e = null; for (let i = 0; i < 200 && !e; i++) { m.step(new Map([['player', cmd]])); e = m.drain().find((q) => q.type === 'impact'); } n++; if (e?.damage) good++;
    }
    if (process.env.VYPIS) console.log(a, b, D, { zelena: green, prorazilo: good, z: n }); if (green > n / 2) assert.ok(good >= n * 0.7, `${a} → ${b} na ${D} m: zelená, ale prorazilo jen ${good} z ${n}`);
  }
});
test('dělostřelectvo: rovně trefí, na co míří, obloukem letí rychleji než dřív a dělo jde dolů', () => {
  for (const cfg of TANKS.filter((c) => c.gun.arc)) {
    const t = new TankSim('x', cfg); t.spawn(0, 0, 0, open); const aim = new Vector3(3, 1, 80), go = (cmd) => { for (let i = 0; i < 6 / TICK; i++) t.step(TICK, { ...makeCommand(), ...cmd }, open); };
    go({ aim, flat: true }); assert.ok(!t.lobs && t.aimError < 0.004, cfg.id); const p = t.gunPivot(), v = t.gunDirection().multiplyScalar(t.shellSpeed); let best = 99; for (let i = 0; i < 2000; i++) { v.y -= t.shellGravity / 2000; p.addScaledVector(v, 1 / 2000); best = Math.min(best, p.distanceTo(aim)); } assert.ok(best < 0.4, `${cfg.id} mine o ${best}`);
    go({ aim: new Vector3(0, 0, 200) }); assert.ok(t.lobs && t.flight < 3.2, `${cfg.id} letí ${t.flight} s`); go({ aim: new Vector3(0, -8, 60), flat: true }); assert.ok(t.gunPitch < -0.1, `${cfg.id} náměr ${t.gunPitch}`);
  }
});
test('dělostřelectvo: přímý zásah tlustého čela aspoň ublíží', () => {
  const { m, p, t } = duel('hagel', 'hradba', 60), cmd = { ...makeCommand(), flat: true, aim: new Vector3(0, 1.1, 0) }; run(m, cmd, 6); let hurt = 0; for (let k = 0; k < 10; k++) { t.hp = t.maxHp = 1e6; p.reload = 0; m.step(new Map([['player', { ...cmd, fire: true }]])); run(m, cmd, 2); if (t.hp < 1e6) hurt++; } assert.ok(hurt >= 8, `ublížilo ${hurt} z 10`);
});
test('základna: poslední soupeř ji přijede bránit, ať číhá, nebo je to dělostřelectvo', () => {
  for (const [tank, role] of [['kladivo', 'ambush'], ['boure', 'support'], ['kroupa', undefined]]) {
    let came = 0; for (let k = 0; k < 4; k++) {
      const m = new Match({ map: buildMapData(MAPS[k % MAPS.length]), humans: [{ id: 'player', tank: 'hradba' }], enemies: 1, mode: 'base', seed: 60 + k }); m.despawn(m.bots[0].tank); m.reinforce({ tank, role }); const p = m.player, q = m.freeNear(m.base.x, m.base.z); p.spawn(q.x, q.z, p.yaw, m.world); p.hp = p.maxHp = 1e6;
      for (let T = 0; T < 200 && m.state === 'running' && p.hp === 1e6; T += 1 / 60) m.step(new Map(), 1 / 60); if (p.hp < 1e6) came++;
    } assert.ok(came >= 3, `${tank}: přijel ${came}× ze 4`);
  }
});
test('kouř: značka soupeře za clonou zmizí hned, bez kouře vydrží pět vteřin', () => {
  const { m, p, t } = duel('boure', 'dogge', 60), see = (age) => Hud.prototype.isSpotted.call({ match: m, spotted: new Map([[t.id, m.time - age]]) }, t); m.time = 30; assert.ok(see(3)); assert.ok(!see(6)); m.addSmoke({ id: t.id, pos: t.pos.clone(), yaw: t.yaw }); m.time += 3; assert.ok(!see(3)); assert.ok(see(0.3)); assert.ok(p.alive && getTank('boure'));
});
test('Grobian: nejdelší nabíjení, krátký dostřel i rovně a výbuch, který ublíží i těžkému tanku', () => {
  const c = getTank('grobian'); assert.equal(c.tier, 7); assert.equal(c.parent, 'gewitter'); for (const t of TANKS) if (t !== c) { assert.ok(t.gun.reload < c.gun.reload * 0.8, t.id); if (t.gun.splash) assert.ok(t.gun.splash < c.gun.splash * 0.7 && t.gun.maxRange > c.gun.maxRange, t.id); }
  for (const flat of [true, false]) { // míří na 320 m, ale tam nedohodí
    const t = new TankSim('x', c); t.spawn(0, 0, 0, open); for (let i = 0; i < 8 / TICK; i++) t.step(TICK, { ...makeCommand(), aim: new Vector3(0, 0, 320), flat }, open); const p = t.gunPivot(), v = t.gunDirection().multiplyScalar(t.shellSpeed); while (p.y > 0) { v.y -= t.shellGravity / 2000; p.addScaledVector(v, 1 / 2000); } assert.ok(p.z > 190 && p.z < 220, `${flat ? 'rovně' : 'obloukem'} dopadne na ${p.z} m`);
  }
  for (const foe of ['donner', 'utes', 'hradba', 'titan', 'sovereign']) for (const yaw of [Math.PI, Math.PI / 2]) for (const near of [0, 5]) { // přímý zásah i dopad vedle
    const { m, p, t } = duel('grobian', foe, near ? 90 : 55, yaw); p.config = applyUpgrades(p.config, { gun: 3 }); m.world.collision = { query() {}, raycast: (o, d, L) => (d.y < 0 && o.y + d.y * L < 0 ? { type: 'ground', t: -o.y / d.y, normal: new Vector3(0, 1, 0) } : { type: null }) }; const cmd = { ...makeCommand(), flat: !near, aim: new Vector3(near ? t.config.dims.length * 0.35 + near : 0, near ? 0 : 1.2, 0) }; run(m, cmd, 8); let hurt = 0; for (let k = 0; k < 6; k++) { t.hp = t.maxHp; p.reload = 0; m.step(new Map([['player', { ...cmd, fire: true }]])); run(m, cmd, 3); assert.ok(t.alive, `${foe} padl jednou ranou`); if (t.hp < t.maxHp * 0.95) hurt++; } assert.ok(hurt >= 5, `${foe} ${yaw.toFixed(1)} vedle o ${near}: ublížilo ${hurt} z 6`);
  }
});
test('Grobian řízený počítačem dojede na dostřel a střílí', () => {
  let shots = 0, hurt = 0; for (let k = 0; k < 4; k++) {
    const m = new Match({ map: buildMapData(MAPS[k]), humans: [{ id: 'player', tank: 'donner' }], enemies: 1, mode: 'destroy', seed: 80 + k }); m.despawn(m.bots[0].tank); m.reinforce({ tank: 'grobian' }); const e = m.bots.at(-1).tank, p = m.player; p.hp = p.maxHp = 1e6; assert.equal(e.config.id, 'grobian');
    for (let T = 0; T < 200 && m.state === 'running'; T += 1 / 60) { m.step(new Map(), 1 / 60); for (const q of m.drain()) if (q.type === 'shot' && q.id === e.id) { assert.ok(e.pos.distanceTo(p.pos) <= 215, `střílí na ${e.pos.distanceTo(p.pos)} m`); shots++; } } if (p.hp < 1e6) hurt++;
  } assert.ok(shots >= 8 && hurt >= 3, `výstřelů ${shots}, zasáhl ve ${hurt} ze 4 bitev`);
});
test('Condor: navazuje na Mavericka, je přesný a z hřebene skloní dělo hluboko dolů', () => {
  const c = getTank('condor'), same = TANKS.filter((t) => t.tier === 7 && !t.gun.arc); assert.equal(c.tier, 7); assert.equal(c.parent, 'maverick'); assert.ok(same.filter((t) => t.gun.dispersion < c.gun.dispersion).length <= 1); for (const t of same) assert.ok(t.gun.minPitch >= c.gun.minPitch, t.id);
  const t = new TankSim('x', c); t.spawn(0, 0, 0, open); for (let i = 0; i < 8 / TICK; i++) t.step(TICK, { ...makeCommand(), aim: new Vector3(0, -8, 60) }, open); assert.ok(t.aimError < 0.004 && t.gunPitch < -0.15, `náměr ${t.gunPitch}`);
});
