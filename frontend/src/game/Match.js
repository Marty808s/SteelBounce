// Zápas: autoritativní herní simulace. Přijímá povely, vydává události.
// Nezávisí na DOM ani na vykreslování – stejná třída poběží i na serveru.

import { Vector3 } from 'three';
import { TankSim, GRAVITY, SHELLS, makeCommand } from '../tank/TankSim.js';
import { getTank, tanksAround } from '../tank/TankRegistry.js';
import { applyUpgrades } from '../progress/upgrades.js';
import { AIController, DIFFICULTY } from '../ai/AIController.js';
import { collapseObject } from '../environment/objectDefs.js';
import { CollisionWorld } from '../physics/CollisionWorld.js';
import { Base } from './Base.js';
import { CONDITIONS } from '../environment/conditions.js';
import { makeRng } from '../utils/math.js';

export const TICK_HZ = 144;
export const TICK = 1 / TICK_HZ;
const NAMES = ['Havran', 'Jestřáb', 'Medvěd', 'Kanec', 'Zmije', 'Vlk', 'Sokol', 'Jezevec', 'Orel', 'Krkavec', 'Kuna', 'Los'];

export class Match {
  constructor({ map, humans = [{ id: 'player', tank: 'rys' }], enemies = 5, allies = 0, difficulty = 'veteran', seed = 1, timeLimit = 600, mode = 'destroy', base = map.def.base }) {
    this.map = map;
    this.world = { field: map.field, collision: map.collision, nav: map.nav, map };
    this.rng = makeRng(seed);
    this.time = 0;
    this.timeLimit = timeLimit;
    this.tanks = [];
    this.byId = new Map();
    this.projectiles = [];
    this.events = [];
    this.bots = [];
    this.state = 'running'; // running | won | lost | draw
    this.reason = null; // destroy | capture | dead | time
    /** Počasí: násobky viditelnosti, přilnavosti a rozptylu */
    this.weather = { view: 1, grip: 1, aim: 1, ...CONDITIONS[map.def.condition] };
    this.world.weather = this.weather;
    /** Obsazovaná základna; v režimu ničení žádná není */
    this.base = mode === 'destroy' ? null : new Base(base);
    /** Ve výcviku o konci rozhoduje Training */
    this.training = mode === 'training'; if (this.training) this.base.openAt = Infinity;
    this.pvp = mode === 'pvp';
    this.winnerTeam = null;
    this.nextProjectile = 1;
    this.difficulty = DIFFICULTY[difficulty];
    if (this.base) this.base.pace = [1, this.difficulty.capture]; // na nižší obtížnosti obsazují soupeři pomaleji

    const spawnP = map.def.spawns.player, spawnE = map.def.spawns.enemy;
    let ip = 0, ie = 0;
    for (const h of humans) {
      const team = h.team ?? 0;
      const sp = this.pvp && team % 2 === 1 ? spawnE[ie++ % spawnE.length] : spawnP[ip++ % spawnP.length];
      const t = this.#add(new TankSim(h.id, applyUpgrades(getTank(h.tank), h.upgrades), { team, isHuman: true, name: h.name || 'Hráč' }), sp);
      this.playerId ??= t.id;
    }
    this.guns = [0, 0]; // nejvýš jedno dělostřelectvo řízené počítačem na stranu
    this.pool = tanksAround(getTank(humans[0].tank).tier, this.difficulty.tiers); // soupeři podobné síly
    const names = [...NAMES].sort(() => this.rng() - 0.5);
    for (let i = 0; i < allies; i++) this.#bot(`a${i}`, 0, names.pop() || `Spojenec ${i}`, spawnP[ip++ % spawnP.length], i + 1);
    for (let i = 0; i < enemies; i++) this.#bot(`e${i}`, 1, names.pop() || `Nepřítel ${i + 1}`, spawnE[i % spawnE.length], i);
  }

  #add(tank, sp) {
    tank.spawn(sp[0], sp[1], sp[2], this.world);
    this.tanks.push(tank);
    this.byId.set(tank.id, tank);
    return tank;
  }
  #bot(id, team, name, sp, i) {
    let cfg; do cfg = this.pool[(i + Math.floor(this.rng() * this.pool.length)) % this.pool.length]; while (cfg.type === 'spg' && this.guns[team] >= 1);
    if (cfg.type === 'spg') this.guns[team]++;
    const t = this.#add(new TankSim(id, cfg, { team, name }), sp);
    if (team === 1) t.damageScale = this.difficulty.damage;
    const ai = new AIController(t, this, this.difficulty, makeRng(Math.floor(this.rng() * 1e9)));
    ai.capper = !!this.base && i % 3 === 1 && cfg.type !== 'spg'; // každý třetí tank jde obsazovat
    this.bots.push(ai);
  }

  /** Nehybný cíl do výcviku */
  addTarget(id, tank, sp) { return this.#add(new TankSim(id, structuredClone(getTank(tank)), { team: 1, name: getTank(tank).name }), sp); }
  finish(state, reason) { if (this.state === 'running') this.#end(state, reason); }

  get player() { return this.byId.get(this.playerId); }
  alive(team) { return this.tanks.filter((t) => t.alive && t.team === team).length; }

  /** Jeden pevný krok simulace. commands: Map<id, povel> */
  step(commands = new Map(), dt = TICK) {
    for (const t of this.tanks) t.savePrev();
    this.time += dt;
    const active = this.state === 'running';
    const botCmd = new Map();
    for (const b of this.bots) botCmd.set(b.tank.id, b.tank.alive && active ? b.update(dt) : makeCommand());
    const onBreak = (c, tank) => {
      const dx = Math.sin(tank.yaw) * Math.sign(tank.speed || 1), dz = Math.cos(tank.yaw) * Math.sign(tank.speed || 1);
      if (c.breakable) this.#breakPart(c, dx, dz, tank); else this.#damageObject(c, 1e9, { x: dx, z: dz }, tank);
    };

    for (const t of this.tanks) {
      const cmd = botCmd.get(t.id) || (active && commands.get(t.id)) || makeCommand();
      t.step(dt, cmd, this.world, onBreak);
      if (cmd.repair) {
        const r = t.tryRepair();
        if (r) this.events.push({ type: 'repair', id: t.id, fixed: r });
      }
      while (t.fixed.length) this.events.push({ type: 'module', id: t.id, module: t.fixed.pop(), on: false });
      if (cmd.fire && t.canFire()) this.#fire(t);
    }
    this.#separateTanks();
    this.#stepProjectiles(dt);
    if (active) {
      if (this.base) { const e = this.base.step(dt, this.time, this.tanks); if (e) this.events.push(e); }
      if (!this.training) this.#checkEnd();
    }
  }

  #fire(t) {
    const g = t.config.gun;
    const pos = t.muzzle(new Vector3()), dir = t.gunDirection(new Vector3());
    // rozptyl v kuželu
    const a = this.rng() * Math.PI * 2, r = Math.min(1, Math.abs(this.rng.gauss()) * 0.45) * t.dispersion;
    const side = new Vector3(dir.z, 0, -dir.x).normalize(), up = new Vector3().crossVectors(dir, side);
    dir.addScaledVector(side, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).normalize();
    // startujeme od čepu děla, aby hlaveň zabořená do zdi nestřílela skrz
    const start = t.gunPivot(new Vector3());
    this.projectiles.push({ id: this.nextProjectile++, owner: t.id, team: t.team, pos: start, vel: dir.clone().multiplyScalar(t.shellSpeed * (g.arc ? 1 + this.rng.gauss() * 0.3 * t.dispersion : 1)), g: t.shellGravity, life: 14, born: this.time, muzzle: pos.clone(), shell: g.arc ? 0 : t.shell });
    t.reload = g.reload;
    t.dispersion = Math.min(t.dispersion + g.dispersion * 3.5, g.dispersion * 7);
    t.stats.shots++;
    this.events.push({ type: 'shot', id: t.id, pos, dir: dir.clone() });
  }

  #stepProjectiles(dt) {
    const dir = new Vector3();
    for (const p of this.projectiles) {
      p.vel.y -= (p.g ?? GRAVITY) * dt;
      p.life -= dt;
      const sp = p.vel.length();
      let left = sp * dt;
      dir.copy(p.vel).divideScalar(sp);
      const hit = this.world.collision.raycast(p.pos, dir, left, { step: 0.8, trees: 'ignore' });
      let best = hit.type ? { kind: hit.type, t: hit.t, normal: hit.normal, collider: hit.collider } : null;
      for (const t of this.tanks) {
        if (t.id === p.owner) continue;
        if (t.pos.distanceToSquared(p.pos) > (left + 9) ** 2) continue;
        const h = t.intersect(p.pos, dir, left);
        if (h && (!best || h.t < best.t)) best = { kind: 'tank', t: h.t, normal: h.normal, tank: t, h };
      }
      if (best) {
        p.pos.addScaledVector(dir, best.t);
        p.life = 0;
        this.#impact(p, best, dir);
      } else p.pos.addScaledVector(dir, left);
      if (p.pos.y < -60) p.life = 0;
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  #impact(p, b, dir) {
    const ev = { type: 'impact', kind: b.kind, pos: p.pos.clone(), normal: { x: b.normal.x, y: b.normal.y, z: b.normal.z }, dir: dir.clone(), shooter: p.owner, shell: p.shell || 0 };
    const shooter = this.byId.get(p.owner);
    const S = SHELLS[p.shell || 0], he = S.id === 'he';
    if (b.kind === 'object') this.#damageObject(b.collider, shooter.config.gun.damage * S.object, dir, shooter);
    if (b.kind === 'tank') {
      const t = b.tank, g = shooter.config.gun;
      ev.target = t.id; ev.zone = b.h.zone; ev.face = b.h.face;
      if (!t.alive) ev.result = 'wreck';
      else {
        const effective = b.h.armor / Math.max(b.h.cos, 0.3);
        const pen = g.penetration * S.pen * this.rng.range(0.85, 1.15);
        const friendly = t.team === shooter.team;
        // pro záběr po zničení: odkud střela přišla a co prorazila
        this.shot = { by: shooter.id, from: p.muzzle?.clone() || p.pos.clone(), pos: p.pos.clone(), zone: b.h.zone, face: b.h.face, armor: Math.round(b.h.armor), effective: Math.round(effective), pen: Math.round(g.penetration * S.pen), shell: S.id, arc: !!g.arc };
        shooter.stats.hits++;
        t.lastHitBy = shooter.id; t.lastHitTime = this.time; t.lastHitDir = Math.atan2(-dir.x, -dir.z);
        if (!he && b.h.cos < 0.36 && g.penetration < b.h.armor * 3) ev.result = 'ricochet';
        else if (pen < effective && he) { // tříštivá vybuchne na povrchu; tlustý pancíř ji pohltí
          ev.result = 'he';
          ev.damage = friendly ? 0 : this.#hurt(t, shooter, g.damage * 0.4 * Math.min(1, 60 / (b.h.armor + 15)));
        } else if (pen < effective) ev.result = 'bounce';
        else {
          ev.result = 'pen';
          shooter.stats.pens++;
          ev.damage = friendly ? 0 : this.#hurt(t, shooter, g.damage * S.damage * this.rng.range(0.85, 1.15));
        }
        if (!friendly) {
          if (!ev.damage) { t.stats.bounced++; t.stats.blocked += g.damage; }
          if (t.alive) this.#hitModules(t, shooter, b.h, ev.result, S);
        }
      }
    }
    this.events.push(ev);
    if (he) this.events.push({ type: 'burst', pos: p.pos.clone() });
    const sp = shooter.config.gun.splash;
    if (sp) this.#splash(p, shooter, sp, b.tank);
  }

  /** Zásah pásů, motoru nebo děla je může na čas vyřadit. */
  #hitModules(t, shooter, h, result, shell) {
    const L = t.config.dims.length, pen = result === 'pen', k = shell.module * (shooter.damageScale < 1 ? 0.75 : 1), roll = (p) => this.rng() < p * k;
    const low = h.zone === 'hull' && h.y < 0.95 && (h.face === 'side' || Math.abs(h.x) > t.config.dims.width * 0.3);
    if (low && roll(pen ? 0.6 : 0.4)) this.#knock(t, shooter, 'track', h.x > 0 ? 1 : -1);
    if (pen && h.zone === 'hull' && (h.face === 'rear' || (h.face === 'side' && h.z < -L * 0.2)) && roll(0.5)) this.#knock(t, shooter, 'engine');
    if (h.zone === 'turret' && h.face === 'front' && roll(pen ? 0.28 : 0.1)) this.#knock(t, shooter, 'gun');
  }
  #knock(t, shooter, module, side) {
    if (!t.breakModule(module, side)) return;
    shooter.stats.modules++; this.events.push({ type: 'module', id: t.id, by: shooter.id, module, on: true });
  }

  #breakPart(c, dx, dz, by) {
    c.active = false; if (by && c.tree) by.stats.trees++;
    this.events.push({ type: 'break', id: c.id, what: c.tree ? 'tree' : 'object', kind: c.type, ref: c.ref, part: c.part, stub: !!c.stub, x: c.x, y: c.y0, z: c.z, dx, dz });
  }
  /** Zásah objektu: drobnosti se rozpadnou, budovy se po vyčerpání výdrže zřítí. */
  #damageObject(c, amount, dir, by) {
    if (!c.active || c.tree) return;
    if (c.breakable) { c.hp -= amount; if (c.hp <= 0) this.#breakPart(c, dir.x, dir.z, by); return; }
    const o = this.map.objects[c.ref]; if (!o || o.hp === undefined || o.collapsed) return;
    o.hp -= amount;
    if (o.hp > 0) return;
    if (by) by.stats.houses++;
    collapseObject(this.world.collision, o);
    this.world.nav.refresh(o.x, o.z, 12);
    this.events.push({ type: 'collapse', ref: o.index, kind: o.type, pos: { x: o.x, y: o.y, z: o.z } });
  }
  #hurt(t, shooter, amount) {
    const dmg = Math.min(t.hp, Math.round(amount * shooter.damageScale));
    t.hp -= dmg; t.stats.taken += dmg; shooter.stats.damage += dmg; shooter.stats.score += dmg;
    this.base?.interrupt(t, dmg / t.maxHp);
    if (t.hp <= 0) {
      t.hp = 0; t.alive = false; t.death = this.shot || { by: shooter.id, splash: true }; shooter.stats.kills++; shooter.stats.score += 500; if (t.config.tier > shooter.config.tier) shooter.stats.bigger++;
      this.events.push({ type: 'destroyed', id: t.id, by: shooter.id });
    }
    return dmg;
  }
  /** Tlaková vlna dělostřeleckého granátu: slábne se vzdáleností a tlustým pancířem. */
  #splash(p, shooter, radius, direct) {
    this.events.push({ type: 'blast', pos: p.pos.clone(), radius });
    this.shot = null;
    const near = []; this.world.collision.query(p.pos.x, p.pos.z, radius * 0.6, (c) => { if (CollisionWorld.pushOut(c, p.pos.x, p.pos.z, radius * 0.6)) near.push(c); });
    const seen = new Set();
    for (const c of near) {
      const dx = c.x - p.pos.x, dz = c.z - p.pos.z, l = Math.hypot(dx, dz) || 1;
      if (c.tree) { if (c.active) this.#breakPart(c, dx / l, dz / l, shooter); } else if (c.breakable || !seen.has(c.ref)) { seen.add(c.ref); this.#damageObject(c, shooter.config.gun.damage * 0.7, { x: dx / l, z: dz / l }, shooter); }
    }
    for (const t of this.tanks) {
      if (!t.alive || t === direct || t.team === shooter.team) continue;
      const d = Math.max(0, t.pos.distanceTo(p.pos) - t.config.dims.length * 0.35); if (d >= radius) continue;
      const k = (1 - d / radius) * 0.62 * Math.min(1, 60 / (t.config.armor.hull.side + 15));
      const dmg = this.#hurt(t, shooter, shooter.config.gun.damage * k); if (!dmg) continue;
      if (t.alive && this.rng() < 0.3 * k) this.#knock(t, shooter, 'track', this.rng() < 0.5 ? 1 : -1);
      shooter.stats.hits++; t.lastHitBy = shooter.id; t.lastHitTime = this.time; t.lastHitDir = Math.atan2(p.pos.x - t.pos.x, p.pos.z - t.pos.z);
      this.events.push({ type: 'impact', kind: 'tank', result: 'splash', damage: dmg, target: t.id, shooter: shooter.id, pos: t.pos.clone().setY(t.pos.y + 1.2), normal: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: -1, z: 0 } });
    }
  }

  #separateTanks() {
    const T = this.tanks;
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j];
      if (a.pos.distanceToSquared(b.pos) > 144) continue;
      for (const ca of a.circles()) for (const cb of b.circles()) {
        const dx = ca.x - cb.x, dz = ca.z - cb.z, d = Math.hypot(dx, dz) || 0.01, m = ca.r + cb.r;
        if (d >= m) continue;
        const ma = a.alive ? a.config.stats.mass : a.config.stats.mass * 3;
        const mb = b.alive ? b.config.stats.mass : b.config.stats.mass * 3;
        const k = (m - d) / d, wa = mb / (ma + mb);
        a.pos.x += dx * k * wa * 0.5; a.pos.z += dz * k * wa * 0.5;
        b.pos.x -= dx * k * (1 - wa) * 0.5; b.pos.z -= dz * k * (1 - wa) * 0.5;
        a.speed *= 0.97; b.speed *= 0.97;
      }
    }
  }

  #checkEnd() {
    if (this.pvp) {
      const living = this.tanks.filter((t) => t.alive);
      const teams = new Set(living.map((t) => t.team));
      if (!living.length) { this.winnerTeam = -1; this.#end('draw', 'dead'); }
      else if (this.tanks.length > 1 && teams.size === 1) { this.winnerTeam = living[0].team; this.#end('won', 'destroy'); }
      else if (this.time >= this.timeLimit) { this.winnerTeam = -1; this.#end('draw', 'time'); }
      return;
    }
    const humansAlive = this.tanks.some((t) => t.isHuman && t.alive);
    if (!humansAlive) this.#end('lost', 'dead');
    else if (this.alive(1) === 0) this.#end('won', 'destroy');
    else if (this.base?.points >= 100) this.#end(this.base.owner === 0 ? 'won' : 'lost', 'capture');
    else if (this.time >= this.timeLimit) this.#end('draw', 'time');
  }
  #end(state, reason) {
    this.state = state; this.reason = reason;
    if (state === 'won' && this.player) this.player.stats.score += 1000;
    this.events.push({ type: 'end', state, reason });
  }

  /** Vrátí a vyprázdní frontu událostí. */
  drain() { const e = this.events; this.events = []; return e; }
}
