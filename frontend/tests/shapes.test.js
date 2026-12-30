// Tvar překážek pro střely: vedle zužující se hromady klád nesmí být neviditelný roh.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';
import { addColliders } from '../src/environment/objectDefs.js';
import { Vector3 } from 'three';
import { Match, TICK } from '../src/game/Match.js';
import { makeCommand } from '../src/tank/TankSim.js';
import { buildMapData, sharedMapData } from '../src/environment/MapData.js';
import { getMap } from '../src/environment/maps/index.js';

const flat = { heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }) };
test('střela projde vedle horních klád, spodní ji zastaví, tank neprojede', () => {
  for (const rot of [0, 0.7, 2.4]) {
    const w = new CollisionWorld(flat); addColliders(w, { type: 'timber', x: 3, z: -2, rot, index: 0 }, 0);
    const c = Math.cos(rot), s = Math.sin(rot), at = (x, z, y) => ({ x: 3 + x * c + z * s, y, z: -2 - x * s + z * c }), along = { x: c, y: 0, z: -s };
    const hit = (z, y) => w.raycast(at(-20, z, y), along, 40).type;
    assert.equal(hit(1.45, 1.6), null, `roh ve výšce 1,6 m, natočení ${rot}`); assert.equal(hit(1.45, 0.4), 'object'); assert.equal(hit(0, 1.9), 'object'); assert.equal(hit(0, 2.6), null);
    assert.ok(CollisionWorld.pushOut(w.colliders[0], at(0, 1.5, 0).x, at(0, 1.5, 0).z, 1));
  }
});

test('skluz: na prudké stěně se tank rozjede pomalu a na rovině plynule zastaví', () => {
  const m = new Match({ map: buildMapData(getMap('udoli')), humans: [{ id: 'p', tank: 'wren' }], enemies: 0, allies: 0, mode: 'pvp', seed: 1 }), p = m.player, f = m.world.field, real = f.normalAt.bind(f);
  let steep = true; f.normalAt = () => (steep ? new Vector3(0.75, 0.66, 0) : new Vector3(0, 1, 0)); f.heightAt = () => 5; m.world.collision.query = () => {};
  const run = (T) => { let v = 0, jerk = 0, last = Math.hypot(p.vel.x, p.vel.z); for (let t = 0; t < T; t += TICK) { m.step(new Map([['p', makeCommand()]])); v = Math.hypot(p.vel.x, p.vel.z); jerk = Math.max(jerk, Math.abs(v - last)); last = v; } return { v, jerk }; };
  const a = run(0.2), b = run(2); steep = false; const c = run(0.2), d = run(3); f.normalAt = real;
  assert.ok(a.v < 1.6 && b.v > 2.5 && b.v < 5, `rozjezd ${a.v} → ${b.v}`); assert.ok(c.v > 0.8 && d.v < 0.1, `dojezd ${c.v} → ${d.v}`); for (const q of [a, b, c, d]) assert.ok(q.jerk < 0.3, `trhnutí ${q.jerk}`);
});

test('pytle s pískem: rozdrtí je i lehký tank bez rozjezdu, domy a pevné věci ne', () => {
  const time = (tank, throttle, map = 'udoli', type = 'sandbags') => {
    const m = new Match({ map: buildMapData(getMap(map)), humans: [{ id: 'p', tank }], enemies: 0, allies: 0, mode: 'pvp', seed: 1 }), p = m.player, o = m.world.map.objects.find((q) => q.type === type), all = m.world.collision.colliders;
    for (const c of all) if (c.ref !== o.index || c.tree) c.active = false; const c = all.find((q) => q.active), nx = Math.sin(o.rot), nz = Math.cos(o.rot), g = p.config.dims.length / 2 + 1.2;
    p.pos.set(o.x - nx * g, m.world.field.heightAt(o.x - nx * g, o.z - nz * g), o.z - nz * g); p.yaw = Math.atan2(nx, nz); p.savePrev(); let t = 0; for (; t < 7 && c.active; t += TICK) m.step(new Map([['p', { ...makeCommand(), throttle }]])); return t;
  };
  const light = time('wren', 1), heavy = time('hradba', 1); assert.ok(heavy < 1.2 && light < 1.2, `těžký ${heavy.toFixed(1)} s, lehký ${light.toFixed(1)} s`); assert.ok(time('wren', 0) >= 7);
  for (const [map, type] of [['udoli', 'house'], ['udoli', 'church'], ['hvozd', 'timber'], ['pristav', 'quay']]) assert.ok(time('hradba', 1, map, type) >= 7, `${type} se protlačit nesmí`);
});

test('server: bitvy na stejné mapě mají stejný terén, ale překážky každá svoje', () => {
  const def = getMap('udoli'), a = sharedMapData(def), b = sharedMapData(def), full = buildMapData(def); assert.equal(a.field, b.field); assert.deepEqual(a.objects, full.objects); assert.equal(a.collision.colliders.length, full.collision.colliders.length);
  const make = (map) => new Match({ map, humans: [{ id: 'p', tank: 'hradba' }], enemies: 3, allies: 0, seed: 5 }), A = make(a), B = make(b), C = make(full), c = a.collision.colliders.find((q) => q.type === 'sandbags'); c.active = false; assert.ok(b.collision.colliders[c.id].active);
  let seen = 0; b.collision.query(c.x, c.z, 1, (q) => { if (q === b.collision.colliders[c.id]) seen++; }); assert.equal(seen, 1); c.active = true;
  for (let i = 0; i < 900; i++) for (const m of [A, B, C]) m.step(new Map([['p', { ...makeCommand(), throttle: 1, steer: 0.1 }]]));
  for (const m of [B, C]) assert.deepEqual(m.tanks.map((t) => t.pos.toArray()), A.tanks.map((t) => t.pos.toArray()));
});

test('velitelská věžička jde trefit na všech tancích, které ji mají, a otáčí se s věží', async () => {
  const { TANKS } = await import('../src/tank/TankRegistry.js'), { CUPOLAS } = await import('../src/tank/configs/cupolas.js'), { TankSim } = await import('../src/tank/TankSim.js'), { Vector3 } = await import('three');
  for (const cfg of TANKS.filter((t) => t.hitbox.cupola)) {
    assert.ok(CUPOLAS[cfg.id]); const t = new TankSim('a', cfg, { team: 1 }), c = cfg.hitbox.cupola, y = c.y + c.h / 2 - 0.03; t.pos.set(0, 0, 0); if (y < cfg.hitbox.turret.y + cfg.hitbox.turret.h / 2 + 0.02 && c.node === 'turret') continue;
    for (const turn of [0, 1.1]) { t.turretYaw = turn; const own = c.node === 'turret' ? turn : 0, x = c.x * Math.cos(own) + c.z * Math.sin(own), z = c.z * Math.cos(own) - c.x * Math.sin(own), pz = c.node === 'turret' ? cfg.turret.pivot[2] : 0;
      const h = t.intersect(new Vector3(x, y, z + pz + 30), new Vector3(0, 0, -1), 60); assert.ok(h?.cupola, `${cfg.id} ${turn}`); assert.equal(h.armor, cfg.armor.turret.side); assert.ok(h.normal.z > 0.3, cfg.id); assert.equal(t.intersect(new Vector3(x, y + 0.2, z + pz + 30), new Vector3(0, 0, -1), 60), null); }
  }
});
