// Pravidla režimů. Zápas se jich ptá na začátek, každý krok a konec; grafiku ani texty rozhraní neznají.
// status() vrací popis pro displej: { text, values, k, tone } – text je klíč překladu.
import { SMOKES } from './smoke.js';
import { getTank, fitTank } from '../tank/TankRegistry.js';

export const MODES = {
  base: { name: 'Základna', desc: 'Obsaďte kruh uprostřed bojiště, nebo zničte všechny protivníky. Základna se otevře po 40 sekundách.' },
  destroy: { name: 'Zničení', desc: 'Vyhrává ten, kdo zničí všechny soupeře. Bez základny.' },
  survival: { name: 'Přežití', desc: 'Osm vln soupeřů, každá silnější než ta před ní. Mezi vlnami vás mechanici trochu opraví.' },
  defend: { name: 'Obrana', desc: 'Držte základnu pět minut. Soupeř posílá posily a nesmí ji obsadit.' },
  giant: { name: 'Obr', desc: 'Jeden obří tank s doprovodem. Čelo mu neprostřelíte, miřte na boky a záď.' },
};
export const FREE_MODES = Object.keys(MODES);

/** Jak rychle Obr otáčí věž, nabíjí a na kolik zásahů hráče zničí */
const GIANT = { recruit: { traverse: 0.28, reload: 9.5, hits: 20, hp: 0.5, gap: 110 }, veteran: { traverse: 0.4, reload: 8, hits: 18, hp: 0.5, gap: 90 }, elite: { traverse: 0.56, reload: 7.2, hits: 16, hp: 0.52, gap: 75 } };
/** Zvětšený tank. Model se nekopíruje, hra ho jen zvětší podle `scale`. */
export function giantConfig(id, player, allies = 2, k = 1.55, level = 'veteran') {
  const G = GIANT[level] || GIANT.veteran, c = structuredClone(getTank(id)), s = (o, ...f) => f.forEach((q) => { if (typeof o[q] === 'number') o[q] *= k; else if (Array.isArray(o[q])) o[q] = o[q].map((v) => v * k); }), pen = player.gun.penetration;
  s(c.dims, ...Object.keys(c.dims)); s(c.turret, 'pivot'); s(c.gun, 'pivot', 'length'); for (const b of [c.hitbox.hull, c.hitbox.turret, ...(c.hitbox.cupola ? [c.hitbox.cupola] : [])]) s(b, ...Object.keys(b));
  // pancíř a výdrž podle hráčova děla, aby byl souboj stejně těžký na začátku i na konci hry
  const a = (f, side, rear) => ({ front: Math.round(pen * f), side: Math.round(pen * side), rear: Math.round(pen * rear) });
  c.armor = { hull: a(1.5, 0.72, 0.4), turret: a(1.35, 0.78, 0.5) }; c.stats.hp = Math.round(player.gun.damage * (11 + 2.5 * allies) * G.hp); c.stats.mass = 150; c.stats.speed = 5.2; c.stats.reverse = 2.5; c.stats.accel = 1.5; c.stats.turnRate = 0.24;
  c.turret.traverse = G.traverse; c.gun.damage = Math.round(player.stats.hp / G.hits); c.gun.penetration = Math.round(player.armor.hull.front * 1.9); c.gun.reload = G.reload; c.gun.minPitch = Math.min(c.gun.minPitch, -0.3);
  c.ai = { ...c.ai, range: 85, stopToShoot: true }; c.scale = k; c.name = `Obr ${c.name.split(' ').pop()}`; return c;
}
const dist = (t, x, z) => Math.hypot(t.pos.x - x, t.pos.z - z);

class Rules {
  constructor(m, p = {}) { this.m = m; this.p = p; }
  setup() {}
  step() {}
  /** Vrátí [stav, důvod], když zápas končí */
  check() { return null; }
  timeout() { return ['draw', 'time']; }
  status() { return null; }
  /** Místo, kam má hráč dojet */
  get goal() { return null; }
  /** Zbylí soupeři na displeji */
  foes() { return this.m.alive(1); }
}

class Survival extends Rules {
  setup() { this.total = this.p.waves || 8; this.wave = 0; this.wait = 4; this.size = Math.max(1, Math.round((this.p.enemies || 4) * 0.5)); const T = this.m.player.config.tier, [lo, hi] = this.m.span; this.easy = this.m.squad(lo, Math.min(T, lo + 1)); this.hard = this.m.squad(Math.max(lo, hi - 1), hi); }
  step(dt) {
    const m = this.m; if (m.alive(1) || this.wave >= this.total) return;
    if (this.wait === 0) { this.wait = 9; for (const t of m.tanks) if (t.alive && t.team === 0) { t.hp = Math.min(t.maxHp, Math.round(t.hp + t.maxHp * 0.45)); for (const k in t.modules) t.modules[k] = Math.min(t.modules[k], 0.01); t.smokes = SMOKES; } if (this.wave % 2 === 0) m.revive(); m.emit('wave', { what: 'clear', n: this.wave }); return; }
    this.wait -= dt; if (this.wait > 0) return; this.wait = 0; this.wave++; m.clearWrecks(6);
    const pool = this.wave < 4 ? this.easy : this.wave > this.total * 0.7 ? this.hard : m.pool, n = Math.min(8, this.size + Math.floor((this.wave - 1) * 0.45));
    for (let i = 0; i < n; i++) m.reinforce({ pool }); m.emit('wave', { what: 'start', n: this.wave });
  }
  check() { return this.wave >= this.total && !this.m.alive(1) ? ['won', 'waves'] : null; }
  timeout() { return ['won', 'waves']; }
  status() { return this.wait > 0 ? { text: 'Další vlna za {n} s', values: { n: Math.ceil(this.wait) }, k: 1 - this.wait / 9, tone: 'free' } : { text: 'Vlna {a} z {b}', values: { a: this.wave, b: this.total }, k: this.wave / this.total, tone: 'mix' }; }
}

class Defend extends Rules {
  setup() {
    const m = this.m, b = m.base; b.hold = true; b.openAt = 20; b.points = 0; this.gap = this.p.gap || 62; this.next = this.gap; this.size = Math.max(1, Math.round((this.p.enemies || 4) * 0.5));
    for (const x of m.bots) if (x.tank.team === 0) { x.role = 'guard'; x.post = { x: b.x, z: b.z, r: 30 }; } else x.capper = !x.gunner;
  }
  step(dt) { const m = this.m; this.next -= dt; if (this.next > 0 || m.timeLimit - m.time < 35) return; this.next = this.gap; m.clearWrecks(8); if (m.alive(1) > 8) return; for (let i = 0; i < this.size; i++) m.reinforce({ capper: true }); m.emit('wave', { what: 'reinforce' }); }
  check() { return this.m.base.points >= 100 && this.m.base.owner === 1 ? ['lost', 'capture'] : null; }
  timeout() { return ['won', 'held']; }
}

class Giant extends Rules {
  setup() {
    const m = this.m, P = m.player.config, big = ['hradba', 'donner', 'utes', 'titan', 'sovereign'];
    this.boss = m.reinforce({ config: giantConfig(this.p.boss || big[Math.floor(m.rng() * big.length)], P, m.alive(0) - 1, undefined, m.difficulty.id), role: 'boss', name: 'Obr' }); for (const b of m.bots) this.#guard(b); this.boss.boss = this.boss.marked = true; this.boss.damageScale = 1; this.next = this.gap = (GIANT[m.difficulty.id] || GIANT.veteran).gap; this.light = m.squad(m.span[0], P.tier);
  }
  step(dt) { const m = this.m; this.next -= dt; if (this.next > 0) return; this.next = this.gap; if (m.alive(1) < 4) { m.clearWrecks(6); this.#guard(m.botOf(m.reinforce({ pool: this.light, role: 'flank' }))); m.emit('wave', { what: 'reinforce' }); } }
  /** Doprovod se drží u Obra a brání ho */
  #guard(b) { if (b.tank.team !== 1 || b.tank === this.boss || b.gunner) return; b.ward = this.boss; if (b.role === 'ambush' || b.role === 'guard') b.role = 'support'; }
  check() { return this.boss.alive ? null : ['won', 'giant']; }
  status() { const b = this.boss; return { text: 'Obr: {a} / {b}', values: { a: Math.ceil(b.hp), b: b.maxHp }, k: b.hp / b.maxHp, tone: 'boss' }; }
}

// ---------- jen v kampani ----------
/** Projet na druhou stranu */
class Raid extends Rules {
  setup() { const [x, z, r = 16] = this.p.goal; const f = this.m.freeNear(x, z); this.g = { x: f.x, z: f.z, r, place: true }; }
  get goal() { return this.g; }
  check() { return this.m.player.alive && dist(this.m.player, this.g.x, this.g.z) < this.g.r ? ['won', 'reached'] : null; }
  timeout() { return ['lost', 'late']; }
  status() { return { text: 'Do cíle zbývá {n} m', values: { n: Math.max(0, Math.round(dist(this.m.player, this.g.x, this.g.z) - this.g.r)) }, k: 0, tone: 'free', bare: true }; }
}
/** Zničit označené cíle */
class Hunt extends Rules {
  setup() { this.list = this.p.targets.map(({ tank, at, role = 'guard' }, i) => { const t = this.m.reinforce({ tank: fitTank(tank, this.m.span), at, role, name: 'Baterie', id: `cil${i}` }); t.marked = true; return t; }); }
  get left() { return this.list.filter((t) => t.alive); }
  get goal() { const P = this.m.player, q = this.left.sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos))[0]; return q ? { x: q.pos.x, z: q.pos.z, r: 40 } : null; }
  check() { return this.left.length ? null : ['won', 'hunted']; }
  timeout() { return ['lost', 'late']; }
  status() { const n = this.list.length, k = n - this.left.length; return { text: 'Zničené cíle: {a} z {b}', values: { a: k, b: n }, k: k / n, tone: 'free' }; }
}
/** Zastavit kolonu dřív, než ujede */
class Convoy extends Rules {
  setup() {
    this.gone = 0; const [first] = this.p.path, m = this.m;
    this.list = this.p.convoy.map((tank, i) => { const next = this.p.path[1], a = Math.atan2(next[0] - first[0], next[1] - first[1]), t = m.reinforce({ tank: fitTank(tank, m.span), at: [first[0] - Math.sin(a) * i * 17, first[1] - Math.cos(a) * i * 17, a], role: 'convoy', name: 'Kolona', id: `kolona${i}` }); t.marked = true; const ai = m.botOf(t); ai.route = this.p.path.slice(1).map(([x, z]) => ({ x, z })); ai.wait = this.p.delay || 0; t.config = structuredClone(t.config); t.config.stats.speed = this.p.speed || 4.5; return t; });
  }
  get exit() { const [x, z] = this.p.path.at(-1); return { x, z }; }
  get goal() { const q = this.list.find((t) => t.alive && !t.escaped); return q ? { x: q.pos.x, z: q.pos.z, r: 40 } : null; }
  step() { for (const t of this.list) if (t.alive && !t.escaped && dist(t, this.exit.x, this.exit.z) < 14) { t.escaped = true; this.gone++; this.m.despawn(t); this.m.emit('escaped', { n: this.gone }); } }
  get max() { return this.p.escape ?? 1; }
  check() { if (this.gone > this.max) return ['lost', 'escaped']; return this.list.every((t) => !t.alive || t.escaped) ? ['won', 'convoy'] : null; }
  timeout() { return ['lost', 'late']; }
  status() { const n = this.list.length, k = this.list.filter((t) => !t.alive && !t.escaped).length; return { text: 'Kolona: zničeno {a} z {b}, ujelo {c}', values: { a: k, b: n, c: this.gone }, k: k / n, tone: this.gone ? 'foe' : 'free' }; }
}

const KIND = { survival: Survival, defend: Defend, giant: Giant, raid: Raid, hunt: Hunt, convoy: Convoy };
export const TIME = { survival: 1500, defend: 300, giant: 720 };
/** Režimy bez kruhu základny */
export const NO_BASE = ['destroy', 'pvp', 'survival', 'giant', 'raid', 'hunt', 'convoy'];
export const makeRules = (mode, m, p) => (KIND[mode] ? new KIND[mode](m, p) : null);
