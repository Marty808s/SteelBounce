// Zápas: autoritativní herní simulace. Přijímá povely, vydává události.
// Nezávisí na DOM ani na vykreslování – stejná třída poběží i na serveru.

import { smokeClouds, SMOKE_WAIT } from './smoke.js';
import { Vector3 } from 'three';
import { DROWN, TankSim, GRAVITY, SHELLS, makeCommand } from '../tank/TankSim.js';
import { getTank, tanksBetween, tierSpan } from '../tank/TankRegistry.js';
import { applyUpgrades } from '../progress/upgrades.js';
import { AIController, DIFFICULTY } from '../ai/AIController.js';
import { collapseObject } from '../environment/objectDefs.js';
import { CollisionWorld } from '../physics/CollisionWorld.js';
import { RAM_MIN, collide, ramDamage } from '../physics/ramming.js';
import { Base } from './Base.js';
import { makeRules, NO_BASE, TIME } from './Rules.js';
import { CONDITIONS } from '../environment/conditions.js';
import { makeRng } from '../utils/math.js';

export const TICK_HZ = 144;
export const TICK = 1 / TICK_HZ;
/** Dva tanky se odtlačí podle hmotnosti. both = false posune jen první (online se druhý řídí serverem) */
export function separatePair(a, b, rub, both = true) {
  if (a.pos.distanceToSquared(b.pos) > 225) return null; let hit = null;
  for (const ca of a.circles()) for (const cb of b.circles()) {
    const dx = ca.x - cb.x, dz = ca.z - cb.z, d = Math.hypot(dx, dz) || 0.01, m = ca.r + cb.r;
    if (d >= m) continue;
    const ma = a.alive ? a.config.stats.mass : a.config.stats.mass * 3;
    const mb = b.alive ? b.config.stats.mass : b.config.stats.mass * 3;
    if (!hit || m - d > hit.deep) hit = { deep: m - d, x: -dx / d, z: -dz / d, at: { x: cb.x + dx / d * cb.r, z: cb.z + dz / d * cb.r } };
    const k = (m - d) / d, wa = mb / (ma + mb);
    a.pos.x += dx * k * wa * 0.5; a.pos.z += dz * k * wa * 0.5; a.speed *= rub;
    if (!both) continue;
    b.pos.x -= dx * k * (1 - wa) * 0.5; b.pos.z -= dz * k * (1 - wa) * 0.5; b.speed *= rub;
  }
  return hit;
}
/** Od kolika metrů se průstřel počítá jako dálkový (denní úkoly) */
export const FAR = 150;
const NAMES = ['Havran', 'Jestřáb', 'Medvěd', 'Kanec', 'Zmije', 'Vlk', 'Sokol', 'Jezevec', 'Orel', 'Krkavec', 'Kuna', 'Los'];

export class Match {
  constructor({ map, humans = [{ id: 'player', tank: 'rys' }], enemies = 5, allies = 0, difficulty = 'veteran', seed = 1, timeLimit = null, mode = 'destroy', base = map.def.base, rules = {}, start = null, roles = null, post = 0, crews = /** @type {any[]} */ ([]) }) {
    this.map = map;
    this.world = { field: map.field, collision: map.collision, nav: map.nav, map };
    this.rng = makeRng(seed);
    this.time = 0;
    this.timeLimit = timeLimit ?? TIME[mode] ?? 600; this.mode = mode;
    this.tanks = [];
    this.byId = new Map();
    this.projectiles = []; this.rams = new Map();
    this.events = [];
    this.bots = [];
    this.state = 'running'; // running | won | lost | draw
    this.reason = null; // destroy | capture | dead | time
    /** Počasí: násobky viditelnosti, přilnavosti a rozptylu */
    this.weather = { view: 1, grip: 1, aim: 1, ...CONDITIONS[map.def.condition] };
    this.world.weather = this.weather; this.clouds = [];
    /** Obsazovaná základna; v režimu ničení žádná není */
    this.base = NO_BASE.includes(mode) ? null : new Base(base);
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
      const team = h.team ?? 0, sp = this.pvp && team % 2 === 1 ? spawnE[ie++ % spawnE.length] : start || (mode === 'defend' ? [this.base.x - 16, this.base.z + 6, 1.57] : spawnP[ip++ % spawnP.length]);
      const t = this.#add(new TankSim(h.id, applyUpgrades(getTank(h.tank), h.upgrades), { team, isHuman: true, name: h.name || 'Hráč' }), this.#place(sp));
      this.playerId ??= t.id;
    }
    this.guns = [0, 0]; // nejvýš jedno dělostřelectvo řízené počítačem na stranu
    this.squads = new Map(); this.span = tierSpan(getTank(humans[0].tank).tier, this.difficulty.tiers, seed * 0.618 % 1); const [lo, hi] = this.span; this.pool = NO_BASE.concat('defend').includes(mode) && mode !== 'destroy' ? this.squad(lo, hi) : tanksBetween(lo, hi); // soupeři podobné síly, nikdo o víc než 2 stupně
    const names = [...NAMES].sort(() => this.rng() - 0.5);
    this.names = names; this.born = 0; this.foesTotal = 0;
    const near = start || (mode === 'defend' ? [this.base.x, this.base.z, 1.57] : null), first = mode === 'survival' ? 0 : mode === 'giant' ? Math.min(2, enemies - 1) : mode === 'defend' ? Math.max(1, Math.round(enemies * 0.5)) : enemies;
    for (let i = 0; i < allies; i++) this.#bot(`a${i}`, 0, names.pop() || `Spojenec ${i}`, near ? this.#place([near[0] + [-12, 14, 2][i % 3], near[1] + [-13, -9, 17][i % 3], near[2] ?? 1.57]) : spawnP[ip++ % spawnP.length], i + 1);
    for (let i = 0; i < first; i++) this.#bot(`e${i}`, 1, names.pop() || `Nepřítel ${i + 1}`, rules.spawns ? this.#place(rules.spawns[i % rules.spawns.length]) : spawnE[i % spawnE.length], i, { role: roles?.[i % roles.length] });
    for (const b of this.bots) if (b.role === 'guard' && b.tank.team === 1) b.post = post && this.base ? { x: this.base.x, z: this.base.z, r: post } : { x: b.tank.pos.x, z: b.tank.pos.z, r: 40 };
    /** Online: volná místa v týmech řídí počítač */
    for (const [i, q] of crews.entries()) { const t = this.#bot(q.id, q.team, q.name, this.#place(q.team % 2 ? spawnE[ie++ % spawnE.length] : spawnP[ip++ % spawnP.length]), i, { config: getTank(q.tank) }); t.damageScale = q.scale ?? 1; }
    /** Pravidla režimu; prosté zničení a základna žádná zvláštní nemají */
    this.rules = makeRules(mode, this, { ...rules, enemies }); this.rules?.setup();
  }

  // ---------- pomůcky pro pravidla režimů ----------
  /** Pět typů tanků, ze kterých se v režimech s posilami skládají soupeři (nejvýš jedno dělostřelectvo) */
  squad(lo, hi) {
    const k = `${lo}/${hi}`; if (this.squads.has(k)) return this.squads.get(k); const L = tanksBetween(lo, hi).map((t) => [this.rng(), t]).sort((a, b) => a[0] - b[0]).map((q) => q[1]), out = [];
    for (const t of L) if (out.length < 5 && (t.type !== 'spg' || !out.some((q) => q.type === 'spg'))) out.push(t); if (out.every((t) => t.type === 'spg')) out.push(getTank('vosa')); this.squads.set(k, out); return out;
  }
  /** Typy, které ještě můžou přijet */
  kinds() { return [...new Set([...this.squads.values()].flat())]; }
  emit(type, data) { this.events.push({ type, ...data }); }
  botOf(t) { return this.bots.find((b) => b.tank === t); }
  /** Nejbližší volné místo, kam se dá dojet */
  freeNear(x, z) { const N = this.world.nav; if (N.isFree(x, z)) return { x, z }; for (let r = 4; r < 60; r += 4) for (let i = 0; i < 12; i++) { const a = i / 12 * 6.283, p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r }; if (N.isFree(p.x, p.z)) return p; } return { x, z }; }
  #place([x, z, yaw = 0]) { const p = this.freeNear(x, z); return [p.x, p.z, yaw]; }
  /** Přivede soupeře během bitvy, nejlíp tam, kde ho hráč neuvidí přijet */
  reinforce({ tank, config, pool, role, at, name, id, capper = false } = {}) {
    const P = this.player.pos; let sp = at && this.#place(at);
    if (!sp) { const L = this.map.def.spawns.enemy.filter(([x, z]) => !this.tanks.some((t) => t.alive && Math.hypot(t.pos.x - x, t.pos.z - z) < 14)), far = L.filter(([x, z]) => Math.hypot(P.x - x, P.z - z) > 110); const S = far.length ? far : L.length ? L : this.map.def.spawns.enemy; sp = S[Math.floor(this.rng() * S.length)]; }
    const n = this.names.length ? this.names.pop() : NAMES[Math.floor(this.rng() * NAMES.length)], t = this.#bot(id || `r${this.born++}`, 1, name || n, sp, Math.floor(this.rng() * 9), { config: config || (tank && getTank(tank)), pool, role }); if (capper) this.botOf(t).capper = !this.botOf(t).gunner;
    if (role === 'guard') this.botOf(t).post = { x: sp[0], z: sp[1], r: 24 };
    this.emit('spawn', { id: t.id }); return t;
  }
  /** Mezi vlnami se vrátí jeden vyřazený spojenec */
  revive() { const w = this.tanks.find((t) => t.team === 0 && !t.isHuman && !t.alive); if (!w) return; const p = this.player.pos, role = this.botOf(w)?.role; this.despawn(w); const q = this.freeNear(p.x - 14, p.z - 12), t = this.#bot(`n${this.born++}`, 0, w.name, [q.x, q.z, this.player.yaw], 0, { config: w.config, role }); this.emit('spawn', { id: t.id }); }
  despawn(t) { t.alive = false; this.tanks = this.tanks.filter((q) => q !== t); this.bots = this.bots.filter((b) => b.tank !== t); this.emit('despawn', { id: t.id }); }
  /** Uklidí nejstarší vraky, aby jich na bojišti nezůstaly desítky */
  clearWrecks(keep) { const W = this.tanks.filter((t) => !t.alive && t.team === 1 && !t.marked); for (const t of W.slice(0, Math.max(0, W.length - keep))) this.despawn(t); }
  /** Povel spojencům: follow | attack | hold | free. Vrací, kdo ho přijal. */
  order(type, { x, z, target = null } = {}) {
    const who = this.bots.filter((b) => b.tank.team === this.player.team && b.tank.alive); if (!who.length) return who;
    who.forEach((b, i) => b.obey(type === 'free' ? null : { type, x, z, target, i, until: this.time + (type === 'attack' ? 45 : 90) }));
    this.orderType = type === 'free' ? null : type; this.orderUntil = this.time + (type === 'attack' ? 45 : 90); this.emit('order', { order: type, by: who[0].tank.id, n: who.length }); return who;
  }

  /** Online: spoluhráč volá na tanky řízené počítačem ve svém týmu */
  rally(type, leader) {
    const who = this.bots.filter((b) => b.tank.team === leader.team && b.tank.alive).sort((a, b) => a.tank.pos.distanceToSquared(leader.pos) - b.tank.pos.distanceToSquared(leader.pos)).slice(0, 2);
    who.forEach((b, i) => b.obey({ type, x: leader.pos.x, z: leader.pos.z, target: null, leader, i, until: this.time + 40 })); return who.length;
  }

  #add(tank, sp) {
    tank.spawn(sp[0], sp[1], sp[2], this.world);
    this.tanks.push(tank);
    this.byId.set(tank.id, tank);
    return tank;
  }
  #bot(id, team, name, sp, i, { config = null, pool = this.pool, role = null } = {}) {
    let cfg = config, k = 0; const busy = team === 1 ? this.bots.filter((b) => b.tank.alive && b.tank.team === 1 && b.gunner).length : this.guns[0]; // dělostřelectvo nejvýš jedno živé na stranu
    if (!cfg) do cfg = pool[(i + Math.floor(this.rng() * pool.length)) % pool.length]; while (cfg.type === 'spg' && busy >= 1 && ++k < 60);
    if (cfg.type === 'spg') this.guns[team]++;
    if (team === 1) this.foesTotal++;
    const t = this.#add(new TankSim(id, cfg, { team, name }), sp);
    if (team === 1) t.damageScale = this.difficulty.damage;
    const ai = new AIController(t, this, this.difficulty, makeRng(Math.floor(this.rng() * 1e9)), role);
    ai.capper = !!this.base && i % 3 === 1 && cfg.type !== 'spg'; // každý třetí tank jde obsazovat
    this.bots.push(ai); return t;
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
      if (t.alive && t.drown >= DROWN && active) this.#drown(t);
      if (t.alive && t.fell > 2.2 && t.inWater < 1 && active) this.#fall(t); t.fell = 0;
      if (t.alive && t.bump > 5 && this.time - (this.rams.get(t.id) ?? -9) > 1) { this.rams.set(t.id, this.time); this.events.push({ type: 'bump', id: t.id, pos: t.pos.clone().setY(t.pos.y + 0.8), v: t.bump }); }
      if (cmd.repair) {
        const r = t.tryRepair();
        if (r) this.events.push({ type: 'repair', id: t.id, fixed: r });
      }
      while (t.fixed.length) this.events.push({ type: 'module', id: t.id, module: t.fixed.pop(), on: false });
      if (cmd.fire && t.canFire()) this.#fire(t);
      if (cmd.smoke && active && t.alive && t.smokes > 0 && !t.smokeWait) { const e = { type: 'smoke', id: t.id, pos: t.pos.clone(), yaw: t.yaw + t.turretYaw }; this.addSmoke(e); this.events.push(e); }
    }
    this.#separateTanks(dt);
    this.#stepProjectiles(dt);
    if (active) {
      if (this.base) { const e = this.base.step(dt, this.time, this.tanks); if (e) this.events.push(e); }
      this.rules?.step(dt); if (!this.training && this.state === 'running') this.#checkEnd();
    }
  }

  /** Clona podle události; stejně ji postaví server i hráči online */
  addSmoke(e) {
    const t = this.byId.get(e.id); if (t) { t.smokes = Math.max(0, t.smokes - 1); t.smokeWait = SMOKE_WAIT; }
    this.clouds = this.clouds.filter((c) => c.until > this.time).concat(smokeClouds(this.world.field, e.pos.x, e.pos.z, e.yaw, this.time));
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
    this.projectiles.push({ id: this.nextProjectile++, owner: t.id, team: t.team, pos: start, vel: dir.clone().multiplyScalar(t.shellSpeed * (t.lobs ? 1 + this.rng.gauss() * 0.3 * t.dispersion : 1)), g: t.shellGravity, life: 14, arc: t.lobs, born: this.time, muzzle: pos.clone(), shell: g.arc ? 0 : t.shell });
    const kick = Math.min(1.2, g.damage * 0.1 / t.config.stats.mass); t.shove(-dir.x * kick, -dir.z * kick); // zpětný ráz
    t.reload = g.reload;
    t.dispersion = Math.min(t.dispersion + g.dispersion * 3.5, g.dispersion * 7);
    t.stats.shots++; t.firedAt = this.time;
    this.events.push({ type: 'shot', id: t.id, pos, dir: dir.clone(), v: Math.round(t.shellSpeed), g: t.shellGravity, arc: t.lobs });
  }

  #stepProjectiles(dt) {
    const dir = new Vector3();
    for (const p of this.projectiles) {
      p.vel.y -= (p.g ?? GRAVITY) * dt;
      p.life -= dt;
      const sp = p.vel.length();
      let left = sp * dt;
      dir.copy(p.vel).divideScalar(sp);
      let hit = this.world.collision.raycast(p.pos, dir, left, { step: 0.8, trees: 'ignore' });
      // tenké věci (plot, lampa) střela rozbije a letí dál
      for (let i = 0; i < 4 && hit.type === 'object' && hit.collider.breakable && hit.collider.breakable <= 1; i++) { this.#damageObject(hit.collider, 1e6, dir, this.byId.get(p.owner)); hit.collider.active = false; hit = this.world.collision.raycast(p.pos, dir, left, { step: 0.8, trees: 'ignore' }); }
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
    const S = SHELLS[p.shell || 0], he = S.id === 'he', soft = he || !!shooter.config.gun.splash; // dělostřelecký granát taky vybuchne na povrchu
    if (b.kind === 'object') this.#damageObject(b.collider, shooter.config.gun.damage * S.object, dir, shooter);
    if (b.kind === 'tank') {
      const t = b.tank, g = shooter.config.gun, jolt = Math.min(1, g.damage * 0.06 / t.config.stats.mass); t.shove(dir.x * jolt, dir.z * jolt, p.pos);
      ev.parts = []; ev.target = t.id; ev.zone = b.h.zone; ev.face = b.h.face;
      if (!t.alive) ev.result = 'wreck';
      else {
        const effective = b.h.armor / Math.max(b.h.cos, 0.3);
        const pen = g.penetration * S.pen * this.rng.range(0.85, 1.15);
        const friendly = t.team === shooter.team;
        // pro záběr po zničení: odkud střela přišla a co prorazila
        this.shot = { by: shooter.id, from: p.muzzle?.clone() || p.pos.clone(), pos: p.pos.clone(), zone: b.h.zone, face: b.h.face, armor: Math.round(b.h.armor), effective: Math.round(effective), pen: Math.round(g.penetration * S.pen), shell: S.id, arc: !!p.arc };
        shooter.stats.hits++;
        t.lastHitBy = shooter.id; t.lastHitTime = this.time; t.lastHitDir = Math.atan2(-dir.x, -dir.z);
        if (!soft && b.h.cos < 0.36 && g.penetration < b.h.armor * 3) ev.result = 'ricochet';
        else if (pen < effective && soft) { // tříštivá vybuchne na povrchu; tlustý pancíř ji pohltí
          ev.result = 'he';
          ev.damage = friendly ? 0 : this.#hurt(t, shooter, g.damage * Math.max(0.4 * Math.min(1, 60 / (b.h.armor + 15)), g.blast ? 0.6 * Math.min(1, 60 / (t.config.armor.hull.side + 15)) : 0)); // obří granát ublíží i přes tlusté čelo, jinak by víc bolelo minout o metr
        } else if (pen < effective) ev.result = 'bounce';
        else {
          ev.result = 'pen';
          shooter.stats.pens++; if (shooter.pos.distanceTo(p.pos) >= FAR) shooter.stats.far++;
          ev.damage = friendly ? 0 : this.#hurt(t, shooter, g.damage * S.damage * this.rng.range(0.85, 1.15));
        }
        if (!friendly) {
          if (!ev.damage) { t.stats.bounced++; t.stats.blocked += g.damage; }
          if (t.alive) ev.parts = this.#hitModules(t, shooter, b.h, ev.result, S);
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
    const L = t.config.dims.length, pen = result === 'pen', k = shell.module * (shooter.damageScale < 1 ? 0.75 : 1), roll = (p) => this.rng() < p * k, out = [], hit = (m, side) => { if (this.#knock(t, shooter, m, side)) out.push(m); };
    const low = h.zone === 'hull' && h.y < 0.95 && (h.face === 'side' || Math.abs(h.x) > t.config.dims.width * 0.3);
    if (low && roll(pen ? 0.6 : 0.4)) hit('track', h.x > 0 ? 1 : -1);
    if (pen && h.zone === 'hull' && (h.face === 'rear' || (h.face === 'side' && h.z < -L * 0.2)) && roll(0.5)) hit('engine');
    if (h.zone === 'turret' && h.face === 'front' && roll(pen ? 0.28 : 0.1)) hit('gun');
    return out;
  }
  #knock(t, shooter, module, side) {
    if (!t.breakModule(module, side)) return false;
    shooter.stats.modules++; this.events.push({ type: 'module', id: t.id, by: shooter.id, module, on: true }); return true;
  }

  #breakPart(c, dx, dz, by) {
    c.active = false; if (by) by.stats[c.tree ? 'trees' : 'houses']++; // houses = rozbité překážky (název zůstal kvůli uloženým úkolům)
    this.events.push({ type: 'break', id: c.id, what: c.tree ? 'tree' : 'object', kind: c.type, ref: c.ref, part: c.part, stub: !!c.stub, x: c.x, y: c.y0, z: c.z, dx, dz });
  }
  /** Zásah objektu: drobnosti se rozpadnou, budovy se po vyčerpání výdrže zřítí. */
  #damageObject(c, amount, dir, by) {
    if (!c.active || c.tree) return;
    if (c.breakable) { c.hp -= amount; if (c.hp <= 0) this.#breakPart(c, dir.x, dir.z, by); return; }
    const o = this.map.objects[c.ref]; if (!o || o.hp === undefined || o.collapsed) return;
    o.hp -= amount;
    if (o.hp > 0) return;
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
      const k = (1 - d / radius) * 0.75 * Math.min(1, 60 / (t.config.armor.hull.side + 15));
      const dmg = this.#hurt(t, shooter, shooter.config.gun.damage * k); if (!dmg) continue;
      if (t.alive && this.rng() < 0.3 * k) this.#knock(t, shooter, 'track', this.rng() < 0.5 ? 1 : -1);
      shooter.stats.hits++; t.lastHitBy = shooter.id; t.lastHitTime = this.time; t.lastHitDir = Math.atan2(p.pos.x - t.pos.x, p.pos.z - t.pos.z);
      this.events.push({ type: 'impact', kind: 'tank', result: 'splash', damage: dmg, target: t.id, shooter: shooter.id, pos: t.pos.clone().setY(t.pos.y + 1.2), normal: { x: 0, y: 1, z: 0 }, dir: { x: 0, y: -1, z: 0 } });
    }
  }

  #separateTanks(dt) {
    const T = this.tanks, rub = 0.97 ** (60 * dt); // tření nezávislé na délce kroku
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) {
      const a = T[i], b = T[j], hit = separatePair(a, b, rub); if (hit) this.#ram(a, b, hit);
    }
  }
  /** Náraz dvou tanků: předají si hybnost a při větší rychlosti si ublíží. Spojenci se jen odstrčí. */
  #ram(a, b, hit) {
    const key = `${a.id}|${b.id}`, v = collide(a, b, hit, hit.at); if (v < RAM_MIN || this.time - (this.rams.get(key) ?? -9) < 1) return; this.rams.set(key, this.time);
    const pos = new Vector3(hit.at.x, (a.pos.y + b.pos.y) / 2 + 1, hit.at.z); this.events.push({ type: 'bump', id: a.id, other: b.id, pos, v });
    if (a.team === b.team || !a.alive || !b.alive || this.state !== 'running') return;
    // obě rány se spočítají naráz, ať nezáleží na pořadí
    const L = [[a, b, 1], [b, a, -1]].map(([t, by, s]) => ({ t, by, s, dmg: ramDamage(t, by, v, hit.x * s, hit.z * s) }));
    for (const { t, by, s, dmg } of L) {
      this.shot = { by: by.id, splash: true, ram: true }; const n = dmg >= 1 ? this.#hurt(t, by, dmg) : 0; this.shot = null; if (!n) continue;
      t.lastHitBy = by.id; t.lastHitTime = this.time; t.lastHitDir = Math.atan2(hit.x * s, hit.z * s);
      this.events.push({ type: 'impact', kind: 'tank', result: 'ram', damage: n, target: t.id, shooter: by.id, pos: pos.clone(), normal: { x: hit.x * s, y: 0, z: hit.z * s }, dir: { x: -hit.x * s, y: 0, z: -hit.z * s } });
      if (t.alive && n > t.maxHp * 0.08 && this.rng() < 0.3) this.#knock(t, by, 'track', this.rng() < 0.5 ? 1 : -1);
    }
  }
  /** Utopený tank je vyřazený. Když ho do vody nedávno strčil nebo zahnal soupeř, počítá se jemu. */
  #drown(t) {
    const by = this.time - t.lastHitTime < 12 ? this.byId.get(t.lastHitBy) : null, foe = by && by.team !== t.team ? by : null;
    t.hp = 0; t.alive = false; t.death = { by: (foe || t).id, splash: true, drown: true };
    if (foe) { foe.stats.kills++; foe.stats.score += 500; if (t.config.tier > foe.config.tier) foe.stats.bigger++; }
    this.events.push({ type: 'destroyed', id: t.id, by: (foe || t).id, drown: true });
  }
  /** Pád z výšky ublíží a může přetrhnout pás, ale tank nezničí */
  #fall(t) {
    const n = Math.min(t.hp - 1, Math.round(t.maxHp * Math.min(0.35, (t.fell - 1.8) * 0.06))); if (n < 1) return; t.hp -= n; t.stats.taken += n;
    this.events.push({ type: 'fall', id: t.id, damage: n, pos: t.pos.clone() });
    if (t.fell > 3 && this.rng() < 0.5 && t.breakModule('track', this.rng() < 0.5 ? 1 : -1)) this.events.push({ type: 'module', id: t.id, module: 'track', on: true });
  }

  #checkEnd() {
    if (this.pvp) {
      const living = this.tanks.filter((t) => t.alive);
      const teams = new Set(living.map((t) => t.team));
      const force = (k) => this.tanks.reduce((s, t) => s + (t.team === k && t.alive ? t.hp / t.maxHp : 0), 0);
      if (!living.length) { this.winnerTeam = -1; this.#end('draw', 'dead'); }
      else if (this.bots.length && teams.size > 1 && !living.some((t) => t.isHuman)) { this.winnerTeam = force(1) > force(0) ? 1 : 0; this.#end('won', 'destroy'); } // bojují už jen počítače
      else if (this.tanks.length > 1 && teams.size === 1) { this.winnerTeam = living[0].team; this.#end('won', 'destroy'); }
      else if (this.time >= this.timeLimit) { this.winnerTeam = -1; this.#end('draw', 'time'); }
      return;
    }
    const humansAlive = this.tanks.some((t) => t.isHuman && t.alive);
    const r = humansAlive && this.rules?.check();
    if (!humansAlive) this.#end('lost', 'dead');
    else if (r) this.#end(...r);
    else if (this.rules) { if (this.time >= this.timeLimit) this.#end(...this.rules.timeout()); }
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
