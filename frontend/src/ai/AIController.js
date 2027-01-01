// Umělá inteligence protivníka. Vydává stejné povely jako hráč,
// nemá tedy žádné zvláštní schopnosti – jen jinou reakční dobu a chybu míření.

import { sees, foliage } from '../game/spotting.js';
import { smoked } from '../game/smoke.js';
import { Vector3 } from 'three';
import { clamp, wrapAngle } from '../utils/math.js';
import { makeCommand } from '../tank/TankSim.js';

export const DIFFICULTY = {
  recruit: { id: 'recruit', name: 'Nováček', desc: 'Pomalé reakce, nepřesná palba.', reaction: 2.2, error: 0.17, settle: 0.12, view: 150, damage: 0.6, cover: 0.25, tiers: 0, capture: 0.55 },
  veteran: { id: 'veteran', name: 'Veterán', desc: 'Kryje se a míří na boky.', reaction: 1.1, error: 0.06, settle: 0.3, view: 190, damage: 0.85, cover: 0.65, tiers: 1, capture: 0.85 },
  elite: { id: 'elite', name: 'Elita', desc: 'Rychlá a přesná posádka, plné poškození.', reaction: 0.5, error: 0.008, settle: 0.8, view: 240, damage: 1, cover: 0.95, tiers: 1, capture: 1 },
};

const BLIND = 9; // jak dlouho po ztrátě v kouři ještě střílí naslepo (s)

/** Povahy posádek. range = násobek obvyklé vzdálenosti střelby, cover = ochota se krýt */
export const ROLES = {
  assault: { range: 0.6, cover: 0.35 }, // tlačí dopředu a obsazuje
  flank: { range: 0.75, cover: 0.6 }, // objíždí a hledá bok
  ambush: { range: 1.2, cover: 1 }, // číhá v porostu, po pár ranách se přesune
  support: { range: 1.1, cover: 1 }, // drží se za ostatními a střílí na stejný cíl
  guard: { range: 1, cover: 0.8 }, // hlídá svoje místo
  boss: { range: 0.75, cover: 0 }, // Obr: neobjíždí a nekryje se, jde na soupeře a pálí
  convoy: { range: 1, cover: 0 }, // jen jede po trase
};
const pickRole = (type, r) => (type === 'light' ? (r < 0.75 ? 'flank' : 'support') : type === 'td' ? (r < 0.75 ? 'ambush' : 'support') : type === 'heavy' ? (r < 0.8 ? 'assault' : 'support') : r < 0.35 ? 'flank' : r < 0.65 ? 'assault' : r < 0.85 ? 'support' : 'ambush');

const _o = new Vector3(), _d = new Vector3();

export class AIController {
  constructor(tank, match, diff, rng, role = null) {
    this.tank = tank; this.match = match; this.diff = diff; this.rng = rng;
    this.cmd = makeCommand();
    this.state = 'patrol';
    this.think = rng() * 0.3;
    this.path = []; this.goal = null; this.repath = 0;
    this.target = null; this.memory = null; this.seenFor = 0;
    this.stateTime = 0;
    this.err = new Vector3(rng.gauss(), rng.gauss() * 0.5, rng.gauss());
    this.stuck = 0; this.unstuck = 0; this.unstuckDir = 1;
    this.anchor = { x: tank.pos.x, z: tank.pos.z, t: 0 };
    this.gunner = tank.config.type === 'spg';
    this.role = role || pickRole(tank.config.type, rng()); this.side = rng() < 0.5 ? -1 : 1; // na kterou stranu rád objíždí
    this.shots0 = 0; this.lurk = null; this.wing = null; this.order = null; this.nextFlank = 0;
    this.fixed = !!tank.config.turret.limit; // bez otočné věže se vyplatí stát a mířit korbou
  }

  /** Má tank jít k základně? Obsazující vždy, ostatní když ji zabírá soupeř. */
  /** Bere nám soupeř základnu? */
  get raid() { const b = this.match.base; return !!b && b.points > 4 && b.owner >= 0 && b.owner !== this.tank.team; }
  /** Zbyl z týmu poslední (nebo je dlouho klid)? Přestane se schovávat a jde soupeře hledat */
  #restless() {
    const m = this.match, t = this.tank; if (this.role === 'guard' || this.role === 'convoy' || m.time < 30 || this.target) return false;
    let pals = 0; for (const o of m.tanks) if (o.alive && o.team === t.team) pals++;
    return m.time - Math.max(this.contact || 0, t.lastHitTime || 0) > (pals <= 1 ? 12 : pals === 2 ? 30 : 75);
  }
  /** Přibližně tuší, kde soupeř je, a jede tam */
  #search() {
    if (this.repath > 0 || (this.goal && this.stateTime < 20)) return; const t = this.tank, m = this.match; let foe = null, s = Infinity;
    for (const o of m.tanks) if (o.alive && o.team !== t.team) { const d = o.pos.distanceToSquared(t.pos); if (d < s) { s = d; foe = o; } } if (!foe) return;
    const k = Math.min(38, Math.sqrt(s) * 0.3), p = { x: foe.pos.x + this.rng.gauss() * k, z: foe.pos.z + this.rng.gauss() * k }; this.stateTime = 0; this.#go(p.x, p.z); if (!this.goal) this.#go(foe.pos.x, foe.pos.z);
  }
  #wantsBase() {
    const b = this.match.base; if (!b || this.gunner || this.match.time < 15) return false; if (this.raid && (this.role !== 'guard' || b.points > 35)) return true;
    if (this.role === 'guard' || (this.role === 'ambush' && !this.capper)) return false;
    return this.capper || (this.role === 'assault' && this.match.time > 60);
  }
  update(dt) {
    this.think -= dt; this.repath -= dt; this.stateTime += dt;
    if (this.wait > 0) { this.wait -= dt; this.cmd.throttle = this.cmd.steer = 0; this.cmd.fire = false; return this.cmd; }
    if (this.think <= 0) { this.think = 0.22 + this.rng() * 0.08; this.#perceive(); this.#decide(); }
    const c = this.cmd;
    c.fire = false; c.repair = false; c.brake = false; c.smoke = this.#hide();
    this.#drive(dt);
    this.#aim(dt);
    if (this.tank.modules.track > 2.5 && this.target && this.diff.cover > 0.5) c.repair = true;
    return c;
  }

  /** Zkušená posádka se po zásahu zakouří, když už je na tom zle nebo nemůže odjet */
  #hide() {
    const t = this.tank; if (!t.smokes || t.smokeWait || this.role === 'boss' || this.diff.cover < 0.5 || this.match.time - t.lastHitTime > 2) return false;
    return (t.hp < t.maxHp * 0.4 || t.modules.track > 3) && (t.smokes > 1 || t.hp < t.maxHp * 0.25);
  }

  // ---------- vnímání ----------
  /** Slabší posádka si tanku všimne až zblízka; koho už má v hledáčku, toho hned neztratí */
  canSee(other) { return sees(this.tank, other, this.match, Math.min(1.15, this.diff.view / 240 * (other === this.target ? 1.15 : 1)), 4); }

  /** Dělostřelectvo střílí i na cíle, které hlásí spojenci. */
  #reported(t) {
    if (this.raid && this.match.base.inside(t)) return true; // kdo obsazuje, o tom celý tým ví
    if (this.match.bots.some((b) => b !== this && b.tank.alive && b.tank.team === this.tank.team && b.target === t)) return true;
    return this.match.tanks.some((h) => h.isHuman && h.alive && h.team === this.tank.team && h.pos.distanceTo(t.pos) < 90);
  }
  #perceive() {
    let best = null, bs = Infinity;
    for (const t of this.match.tanks) {
      if (t.team === this.tank.team || !t.alive) continue;
      const d = t.pos.distanceTo(this.tank.pos);
      const pals = this.role === 'support' && this.match.bots.some((b) => b !== this && b.tank.team === this.tank.team && b.target === t), want = this.order?.target === t;
      const score = d * (t === this.target ? 0.75 : 1) * (0.6 + 0.4 * t.hp / t.maxHp) * (pals ? 0.6 : 1) * (want ? 0.2 : 1);
      if (score < bs && (this.canSee(t) || (this.gunner && this.#reported(t)))) { best = t; bs = score; }
    }
    if (!best) this.rush = this.vain = false; if (best !== this.target) this.seenFor = best && this.target?.alive ? this.diff.reaction * 0.5 : 0; // z cíle na cíl přejde rychleji
    this.target = best;
    // tříštivá se vyplatí jen na slabý pancíř
    if (best && this.tank.reload > 0.3) this.cmd.shell = this.tank.config.gun.penetration * 0.32 > Math.max(best.config.armor.hull.front, best.config.armor.turret.front) * 1.25 ? 1 : 0;
    if (best) this.contact = this.match.time;
    if (best) this.memory = { x: best.pos.x, z: best.pos.z, time: this.match.time };
    // zásah prozradí směr střelce
    const hitter = this.tank.lastHitBy && this.match.byId.get(this.tank.lastHitBy);
    if (!best && hitter && this.match.time - this.tank.lastHitTime < 1 && hitter.team !== this.tank.team)
      this.memory = { x: hitter.pos.x + this.rng.gauss() * 12, z: hitter.pos.z + this.rng.gauss() * 12, time: this.match.time };
  }

  // ---------- rozhodování ----------
  #set(s) { if (this.state !== s) { this.state = s; this.stateTime = 0; this.path = []; this.goal = null; this.repath = 0; } }

  /** Přijme povel velitele; null = ať jedná podle sebe */
  obey(order) { this.order = this.gunner && order?.type !== 'attack' ? null : order; this.path = []; this.goal = null; this.repath = 0; this.lurk = null; }
  /** Doprovod: drží se u svého tanku, a jakmile na něj někdo střílí nebo ho on vidí, jede po něm */
  #escort() {
    const t = this.tank, w = this.ward, m = this.match; if (!w.alive) { this.ward = null; return false; }
    const hit = m.time - w.lastHitTime < 10 ? m.byId.get(w.lastHitBy) : null, foe = hit?.alive && hit.team !== t.team ? hit : m.botOf(w)?.target;
    if (foe) { this.memory = { x: foe.pos.x, z: foe.pos.z, time: m.time }; this.#set('hunt'); if (this.repath <= 0) this.#go(foe.pos.x, foe.pos.z); return true; }
    if (this.memory && m.time - this.memory.time < 8) return false; // ještě dohledává
    this.#set('patrol'); const a = w.yaw + this.side * 1.1, x = w.pos.x + Math.sin(a) * 24, z = w.pos.z + Math.cos(a) * 24;
    if (this.repath <= 0 && Math.hypot(x - t.pos.x, z - t.pos.z) > 14) this.#go(x, z);
    return true;
  }
  /** Vrací true, když povel určuje, kam jet */
  #follow() {
    const o = this.order, t = this.tank, m = this.match; if (!o) return false;
    if (m.time > o.until || (o.target && !o.target.alive) || (o.type === 'follow' && !(o.leader || m.player).alive)) { this.order = null; return false; }
    let x = o.x, z = o.z;
    if (o.type === 'follow') { const p = o.leader || m.player, a = p.yaw + [2.5, -2.5, 3.14][o.i % 3]; x = p.pos.x + Math.sin(a) * 15; z = p.pos.z + Math.cos(a) * 15; }
    else if (o.type === 'attack') { if (o.target) { x = o.target.pos.x; z = o.target.pos.z; if (this.target && t.pos.distanceTo(o.target.pos) < t.config.ai.range) return false; } else if (this.target) return false; }
    else { x += [0, 12, -12][o.i % 3]; z += [9, -7, -7][o.i % 3]; }
    const d = Math.hypot(x - t.pos.x, z - t.pos.z), near = o.type === 'attack' ? 18 : 9; this.#set('order');
    if (d < near) { this.path = []; this.goal = null; if (o.type === 'attack' && !o.target) this.order = null; return true; }
    if (this.repath <= 0) { this.#go(x, z); this.repath = o.type === 'follow' ? 1 : 3; } return true;
  }
  /** Úkryt pro číhání: v porostu nebo za kopcem, s výhledem ke středu boje */
  #findLurk() {
    const t = this.tank, W = this.match.world, foes = this.match.tanks.filter((o) => o.alive && o.team !== t.team), b = this.match.base, f = this.post || b || (foes.length ? { x: foes.reduce((s, o) => s + o.pos.x, 0) / foes.length, z: foes.reduce((s, o) => s + o.pos.z, 0) / foes.length } : { x: 0, z: 0 });
    let best = null, bs = -1e9;
    for (let i = 0; i < 26; i++) {
      const a = Math.atan2(t.pos.x - f.x, t.pos.z - f.z) + this.rng.gauss() * 0.7, r = this.rng.range(48, 125), x = f.x + Math.sin(a) * r, z = f.z + Math.cos(a) * r; if (!W.nav.isFree(x, z)) continue;
      let bush = 0; for (const b of foliage(W, x, z, 13)) bush += b.k * 2;
      _o.set(x, W.field.heightAt(x, z) + 2.4, z); _d.set(f.x, W.field.heightAt(f.x, f.z) + 2, f.z).sub(_o); const l = _d.length(); _d.divideScalar(l); const see = W.collision.raycast(_o, _d, Math.min(l, 70), { trees: 'ignore', step: 4 }).type === null;
      const s = Math.min(bush, 7) * 5 + (see ? 26 : 0) + W.field.heightAt(x, z) * 0.6 - Math.hypot(x - t.pos.x, z - t.pos.z) * 0.14; if (s > bs) { bs = s; best = { x, z }; }
    }
    return best;
  }
  /** Body objížďky: nejdřív do strany, potom podél soupeře a teprve pak k němu */
  #findWing() {
    const t = this.tank, foes = this.match.tanks.filter((o) => o.alive && o.team !== t.team); if (!foes.length) return [];
    const fx = foes.reduce((s, o) => s + o.pos.x, 0) / foes.length, fz = foes.reduce((s, o) => s + o.pos.z, 0) / foes.length, dx = fx - t.pos.x, dz = fz - t.pos.z, l = Math.hypot(dx, dz) || 1, R = this.match.world.field.playHalf - 20, W = Math.min(150, l * 0.45) * this.side;
    return [0.45, 0.95].map((k) => ({ x: clamp(t.pos.x + dx * k + dz / l * W, -R, R), z: clamp(t.pos.z + dz * k - dx / l * W, -R, R) }));
  }
  /** Bod vedle nebo za cílem, podle toho, kam je natočený */
  #sideOf(o, r) { const rel = wrapAngle(Math.atan2(this.tank.pos.x - o.pos.x, this.tank.pos.z - o.pos.z) - o.yaw), s = Math.abs(rel) > 0.3 ? Math.sign(rel) : this.side, a = o.yaw + s * Math.max(1.75, Math.min(2.5, Math.abs(rel) + 0.5)); return { x: o.pos.x + Math.sin(a) * r, z: o.pos.z + Math.cos(a) * r }; }

  #decide() {
    const t = this.tank, nav = this.match.world.nav, R = ROLES[this.role];
    if (this.role === 'convoy') { this.state = 'convoy'; if (!this.goal && this.repath <= 0 && this.route?.length) { const w = this.route[0]; if (Math.hypot(w.x - t.pos.x, w.z - t.pos.z) < 13) this.route.shift(); if (this.route.length) this.#go(this.route[0].x, this.route[0].z); } return; }
    if (this.#follow()) return; if (this.state === 'order') this.#set('patrol');
    if (this.ward && !this.target && this.#escort()) return;
    if (this.role === 'ambush' && !this.gunner && !this.capper && !this.raid && !this.#restless() && this.#ambush()) return;
    if (this.target) {
      // Kryje se jen při nabíjení a jen dokud má kam. S nabitým dělem, na dostřel ruky nebo zaklíněný bojuje, ústup by mu jen nastavil záda.
      const rush = this.rush = this.raid && !this.gunner && this.role !== 'guard' && this.match.base.points > 30 && !this.match.base.inside(t); // základna padá: musí do kruhu, i kdyby po něm stříleli
      if (t.stats.damage !== this.dealt) { this.dealt = t.stats.damage; this.vainFrom = t.stats.shots; } const vain = !this.gunner && t.stats.shots - this.vainFrom >= 3; // tři rány bez užitku: pancíř zepředu neprorazí, musí na bok
      const lowHp = t.hp < t.maxHp * 0.35, reloading = t.reload > Math.max(2.5, t.config.gun.reload * 0.55), trapped = rush || this.target.pos.distanceTo(t.pos) < 32 || this.stuck > 0 || t.modules.track > 0;
      if (this.state === 'cover') {
        if (trapped || this.stateTime > 9 || (t.reload < 0.8 && this.stateTime > 1)) this.#set('attack');
      } else if (!trapped && reloading && (lowHp || !this.fixed) && this.stateTime > 2.5 && this.rng() < this.diff.cover * 0.3 * R.cover) {
        const spot = this.#findCover();
        if (spot) { this.#set('cover'); this.#go(spot.x, spot.z); return; }
      }
      if (this.state !== 'cover') this.#set('attack'); this.vain = vain;
    } else if (this.state === 'cover' && this.stateTime < 6) { /* čekáme v krytu */
    } else if (this.#wantsBase()) { if (this.memory && this.match.time - this.memory.time > 25) this.memory = null; this.#set('base');
    } else if (!this.gunner && this.memory && this.match.time - this.memory.time < 25) this.#set('hunt');
    else { this.memory = null; this.#set('patrol'); }

    if (this.state === 'attack') {
      const d = this.target.pos.distanceTo(t.pos), want = t.config.ai.range * (this.gunner ? 1 : R.range), home = this.role === 'guard' && this.post;
      const ready = t.reload < 0.8 && !(this.shut > 1.2) && !this.vain && !this.rush; // má nabito a volnou ránu: napřed vystřelí, objíždět začne při nabíjení
      if (this.repath <= 0 && !(this.capper && this.match.base.inside(t))) {
        if (home && Math.hypot(home.x - t.pos.x, home.z - t.pos.z) > home.r) this.#go(home.x, home.z); // hlídač se nenechá odlákat
        else if (this.role === 'boss' && this.shut > 2.5 && d > 15) { this.shut = 0; this.#go(this.target.pos.x, this.target.pos.z); }
        else if (d > want * 1.25) { if (!home) this.#go(this.target.pos.x, this.target.pos.z); }
        else if (this.rush) this.#go(this.match.base.x, this.match.base.z);
        else if ((this.role === 'flank' || (this.vain && this.role !== 'boss')) && !this.gunner && !this.fixed && !ready && this.match.time > this.nextFlank) { const p = this.#sideOf(this.target, clamp(d, 22, want)); this.nextFlank = this.match.time + 4 + this.rng() * 4; this.#go(p.x, p.z); }
        else if (!this.goal && !this.gunner && !ready && this.role !== 'boss' && this.rng() < (this.fixed && !(this.shut > 1.2) ? 0.01 : 0.12)) {
          // obchvat: bod na kružnici kolem cíle
          const a = Math.atan2(t.pos.x - this.target.pos.x, t.pos.z - this.target.pos.z) + (this.rng() < 0.5 ? -1 : 1) * this.rng.range(0.4, 0.9);
          const r = clamp(d, 12, want); // neodjíždí od soupeře, krouží v dálce, ve které je
          this.#go(this.target.pos.x + Math.sin(a) * r, this.target.pos.z + Math.cos(a) * r);
        }
      }
      if ((d < want * 1.1 && this.pathKind === 'chase' && !this.rush) || ((this.fixed || t.config.ai.stopToShoot) && ready && d < want * 1.25 && this.role !== 'boss')) { this.path = []; this.goal = null; } // s nabitým dělem zastaví a natočí se k soupeři
      this.pathKind = d > want * 1.25 ? 'chase' : 'flank';
    } else if (this.state === 'base') {
      const b = this.match.base, a = this.err.x * 9; // každý má v kruhu svoje místo
      if (!this.goal && this.repath <= 0 && Math.hypot(b.x - t.pos.x, b.z - t.pos.z) > b.r * 0.6) this.#go(b.x + Math.sin(a) * b.r * 0.35, b.z + Math.cos(a) * b.r * 0.35);
    } else if (this.state === 'hunt' && this.#screened()) { this.path = []; this.goal = null; // schovaný ve vlastním kouři: stojí, nabíjí a pálí naslepo, místo aby z něj vyjel
    } else if (this.state === 'hunt' && !this.goal) {
      if (Math.hypot(this.memory.x - t.pos.x, this.memory.z - t.pos.z) < 14) this.memory = null;
      else if (this.role !== 'boss' && this.#fogged()) { // kouř objede ze strany, místo aby do něj vjel
        const a = Math.atan2(t.pos.x - this.memory.x, t.pos.z - this.memory.z) + this.side * 1.25, r = Math.min(34, Math.hypot(t.pos.x - this.memory.x, t.pos.z - this.memory.z)); this.#go(this.memory.x + Math.sin(a) * r, this.memory.z + Math.cos(a) * r);
        if (!this.goal) this.#go(this.memory.x, this.memory.z);
      } else this.#go(this.memory.x, this.memory.z);
    } else if (this.state === 'patrol' && this.#restless()) { this.#search();
    } else if (this.state === 'patrol' && this.role === 'guard' && this.post) {
      const p = this.post; if (!this.goal && this.repath <= 0 && (Math.hypot(p.x - t.pos.x, p.z - t.pos.z) > p.r || this.rng() < 0.03)) { const a = this.rng() * 6.283, r = p.r * 0.7 * Math.sqrt(this.rng()); this.#go(p.x + Math.sin(a) * r, p.z + Math.cos(a) * r); }
    } else if (this.state === 'patrol' && this.role === 'flank' && !this.gunner && !this.goal && (this.wing ||= this.#findWing()).length) {
      const w = this.wing[0]; if (Math.hypot(w.x - t.pos.x, w.z - t.pos.z) < 30 || this.stateTime > 70) { this.wing.shift(); this.stateTime = 0; } else if (this.repath <= 0) { this.#go(w.x, w.z); if (!this.goal) this.wing.shift(); }
    } else if (this.state === 'patrol' && this.role === 'support' && !this.gunner && this.#mate()) {
      const q = this.#mate(), foe = this.match.tanks.find((o) => o.alive && o.team !== t.team), a = foe ? Math.atan2(q.pos.x - foe.pos.x, q.pos.z - foe.pos.z) + this.side * 0.5 : q.yaw + 3.14, x = q.pos.x + Math.sin(a) * 28, z = q.pos.z + Math.cos(a) * 28;
      if (this.repath <= 0 && Math.hypot(x - t.pos.x, z - t.pos.z) > 16) this.#go(x, z);
    } else if (this.state === 'patrol' && !this.goal && !(this.gunner && this.match.time < (t.config.gun.maxRange < 300 ? 25 : 150))) {
      // hlídka se postupně stahuje směrem k soupeři
      const foe = this.match.tanks.find((o) => o.alive && o.team !== t.team);
      const pull = clamp(this.match.time / 180 + (this.role === 'assault' ? 0.35 : 0), 0.1, 0.9), half = this.match.world.field.playHalf * 0.8;
      const p = nav.randomFree(this.rng, half);
      this.#go(p.x + ((foe?.pos.x ?? 0) - p.x) * pull, p.z + ((foe?.pos.z ?? 0) - p.z) * pull);
    }
  }

  /** Koho opora následuje: nejbližší spolubojovník, který není taky opora */
  #mate() { let b = null, s = 1e9; for (const o of this.match.tanks) { if (o === this.tank || !o.alive || o.team !== this.tank.team) continue; const ai = this.match.botOf(o); if (ai && (ai.role === 'support' || ai.role === 'ambush' || ai.gunner)) continue; const d = o.pos.distanceToSquared(this.tank.pos); if (d < s) { s = d; b = o; } } return b; }
  /** Číhání. Vrací true, dokud určuje, co tank dělá. */
  #ambush() {
    const t = this.tank, m = this.match, hot = m.time - t.lastHitTime < 4;
    if (this.lurk && (t.stats.shots - this.shots0 >= 3 || (hot && this.lurk.here && !this.target) || (this.lurk.here && m.time - this.lurk.since > 75))) { this.lurk = null; if (this.rng() < 0.4 && !this.fixed) this.push = m.time + 25; } // prozrazený nebo znuděný se přesune
    if (this.target && this.target.pos.distanceTo(t.pos) < 55) { this.lurk = null; this.hush = false; this.push = m.time + 15; } // soupeř je u něj: konec schovávání
    if (this.push > m.time) return false; // občas změní plán a jde do útoku
    if (!this.lurk) { const p = this.#findLurk(); if (!p) return false; this.lurk = { ...p, here: false, since: m.time }; this.shots0 = t.stats.shots; this.#set('lurk'); this.#go(p.x, p.z); if (!this.goal) { this.lurk = null; this.push = m.time + 20; return false; } }
    this.state = 'lurk';
    if (!this.lurk.here) { if (Math.hypot(this.lurk.x - t.pos.x, this.lurk.z - t.pos.z) < 8 || (!this.goal && this.repath <= 0)) { this.lurk.here = true; this.lurk.since = m.time; this.path = []; this.goal = null; } else if (!this.goal && this.repath <= 0) this.#go(this.lurk.x, this.lurk.z); }
    // nechá soupeře přijet blíž, nebo počká, až ukáže bok
    if (this.target) { const g = this.target, d = g.pos.distanceTo(t.pos), side = Math.abs(Math.cos(Math.atan2(t.pos.x - g.pos.x, t.pos.z - g.pos.z) - g.yaw)) < 0.7; this.hush = !hot && t.stats.shots === this.shots0 && d > (side ? 125 : 80) && this.seenFor < 9; } else this.hush = false;
    return true;
  }

  /** Nejbližší místo za pevnou překážkou z pohledu cíle. */
  #findCover() {
    const me = this.tank.pos, foe = this.target.pos, nav = this.match.world.nav;
    let best = null, bs = Infinity;
    this.match.world.collision.query(me.x, me.z, 30, (c) => {
      if (c.tree || c.breakable || c.bound < 1.6 || c.y1 - c.y0 < 1.6) return;
      const dx = c.x - foe.x, dz = c.z - foe.z, l = Math.hypot(dx, dz);
      if (l < 15) return;
      const off = c.bound + this.tank.config.dims.length * 0.6;
      const x = c.x + (dx / l) * off, z = c.z + (dz / l) * off;
      if (!nav.isFree(x, z)) return;
      const d = Math.hypot(x - me.x, z - me.z);
      if (d < bs) { bs = d; best = { x, z }; }
    });
    return best;
  }

  #go(x, z) {
    this.repath = 2.5 + this.rng();
    const p = this.match.world.nav.findPath(this.tank.pos.x, this.tank.pos.z, x, z);
    this.path = p || [];
    this.goal = p && p.length ? p[p.length - 1] : null;
  }

  // ---------- řízení ----------
  #drive(dt) {
    const t = this.tank, c = this.cmd;
    if (t.modules.track > 0) { c.throttle = 0; c.steer = 0; this.anchor.t = 0; return; }
    if (this.unstuck > 0) {
      this.unstuck -= dt;
      c.throttle = -1; c.steer = this.unstuckDir;
      return;
    }
    // detekce uvíznutí
    this.anchor.t += dt;
    if (this.anchor.t > 1.6) {
      const moved = Math.hypot(t.pos.x - this.anchor.x, t.pos.z - this.anchor.z);
      this.anchor = { x: t.pos.x, z: t.pos.z, t: 0 };
      if (Math.abs(c.throttle) > 0.5 && moved < 0.8) {
        this.unstuck = 1.2 + this.rng(); this.unstuckDir = this.rng() < 0.5 ? -1 : 1;
        if (++this.stuck > 2) { this.goal = null; this.path = []; this.stuck = 0; }
        return;
      }
    }

    while (this.path.length && Math.hypot(this.path[0].x - t.pos.x, this.path[0].z - t.pos.z) < 5) this.path.shift();
    if (!this.path.length) {
      this.goal = null;
      c.throttle = 0; c.steer = 0;
      // ve střelecké pozici natočíme silné čelo k cíli, mírně pod úhlem
      if (this.target) {
        const a = Math.atan2(this.target.pos.x - t.pos.x, this.target.pos.z - t.pos.z);
        const diff = wrapAngle(a + t.config.ai.angle - t.yaw);
        if (Math.abs(diff) > (t.config.turret.limit ? 0.03 : this.role === 'boss' ? 0.5 : 0.15)) c.steer = clamp(diff * 1.5, -1, 1);
      }
      return;
    }
    const w = this.path[0];
    let want = Math.atan2(w.x - t.pos.x, w.z - t.pos.z);
    // vyhýbání ostatním tankům
    for (const o of this.match.tanks) {
      if (o === t) continue;
      const dx = o.pos.x - t.pos.x, dz = o.pos.z - t.pos.z, d = Math.hypot(dx, dz);
      if (d > 13) continue;
      const rel = wrapAngle(Math.atan2(dx, dz) - want);
      if (Math.abs(rel) < 0.9) want -= Math.sign(rel || 1) * (0.9 - Math.abs(rel)) * (1.3 - d / 13);
    }
    let diff = wrapAngle(want - t.yaw);
    if (this.target && Math.abs(diff) > 1.75 && (this.state === 'cover' || this.target.pos.distanceTo(t.pos) < 60)) { // před soupeřem couvá čelem k němu, neotáčí se zády
      diff = wrapAngle(diff + Math.PI); c.steer = clamp(diff * 2.2, -1, 1); c.throttle = -clamp(Math.cos(diff) * 1.1, 0.2, 1); if (this.#steady()) c.throttle *= 0.15; return;
    }
    c.steer = clamp(diff * 2.2, -1, 1);
    c.throttle = Math.abs(diff) > 1.1 ? 0 : clamp(Math.cos(diff) * 1.1, 0.2, 1);
    // zastav před výstřelem, je-li vše připraveno
    if (this.#steady()) c.throttle *= t.config.ai.stopToShoot ? 0.15 : 0.45;
  }
  /** Má nabito, cíl na mušce a volnou ránu? Pak zpomalí, ať může přesně vystřelit */
  #steady() { return !!this.target && (this.state === 'attack' || this.state === 'cover') && this.tank.reload < 0.5 && this.seenFor > this.diff.reaction * 0.6 && !(this.shut > 1.2) && !this.rush && this.target.pos.distanceTo(this.tank.pos) < this.tank.config.ai.range * 1.3; }

  // ---------- míření ----------
  /** Dělostřelectvo: má soupeře blízko a volnou dráhu? Pak střílí rovně jako tank */
  #straight(d) {
    if (d < 45) return true; if (d > 110) return false; const m = this.match; if (m.time < (this.lookAt || 0)) return !!this.level; this.lookAt = m.time + 0.7;
    const o = this.tank.gunPivot(_o); _d.copy(this.target.pos); _d.y += 1.3; _d.sub(o).normalize(); return (this.level = !m.world.collision.raycast(o, _d, d - 5, { trees: 'ignore', step: 2 }).type);
  }
  /** Stojí poraněný těsně za vlastní clonou? */
  #screened() { const t = this.tank, m = this.match; return !this.gunner && this.role !== 'boss' && t.hp < t.maxHp * 0.5 && m.clouds.some((c) => c.until - 2 > m.time && Math.hypot(c.x - t.pos.x, c.z - t.pos.z) < 18) && this.#fogged(); }
  #fogged() { const M = this.memory, t = this.tank, m = this.match; return !!M && smoked(m.clouds, m.time, t.gunPivot(_o), { x: M.x, y: m.world.field.heightAt(M.x, M.z) + 1.3, z: M.z }); }
  /** Cíl zmizel v kouři: pár vteřin pálí naslepo tam, kde ho viděl naposledy. Neví, jestli mezitím odjel. */
  #blind() {
    const M = this.memory, t = this.tank, m = this.match; if (!M || this.gunner || this.role === 'convoy' || this.hush || m.time - M.time > BLIND) return false;
    if (!this.#fogged()) return false; const y = m.world.field.heightAt(M.x, M.z) + 1.3, o = t.gunPivot(_o);
    if (this.state === 'hunt' && m.time - M.time < 3.5 + this.diff.reaction) { // nejdřív zastaví a vystřelí, objíždět začne potom
      this.cmd.throttle = 0; const turn = wrapAngle(Math.atan2(M.x - t.pos.x, M.z - t.pos.z) - t.yaw); this.cmd.steer = this.fixed && Math.abs(turn) > 0.03 ? clamp(turn * 1.5, -1, 1) : 0; this.path = []; this.goal = null;
    }
    if (!this.guess || this.guess.from !== M.time || this.guess.shots !== t.stats.shots) { const k = 1.5 + 3.5 * (1 - this.diff.cover); this.guess = { from: M.time, shots: t.stats.shots, x: M.x + this.rng.gauss() * k, z: M.z + this.rng.gauss() * k, y, at: m.time + this.diff.reaction + this.rng() * 1.5 }; }
    const G = this.guess, d = Math.hypot(G.x - o.x, G.z - o.z); this.cmd.aim = { x: G.x, y: G.y, z: G.z };
    if (m.time < G.at || d < 8 || !t.canFire() || t.aimError > 0.02) return true;
    t.gunDirection(_d); if (m.world.collision.raycast(o, _d, Math.max(1, d - 7), { trees: 'ignore', step: 2 }).type) return true;
    if (!m.tanks.some((f) => f !== t && f.team === t.team && f.alive && f.intersect(o, _d, d + 15))) this.cmd.fire = true;
    return true;
  }
  #aim(dt) {
    const t = this.tank, c = this.cmd;
    if (!this.target || !this.target.alive) {
      this.seenFor = 0; if (this.#blind()) return;
      if (this.memory) c.aim = { x: this.memory.x, y: this.match.world.field.heightAt(this.memory.x, this.memory.z) + 1.5, z: this.memory.z };
      else c.aim = { x: t.pos.x + Math.sin(t.yaw) * 60, y: t.pos.y + 2, z: t.pos.z + Math.cos(t.yaw) * 60 };
      return;
    }
    this.seenFor += dt; if (this.role === 'convoy') { c.aim = { x: t.pos.x + Math.sin(t.yaw) * 60, y: t.pos.y + 2, z: t.pos.z + Math.cos(t.yaw) * 60 }; return; }
    const g = this.target, d = g.pos.distanceTo(t.pos), flat = c.flat = this.gunner && this.#straight(d), tof = this.gunner && !flat ? (t.flight || 3) * 0.7 : d / t.shellSpeed;
    // chyba míření se s časem zmenšuje a pomalu bloudí
    const drift = Math.sqrt(dt / 60); // stejně velké bloudění při každé délce kroku
    this.err.x += this.rng.gauss() * drift * 1.2; this.err.y += this.rng.gauss() * drift * 0.6; this.err.z += this.rng.gauss() * drift * 1.2;
    this.err.multiplyScalar(1 - 0.4 * dt);
    const e = this.diff.error * d * (0.5 + 1.8 * Math.exp(-this.seenFor * this.diff.settle));
    c.aim = {
      x: g.pos.x + g.vel.x * tof * 0.95 + this.err.x * e,
      y: g.pos.y + g.config.dims.height * (this.gunner && !flat ? 0.2 : 0.5) + this.err.y * e,
      z: g.pos.z + g.vel.z * tof * 0.95 + this.err.z * e,
    };
    if ((this.hush && this.state === 'lurk') || this.seenFor < this.diff.reaction || !t.canFire()) return;
    if (t.aimError > (this.role === 'boss' ? 0.022 : 0.012)) { const g0 = t.config.gun, low = t.gunPitch < g0.minPitch + 0.004 || (t.config.turret.limit && Math.abs(t.wantYaw) > t.config.turret.limit); if (low && this.role !== 'boss') this.shut = (this.shut || 0) + dt; return; } // dělo níž nejde: musí popojet
    if (t.dispersion > t.config.gun.dispersion * (this.role === 'boss' ? 5 : 2.6) && d > 50) return;
    if (this.gunner && !flat) { if (d > 50 && d < t.config.gun.maxRange && !this.match.tanks.some((f) => f.team === t.team && f.alive && f.pos.distanceTo(g.pos) < 14)) c.fire = true; return; }
    // volná palebná linie?
    const o = t.gunPivot(_o); t.gunDirection(_d);
    const hit = this.match.world.collision.raycast(o, _d, Math.max(1, d - 7), { trees: 'ignore', step: 2 });
    if (hit.type) {
      // Obr překážku rozstřílí, a když mu vadí kopec nebo dům, popojede
      this.shut = (this.shut || 0) + dt; if (this.role === 'boss') { if (hit.collider?.breakable && this.shut > 1.2 && hit.t > 6) { this.shut = 0; c.fire = true; } }
      return;
    }
    this.shut = 0;
    for (const f of this.match.tanks) if (f !== t && f.team === t.team && f.alive && f.intersect(o, _d, d)) { this.shut = 0.1 + dt + (this.jam = (this.jam || 0) + dt); return; }
    this.jam = 0; c.fire = true;
  }
}
