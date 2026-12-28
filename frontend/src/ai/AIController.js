// Umělá inteligence protivníka. Vydává stejné povely jako hráč,
// nemá tedy žádné zvláštní schopnosti – jen jinou reakční dobu a chybu míření.

import { Vector3 } from 'three';
import { clamp, wrapAngle } from '../utils/math.js';
import { makeCommand } from '../tank/TankSim.js';

export const DIFFICULTY = {
  recruit: { id: 'recruit', name: 'Nováček', desc: 'Pomalé reakce, nepřesná palba.', reaction: 2.2, error: 0.17, settle: 0.12, view: 150, damage: 0.6, cover: 0.25, tiers: 0, capture: 0.55 },
  veteran: { id: 'veteran', name: 'Veterán', desc: 'Kryje se a míří na boky.', reaction: 1.1, error: 0.06, settle: 0.3, view: 190, damage: 0.85, cover: 0.65, tiers: 1, capture: 0.85 },
  elite: { id: 'elite', name: 'Elita', desc: 'Rychlá a přesná posádka, plné poškození.', reaction: 0.5, error: 0.008, settle: 0.8, view: 240, damage: 1, cover: 0.95, tiers: 1, capture: 1 },
};

const _o = new Vector3(), _d = new Vector3();

export class AIController {
  constructor(tank, match, diff, rng) {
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
    this.fixed = !!tank.config.turret.limit; // bez otočné věže se vyplatí stát a mířit korbou
  }

  /** Má tank jít k základně? Obsazující vždy, ostatní když ji zabírá soupeř. */
  #wantsBase() {
    const b = this.match.base; if (!b || this.gunner || this.match.time < 15) return false;
    return this.capper || (b.points > 12 && b.owner !== this.tank.team);
  }
  update(dt) {
    this.think -= dt; this.repath -= dt; this.stateTime += dt;
    if (this.think <= 0) { this.think = 0.22 + this.rng() * 0.08; this.#perceive(); this.#decide(); }
    const c = this.cmd;
    c.fire = false; c.repair = false; c.brake = false;
    this.#drive(dt);
    this.#aim(dt);
    if (this.tank.modules.track > 2.5 && this.target && this.diff.cover > 0.5) c.repair = true;
    return c;
  }

  // ---------- vnímání ----------
  canSee(other) {
    const eye = this.tank.gunPivot(_o); eye.y += 0.6;
    _d.copy(other.pos); _d.y += other.config.dims.height * 0.75;
    _d.sub(eye);
    const dist = _d.length();
    if (dist > this.diff.view * this.match.weather.view) return false;
    _d.divideScalar(dist);
    const r = this.match.world.collision.raycast(eye, _d, dist - 2, { trees: 'count', step: 2.5 });
    // hustý les skrývá, zblízka však nepomůže
    return r.type === null && (r.trees < 4 || dist < 45);
  }

  /** Dělostřelectvo střílí i na cíle, které hlásí spojenci. */
  #reported(t) {
    if (this.match.bots.some((b) => b !== this && b.tank.alive && b.tank.team === this.tank.team && b.target === t)) return true;
    return this.match.tanks.some((h) => h.isHuman && h.alive && h.team === this.tank.team && h.pos.distanceTo(t.pos) < 90);
  }
  #perceive() {
    let best = null, bs = Infinity;
    for (const t of this.match.tanks) {
      if (t.team === this.tank.team || !t.alive) continue;
      const d = t.pos.distanceTo(this.tank.pos);
      const score = d * (t === this.target ? 0.75 : 1) * (0.6 + 0.4 * t.hp / t.maxHp);
      if (score < bs && (this.canSee(t) || (this.gunner && this.#reported(t)))) { best = t; bs = score; }
    }
    if (best !== this.target) this.seenFor = 0;
    this.target = best;
    // tříštivá se vyplatí jen na slabý pancíř
    if (best && this.tank.reload > 0.3) this.cmd.shell = this.tank.config.gun.penetration * 0.32 > Math.max(best.config.armor.hull.front, best.config.armor.turret.front) * 1.25 ? 1 : 0;
    if (best) this.memory = { x: best.pos.x, z: best.pos.z, time: this.match.time };
    // zásah prozradí směr střelce
    const hitter = this.tank.lastHitBy && this.match.byId.get(this.tank.lastHitBy);
    if (!best && hitter && this.match.time - this.tank.lastHitTime < 1 && hitter.team !== this.tank.team)
      this.memory = { x: hitter.pos.x + this.rng.gauss() * 12, z: hitter.pos.z + this.rng.gauss() * 12, time: this.match.time };
  }

  // ---------- rozhodování ----------
  #set(s) { if (this.state !== s) { this.state = s; this.stateTime = 0; this.path = []; this.goal = null; this.repath = 0; } }

  #decide() {
    const t = this.tank, nav = this.match.world.nav;
    if (this.target) {
      const lowHp = t.hp < t.maxHp * 0.35, reloading = t.reload > t.config.gun.reload * 0.55;
      if (this.state === 'cover') {
        if (this.stateTime > 9 || (!lowHp && t.reload < 0.6 && this.stateTime > 1.5)) this.#set('attack');
      } else if ((lowHp || (reloading && !this.fixed)) && this.stateTime > 2.5 && this.rng() < this.diff.cover * 0.3) {
        const spot = this.#findCover();
        if (spot) { this.#set('cover'); this.#go(spot.x, spot.z); return; }
      }
      if (this.state !== 'cover') this.#set('attack');
    } else if (this.state === 'cover' && this.stateTime < 6) { /* čekáme v krytu */
    } else if (this.#wantsBase()) { if (this.memory && this.match.time - this.memory.time > 25) this.memory = null; this.#set('base');
    } else if (!this.gunner && this.memory && this.match.time - this.memory.time < 25) this.#set('hunt');
    else { this.memory = null; this.#set('patrol'); }

    if (this.state === 'attack') {
      const d = this.target.pos.distanceTo(t.pos), want = t.config.ai.range;
      if (this.repath <= 0 && !(this.capper && this.match.base.inside(t))) {
        if (d > want * 1.25) this.#go(this.target.pos.x, this.target.pos.z);
        else if (!this.goal && !this.gunner && this.rng() < (this.fixed ? 0.01 : 0.12)) {
          // obchvat: bod na kružnici kolem cíle
          const a = Math.atan2(t.pos.x - this.target.pos.x, t.pos.z - this.target.pos.z) + (this.rng() < 0.5 ? -1 : 1) * this.rng.range(0.4, 0.9);
          const r = clamp(d, want * 0.6, want);
          this.#go(this.target.pos.x + Math.sin(a) * r, this.target.pos.z + Math.cos(a) * r);
        }
      }
      if (d < want * 1.1 && this.pathKind === 'chase') { this.path = []; this.goal = null; }
      this.pathKind = d > want * 1.25 ? 'chase' : 'flank';
    } else if (this.state === 'base') {
      const b = this.match.base, a = this.err.x * 9; // každý má v kruhu svoje místo
      if (!this.goal && this.repath <= 0 && Math.hypot(b.x - t.pos.x, b.z - t.pos.z) > b.r * 0.6) this.#go(b.x + Math.sin(a) * b.r * 0.35, b.z + Math.cos(a) * b.r * 0.35);
    } else if (this.state === 'hunt' && !this.goal) {
      if (Math.hypot(this.memory.x - t.pos.x, this.memory.z - t.pos.z) < 14) this.memory = null;
      else this.#go(this.memory.x, this.memory.z);
    } else if (this.state === 'patrol' && !this.goal && !(this.gunner && this.match.time < 150)) {
      // hlídka se postupně stahuje směrem k soupeři
      const foe = this.match.tanks.find((o) => o.alive && o.team !== t.team);
      const pull = clamp(this.match.time / 180, 0.1, 0.85), R = this.match.world.field.playHalf * 0.8;
      const p = nav.randomFree(this.rng, R);
      this.#go(p.x + ((foe?.pos.x ?? 0) - p.x) * pull, p.z + ((foe?.pos.z ?? 0) - p.z) * pull);
    }
  }

  /** Nejbližší místo za pevnou překážkou z pohledu cíle. */
  #findCover() {
    const me = this.tank.pos, foe = this.target.pos, nav = this.match.world.nav;
    let best = null, bs = Infinity;
    this.match.world.collision.query(me.x, me.z, 45, (c) => {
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
        if (Math.abs(diff) > (t.config.turret.limit ? 0.03 : 0.15)) c.steer = clamp(diff * 1.5, -1, 1);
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
    const diff = wrapAngle(want - t.yaw);
    c.steer = clamp(diff * 2.2, -1, 1);
    c.throttle = Math.abs(diff) > 1.1 ? 0 : clamp(Math.cos(diff) * 1.1, 0.2, 1);
    // zastav před výstřelem, je-li vše připraveno
    if (this.target && this.state === 'attack' && t.reload < 0.5 && this.seenFor > this.diff.reaction * 0.6 && t.config.ai.stopToShoot) c.throttle *= 0.15;
  }

  // ---------- míření ----------
  #aim(dt) {
    const t = this.tank, c = this.cmd;
    if (!this.target || !this.target.alive) {
      this.seenFor = 0;
      if (this.memory) c.aim = { x: this.memory.x, y: this.match.world.field.heightAt(this.memory.x, this.memory.z) + 1.5, z: this.memory.z };
      else c.aim = { x: t.pos.x + Math.sin(t.yaw) * 60, y: t.pos.y + 2, z: t.pos.z + Math.cos(t.yaw) * 60 };
      return;
    }
    this.seenFor += dt;
    const g = this.target, d = g.pos.distanceTo(t.pos), tof = this.gunner ? (t.flight || 4) * 0.7 : d / t.config.gun.velocity;
    // chyba míření se s časem zmenšuje a pomalu bloudí
    this.err.x += this.rng.gauss() * dt * 1.2; this.err.y += this.rng.gauss() * dt * 0.6; this.err.z += this.rng.gauss() * dt * 1.2;
    this.err.multiplyScalar(1 - 0.4 * dt);
    const e = this.diff.error * d * (0.5 + 1.8 * Math.exp(-this.seenFor * this.diff.settle));
    c.aim = {
      x: g.pos.x + g.vel.x * tof * 0.95 + this.err.x * e,
      y: g.pos.y + g.config.dims.height * (this.gunner ? 0.2 : 0.5) + this.err.y * e,
      z: g.pos.z + g.vel.z * tof * 0.95 + this.err.z * e,
    };
    if (this.seenFor < this.diff.reaction || !t.canFire() || t.aimError > 0.012) return;
    if (t.dispersion > t.config.gun.dispersion * 2.6 && d > 50) return;
    if (this.gunner) { if (d > 50 && !this.match.tanks.some((f) => f.team === t.team && f.alive && f.pos.distanceTo(g.pos) < 14)) c.fire = true; return; }
    // volná palebná linie?
    const o = t.gunPivot(_o); t.gunDirection(_d);
    const hit = this.match.world.collision.raycast(o, _d, Math.max(1, d - 7), { trees: 'ignore', step: 2 });
    if (hit.type) return;
    for (const f of this.match.tanks) if (f !== t && f.team === t.team && f.alive && f.intersect(o, _d, d)) return;
    c.fire = true;
  }
}
