// Relace odděluje hru od původu dat. Hra volá jen: start / sendCommand / update / match.
// LocalSession simuluje vše v prohlížeči. OnlineSession posílá povely na Colyseus server
// a stav přebírá ze synchronizované místnosti.
import { Client } from '@colyseus/sdk';
import { FAR, Match, TICK } from '../game/Match.js';
import { reviveEvent } from './protocol.js';
import { getTank, tierBand } from '../tank/TankRegistry.js';
import { OnlineSync, copyRow } from './Sync.js';
import { SERVER_URL } from './online.js';
import { tr } from '../i18n.js';
import { collapseObject } from '../environment/objectDefs.js';
import { makeCommand } from '../tank/TankSim.js';

/** Změnilo se něco, co hráč hned pocítí? */
const pressing = (a, b) => !b || a.throttle !== b.throttle || Math.abs(a.steer - b.steer) > 0.02 || a.brake !== b.brake || a.fire !== b.fire || a.shell !== b.shell || !!a.flat !== !!b.flat;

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
    this.sync = new OnlineSync(match);
    this.sendT = 0; this.once = {};
    // místnost přežije víc bitev, stará relace už po konci nesmí nic poslouchat
    this.patch = () => this.#onPatch();
    this.offEvents = this.room.onMessage('events', ({ t, list }) => this.sync.events(t, (list || []).map(reviveEvent)));
    this.offSay = this.room.onMessage('say', ({ id, k }) => this.match.events.push({ type: 'say', id, k }));
    this.room.onStateChange(this.patch);
    /** Odměna pro přihlášeného hráče; počítá ji server hned po bitvě */
    this.paid = new Promise((resolve) => { this.offPaid = this.room.onMessage('odmena', resolve); });
    /** Server spadl nebo se přerušilo připojení; Game nastaví, co se má stát */
    this.onLost = null;
    /** Krátký výpadek: knihovna se připojuje zpět sama, server na hráče 20 s čeká */
    this.offline = false;
    Object.assign(this.room.reconnection, { minUptime: 1000, maxRetries: 9 });
    this.room.onDrop(() => { this.offline = true; });
    this.room.onReconnect(() => { this.offline = false; });
    this.room.onLeave(() => { this.offline = false; if (!this.closed && this.match.state === 'running') this.onLost?.(); });
    this.#onPatch();
  }

  /** Rychlá hra (size), nová místnost pro pozvané (invite), nebo připojení kódem (code) */
  static async connect({ name, token = null, tz = 0, tank, size = 1, code = null, invite = null }) {
    const client = new Client(SERVER_URL), me = { name, tank, ...(token ? { token, tz } : {}) };
    const room = await (code ? client.joinById(code, me) : invite ? client.create('battle', { ...me, ...invite, invite: true }) : client.joinOrCreate('battle', { ...me, size, tier: tierBand(getTank(tank).tier) }));
    room.onMessage('ping', () => room.send('pong')); // server si měří odezvu
    if (!room.state?.players) await new Promise((resolve) => room.onStateChange.once(resolve));
    return room;
  }

  static createMatch(room) {
    const humans = [...room.state.players.values()].map((p) => ({ id: p.id, tank: p.tank, name: p.bot ? tr(p.name) : p.name, team: p.team }));
    return { mapId: room.state.mapId, seed: room.state.seed, humans };
  }

  get alpha() { return this.sync.alpha; }

  sendCommand(cmd) { this.cmd = cmd; if (cmd.fire) this.once.fire = true; if (cmd.repair) this.once.repair = true; if (cmd.smoke) this.once.smoke = true; }

  /** Změna řízení nebo výstřel odejde hned, samotné míření stačí 30× za sekundu; krátké stisky se neztratí */
  #send(cmd) {
    const seq = this.sync.sent_(cmd);
    this.room.send('cmd', {
      seq, throttle: cmd.throttle, steer: cmd.steer, brake: cmd.brake, fire: cmd.fire || !!this.once.fire, repair: cmd.repair || !!this.once.repair, smoke: cmd.smoke || !!this.once.smoke, shell: cmd.shell, flat: !!cmd.flat,
      aim: cmd.aim ? { x: cmd.aim.x, y: cmd.aim.y, z: cmd.aim.z } : null,
    });
    this.once = {};
  }

  update(dt) {
    this.sendT += dt; if (this.offline) this.once = {};
    if (this.cmd && !this.offline && this.sendT >= (pressing(this.cmd, this.sentCmd) || Object.keys(this.once).length ? 1 / 61 : 1 / 31)) { this.sendT = Math.min(this.sendT % (1 / 31), 1 / 61); this.sentCmd = { ...this.cmd }; this.#send(this.cmd); }
    const list = this.sync.update(dt, performance.now() / 1000, this.offline ? null : this.cmd);
    for (const e of list) this.#track(e);
    this.match.events.push(...list);
    if (this.sync.ended && this.match.state === 'running') this.#end(this.sync.ended);
  }

  /** Pauza: tank na serveru nesmí jet dál podle posledního povelu */
  halt() { this.once = {}; this.cmd = makeCommand(); if (!this.offline) this.#send(this.cmd); }

  /** Statistiky do výsledků a rozbité objekty, aby zaměřovač neviděl překážky, které už nestojí */
  #track(e) {
    const m = this.match, by = m.byId.get(e.type === 'shot' ? e.id : e.type === 'impact' ? e.shooter : e.by)?.stats;
    if (e.type === 'smoke') m.addSmoke(e);
    else if (e.type === 'shot') by.shots++;
    else if (e.type === 'impact' && e.target && e.result !== 'wreck') {
      const t = m.byId.get(e.target);
      if (e.result !== 'ram') by.hits++; if (e.result === 'pen') { by.pens++; if (m.byId.get(e.shooter).pos.distanceTo(e.pos) >= FAR) by.far++; }
      if (e.damage) { by.damage += e.damage; by.score += e.damage; t.stats.taken += e.damage; } else { t.stats.bounced++; t.stats.blocked += m.byId.get(e.shooter).config.gun.damage; }
    } else if (e.type === 'destroyed' && by && e.by !== e.id) {
      by.kills++; by.score += 500; if (m.byId.get(e.id).config.tier > m.byId.get(e.by).config.tier) by.bigger++;
    } else if (e.type === 'fall') m.byId.get(e.id).stats.taken += e.damage;
    else if (e.type === 'module' && e.on && by) by.modules++;
    else if (e.type === 'end' && this.room.state.winnerTeam === m.player.team) m.player.stats.score += 1000;
    else if (e.type === 'break') { const c = m.world.collision.colliders[e.id]; if (c) c.active = false; }
    else if (e.type === 'collapse') { const o = m.world.map.objects[e.ref]; if (o && !o.collapsed) collapseObject(m.world.collision, o); }
  }

  #onPatch() {
    const state = this.room.state; if (!state?.players || this.closed || state.phase === 'lobby' || (this.round ??= state.round) !== state.round) return;
    const rows = new Map(); for (const p of state.players.values()) { rows.set(p.id, copyRow(p)); const t = this.match.byId.get(p.id); if (t) t.net = { kills: p.kills, damage: p.damage, ping: p.bot ? null : p.ping }; }
    this.sync.snapshot({ t: state.time, state: state.phase === 'ended' && state.matchState === 'running' ? 'draw' : state.matchState, reason: state.reason, winner: state.winnerTeam, rows }, performance.now() / 1000);
  }

  #end(s) {
    const m = this.match, me = m.player;
    if (s.state === 'draw' || s.winner < 0) { m.state = 'draw'; m.reason = s.reason || 'time'; }
    else if (me && me.team === s.winner) { m.state = 'won'; m.reason = me.alive ? 'destroy' : s.reason || 'destroy'; }
    else { m.state = 'lost'; m.reason = me && !me.alive ? 'dead' : 'destroy'; }
  }

  /** keep = hráč zůstává v místnosti a čeká na odvetu */
  dispose(keep = false) {
    if (this.closed) return; this.closed = true;
    this.offEvents?.(); this.offSay?.(); this.offPaid?.(); this.room.onStateChange.remove(this.patch);
    if (!keep) this.room.leave();
  }
}
