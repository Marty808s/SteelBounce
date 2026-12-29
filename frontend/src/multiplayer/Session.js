// Relace odděluje hru od původu dat. Hra volá jen: start / sendCommand / update / match.
// LocalSession simuluje vše v prohlížeči. OnlineSession posílá povely na Colyseus server
// a stav přebírá ze synchronizované místnosti.
import { Client } from '@colyseus/sdk';
import { Match, TICK } from '../game/Match.js';
import { applySnapshot, reviveEvent, stateToSnapshot } from './protocol.js';
import { SERVER_URL } from './online.js';
import { collapseObject } from '../environment/objectDefs.js';
import { makeCommand } from '../tank/TankSim.js';

export class LocalSession {
  constructor(options) {
    this.match = new Match(options);
    this.commands = new Map();
    this.acc = 0; this.alpha = 0;
  }
  sendCommand(cmd) { this.commands.set(this.match.playerId, cmd); }
  update(dt) {
    this.acc += Math.min(dt, 0.1);
    while (this.acc >= TICK) { this.match.step(this.commands); this.acc -= TICK; }
    this.alpha = this.acc / TICK;
  }
  dispose() {}
}

export class OnlineSession {
  constructor(room, match) {
    this.room = room;
    this.match = match;
    this.match.playerId = room.sessionId;
    this.acc = 0;
    this.alpha = 1;
    this.interval = TICK;
    this.lastPatch = 0;
    this.pending = [];
    this.room.onMessage('events', (list) => {
      for (const event of list || []) this.pending.push(reviveEvent(event));
    });
    this.room.onStateChange(() => this.#onPatch());
    /** Server spadl nebo se přerušilo připojení; Game nastaví, co se má stát */
    this.onLost = null;
    /** Krátký výpadek: knihovna se připojuje zpět sama, server na hráče 20 s čeká */
    this.offline = false;
    Object.assign(this.room.reconnection, { minUptime: 1000, maxRetries: 9 });
    this.room.onDrop(() => { this.offline = true; });
    this.room.onReconnect(() => { this.offline = false; });
    this.room.onLeave(() => { this.offline = false; if (!this.closed && this.match.state === 'running') this.onLost?.(); });
    this.#apply();
    for (const tank of this.match.tanks) tank.savePrev();
  }

  static async connect({ name, tank, size = 1 }) {
    const client = new Client(SERVER_URL);
    const room = await client.joinOrCreate('battle', { name, tank, size });
    if (!room.state?.players) await new Promise((resolve) => room.onStateChange.once(resolve));
    return room;
  }

  static createMatch(room) {
    const humans = [...room.state.players.values()].map((p) => ({ id: p.id, tank: p.tank, name: p.name, team: p.team }));
    return { mapId: room.state.mapId, seed: room.state.seed, humans };
  }

  sendCommand(cmd) {
    if (this.offline) return;
    this.room.send('cmd', {
      throttle: cmd.throttle, steer: cmd.steer, brake: cmd.brake, fire: cmd.fire, repair: cmd.repair, shell: cmd.shell,
      aim: cmd.aim ? { x: cmd.aim.x, y: cmd.aim.y, z: cmd.aim.z } : null,
    });
  }

  update(dt) {
    this.acc += Math.min(dt, 0.1);
    this.alpha = Math.min(1, this.acc / this.interval);
    if (!this.pending.length) return;
    const list = this.pending.splice(0);
    for (const e of list) this.#track(e);
    this.match.events.push(...list);
  }

  /** Pauza: tank na serveru nesmí jet dál podle posledního povelu */
  halt() { this.sendCommand(makeCommand()); }

  /** Statistiky do výsledků a rozbité objekty, aby zaměřovač neviděl překážky, které už nestojí */
  #track(e) {
    const m = this.match, by = m.byId.get(e.type === 'shot' ? e.id : e.type === 'impact' ? e.shooter : e.by)?.stats;
    if (e.type === 'shot') by.shots++;
    else if (e.type === 'impact' && e.target && e.result !== 'wreck') {
      const t = m.byId.get(e.target);
      by.hits++; if (e.result === 'pen') by.pens++;
      if (e.damage) { by.damage += e.damage; by.score += e.damage; t.stats.taken += e.damage; } else { t.stats.bounced++; t.stats.blocked += m.byId.get(e.shooter).config.gun.damage; }
    } else if (e.type === 'destroyed' && by) {
      by.kills++; by.score += 500; if (m.byId.get(e.id).config.tier > m.byId.get(e.by).config.tier) by.bigger++;
    } else if (e.type === 'module' && e.on && by) by.modules++;
    else if (e.type === 'end' && this.room.state.winnerTeam === m.player.team) m.player.stats.score += 1000;
    else if (e.type === 'break') { const c = m.world.collision.colliders[e.id]; if (c) c.active = false; }
    else if (e.type === 'collapse') { const o = m.world.map.objects[e.ref]; if (o && !o.collapsed) collapseObject(m.world.collision, o); }
  }

  #onPatch() {
    const now = performance.now();
    if (this.lastPatch) {
      const gap = (now - this.lastPatch) / 1000;
      if (gap > 0.002 && gap < 0.2) this.interval = this.interval * 0.85 + gap * 0.15;
    }
    this.lastPatch = now;
    this.acc = 0;
    this.#apply();
  }

  #apply() {
    const state = this.room.state;
    if (!state?.players) return;
    applySnapshot(this.match, stateToSnapshot(state));
    if (state.phase === 'ended' || state.matchState !== 'running') {
      const me = this.match.player;
      if (state.matchState === 'draw' || state.winnerTeam < 0) {
        this.match.state = 'draw';
        this.match.reason = state.reason || 'time';
      } else if (me && me.team === state.winnerTeam) {
        this.match.state = 'won';
        this.match.reason = me.alive ? 'destroy' : state.reason || 'destroy';
      } else {
        this.match.state = 'lost';
        this.match.reason = me && !me.alive ? 'dead' : 'destroy';
      }
    }
  }

  dispose() {
    this.closed = true;
    this.room.leave();
  }
}
