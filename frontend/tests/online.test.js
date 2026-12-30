// Online pohyb: skutečný zápas na „serveru“, neklidná síť a klient, který z ní skládá plynulý obraz.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Match, TICK } from '../src/game/Match.js';
import { buildMapData } from '../src/environment/MapData.js';
import { getMap } from '../src/environment/maps/index.js';
import { makeCommand } from '../src/tank/TankSim.js';
import { OnlineSync } from '../src/multiplayer/Sync.js';
import { makeRng } from '../src/utils/math.js';

const humans = [{ id: 'a', tank: 'vosa', team: 0 }, { id: 'b', tank: 'vosa', team: 1 }];
const rowsOf = (m, acks) => new Map(m.tanks.map((t) => [t.id, { x: t.pos.x, y: t.pos.y, z: t.pos.z, qx: t.quat.x, qy: t.quat.y, qz: t.quat.z, qw: t.quat.w, yaw: t.yaw, speed: t.speed, turretYaw: t.turretYaw, gunPitch: t.gunPitch, hp: t.hp, reload: t.reload, shell: t.shell, alive: t.alive, ...t.modules, side: t.brokenSide, cooldown: t.repairCooldown, ack: acks.get(t.id)?.seq || 0, ackAge: acks.get(t.id)?.age || 0 }]));

/** drive(čas, id) vrací povel; vzorky = co by hráč A viděl v každém snímku */
export function simulate({ lag, jitter, seconds = 12, drive, seed = 3, onFrame = () => {}, place = null }) {
  const make = () => new Match({ map: buildMapData(getMap('udoli')), humans, enemies: 0, allies: 0, mode: 'pvp', seed: 5 });
  const server = make(), client = make(); client.playerId = 'a'; if (place) for (const m of [server, client]) place(m); const sync = new OnlineSync(client), rng = makeRng(seed);
  const cmds = new Map(), acks = new Map(), up = [], down = []; let nextLoop = 0, nextPatch = 0, nextFrame = 0, nextSend = 0, acc = 0, lastLoop = 0, lastUp = 0, lastDown = 0;
  const wait = () => lag / 2 + rng() * jitter;
  for (let now = 0; now < seconds; now += 0.001) {
    while (up.length && up[0].at <= now) { const u = up.shift(); cmds.set('a', u.cmd); acks.set('a', { seq: u.seq, age: 0 }); }
    if (now >= nextLoop) { // společný takt serveru, 30× za sekundu
      cmds.set('b', drive(now, 'b')); acc += now - lastLoop; lastLoop = now; nextLoop = now + 0.031 + rng() * 0.006;
      while (acc >= TICK) { acc -= TICK; server.step(cmds, TICK); for (const k of acks.values()) k.age += TICK; }
      const list = server.drain(); if (list.length) down.push({ at: (lastDown = Math.max(lastDown, now + wait())), t: server.time, list });
    }
    if (now >= nextPatch) { nextPatch = nextLoop; down.push({ at: (lastDown = Math.max(lastDown, now + wait())), snap: { t: server.time, state: server.state, rows: rowsOf(server, acks) } }); }
    while (down.length && down[0].at <= now) { const d = down.shift(); if (d.snap) sync.snapshot(d.snap, now); else sync.events(d.t, d.list); }
    if (now >= nextFrame) {
      const dt = 1 / 60, cmd = drive(now, 'a'); nextFrame += dt;
      if (now >= nextSend) { nextSend += 1 / 30; up.push({ at: (lastUp = Math.max(lastUp, now + wait())), seq: sync.sent_(cmd), cmd }); }
      const events = sync.update(dt, now, cmd); onFrame({ now, client, server, sync, events });
    }
  }
  return { server, client, sync };
}

for (const [name, lag, jitter] of [['stejný počítač', 0.002, 0.002], ['internet', 0.06, 0.03], ['špatná síť', 0.16, 0.08]]) {
  test(`online: jízda je plynulá (${name})`, () => {
    const seen = { a: [], b: [] }, drive = () => Object.assign(makeCommand(), { throttle: 1, steer: -0.3 }); // trasa bez překážek
    let was = null; const r = simulate({ lag, jitter, drive, onFrame: ({ now, client, sync }) => {
      const at = client.tanks.map((t) => t.prev.pos.clone().lerp(t.pos, sync.alpha));
      if (was && now > 4) client.tanks.forEach((t, i) => seen[t.id].push([Math.hypot(at[i].x - was[i].x, at[i].z - was[i].z) * 60, Math.abs(t.speed)]));
      was = at;
    } });
    for (const id of ['a', 'b']) {
      const bad = Math.max(...seen[id].map(([v, s]) => Math.abs(v - s) / 13)), mean = seen[id].reduce((x, [v]) => x + v, 0) / seen[id].length;
      assert.ok(mean > 5, `${id} jede ${mean}`); assert.ok(bad < 0.25, `${id}: snímek se od rychlosti liší o ${(bad * 100).toFixed(0)} %`);
    }
    for (const t of r.client.tanks) assert.ok(Math.abs(t.trackL) > 40 && Math.abs(t.trackR) > 40, 'pásy se netočí');
    const me = r.client.player, him = r.server.byId.get('a'); assert.ok(me.pos.distanceTo(him.pos) < 13 * (lag + jitter * 2) + 1.2, `rozdíl od serveru ${me.pos.distanceTo(him.pos).toFixed(2)} m`);
  });
}

test('online: po zastavení je vlastní tank přesně tam, kde na serveru', () => {
  const r = simulate({ lag: 0.08, jitter: 0.04, seconds: 14, drive: (t) => Object.assign(makeCommand(), t < 8 ? { throttle: 1, steer: Math.sin(t) } : { brake: true }) });
  assert.ok(r.client.player.pos.distanceTo(r.server.byId.get('a').pos) < 0.1);
});

test('online: tank se rozjede hned, nečeká na server', () => {
  let first = null; simulate({ lag: 0.2, jitter: 0, seconds: 3, drive: (t, id) => Object.assign(makeCommand(), { throttle: id === 'a' && t > 2 ? 1 : 0 }), onFrame: ({ now, client }) => { if (now > 2 && first === null && client.player.speed > 0.05) first = now - 2; } });
  assert.ok(first !== null && first < 0.05, `reakce za ${first}`);
});

for (const [name, lag, jitter] of [['internet', 0.06, 0.03], ['špatná síť', 0.16, 0.08]]) test(`online: náraz necuká a obě strany se shodnou (${name})`, () => {
  const place = (m) => { const [a, b] = m.tanks, w = m.world; for (const t of m.tanks) t.turretYaw = 0; a.spawn(-150, -20, 0, w); b.spawn(-150, 12, 0, w); for (const c of w.collision.colliders) if (Math.hypot(c.x + 150, c.z) < 70) c.active = false; };
  let was = null, worst = 0, hits = 0; const r = simulate({ lag, jitter, seconds: 12, place, drive: (t, id) => Object.assign(makeCommand(), id === 'a' && t < 7 ? { throttle: 1 } : { brake: true }), onFrame: ({ now, client, sync, events }) => {
    const me = client.player, p = me.prev.pos.clone().lerp(me.pos, sync.alpha); if (was && now > 1) worst = Math.max(worst, Math.hypot(p.x - was.x, p.z - was.z) * 60); was = p; hits += events.filter((e) => e.type === 'bump').length;
  } });
  const [a, b] = r.server.tanks, [ca, cb] = r.client.tanks; assert.ok(hits > 0, 'náraz se ohlásí'); assert.ok(b.hp < b.maxHp && a.hp < a.maxHp && a.hp > b.hp, `${a.hp} ${b.hp}`);
  assert.equal(ca.hp, a.hp); assert.equal(cb.hp, b.hp); assert.ok(worst < 19, `skok ${worst.toFixed(1)} m/s`); assert.ok(ca.pos.distanceTo(a.pos) < 0.15 && cb.pos.distanceTo(b.pos) < 0.15, `rozdíl ${ca.pos.distanceTo(a.pos).toFixed(2)} ${cb.pos.distanceTo(b.pos).toFixed(2)}`);
});

test('online: škrtnutí o překážku neskončí skokem', () => {
  for (const [steer, lag, jitter, seed] of [[0.05, 0.06, 0.03, 3], [0.05, 0.06, 0.03, 4], [0.13, 0.16, 0.08, 3], [0.13, 0.16, 0.08, 5]]) {
    let was = null, most = 0; simulate({ lag, jitter, seed, seconds: 8, drive: () => Object.assign(makeCommand(), { throttle: 1, steer }), onFrame: ({ client, sync }) => { const t = client.player, at = t.prev.pos.clone().lerp(t.pos, sync.alpha); if (was) most = Math.max(most, at.distanceTo(was)); was = at; } });
    assert.ok(most < 0.6, `posun za snímek ${most.toFixed(2)} m (zatáčení ${steer}, odezva ${lag})`);
  }
});

test('online: vlastní tank se za jízdy nepřibrzďuje a nevrací kvůli srovnávání se serverem', () => {
  const place = (m) => { for (const c of m.world.collision.colliders) c.active = false; };
  for (const [lag, jitter] of [[0.03, 0.004], [0.06, 0.03]]) {
    let was = null, sum = 0, n = 0, worst = 0;
    simulate({ lag, jitter, seconds: 16, place, drive: (t) => Object.assign(makeCommand(), { throttle: 1, steer: (Math.floor(t * 1.5) % 3) - 1 }), onFrame: ({ now, client, sync }) => {
      const me = client.player, p = me.prev.pos.clone().lerp(me.pos, sync.alpha);
      if (was && now > 6 && me.speed > 4) { const e = Math.abs(Math.hypot(p.x - was.x, p.z - was.z) * 60 - me.speed); sum += e * e; n++; worst = Math.max(worst, e); } was = p;
    } });
    const rms = Math.sqrt(sum / n); assert.ok(n > 300 && rms < 0.2 && worst < 0.9, `odezva ${lag}: kolísání ${rms.toFixed(2)}, nejvíc ${worst.toFixed(2)} m/s`);
  }
});
