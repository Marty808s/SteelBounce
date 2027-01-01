// Automatické testy simulace – běží v Node.js bez grafiky: npm test
import test from 'node:test';
import assert from 'node:assert/strict';
import { Vector3 } from 'three';
import { MAPS } from '../src/environment/maps/index.js';
import { buildMapData } from '../src/environment/MapData.js';
import { Match, TICK } from '../src/game/Match.js';
import { TankSim, makeCommand } from '../src/tank/TankSim.js';
import { TANKS, getTank } from '../src/tank/TankRegistry.js';
import { Training, TRAINING } from '../src/game/Training.js';
import { applyCondition, pickCondition, CONDITION_IDS } from '../src/environment/conditions.js';
import { ramDamage, faceTo } from '../src/physics/ramming.js';
import { encodeSnapshot, applySnapshot, encodeCommand, decodeCommand } from '../src/multiplayer/protocol.js';

const maps = Object.fromEntries(MAPS.map((m) => [m.id, () => buildMapData(m)]));
const flat = { heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), gripAt: () => 1, water: null, playHalf: 500 };
const flatWorld = { field: flat, collision: { query() {}, raycast: () => ({ type: null }) } };
const drive = (t, cmd, s, w = flatWorld) => { for (let i = 0; i < s / TICK; i++) t.step(TICK, { ...makeCommand(), ...cmd }, w); };

for (const cfg of TANKS) test(`jízda: ${cfg.name}`, () => {
  const t = new TankSim('x', cfg); t.spawn(0, 0, 0, flatWorld);
  drive(t, { throttle: 1 }, 12);
  assert.ok(Math.abs(t.speed - cfg.stats.speed) < 0.3, `rychlost ${t.speed}`);
  assert.ok(t.pos.z > 40);
  drive(t, { throttle: 0, brake: true }, 4); assert.ok(Math.abs(t.speed) < 0.01, 'zabrzdí');
  drive(t, { throttle: -1 }, 5); assert.ok(t.speed < -cfg.stats.reverse * 0.8, 'couvá');
  drive(t, { throttle: 0, brake: true }, 3);
  const y = t.yaw; drive(t, { steer: 1 }, 1); assert.ok(t.yaw > y, 'A zatáčí doleva');
});

test('věž míří nezávisle na korbě a střela zasáhne cíl', () => {
  for (const cfg of TANKS.filter((c) => !c.turret.limit && !c.gun.arc)) {
    const t = new TankSim('x', cfg); t.spawn(0, 0, 0, flatWorld);
    const aim = new Vector3(-90, 2, -70);
    drive(t, { aim }, 9);
    assert.equal(t.yaw, 0);
    assert.ok(t.aimError < 0.003, `${cfg.id} ${t.aimError}`);
    const p = t.gunPivot(), v = t.gunDirection().multiplyScalar(cfg.gun.velocity);
    let best = 1e9;
    for (let i = 0; i < 8000; i++) { v.y -= 9.8 / 10000; p.addScaledVector(v, 1 / 10000); best = Math.min(best, p.distanceTo(aim)); }
    assert.ok(best < 0.4, `${cfg.id} mine o ${best}`);
  }
});

test('dělostřelectvo trefí bod obloukem, stíhač bez věže má omezený odměr', () => {
  for (const cfg of TANKS.filter((c) => c.gun.arc)) for (const d of [70, 180, Math.min(330, cfg.gun.maxRange - 5)]) {
    const t = new TankSim('x', cfg); t.spawn(0, 0, 0, flatWorld); const aim = new Vector3(4, 0, d);
    drive(t, { aim }, 8); assert.ok(t.aimError < 0.004, `${cfg.id} ${t.aimError}`);
    const p = t.gunPivot(), v = t.gunDirection().multiplyScalar(t.shellSpeed); let top = 0;
    while (p.y > 0) { v.y -= t.shellGravity / 2000; p.addScaledVector(v, 1 / 2000); top = Math.max(top, p.y); }
    assert.ok(Math.hypot(p.x - aim.x, p.z - aim.z) < 1.5, `${cfg.id} na ${d} m mine o ${Math.hypot(p.x - aim.x, p.z - aim.z)}`); assert.ok(top > d * 0.2);
  }
  for (const cfg of TANKS.filter((c) => c.turret.limit)) { const t = new TankSim('x', cfg); t.spawn(0, 0, 0, flatWorld); drive(t, { aim: new Vector3(90, 1, 0) }, 8); assert.ok(Math.abs(t.turretYaw) <= cfg.turret.limit + 1e-6); assert.ok(t.aimError > 0.5); }
});

test('každý tank: úplná konfigurace a vlastní model', async () => {
  const { MODELS } = await import('../src/tank/models/index.js'); const { Kit } = await import('../src/tank/kit.js'); const sizes = new Set();
  for (const c of TANKS) {
    const m = MODELS[c.id]; assert.ok(m?.build && m.paint, c.id); const k = new Kit(c), g = k.model(m), parts = k.finish();
    for (const n of ['hull', 'turret', 'gun', 'barrel']) assert.ok(parts[n], `${c.id} ${n}`); let n = 0; for (const q of Object.values(parts)) for (const geo of Object.values(q)) for (const v of geo.attributes.position.array) n += Math.round(Math.abs(v) * 1000);
    assert.ok(!sizes.has(n), `${c.id} má stejný model jako jiný tank`); sizes.add(n); assert.ok(g.wheels.length >= 5);
    for (const v of [c.stats.hp, c.stats.speed, c.gun.damage, c.gun.reload, c.armor.hull.front, c.hitbox.hull.h]) assert.ok(v > 0, c.id);
    assert.ok(g.trackX * 2 + g.trackWidth < c.dims.width + 0.25, `${c.id} pásy širší než korba`);
  }
  for (const nat of ['cs', 'de', 'su', 'us', 'gb']) assert.equal(new Set(TANKS.filter((t) => t.nation === nat).map((t) => t.type)).size, 5, `${nat} nemá všech pět druhů`);
});

test('ničení: proražení podle hmotnosti, celé domy a pevné věci stojí', () => {
  const m = new Match({ map: maps.udoli(), enemies: 1, seed: 4 }), C = m.world.collision, F = m.world.field, find = (t) => C.colliders.find((c) => c.type === t && c.active); m.bots.length = 0;
  const ram = (id, type, speed) => { const c = find(type), t = new TankSim('x', getTank(id)); const nx = Math.sin(c.rot || 0), nz = Math.cos(c.rot || 0); t.spawn(c.x - nx * (c.hd + t.config.dims.length / 2 + 1), c.z - nz * (c.hd + t.config.dims.length / 2 + 1), Math.atan2(nx, nz), m.world); t.speed = speed; let hit = null; for (let i = 0; i < Math.ceil(1.5 / TICK) && !hit; i++) { t.speed = speed; t.step(TICK, { ...makeCommand(), throttle: 1 }, m.world, (k) => { if (k === c || k.type === type) hit = k; }); } if (hit) hit.active = false; return !!hit; };
  assert.equal(ram('vosa', 'stonewall', 3), true, 'zídku rozdrtí i lehký'); assert.equal(ram('vosa', 'ruin', 4), false, 'lehký se do zdi rozbitého domu musí opřít'); assert.equal(ram('vosa', 'ruin', 6.5), true, 'nebo rozjet'); assert.equal(ram('hradba', 'ruin', 3), true); assert.equal(ram('hradba', 'stonewall', 3.2), true, 'těžký prorazí krokem');
  assert.equal(ram('boure', 'sandbags', 8), true); assert.equal(ram('hradba', 'house', 8), false); assert.equal(ram('boure', 'barn', 9), false); assert.equal(ram('hradba', 'barn', 7), false, 'celou stodolu neprojede nikdo'); assert.equal(ram('vosa', 'shed', 5.5), true, 'kůlnu s rozjezdem i lehký'); assert.equal(ram('hradba', 'shed', 2), true);
  // dům ani kostel střelbou nespadne
  const shoot = (c, n) => { const p = m.player; for (let i = 0; i < n; i++) { const y = F.heightAt(c.x, c.z) + 2.5, R = c.bound + 14; m.projectiles.push({ id: 1e6 + i, owner: p.id, team: 0, pos: new Vector3(c.x + R, y, c.z), vel: new Vector3(-800, 0, 0), life: 1 }); for (let k = 0; k < 5; k++) m.step(); } };
  m.player.config.gun.damage = 300; const h = find('house'), o = m.map.objects[h.ref]; shoot(h, 2); assert.ok(!o.collapsed); shoot(h, 12); assert.ok(h.active && !o.collapsed, 'celý dům stojí'); assert.ok(!m.drain().some((e) => e.type === 'collapse'));
  const k = find('church'); shoot(k, 12); assert.ok(k.active && !m.map.objects[k.ref].collapsed, 'kostel stojí');
});

test('pancíř: čelo Hradby vydrží Rysa, bok korby Rysa ne', () => {
  const rys = getTank('rys'), hradba = getTank('hradba');
  const t = new TankSim('h', hradba); t.spawn(0, 0, 0, flatWorld);
  const f = t.intersect(new Vector3(0, 1.1, 50), new Vector3(0, 0, -1), 100);
  assert.equal(f.face, 'front'); assert.ok(f.armor > rys.gun.penetration * 1.15);
  const s = new TankSim('r', rys); s.spawn(0, 0, Math.PI / 2, flatWorld);
  const h = s.intersect(new Vector3(0, 0.9, 50), new Vector3(0, 0, -1), 100);
  assert.equal(h.face, 'side'); assert.ok(h.armor < rys.gun.penetration * 0.8);
});

for (const def of MAPS) test(`mapa ${def.name}: spawny průjezdné a propojené`, () => {
  const m = maps[def.id]();
  assert.ok(m.trees.length > 50, 'stromy');
  const [px, pz] = def.spawns.player[0];
  for (const [x, z] of [...def.spawns.player, ...def.spawns.enemy]) {
    assert.ok(m.nav.isFree(x, z), `spawn ${x},${z} není volný`);
    const p = m.nav.findPath(px, pz, x, z);
    assert.ok(p, `ke spawnu ${x},${z} nevede cesta`);
    const e = p.at(-1); if (e) assert.ok(Math.hypot(e.x - x, e.z - z) < 10);
  }
});

for (const def of MAPS) test(`AI proti AI na mapě ${def.name}`, () => {
  const match = new Match({ map: maps[def.id](), humans: [{ id: 'p', tank: 'hradba' }], allies: 3, enemies: 4, difficulty: 'veteran', seed: 5 });
  match.player.maxHp = match.player.hp = 1e7; // figurant
  const start = match.tanks.map((t) => t.pos.clone()), far = start.map(() => 0);
  const T0 = performance.now(); let ticks = 0, max = 0;
  const ev = {};
  while (match.state === 'running' && match.time < 420) {
    const a = performance.now(); match.step(); max = Math.max(max, performance.now() - a); ticks++;
    for (const e of match.drain()) { const k = e.result || e.type; ev[k] = (ev[k] || 0) + 1; }
    for (const t of match.tanks) assert.ok(Number.isFinite(t.pos.x + t.pos.y + t.quat.w), 'NaN');
    match.tanks.forEach((t, i) => { far[i] = Math.max(far[i], t.pos.distanceTo(start[i])); });
  }
  console.log(`  ${def.id}: ${match.state} za ${match.time.toFixed(0)} s, krok ⌀ ${((performance.now() - T0) / ticks).toFixed(3)} ms, max ${max.toFixed(1)} ms`, JSON.stringify(ev));
  match.tanks.forEach((t, i) => { if (!t.isHuman && t.config.type !== 'spg') assert.ok(far[i] > 25, `${t.name} (${t.config.id}) se nehýbe`); });
  assert.ok(ev.shot > 10 && ev.pen > 3 && ev.destroyed >= 1);
});

test('výhra, prohra a skóre', () => {
  const map = maps.udoli();
  const m = new Match({ map, humans: [{ id: 'p', tank: 'kladivo' }], enemies: 1, seed: 2 });
  const e = m.tanks[1], p = m.player;
  e.spawn(p.pos.x + 40, p.pos.z, Math.PI, m.world); m.bots.length = 0; e.hp = 1;
  const cmd = { ...makeCommand(), aim: e.pos.clone().add(new Vector3(0, 1.0, 0)) };
  for (let i = 0; i < 25 / TICK && m.state === 'running'; i++) { cmd.fire = p.aimError < 0.004; m.step(new Map([['p', cmd]])); }
  assert.equal(m.state, 'won'); assert.equal(p.stats.kills, 1); assert.ok(p.stats.score >= 1500);
  const l = new Match({ map, enemies: 1 }); l.player.alive = false; l.step(); assert.equal(l.state, 'lost');
});

test('multiplayer: snímek a povel přežijí serializaci', () => {
  const map = maps.pevnost(), opt = { map, enemies: 3, seed: 3 };
  const a = new Match(opt), b = new Match(opt);
  for (let i = 0; i < 300; i++) a.step(new Map([['player', { ...makeCommand(), throttle: 1 }]]));
  applySnapshot(b, JSON.parse(JSON.stringify(encodeSnapshot(a))));
  a.tanks.forEach((t, i) => assert.ok(t.pos.distanceTo(b.tanks[i].pos) < 0.01));
  const c = { throttle: 1, steer: -0.5, brake: false, aim: { x: 1, y: 2, z: 3 }, fire: true, repair: false, shell: 1, smoke: true, flat: true };
  assert.deepEqual(decodeCommand(JSON.parse(JSON.stringify(encodeCommand(7, c)))), { tick: 7, cmd: c });
});
test('led na jezeře: tank po něm jede, ale hůř brzdí', () => {
  const map = maps.zima(), w = { field: map.field, collision: { query() {}, raycast: () => ({ type: null }) } };
  assert.ok(map.field.iceAt(8, -14)); assert.ok(!map.field.iceAt(-118, 20));
  const stop = (world, x, z) => { const t = new TankSim('x', getTank('vosa')); t.spawn(x, z, 0, world); t.speed = 9; const a = t.pos.clone(); drive(t, { brake: true }, 6, world); assert.ok(Math.abs(t.speed) < 0.05); return t.pos.distanceTo(a); };
  const ice = stop(w, 8, -30), ground = stop(flatWorld, 0, 0); assert.ok(ice > ground * 1.7, `${ice} / ${ground}`);
});

test('části tanku: přetržený pás zastaví, motor zpomalí, dělo ztratí přesnost, oprava pomůže', () => {
  const mk = () => { const t = new TankSim('x', getTank('boure')); t.spawn(0, 0, 0, flatWorld); return t; };
  const a = mk(); drive(a, { throttle: 1 }, 5); assert.ok(a.breakModule('track', -1)); assert.equal(a.breakModule('track'), false); drive(a, { throttle: 1, steer: 1 }, 3); assert.ok(Math.abs(a.speed) < 0.05); const y = a.yaw; drive(a, { steer: 1 }, 1); assert.ok(Math.abs(a.yaw - y) < 0.01);
  drive(a, { throttle: 1 }, 12); assert.ok(Math.abs(a.speed) < 0.05, 'pás se sám opraví až po 20 s'); drive(a, { throttle: 1 }, 6.5); assert.ok(a.speed > 2, 'posádka pás spraví'); assert.equal(a.breakModule('track'), false, 'chvíli po opravě je odolný');
  const b = mk(); b.modules.engine = 99; drive(b, { throttle: 1 }, 14); assert.ok(b.speed < b.config.stats.speed * 0.55 && b.speed > 2);
  const c = mk(); c.modules.gun = 99; drive(c, {}, 5); assert.ok(c.dispersion > c.config.gun.dispersion * 1.8);
  c.fixed.length = 0; const r = c.tryRepair(); assert.deepEqual(r, ['gun']); assert.equal(c.modules.gun, 0); assert.ok(c.repairCooldown > 0);
  const d = mk(); d.hp = 100; assert.equal(d.tryRepair(), null, 'bez poškozené části není co opravit'); d.breakModule('engine'); assert.ok(d.tryRepair()); assert.equal(d.hp, 100, 'životy oprava nepřidává');
});
test('střely: tříštivá neprorazí čelo, ale ublíží; na slabý pancíř bolí víc; změna stojí čas', () => {
  const shoot = (target, shell, face) => {
    const m = new Match({ map: maps.pevnost(), humans: [{ id: 'p', tank: 'rys' }], enemies: 1, seed: 8 }); m.bots.length = 0; const e = m.tanks[1], T = new TankSim(e.id, getTank(target), { team: 1 }); m.tanks[1] = T; m.byId.set(T.id, T); T.spawn(0, 0, face, m.world); let dmg = 0;
    for (let i = 0; i < 12; i++) { T.hp = T.maxHp; m.projectiles.push({ id: i, owner: 'p', team: 0, pos: new Vector3(0, T.pos.y + 1.0, 12), vel: new Vector3(0, 0, -800), life: 1, shell }); m.step(); m.step(); dmg += T.maxHp - T.hp; } return dmg / 12;
  };
  assert.equal(shoot('hradba', 0, 0), 0, 'průbojná se od čela odrazí'); const he = shoot('hradba', 1, 0); assert.ok(he > 5 && he < 60, `tříštivá na čelo ${he}`); const soft = shoot('hagel', 1, Math.PI), ap = shoot('hagel', 0, Math.PI); assert.ok(soft > ap * 1.1, `${soft} / ${ap}`);
  const t = new TankSim('x', getTank('boure')); t.spawn(0, 0, 0, flatWorld); drive(t, { shell: 1 }, 0.1); assert.equal(t.shell, 1); assert.ok(t.reload > 2); drive(t, { shell: 1 }, 4); assert.equal(t.reload, 0);
});
test('základna: obsazení vyhraje, soupeř v kruhu zastaví body, zásah je ubere', () => {
  const m = new Match({ map: maps.pevnost(), enemies: 1, seed: 3, mode: 'base' }); m.bots.length = 0; const [p, e] = m.tanks, B = m.base, run = (s) => { for (let i = 0; i < s / TICK; i++) m.step(); };
  p.spawn(B.x, B.z, 0, m.world); run(38); assert.equal(B.points, 0, 'zatím zavřená'); run(32); assert.ok(B.points > 25 && B.owner === 0, String(B.points));
  e.spawn(B.x + 10, B.z, 0, m.world); const v = B.points; run(3); assert.equal(B.points, v); assert.ok(B.contested); e.spawn(B.x + 90, B.z, 0, m.world); B.interrupt(p, 0.2); assert.ok(B.points < v - 8);
  run(100); assert.equal(m.state, 'won'); assert.equal(m.reason, 'capture'); assert.ok(p.stats.capture > 90);
});
for (const def of MAPS) test(`AI bojuje o základnu na mapě ${def.name}`, () => {
  const m = new Match({ map: maps[def.id](), humans: [{ id: 'p', tank: 'hradba' }], allies: 2, enemies: 5, difficulty: 'recruit', seed: 9, mode: 'base' }); m.player.maxHp = m.player.hp = 1e7; const ev = {}; let max = 0;
  while (m.state === 'running' && m.time < 420) { m.step(); max = Math.max(max, m.base.points); for (const e of m.drain()) { const k = e.type === 'module' ? `${e.module}${e.on ? '-' : '+'}` : e.type; ev[k] = (ev[k] || 0) + 1; } }
  console.log(`  ${def.id}: ${m.state}/${m.reason} za ${m.time.toFixed(0)} s, nejvíc bodů ${max.toFixed(0)}`, JSON.stringify(ev)); assert.ok(max > 10, 'nikdo neobsazoval');
});

test('výcvik: všechny kroky jdou projít v daném pořadí', () => {
  const map = maps[TRAINING.map](), m = new Match({ map, humans: [{ id: 'p', tank: TRAINING.tank }], enemies: 0, mode: 'training', base: TRAINING.base, seed: 4 }), P = m.player; P.spawn(...TRAINING.start, m.world); const T = new Training(m), cmd = makeCommand(), seen = [];
  const run = (until, limit, act) => { const s = T.step; for (let i = 0; i < limit / TICK && T.step === s && !T.done; i++) { act?.(); m.step(new Map([['p', cmd]])); T.update(TICK, m.drain()); } assert.ok(T.step > s || T.done, `krok ${s + 1} se nedokončil: ${T.text}`); seen.push(s); };
  const to = ([x, z]) => () => { const a = Math.atan2(x - P.pos.x, z - P.pos.z), d = Math.atan2(Math.sin(a - P.yaw), Math.cos(a - P.yaw)); cmd.steer = Math.max(-1, Math.min(1, d * 2)); cmd.throttle = Math.abs(d) < 0.7 ? 1 : 0; };
  const fire = (t) => () => { cmd.throttle = cmd.steer = 0; cmd.aim = t.pos.clone().add(new Vector3(0, 0.95, 0)); cmd.fire = P.aimError < 0.004 && P.dispersion < P.config.gun.dispersion * 1.3; };
  T.look(2); run(0, 3); run(1, 30, to(TRAINING.mark)); run(2, 40, fire(T.targets.side)); run(3, 30, fire(T.targets.front)); assert.ok(T.targets.front.alive, 'z čela prorazit nejde');
  const F = T.targets.front, flank = [F.pos.x - 17, F.pos.z + 17]; let there = false; cmd.fire = false; run(4, 60, () => { there ||= Math.hypot(P.pos.x - flank[0], P.pos.z - flank[1]) < 9; if (there) fire(F)(); else { cmd.fire = false; to(flank)(); } });
  P.spawn(-22, -66, -0.3, m.world); cmd.shell = 1; run(5, 60, fire(T.targets.soft)); cmd.fire = false; assert.ok(P.modules.track > 0, 'pás je přetržený'); run(6, 5, () => { cmd.repair = true; }); assert.equal(P.modules.track, 0); cmd.repair = false; run(7, 60, () => { if (Math.hypot(P.pos.x - TRAINING.bush[0], P.pos.z - TRAINING.bush[1]) > 3) to(TRAINING.bush)(); else cmd.throttle = cmd.steer = 0; }); run(8, 5, () => { cmd.smoke = true; }); cmd.smoke = false; P.spawn(...TRAINING.base, 0, m.world); run(9, 40, () => { cmd.throttle = cmd.steer = 0; });
  assert.ok(T.done); assert.equal(m.state, 'won'); assert.equal(m.reason, 'training'); assert.equal(seen.length, 10);
});
test('počasí: mění vzhled i pravidla, mapu nechává být', () => {
  const def = MAPS[0], before = JSON.stringify(def.look); for (const id of CONDITION_IDS) for (const d of MAPS) { const c = applyCondition(d, id); assert.equal(c.condition, id); assert.equal(c.height, d.height); assert.ok(/^#[0-9a-f]{6}$/.test(c.look.fog.color) && c.look.fog.density > 0, `${d.id} ${id}`); } assert.equal(JSON.stringify(def.look), before);
  assert.equal(pickCondition('fog'), 'fog'); assert.equal(pickCondition('random', 0), 'clear'); assert.ok(CONDITION_IDS.includes(pickCondition('random', 0.999)));
  const m = new Match({ map: buildMapData(applyCondition(def, 'fog')), enemies: 1, seed: 2 }); assert.equal(m.weather.view, 0.5); const b = m.bots[0], p = m.player, base = new Match({ map: maps.pevnost(), enemies: 1 }); assert.equal(base.weather.view, 1); assert.ok(b && p);
  const storm = { ...flatWorld, weather: { view: 1, grip: 0.88, aim: 1.12 } }, t = new TankSim('x', getTank('vosa')); t.spawn(0, 0, 0, storm); drive(t, { throttle: 1 }, 10, storm); assert.ok(t.speed < t.config.stats.speed * 0.9);
});
test('zničení: zapíše, kdo a kam trefil', () => {
  const m = new Match({ map: maps.pevnost(), humans: [{ id: 'p', tank: 'vosa' }], enemies: 1, seed: 8 }); m.bots.length = 0; const [p, e] = m.tanks; p.spawn(0, 0, 0, m.world); p.hp = 1;
  for (let i = 0; i < 20 && p.alive; i++) { m.projectiles.push({ id: i, owner: e.id, team: 1, pos: new Vector3(12, p.pos.y + 1, 0), vel: new Vector3(-800, 0, 0), life: 1, muzzle: new Vector3(60, 5, 0) }); for (let s = 0; s < Math.ceil(0.05 / TICK) && p.alive; s++) m.step(); }
  assert.equal(p.alive, false); assert.equal(p.death.by, e.id); assert.equal(p.death.face, 'side'); assert.equal(p.death.from.x, 60); assert.ok(p.death.armor > 0 && p.death.effective >= p.death.armor && p.death.pen > 0); assert.equal(m.reason, 'dead');
});

const arena = (list, field = flat) => { const m = new Match({ map: maps.udoli(), humans: list.map(([tank, team], i) => ({ id: `t${i}`, tank, team })), enemies: 0, mode: 'pvp', seed: 4 }); Object.assign(m.world, { field, collision: flatWorld.collision }); m.tanks.forEach((t, i) => { const [, , x, z, yaw] = list[i]; t.spawn(x, z, yaw, m.world); }); return m; };
const go = (m, s, cmds = {}) => { const ev = []; for (let i = 0; i < s / TICK; i++) { m.step(new Map(Object.entries(cmds).map(([k, c]) => [k, { ...makeCommand(), ...c }])), TICK); ev.push(...m.drain()); } return ev; };
test('náraz: rozhoduje hmotnost, rychlost a strana, spojenec se jen odstrčí', () => {
  let m = arena([['taran', 0, 0, 0, 0], ['vosa', 1, 0, 30, 1.5708]]), [a, b] = m.tanks, ev = go(m, 5, { t0: { throttle: 1 } });
  assert.ok(ev.some((e) => e.type === 'bump') && ev.some((e) => e.result === 'ram' && e.target === 't1')); assert.ok(b.maxHp - b.hp > b.maxHp * 0.25, `lehký ${b.hp}/${b.maxHp}`); assert.ok(a.maxHp - a.hp < a.maxHp * 0.03); assert.ok(b.pos.z > 32, 'odhodí ho'); assert.equal(a.stats.damage, b.stats.taken); assert.equal(a.stats.hits, 0);
  m = arena([['taran', 0, 0, 0, 0], ['vosa', 0, 0, 30, 1.5708], ['vosa', 1, 300, 0, 0]]); go(m, 5, { t0: { throttle: 1 } }); assert.equal(m.tanks[1].hp, m.tanks[1].maxHp); assert.ok(m.tanks[1].pos.z > 32);
  const x = new TankSim('x', getTank('dogge')), y = new TankSim('y', getTank('dogge')); assert.equal(faceTo(x, 0, 1), 'front'); assert.equal(faceTo(x, 1, 0), 'side'); assert.equal(faceTo(x, 0, -1), 'rear');
  assert.equal(ramDamage(x, y, 3, 0, 1), 0); assert.ok(ramDamage(x, y, 12, 1, 0) > ramDamage(x, y, 12, 0, 1) * 1.5); assert.ok(ramDamage(x, y, 12, 1, 0) > ramDamage(x, y, 6, 1, 0) * 3); assert.ok(ramDamage(x, y, 99, 1, 0) <= x.maxHp * 0.4);
});
test('náraz mimo střed tank stočí a stojící tanky v kontaktu si neubližují', () => {
  let m = arena([['eber', 0, 2.2, 0, 0], ['habicht', 1, 0, 26, 1.5708]]), b = m.tanks[1]; const y = b.yaw; go(m, 4, { t0: { throttle: 1 } }); assert.ok(Math.abs(b.yaw - y) > 0.08, `stočení ${b.yaw - y}`);
  m = arena([['eber', 0, 0, 0, 0], ['habicht', 1, 0, 5.2, 1.5708]]); go(m, 4, { t0: { throttle: 1 } }); assert.equal(m.tanks[1].hp, m.tanks[1].maxHp, 'tlačení neubližuje');
});
test('zpětný ráz: výstřel tankem cukne dozadu, těžkým míň', () => {
  const kick = (id) => { const m = arena([[id, 0, 0, 0, 0], ['vosa', 1, 0, 300, 0]]), t = m.tanks[0], aim = new Vector3(0, 1.5, 200); go(m, 2, { t0: { aim } }); const z = t.pos.z; go(m, 1, { t0: { aim, fire: true } }); return z - t.pos.z; };
  const light = kick('habicht'), heavy = kick('koloss'); assert.ok(light > 0.005 && light < 0.6, `${light}`); assert.ok(heavy > 0 && heavy < light, `${heavy}`);
});
test('pád ze srázu ublíží, ale nezničí; malý hrbol nevadí', () => {
  const cliff = (h) => ({ ...flat, heightAt: (x, z) => (z < 40 ? h : 0) });
  let m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], cliff(5)), ev = go(m, 8, { t0: { throttle: 1 } }), t = m.tanks[0]; const f = ev.filter((e) => e.type === 'fall'); assert.equal(f.length, 1); assert.ok(t.hp < t.maxHp && t.hp > t.maxHp * 0.6);
  m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], cliff(1)); go(m, 8, { t0: { throttle: 1 } }); assert.equal(m.tanks[0].hp, m.tanks[0].maxHp);
  m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], cliff(5)); m.tanks[0].hp = 3; go(m, 8, { t0: { throttle: 1 } }); assert.ok(m.tanks[0].alive && m.tanks[0].hp >= 1);
});
test('led: v zatáčce tank dál klouže původním směrem, na trávě ne', () => {
  const slip = (ice) => { const t = new TankSim('x', getTank('habicht')), w = { ...flatWorld, field: { ...flat, iceAt: () => ice } }; t.spawn(0, 0, 0, w); drive(t, { throttle: 1 }, 12, w); drive(t, { throttle: 1, steer: 1 }, 1, w); return Math.hypot(t.push.x, t.push.z); };
  assert.ok(slip(true) > 1.5, `${slip(true)}`); assert.ok(slip(false) < 0.01);
});

test('voda: brod vydrží, potopený tank se po osmi vteřinách utopí, kdo stihne vyjet, přežije', () => {
  const lake = (d) => ({ ...flat, water: 0, heightAt: (x, z) => (Math.abs(x) > 100 ? 1 : -d * Math.min(1, Math.max(0, (z - 10) / 15))) });
  let m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], lake(1.2)); go(m, 20, { t0: { throttle: 1 } }); assert.ok(m.tanks[0].alive && !m.tanks[0].sunk, 'brod');
  m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], lake(4)); let ev = go(m, 6, { t0: { throttle: 1 } }); const t = m.tanks[0]; assert.ok(t.alive && t.sunk && !t.canFire()); const left = t.drown; assert.ok(left > 0.5 && left < 8);
  ev = go(m, 8, { t0: {} }); assert.ok(!t.alive); assert.ok(ev.some((e) => e.type === 'destroyed' && e.drown && e.by === 't0')); assert.equal(m.tanks[1].stats.kills, 0); assert.equal(m.state, 'won');
  m = arena([['dogge', 0, 0, 0, 0], ['vosa', 1, 200, 0, 0]], lake(4)); for (let i = 0; i < 40 && !m.tanks[0].sunk; i++) go(m, 0.2, { t0: { throttle: 1 } }); go(m, 0.7, { t0: { throttle: 1 } }); assert.ok(m.tanks[0].sunk); go(m, 9, { t0: { throttle: -1 } }); assert.ok(m.tanks[0].alive && m.tanks[0].drown === 0, 'vycouval');
  // kdo soupeře do vody dostane, má ho na kontě
  m = arena([['dogge', 0, 0, 60, 0], ['vosa', 1, 200, 0, 0]], lake(4)); m.tanks[0].lastHitBy = 't1'; m.tanks[0].lastHitTime = 5; go(m, 9); assert.equal(m.tanks[1].stats.kills, 1);
});
test('úprava rozměrů podle předloh platí stejně pro model, zásahovou plochu i ústí děla', async () => {
  const { Kit } = await import('../src/tank/kit.js'), { MODELS } = await import('../src/tank/models/index.js');
  for (const c of TANKS.filter((t) => t.fit)) {
    const k = new Kit(c); k.model(MODELS[c.id]); const parts = k.finish(), span = (node, a) => { let lo = 99, hi = -99; for (const g of Object.values(parts[node])) { const P = g.attributes.position.array; for (let i = a; i < P.length; i += 3) { lo = Math.min(lo, P[i]); hi = Math.max(hi, P[i]); } } return [lo, hi]; };
    assert.ok(Math.abs(span('barrel', 2)[1] - c.gun.length) < 0.12, `${c.id} hlaveň ${span('barrel', 2)[1].toFixed(2)} / ${c.gun.length}`);
    const [a, b] = span('hull', 2); assert.ok(Math.abs(b - a - c.dims.length) < c.dims.length * 0.16, `${c.id} délka ${(b - a).toFixed(2)} / ${c.dims.length}`); assert.ok(c.hitbox.hull.l <= c.dims.length && c.hitbox.hull.w <= c.dims.width, c.id);
  }
});
