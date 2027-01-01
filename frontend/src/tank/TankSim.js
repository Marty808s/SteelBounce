// Simulace jednoho tanku: pohyb, věž, zaměřování, pancíř. Nezná vykreslování.

import { SMOKES } from '../game/smoke.js';
import { Vector3, Quaternion, Matrix4 } from 'three';
import { clamp, damp, approach, wrapAngle } from '../utils/math.js';
import { OBJECTS, HOUSES_FALL } from '../environment/objectDefs.js';
import { CollisionWorld, raySlab } from '../physics/CollisionWorld.js';

export const GRAVITY = 9.8;
const _a = new Vector3(), _b = new Vector3(), _c = new Vector3(), _up = new Vector3();
const _q = new Quaternion(), _qt = new Quaternion(), _qp = new Quaternion(), _m = new Matrix4();
const Y = new Vector3(0, 1, 0), X = new Vector3(1, 0, 0);

/** Prázdný povel. Stejná struktura se bude posílat po síti. */
export const makeCommand = () => ({ throttle: 0, steer: 0, brake: false, aim: null, fire: false, repair: false, smoke: false, shell: 0, flat: false });

/** Části, které může zásah vyřadit: doba opravy posádkou v sekundách a odolnost po opravě */
export const MODULES = { track: { name: 'Pás', fix: 20 }, engine: { name: 'Motor', fix: 30 }, gun: { name: 'Dělo', fix: 30 } };
const GUARD = 6;
/** Pauza mezi okamžitými opravami v sekundách */
export const REPAIR_WAIT = 30;
/** Druhy střel pro přímou palbu. Dělostřelectvo má vlastní granát. */
/** Za kolik vteřin pod vodou se tank utopí */
export const DROWN = 8;
export const SHELLS = [
  { id: 'ap', name: 'Průbojná', pen: 1, damage: 1, object: 1, module: 1 },
  { id: 'he', name: 'Tříštivá', pen: 0.32, damage: 1.3, object: 2.4, module: 1.7 },
];

export class TankSim {
  constructor(id, config, { team = 0, name = config.name, isHuman = false } = {}) {
    this.id = id;
    this.config = config;
    this.team = team;
    this.name = name;
    this.isHuman = isHuman;
    this.damageScale = 1;
    this.pos = new Vector3();
    this.quat = new Quaternion();
    this.vel = new Vector3();
    this.push = { x: 0, z: 0 }; this.slide = { x: 0, z: 0 }; // pohyb mimo směr pásů: odhození, zpětný ráz, smyk
    this.drown = 0; // jak dlouho je motor pod vodou
    this.airTop = null; this.fell = 0; this.bump = 0;
    this.yaw = 0; this.speed = 0; this.yawRate = 0; this.vy = 0;
    this.turretYaw = 0; this.gunPitch = 0;
    this.maxHp = this.hp = config.stats.hp;
    this.reload = 0;
    this.dispersion = config.gun.dispersion;
    this.trackL = 0; this.trackR = 0;
    this.repairCooldown = 0;
    this.alive = true;
    this.grounded = true;
    this.inWater = 0;
    this.blocked = false;
    this.lastHitBy = null; this.lastHitTime = -99;
    this.modules = { track: 0, engine: 0, gun: 0 }; this.guard = { track: 0, engine: 0, gun: 0 }; this.brokenSide = 1;
    this.smokes = SMOKES; this.smokeWait = 0; // kouřové granáty
    this.fixed = []; // části, které posádka právě opravila
    this.shell = 0;
    this.stats = { shots: 0, hits: 0, pens: 0, damage: 0, kills: 0, score: 0, taken: 0, bounced: 0, blocked: 0, modules: 0, capture: 0, houses: 0, trees: 0, bigger: 0, far: 0 };
    this.prev = { pos: new Vector3(), quat: new Quaternion(), turretYaw: 0, gunPitch: 0 };
  }

  spawn(x, z, yaw, world) {
    this.pos.set(x, world.field.heightAt(x, z), z);
    this.yaw = yaw;
    this.quat.setFromAxisAngle(Y, yaw);
    this.groundPrev = this.pos.y;
    this.#alignToGround(world, 1, true);
    this.savePrev();
  }

  /** Skutečná rychlost ve světě: jízda i smýkání */
  moveX() { return Math.sin(this.yaw) * this.speed + this.push.x; }
  moveZ() { return Math.cos(this.yaw) * this.speed + this.push.z; }
  /** Změní rychlost tanku o (x, z). Podél pásů se rozjede, do strany se jen kousek smýkne; náraz mimo střed ho i stočí. */
  shove(x, z, at = null) {
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), f = x * fx + z * fz, l = x * fz - z * fx, L = this.config.dims.length;
    this.speed += f * 0.85; this.push.x = clamp(this.push.x + fz * l * 0.7, -6, 6); this.push.z = clamp(this.push.z - fx * l * 0.7, -6, 6);
    if (at) { const r = clamp((at.x - this.pos.x) * fx + (at.z - this.pos.z) * fz, -L / 2, L / 2); this.yawRate = clamp(this.yawRate + r * l * 3 / (L * L), -2.2, 2.2); }
  }

  savePrev() {
    const p = this.prev;
    p.pos.copy(this.pos); p.quat.copy(this.quat);
    p.turretYaw = this.turretYaw; p.gunPitch = this.gunPitch;
  }

  step(dt, cmd, world, onBreak) {
    const s = this.config.stats;
    if (!this.alive) cmd = makeCommand();
    this.#drive(dt, cmd, world, onBreak);
    this.#alignToGround(world, dt);
    if (this.alive) this.#aim(dt, cmd);
    this.reload = Math.max(0, this.reload - dt);
    this.repairCooldown = Math.max(0, this.repairCooldown - dt); this.smokeWait = Math.max(0, this.smokeWait - dt);
    for (const k in this.modules) {
      if (this.modules[k] > 0) { this.modules[k] = Math.max(0, this.modules[k] - dt); if (!this.modules[k]) { this.guard[k] = GUARD; this.fixed.push(k); } } else if (this.guard[k] > 0) this.guard[k] -= dt;
    }
    // jiný druh střely se musí přebít
    if (this.alive && !this.config.gun.arc && cmd.shell !== undefined && SHELLS[cmd.shell] && cmd.shell !== this.shell) { this.shell = cmd.shell; this.reload = Math.max(this.reload, this.config.gun.reload * 0.5); }

    const g = this.config.gun;
    const target = g.dispersion * (this.modules.gun > 0 ? 2 : 1) * (world.weather?.aim || 1) * (1 + g.moveSpread * Math.abs(this.speed) / s.speed
      + g.turnSpread * Math.abs(this.yawRate) / s.turnRate
      + 0.8 * Math.min(1, Math.abs(this.turretRate || 0) / this.config.turret.traverse));
    this.dispersion = target > this.dispersion
      ? damp(this.dispersion, target, 9, dt)
      : damp(this.dispersion, target, 2.2 / g.aimTime, dt);
  }

  #drive(dt, cmd, world, onBreak) {
    const s = this.config.stats, dim = this.config.dims;
    const throttle = clamp(cmd.throttle, -1, 1), steer = clamp(cmd.steer, -1, 1);
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    const field = world.field, L = dim.length * 0.5;
    const grade = (field.heightAt(this.pos.x + fx * L, this.pos.z + fz * L)
      - field.heightAt(this.pos.x - fx * L, this.pos.z - fz * L)) / (2 * L);
    const depth = field.water == null ? 0 : field.water - field.heightAt(this.pos.x, this.pos.z);
    this.inWater = Math.max(0, depth);

    let max = throttle >= 0 ? s.speed : s.reverse;
    const W = world.weather; max *= field.gripAt(this.pos.x, this.pos.z) * (W ? W.grip : 1);
    if (depth > 0.2) max *= 0.55;
    this.drown = clamp(this.drown + (this.sunk ? dt : -dt * 2.5), 0, DROWN + 0.1); // venku voda zase vyteče
    const dir = Math.sign(throttle || this.speed);
    max *= clamp(1 - grade * dir * 1.35, 0, 1.2);
    if (this.modules.engine > 0) max *= 0.5;
    const stuck = this.modules.track > 0; // přetržený pás
    let target = stuck ? 0 : throttle * max;
    if (cmd.brake) target = 0;

    let rate;
    if (throttle === 0 || cmd.brake || stuck) rate = cmd.brake ? s.brake * 1.5 : s.brake * 0.6;
    else if (this.speed * throttle < 0) rate = s.brake * 1.4;
    else rate = s.accel * (1.25 - 0.75 * Math.min(1, Math.abs(this.speed) / s.speed));
    if (Math.abs(this.speed) > Math.abs(target) && this.speed * target >= 0) rate = Math.max(rate, s.brake * 0.6);
    const ice = field.iceAt?.(this.pos.x, this.pos.z);
    if (this.modules.engine > 0 && !stuck) rate *= 0.65;
    if (ice) rate *= 0.38; // na ledě se hůř rozjíždí i brzdí
    if (!this.grounded) rate *= 0.1;
    this.speed = approach(this.speed, target, rate * dt);
    // příliš prudký svah tank nevyjede
    if (grade * Math.sign(this.speed) > 0.72) this.speed = approach(this.speed, 0, 12 * dt);

    // na místě se hbité tanky točí pomaleji než za jízdy a korba má setrvačnost: těžký tank se roztáčí i zastavuje déle
    const roll = Math.min(1, Math.abs(this.speed) / (s.speed * 0.35)), spot = s.turnRate > 0.7 ? 0.7 + (s.turnRate - 0.7) * 0.45 : s.turnRate, full = spot + (s.turnRate - spot) * roll;
    const turn = stuck ? 0 : steer * full * (1 - 0.35 * Math.abs(this.speed) / s.speed) * (depth > 0.2 ? 0.75 : 1);
    this.yawRate = damp(this.yawRate, this.grounded ? turn : this.yawRate, ice ? 2 : (2.2 + 2.2 * s.turnRate) * (steer ? 1 : 1.4), dt);
    const y0 = this.yaw; this.yaw = wrapAngle(this.yaw + this.yawRate * dt);
    // na ledě setrvačnost táhne tank původním směrem, i když je korba už otočená
    if (ice && this.grounded) { this.push.x += this.speed * (Math.sin(y0) - Math.sin(this.yaw)) * 0.55; this.push.z += this.speed * (Math.cos(y0) - Math.cos(this.yaw)) * 0.55; }
    const rub = Math.exp(-(this.grounded ? (ice ? 1.3 : W && W.grip < 0.95 ? 4 : 6) : 0.3) * dt); this.push.x *= rub; this.push.z *= rub;

    const ox = this.pos.x, oz = this.pos.z;
    let nx = ox + Math.sin(this.yaw) * this.speed * dt + this.push.x * dt;
    let nz = oz + Math.cos(this.yaw) * this.speed * dt + this.push.z * dt;
    // na prudké stěně pásy neudrží: tank se pomalu rozjede dolů, tím víc, čím je svah strmější, a dole zase plynule zastaví
    const n = field.normalAt(ox, oz), tilt = Math.hypot(n.x, n.z), S = this.slide, slip = this.grounded ? clamp((tilt - 0.6) / 0.25, 0, 1) * 6.5 / (tilt || 1) : 0, hold = this.grounded ? (slip ? 1.6 : 3.5) : 0.3;
    S.x = damp(S.x, n.x * slip, hold, dt); S.z = damp(S.z, n.z * slip, hold, dt);
    nx += S.x * dt; nz += S.z * dt;

    const lim = field.playHalf;
    nx = clamp(nx, -lim, lim); nz = clamp(nz, -lim, lim);

    const wantX = nx - ox, wantZ = nz - oz;
    this.pos.x = nx; this.pos.z = nz;
    this.pushing = throttle !== 0 && !cmd.brake; this.#collideStatic(world, onBreak, dt);
    const want = Math.hypot(wantX, wantZ);
    this.blocked = false; this.bump = 0;
    if (want > 1e-4) {
      const got = ((this.pos.x - ox) * wantX + (this.pos.z - oz) * wantZ) / want;
      if (got < want * 0.6) {
        this.bump = Math.abs(this.speed); this.push.x *= 0.4; this.push.z *= 0.4; S.x *= 0.4; S.z *= 0.4;
        this.speed *= clamp(got / want, 0, 1) * 0.5 + 0.4;
        this.blocked = true;
      }
    }
    this.vel.set((this.pos.x - ox) / dt, 0, (this.pos.z - oz) / dt);

    const half = dim.width * 0.42;
    this.trackL += (this.speed - this.yawRate * half) * dt;
    this.trackR += (this.speed + this.yawRate * half) * dt;
  }

  /** Tři kruhy podél korby – levná náhrada otočeného kvádru. */
  circles() {
    const d = this.config.dims, r = d.width * 0.52, o = d.length / 2 - r;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    this._cs ||= [{}, {}, {}];
    for (let i = 0; i < 3; i++) {
      const k = (i - 1) * o;
      this._cs[i].x = this.pos.x + fx * k; this._cs[i].z = this.pos.z + fz * k; this._cs[i].r = r;
    }
    return this._cs;
  }

  #collideStatic(world, onBreak, dt) {
    if (this.lean) this.lean.age += dt;
    for (let it = 0; it < 2; it++) {
      let moved = false;
      for (const k of this.circles()) {
        world.collision.query(k.x, k.z, k.r, (c) => {
          if (c.y1 < this.pos.y + 0.25 || c.y0 > this.pos.y + this.config.dims.height) return;
          const p = CollisionWorld.pushOut(c, k.x, k.z, k.r * 0.98);
          if (!p) return;
          // čím těžší tank, tím menší rychlost k proražení stačí
          const mass = this.config.stats.mass, v = Math.abs(this.speed);
          const need = c.breakable * clamp(30 / mass, 0.42, c.breakable > 2 ? 1.8 : 1.15) * (c.tough ? 0.5 : c.soft ? 0.25 : 1); let through = c.breakable && v > need;
          // bez rozjezdu ji tank protlačí: opře se do ní a po chvíli povolí, těžkému tanku dřív
          if (!through && this.pushing && c.breakable > 0 && c.breakable < 10) {
            if (this.lean?.id !== c.id || this.lean.age > 0.4) this.lean = { id: c.id, t: 0, age: 0 };
            if (this.lean.age > 0) this.lean.t += dt; this.lean.age = 0;
            through = this.lean.t > (c.tough ? clamp(c.breakable * 4 / mass, 0.2, 2) : c.soft ? clamp(c.breakable * 1.2 / mass, 0.08, 0.6) : clamp(c.breakable * 9 / mass, 0.5, 2.6));
          }
          if (through) {
            this.lean = null; c.active = false;
            this.speed *= 1 - (c.soft && !c.tough ? clamp(c.breakable * 1.1 / mass, 0.03, 0.3) : clamp(c.breakable * 1.7 / mass, 0.04, 0.45));
            onBreak?.(c, this);
            return;
          }
          const ram = HOUSES_FALL && OBJECTS[c.type]?.collapse?.ram;
          if (ram && !c.stub && mass >= 40 && v > ram) { this.speed *= 0.6; onBreak?.(c, this); return; }
          this.pos.x += p.x; this.pos.z += p.z; k.x += p.x; k.z += p.z;
          moved = true;
        });
      }
      if (!moved) break;
    }
  }

  #alignToGround(world, dt, snap = false) {
    const f = world.field, d = this.config.dims;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw); // vpřed
    const lx = fz, lz = -fx; // vlevo
    const a = d.length * 0.36, b = d.width * 0.4, { x, z } = this.pos;
    const hf = f.heightAt(x + fx * a, z + fz * a), hb = f.heightAt(x - fx * a, z - fz * a);
    const hl = f.heightAt(x + lx * b, z + lz * b), hr = f.heightAt(x - lx * b, z - lz * b);
    const ground = Math.max((hf + hb + hl + hr) / 4, f.heightAt(x, z) - 0.12);

    if (snap) { this.airTop = null; this.pos.y = ground; this.groundPrev = ground; this.vy = 0; }
    else {
      this.vy -= GRAVITY * 1.4 * dt;
      const ny = this.pos.y + this.vy * dt;
      if (ny <= ground + 0.03) {
        this.landing = !this.grounded && this.vy < -3 ? -this.vy : 0;
        this.fell = this.airTop === null ? 0 : this.airTop - ground; this.airTop = null;
        this.grounded = true;
        this.vy = clamp((ground - this.groundPrev) / dt, -9, 5);
        this.pos.y = this.pos.y < ground ? damp(this.pos.y, ground, 22, dt) : ground;
      } else { this.airTop = Math.max(this.airTop ?? ny, this.pos.y, ny); this.pos.y = ny; this.grounded = false; this.fell = 0; }
      this.groundPrev = ground;
    }

    _a.set(fx * 2 * a, hf - hb, fz * 2 * a);          // vpřed
    _b.set(lx * 2 * b, hl - hr, lz * 2 * b);          // vlevo
    _up.crossVectors(_a, _b).normalize();
    if (!this.grounded) _up.lerp(_c.set(0, 1, 0).applyQuaternion(this.quat), 0.9).normalize();
    _a.addScaledVector(_up, -_a.dot(_up)).normalize();
    _b.crossVectors(_up, _a);
    _q.setFromRotationMatrix(_m.makeBasis(_b, _up, _a));
    if (snap) this.quat.copy(_q);
    else this.quat.slerp(_q, 1 - Math.exp(-11 * dt));
  }

  /** Světová poloha čepu děla. */
  gunPivot(out = new Vector3()) {
    const t = this.config.turret, g = this.config.gun;
    out.set(0, g.pivot[1], g.pivot[2]).applyQuaternion(_qt.setFromAxisAngle(Y, this.turretYaw));
    out.y += t.pivot[1]; out.z += t.pivot[2];
    return out.applyQuaternion(this.quat).add(this.pos);
  }
  gunDirection(out = new Vector3()) {
    return out.set(0, 0, 1)
      .applyQuaternion(_qp.setFromAxisAngle(X, -this.gunPitch))
      .applyQuaternion(_qt.setFromAxisAngle(Y, this.turretYaw))
      .applyQuaternion(this.quat);
  }
  muzzle(out = new Vector3()) {
    this.gunPivot(out);
    return out.addScaledVector(this.gunDirection(_c), this.config.gun.length);
  }

  #aim(dt, cmd) {
    if (!cmd.aim) { this.turretRate = 0; return; }
    const t = this.config.turret, g = this.config.gun;
    const p = this.gunPivot(_a);
    const dx = cmd.aim.x - p.x, dz = cmd.aim.z - p.z;
    const d = Math.max(3, Math.hypot(dx, dz)); let dy = cmd.aim.y - p.y;
    // balistika: nízký oblouk, který dopadne na zadaný bod
    const speed = g.arc ? g.direct : g.velocity, v2 = speed * speed, G = GRAVITY;
    let tan;
    this.flat = !!g.arc && !!cmd.flat;
    if (g.arc && !this.flat) { // dělostřelectvo: pevný úhel, dostřel řídí velikost náplně
      tan = Math.tan(g.arc); const dd = clamp(d, 45, g.maxRange), k = Math.max(dd * tan - dy, 4);
      this.charge = Math.sqrt(g.gravity * dd * dd * (1 + tan * tan) / (2 * k)); this.flight = dd / (this.charge * Math.cos(g.arc));
    } else { let q = d; if (g.arc && d > g.maxRange) { q = g.maxRange; dy *= q / d; } /* dál nedostřelí ani rovně */ const disc = v2 * v2 - G * (G * q * q + 2 * dy * v2); tan = disc > 0 ? (v2 - Math.sqrt(disc)) / (G * q) : 1; }
    _b.set(dx / d, tan, dz / d).normalize().applyQuaternion(_q.copy(this.quat).invert());
    const wantYaw = this.wantYaw = Math.atan2(_b.x, _b.z), wantPitch = Math.asin(clamp(_b.y, -1, 1));

    const old = this.turretYaw;
    const diff = t.limit ? clamp(wantYaw, -t.limit, t.limit) - this.turretYaw : wrapAngle(wantYaw - this.turretYaw);
    this.turretYaw = wrapAngle(this.turretYaw + clamp(diff, -t.traverse * dt, t.traverse * dt));
    this.turretRate = Math.abs(diff) < 0.01 ? 0 : wrapAngle(this.turretYaw - old) / dt;
    this.gunPitch = approach(this.gunPitch, clamp(wantPitch, g.minPitch, g.maxPitch), g.elevation * dt);
    this.aimError = Math.hypot(wrapAngle(wantYaw - this.turretYaw), wantPitch - this.gunPitch);
  }

  /** Střílí právě obloukem? Dělostřelectvo umí obojí: shora obloukem, z běžného pohledu rovně. */
  get lobs() { return !!this.config.gun.arc && !this.flat; }
  get shellSpeed() { const g = this.config.gun; return this.lobs ? this.charge || 60 : g.arc ? g.direct : g.velocity; }
  get shellGravity() { return this.lobs ? this.config.gun.gravity : GRAVITY; }
  /** Voda sahá nad korbu až k věži: motor nemá vzduch a nejde střílet */
  get sunk() { return this.inWater > this.config.turret.pivot[1] + 0.3; }
  canFire() { return this.alive && this.reload <= 0 && !this.sunk; }

  /** Okamžitě opraví všechny vyřazené části. Životy nepřidává. */
  tryRepair() {
    const broken = Object.keys(this.modules).filter((k) => this.modules[k] > 0);
    if (!this.alive || this.repairCooldown > 0 || !broken.length) return null;
    this.repairCooldown = REPAIR_WAIT;
    for (const k of broken) { this.modules[k] = 0; this.guard[k] = GUARD; this.fixed.push(k); }
    return broken;
  }
  /** Vyřadí část tanku. Vrátí false, když už vyřazená je nebo ji posádka právě opravila. */
  breakModule(k, side = 1) {
    if (!this.alive || this.modules[k] > 0 || this.guard[k] > 0) return false;
    this.modules[k] = MODULES[k].fix; if (k === 'track') this.brokenSide = side; return true;
  }

  /**
   * Průsečík střely s korbou a věží.
   * @returns {{t:number, zone:string, armor:number, cos:number, normal:Vector3}|null}
   */
  intersect(o, dir, max) {
    const h = this.config.hitbox, ar = this.config.armor;
    const inv = _q.copy(this.quat).invert();
    const lo = _a.copy(o).sub(this.pos).applyQuaternion(inv);
    const ld = _b.copy(dir).applyQuaternion(inv);
    let best = null;
    const test = (box, ox, oz, o3, d3, armors, zone) => {
      const hit = raySlab([o3.x - ox, o3.y - box.y, o3.z - oz], [d3.x, d3.y, d3.z], [box.w / 2, box.h / 2, box.l / 2], max);
      if (!hit || (best && hit.t >= best.t)) return;
      const face = hit.axis === 2 ? (hit.sign > 0 ? 'front' : 'rear') : hit.axis === 0 ? 'side' : 'top';
      const n = new Vector3().setComponent(hit.axis, hit.sign);
      best = { t: hit.t, zone, face, armor: armors[face] ?? armors.side * 0.5, cos: Math.abs([d3.x, d3.y, d3.z][hit.axis]), normal: n, turret: zone === 'turret', x: o3.x + d3.x * hit.t, y: o3.y + d3.y * hit.t, z: o3.z + d3.z * hit.t };
    };
    test(h.hull, 0, h.hull.z || 0, lo, ld, ar.hull, 'hull');
    // věž je otočená kolem svého čepu
    const tp = this.config.turret.pivot;
    const qi = _qt.setFromAxisAngle(Y, -this.turretYaw);
    const to = _c.copy(lo).sub(_up.set(0, 0, tp[2])).applyQuaternion(qi);
    const td = new Vector3().copy(ld).applyQuaternion(qi);
    test(h.turret, 0, h.turret.z || 0, to, td, ar.turret, 'turret');
    // velitelská věžička: co je na tanku vidět, jde i trefit; pancíř má jako bok věže
    // Je malá a kulatá: o kousek větší, než vypadá, a střela se o ni nesklouzne. Rána, která by se těsně před ní svezla po střeše, do ní narazí.
    const c = h.cupola, was = best;
    if (c) {
      const own = c.node === 'turret', roof = best?.face === 'top' && best.cos < 0.36 ? best : null; if (roof) best = null;
      test({ w: c.w + 0.2, h: c.h + 0.25, l: c.l + 0.2, y: c.y - 0.065 }, c.x, c.z, own ? to : lo, own ? td : ld, ar.turret, 'turret');
      if (roof && (!best || best.t - roof.t > 1.6)) best = roof;
      else if (best && best !== was) { best.face = 'side'; best.armor = ar.turret.side; best.cos = Math.max(best.cos, 0.8); best.turret = own; best.cupola = true; }
    }
    if (best) {
      if (best.turret) best.normal.applyAxisAngle(Y, this.turretYaw);
      best.normal.applyQuaternion(this.quat);
    }
    return best;
  }
}
