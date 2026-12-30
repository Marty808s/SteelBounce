// Plynulý obraz online bitvy.
// Vlastní tank se počítá hned v prohlížeči stejnými pravidly jako na serveru a nenápadně se srovnává
// podle serveru. Ostatní tanky se kreslí o malou chvíli později a plynule mezi dvěma stavy ze serveru,
// takže nevadí, že stavy chodí po síti nepravidelně.
import { collide } from '../physics/ramming.js';
import { Vector3, Quaternion } from 'three';
import { TICK, separatePair } from '../game/Match.js';
import { makeCommand } from '../tank/TankSim.js';
import { collapseObject } from '../environment/objectDefs.js';
import { clamp, wrapAngle, lerpAngle } from '../utils/math.js';

const SNAP = 5; // o kolik metrů se smí vlastní tank rozejít se serverem, než se přesune rovnou
const _q = new Quaternion();

/** Řádek ze stavu místnosti -> obyčejný objekt, který už nikdo nezmění */
const KEYS = ['x', 'y', 'z', 'qx', 'qy', 'qz', 'qw', 'yaw', 'speed', 'turretYaw', 'gunPitch', 'hp', 'reload', 'shell', 'alive', 'track', 'engine', 'gun', 'side', 'cooldown', 'ack', 'ackAge'];
export const copyRow = (p) => { const o = {}; for (const k of KEYS) o[k] = p[k]; return o; };

export class OnlineSync {
  constructor(match) {
    this.match = match;
    this.alpha = 1; this.acc = 0;
    this.snaps = []; this.queue = []; this.offset = null; this.jitter = 0; this.last = null;
    this.simT = 0; this.seq = 0; this.sent = new Map(); this.trail = []; this.shellSeq = 0; this.shell = 0;
  }

  /** Povel odešel na server; vrací jeho pořadové číslo */
  sent_(cmd) {
    this.seq++; this.sent.set(this.seq, this.simT); if (this.sent.size > 400) this.sent.delete(this.sent.keys().next().value);
    if (cmd.shell !== undefined && cmd.shell !== this.shell) { this.shell = cmd.shell; this.shellSeq = this.seq; }
    return this.seq;
  }

  /** Nový stav ze serveru. now = čas v prohlížeči v sekundách */
  snapshot(snap, now) {
    if (this.last && snap.t <= this.last.t && snap.state === this.last.state) return;
    this.last = snap; this.snaps.push(snap); if (this.snaps.length > 60) this.snaps.shift();
    const o = snap.t - now;
    if (this.offset === null || Math.abs(o - this.offset) > 1) { this.offset = o; this.jitter = 0; } else {
      this.jitter += (Math.abs(o - this.offset) - this.jitter) * 0.08; this.offset += (o - this.offset) * 0.05;
    }
    this.#correct(snap.rows.get(this.match.playerId), snap.t);
  }

  /** Události platné v čase t */
  events(t, list) {
    const me = this.match.playerId;
    for (const e of list) this.queue.push({ t: [e.id, e.shooter, e.by, e.target].includes(me) && e.type !== 'end' ? -1 : t, e });
  }

  /** Za jak dlouho po serveru se kreslí ostatní: tři stavy, při neklidné síti víc */
  get delay() { return clamp(0.08 + this.jitter * 3, 0.08, 0.3); }

  /** Posune obraz o dt; vrací události, které se mají právě teď ukázat */
  update(dt, now, cmd) {
    if (!this.snaps.length) return [];
    const m = this.match, me = m.player;
    // čas kreslení nesmí skákat ani běžet pozpátku
    const want = now + this.offset - this.delay;
    if (this.view === undefined || Math.abs(want - this.view) > 0.5) this.view = want; else this.view = Math.max(this.view, this.view + dt + clamp((want - this.view - dt) * 0.1, -dt * 0.2, dt * 0.2));
    while (this.snaps.length > 1 && this.snaps[1].t <= this.view) this.snaps.shift();
    const a = this.snaps[0], b = this.snaps[1] || a, k = b.t > a.t ? clamp((this.view - a.t) / (b.t - a.t), 0, 1) : 1;
    m.time = Math.max(0, a.t + (b.t - a.t) * k);
    for (const t of m.tanks) { const ra = a.rows.get(t.id), rb = b.rows.get(t.id); if (ra && rb && (t !== me || !me.alive)) this.#show(t, ra, rb, k, b.t - a.t, dt); }
    if (me.alive) this.#predict(Math.min(dt, 0.1), m.state === 'running' && cmd ? cmd : makeCommand()); else this.trail.length = 0;
    // stav a události až ve chvíli, kdy je vidět, co je způsobilo
    const out = []; this.queue = this.queue.filter((q) => { if (q.t > this.view) return true; out.push(q.e); return false; });
    if (a.state !== 'running' || (k >= 1 && b.state !== 'running')) Object.assign(this, { ended: a.state !== 'running' ? a : b });
    this.#shells(dt, out);
    return out;
  }

  /** Cizí tank: přechod mezi dvěma stavy, pásy se točí podle rychlosti a zatáčení */
  #show(t, a, b, k, span, dt) {
    const mix = (n) => a[n] + (b[n] - a[n]) * k, now = k < 0.5 ? a : b;
    t.pos.set(mix('x'), mix('y'), mix('z')); t.quat.set(a.qx, a.qy, a.qz, a.qw).slerp(_q.set(b.qx, b.qy, b.qz, b.qw), k).normalize();
    t.yaw = lerpAngle(a.yaw, b.yaw, k); t.turretYaw = lerpAngle(a.turretYaw, b.turretYaw, k); t.gunPitch = mix('gunPitch'); t.savePrev();
    t.speed = mix('speed'); t.yawRate = span > 0 ? wrapAngle(b.yaw - a.yaw) / span : 0;
    const half = t.config.dims.width * 0.42; t.trackL += (t.speed - t.yawRate * half) * dt; t.trackR += (t.speed + t.yawRate * half) * dt;
    t.hp = now.hp; t.alive = now.alive; t.reload = now.reload; t.shell = now.shell; this.#parts(t, now);
  }
  #parts(t, r) { t.modules.track = r.track; t.modules.engine = r.engine; t.modules.gun = r.gun; if (r.side) t.brokenSide = r.side; t.repairCooldown = r.cooldown; }

  /** Vlastní tank: stejný výpočet jako na serveru, hned po stisku klávesy */
  #predict(dt, cmd) {
    const m = this.match, me = m.player; this.acc += dt;
    // rozdíl od serveru se rozloží do mnoha snímků: malý nejvýš 2,5 m/s, větší rychleji, aby nenarostl až na skok;
    // rychlost a natočení se dorovnávají vždy stejně, jinak by tank zaseknutý jen na téhle straně zůstal stát
    if (this.fix) { const far = Math.hypot(this.fix.x, this.fix.z); const k = 1 - Math.exp(-3.5 * dt); this.#shift(Math.min(k, far > 1e-6 ? (2.5 + Math.max(0, far - 0.6) * 5) * dt / far : 1), k); }
    while (this.acc >= TICK) {
      this.acc -= TICK; me.savePrev();
      me.step(TICK, cmd, m.world, (c) => { const o = c.breakable ? null : m.world.map.objects[c.ref]; if (o && !o.collapsed) collapseObject(m.world.collision, o); });
      me.fixed.length = 0; // opravené části hlásí server
      for (const t of m.tanks) if (t !== me) { const hit = separatePair(me, t, 0.97 ** (60 * TICK), false); if (hit) this.#knockMe(me, t, hit); }
      this.simT += TICK; this.trail.push({ t: this.simT, x: me.pos.x, z: me.pos.z, yaw: me.yaw, speed: me.speed, ty: me.turretYaw, gp: me.gunPitch }); if (this.trail.length > 400) this.trail.shift();
    }
    this.alpha = this.acc / TICK;
  }

  /** Náraz do cizího tanku se na vlastním projeví hned; cizím hýbe jen server */
  #knockMe(me, t, hit) { const { speed, yawRate } = t; collide(me, t, hit, hit.at); t.speed = speed; t.yawRate = yawRate; t.push.x = t.push.z = 0; }

  /** Porovná vlastní tank se serverem ve stejném okamžiku a rozdíl po troškách dorovná */
  #correct(r, t) {
    const me = this.match.player; if (!r) return;
    me.hp = r.hp; if (!r.alive) { me.alive = false; return; } this.#parts(me, r);
    if (r.ack >= this.shellSeq) { me.shell = r.shell; me.reload = r.reload; }
    const H = this.trail, at = this.sent.get(r.ack); if (!H.length || at === undefined) return;
    // O kolik jsou zdejší hodiny před serverem. Jednotlivý odhad kolísá podle toho, kdy povel zrovna dorazil, a při 50 km/h
    // by i 20 ms znamenalo 30 cm sem a tam; proto se bere klouzavý průměr a rychle se mění jen po opravdovém výpadku.
    const raw = at + r.ackAge - t, off = raw - (this.lead ??= raw); this.lead += Math.abs(off) > 0.25 ? off : off * (Math.abs(off) > 0.08 ? 0.15 : 0.03);
    // stav mezi dvěma kroky, jinak by se poloha zaokrouhlovala po 10 cm
    const f = clamp((t + this.lead - H[0].t) / TICK, 0, H.length - 1), i = Math.min(Math.floor(f), H.length - 1), a = H[i], b = H[Math.min(i + 1, H.length - 1)], q = f - i;
    const h = { x: a.x + (b.x - a.x) * q, z: a.z + (b.z - a.z) * q, yaw: lerpAngle(a.yaw, b.yaw, q), speed: a.speed + (b.speed - a.speed) * q, ty: lerpAngle(a.ty, b.ty, q), gp: a.gp + (b.gp - a.gp) * q };
    this.fix = { x: r.x - h.x, z: r.z - h.z, yaw: wrapAngle(r.yaw - h.yaw), speed: r.speed - h.speed, ty: wrapAngle(r.turretYaw - h.ty), gp: r.gunPitch - h.gp };
    if (Math.hypot(this.fix.x, this.fix.z) > SNAP) { this.#shift(1); me.pos.y = r.y; me.savePrev(); }
  }

  /** Posune vlastní tank o část rozdílu, a s ním i záznam jízdy, aby se stejný rozdíl nedorovnával dvakrát */
  #shift(g, q = g) {
    const me = this.match.player, F = this.fix, x = F.x * g, z = F.z * g, yaw = F.yaw * q, speed = F.speed * q, ty = F.ty * q, gp = F.gp * q;
    for (const k in F) F[k] *= 1 - (k === 'x' || k === 'z' ? g : q);
    me.pos.x += x; me.pos.z += z; me.yaw = wrapAngle(me.yaw + yaw); me.speed += speed; me.turretYaw = wrapAngle(me.turretYaw + ty); me.gunPitch += gp;
    const p = me.prev; p.pos.x += x; p.pos.z += z; p.turretYaw = wrapAngle(p.turretYaw + ty); p.gunPitch += gp;
    for (const e of this.trail) { e.x += x; e.z += z; e.yaw = wrapAngle(e.yaw + yaw); e.speed += speed; e.ty = wrapAngle(e.ty + ty); e.gp += gp; }
  }

  /** Letící střely se kreslí podle výstřelu, zmizí při dopadu */
  #shells(dt, list) {
    const m = this.match, P = m.projectiles;
    for (const p of P) { p.vel.y -= p.g * dt; p.pos.addScaledVector(p.vel, dt); p.life -= dt; if (p.pos.y < m.world.field.heightAt(p.pos.x, p.pos.z) - 1) p.life = 0; }
    for (const e of list) {
      if (e.type === 'shot') {
        const t = m.byId.get(e.id); if (!t) continue; if (t === m.player && t.alive) { t.muzzle(e.pos); t.dispersion = Math.min(t.dispersion + t.config.gun.dispersion * 3.5, t.config.gun.dispersion * 7); }
        P.push({ id: `${e.id}-${m.time}`, owner: e.id, pos: e.pos.clone(), muzzle: e.pos.clone(), vel: new Vector3().copy(e.dir).multiplyScalar(e.v || t.shellSpeed), g: e.g ?? t.shellGravity, life: e.arc ? 14 : 4 });
      } else if (e.type === 'impact') { const i = P.findIndex((p) => p.owner === e.shooter); if (i >= 0) P.splice(i, 1); }
    }
    m.projectiles = P.filter((p) => p.life > 0);
  }
}
