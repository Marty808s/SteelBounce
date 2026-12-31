// Postup hráče: kredity, zkušenosti a úrovně tanků, vlastněné tanky a vylepšení.
//
// Zkušenosti se neutrácejí – zvedají úroveň tanku a ta odemyká vylepšení a další tanky.
// Odemčené věci se kupují za kredity.
import { TANKS, getTank } from '../tank/TankRegistry.js';
import { UPGRADES, MAX_STEP, applyUpgrades } from './upgrades.js';
import { MEDALS, MEDAL_CREDITS, freshMissions, cleanMissions, countMissions, earnedMedals } from './missions.js';
import { DAILY_ALL, cleanDaily, countDaily, today } from './daily.js';
import { CAMPAIGN, STAR_SHARE, FINALE_CAMO, starsOf } from '../game/campaign.js';
import { CAMOS, getCamo } from './camos.js';
import { exportBackup, importBackup } from './backup.js';
import { TREE_VERSION, convert, cleanVia, cleanDeal, oldPrice } from './oldTree.js';

const KEY = 'tankbattle.profile.v1'; // původní název hry; neměnit, jinak hráči přijdou o uložená data
const LEVEL_XP = [0, 600, 1800, 3600, 6200];
/** Násobky pro stupně 1 až 8: zkušenosti na úroveň a cena vylepšení */
const TIER_XP = [0, 0.3, 0.8, 1.2, 1.7, 2.2, 2.7, 3.2, 4.2], TIER_COST = [0, 1, 1.4, 2, 2.7, 3.6, 4.5, 5.5, 8];
export const MAX_LEVEL = LEVEL_XP.length;
/** Úroveň tanku potřebná pro 1., 2. a 3. stupeň vylepšení */
export const STEP_LEVEL = [2, 3, 5];
const STEP_COST = [1500, 3500, 7000];
/** Od této úrovně jde koupit následující tank ve větvi */
export const NEXT_TANK_LEVEL = 4;
export const DIFF_BONUS = { recruit: 1, veteran: 1.3, elite: 1.6 };

/** Zrušené tanky: komu je hra odebrala, dostane zpět cenu tanku i vylepšení. */
const REMOVED = { igelkott: [0, 1], alg: [15000, 2], vessla: [13000, 2], pil: [15500, 2], jarv: [48000, 3], aska: [51000, 3] }, REMOVED_COST = [0, 1, 2, 3.6]; // v tehdejších sériích

const PARENT = new Map(TANKS.map((t) => [t.id, t.parent]));
const fresh = () => ({ tree: TREE_VERSION, credits: 3000, gold: 0, camos: [], medals: {}, trained: false, campaign: {}, missions: freshMissions(), daily: null, tanks: Object.fromEntries(TANKS.filter((t) => !t.parent && !t.premium).map((t) => [t.id, { xp: 0, up: {} }])) });

export class Profile {
  constructor(storage, now = () => new Date()) { this.storage = storage; this.now = now; this.data = this.#load(); if (this.data.refunded || this.data.moved) { delete this.data.refunded; delete this.data.moved; this.save(); } }
  #load() {
    try { return this.#clean(JSON.parse(this.storage?.getItem(KEY) || 'null')); } catch { return fresh(); /* poškozený nebo nedostupný záznam: začínáme znovu */ }
  }
  /** Z uložených dat převezme jen to, co dává smysl. */
  #clean(d) {
    const base = fresh(); if (!d) return base;
    {
      if (Number.isFinite(d.credits)) base.credits = Math.max(0, d.credits);
      if (Number.isFinite(d.gold)) base.gold = Math.max(0, Math.floor(d.gold));
      if (Array.isArray(d.camos)) base.camos = CAMOS.filter((c) => d.camos.includes(c.id)).map((c) => c.id);
      for (const m of MEDALS) { const n = d.medals?.[m.id] | 0; if (n > 0) base.medals[m.id] = n; }
      if (typeof d.goal === 'string') base.goal = d.goal; base.missions = cleanMissions(d.missions); base.daily = cleanDaily(d.daily); base.trained = d.trained === true; for (const m of CAMPAIGN) { const b = (d.campaign?.[m.id] | 0) & 7; if (b & 1) base.campaign[m.id] = b; }
      for (const t of TANKS) { const s = d.tanks?.[t.id]; if (s) base.tanks[t.id] = { xp: Math.max(0, +s.xp || 0), up: Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, Math.min(MAX_STEP, Math.max(0, s.up?.[k] | 0))])), ...(base.camos.includes(s.camo) ? { camo: s.camo } : {}) }; }
      for (const [id, [price, tier]] of Object.entries(REMOVED)) {
        const s = d.tanks?.[id]; if (!s) continue;
        base.credits += price; for (const k of Object.keys(UPGRADES)) for (let i = 0; i < Math.min(MAX_STEP, s.up?.[k] | 0); i++) base.credits += Math.round(STEP_COST[i] * REMOVED_COST[tier]);
        base.refunded = true;
      }
      if (d.tree === TREE_VERSION) { const via = cleanVia(d.via, (id) => !!base.tanks[id]); if (Object.keys(via).length) base.via = via; const deal = cleanDeal(d.deal, (id) => !!base.tanks[id]); if (deal.length) base.deal = deal; }
      else { convert(base, (id) => PARENT.get(id), (id, l) => this.xpFor(id, l), NEXT_TANK_LEVEL); base.moved = true; } // postup z doby pěti sérií
    }
    return base;
  }
  /** Data odjinud (ze serveru) převezme jen v platné podobě */
  sane(d) { const c = this.#clean(d); delete c.refunded; delete c.moved; return c; }
  save() { try { this.storage?.setItem(KEY, JSON.stringify(this.data)); } catch { /* úložiště nemusí být dostupné */ } }
  /** Začne od začátku. Zlaťáky a tanky za ně koupené zůstávají, jsou zaplacené. */
  reset() {
    const old = this.data, d = fresh(); d.gold = old.gold;
    for (const t of TANKS) if (t.premium && old.tanks[t.id]) d.tanks[t.id] = { xp: 0, up: {} };
    this.data = d; this.save();
  }
  backup() { return exportBackup(this.data); }
  /** Nahraje zálohu; vrací false, když text není platný. */
  restore(text) { const d = importBackup(text); if (!d) return false; this.data = this.sane(d); this.save(); return true; }

  /** Výcvik se odměňuje jen poprvé. */
  finishTraining(credits) { const first = !this.data.trained; this.data.trained = true; if (first) this.data.credits += credits; this.save(); return first ? credits : 0; }

  /** Dnešní úkoly; po půlnoci se samy vymění */
  daily() { return this.data.daily = today(this.data.daily, this.now()); }

  // ---------- kampaň ----------
  missionStars(id) { return this.data.campaign[id] | 0; }
  stars() { return CAMPAIGN.reduce((a, m) => a + starsOf(this.missionStars(m.id)), 0); }
  /** Mise se otevírají postupně */
  missionOpen(id) { const i = CAMPAIGN.findIndex((m) => m.id === id); return i === 0 || !!(this.missionStars(CAMPAIGN[i - 1]?.id) & 1); }
  nextMission() { return CAMPAIGN.find((m) => !(this.missionStars(m.id) & 1)) || null; }
  /** Zapíše výsledek mise; platí se jen za hvězdy, které hráč ještě neměl. */
  finishMission(def, bits) {
    const had = this.missionStars(def.id), fresh = bits & ~had; let credits = 0; if (fresh & 1) credits += def.reward; for (const b of [2, 4]) if (fresh & b) credits += Math.round(def.reward * STAR_SHARE / 100) * 100;
    if (bits) this.data.campaign[def.id] = had | bits; this.data.credits += credits; let camo = null;
    if (CAMPAIGN.every((m) => this.missionStars(m.id) & 1) && !this.ownsCamo(FINALE_CAMO)) { this.data.camos.push(FINALE_CAMO); camo = FINALE_CAMO; }
    this.save(); return { bits, had, credits, camo };
  }

  get gold() { return this.data.gold; }
  addGold(n) { this.data.gold += n; this.save(); }
  medal(id) { return this.data.medals[id] | 0; }
  ownsCamo(id) { return this.data.camos.includes(id); }
  camo(tank) { return getCamo(this.data.tanks[tank]?.camo); }
  /** Koupí kamufláž, pokud chybí, a nasadí ji. id null = původní nátěr */
  setCamo(tank, id) {
    if (!this.owns(tank)) return false; const c = getCamo(id);
    if (c && !this.ownsCamo(id)) { if (c.credits == null || this.credits < c.credits) return false; this.data.credits -= c.credits; this.data.camos.push(id); }
    if (c) this.data.tanks[tank].camo = id; else delete this.data.tanks[tank].camo;
    this.save(); return true;
  }

  get credits() { return this.data.credits; }
  owns(id) { return !!this.data.tanks[id]; }
  owned() { return TANKS.filter((t) => this.owns(t.id)); }
  xp(id) { return this.data.tanks[id]?.xp ?? 0; }
  step(id, k) { return this.data.tanks[id]?.up[k] | 0; }
  xpFor(id, level) { return Math.round(LEVEL_XP[level - 1] * TIER_XP[getTank(id).tier]); }
  level(id) { const x = this.xp(id); let l = 1; while (l < MAX_LEVEL && x >= this.xpFor(id, l + 1)) l++; return l; }
  /** Postup k další úrovni: { level, have, need, k } */
  progress(id) {
    const level = this.level(id); if (level === MAX_LEVEL) return { level, have: 0, need: 0, k: 1 };
    const a = this.xpFor(id, level), b = this.xpFor(id, level + 1), have = this.xp(id) - a; return { level, have, need: b - a, k: have / (b - a) };
  }
  config(id) { return applyUpgrades(getTank(id), this.data.tanks[id]?.up); }

  /** Cena v oceli. Kdo měl tank odemčený už ve staré výrobě, platí tu nižší */
  price(id) { const p = getTank(id).price; return this.data.deal?.includes(id) ? Math.min(p, oldPrice(id)) : p; }
  /** Vlastněné tanky, ze kterých se k tanku dá dojít: předchůdce v řádku a rozdělaná cesta ze staré výroby */
  from(id) { return [getTank(id).parent, ...(this.data.via?.[id] || [])].filter((p) => p && this.owns(p)); }
  /** owned | buyable | poor | locked */
  tankState(id) {
    if (this.owns(id)) return 'owned';
    const t = getTank(id);
    if (t.premium) return this.gold >= t.gold ? 'buyable' : 'poor';
    if (!this.from(id).some((p) => this.level(p) >= NEXT_TANK_LEVEL)) return 'locked';
    return this.credits >= this.price(id) ? 'buyable' : 'poor';
  }
  /** Tank, na který hráč šetří: zvolený, jinak nejlevnější další v pořadí (nejdřív ten, co navazuje na tank `near`) */
  goal(near = null) {
    const tree = TANKS.filter((t) => t.parent && !t.premium && !this.owns(t.id)), own = tree.find((t) => t.id === this.data.goal); if (own) return own.id;
    const next = tree.filter((t) => this.from(t.id).length).sort((a, b) => this.price(a.id) - this.price(b.id)); return (next.find((t) => this.from(t.id).includes(near)) || next[0])?.id || null;
  }
  setGoal(id) { this.data.goal = id; this.save(); }
  /** Co k tanku ještě chybí. step = nejbližší tank na cestě, který hráč nemá; from = tank, se kterým se k němu dostane */
  plan(id) {
    let t = getTank(id); const has = (q) => this.from(q.id); while (!has(t).length && t.parent) t = getTank(t.parent);
    const from = has(t).sort((a, b) => this.level(b) - this.level(a) || this.xp(b) - this.xp(a))[0]; if (!from) return null;
    const need = this.xpFor(from, NEXT_TANK_LEVEL); return { id, step: t.id, from, level: Math.min(NEXT_TANK_LEVEL, this.level(from)), xp: Math.min(1, this.xp(from) / need), steel: Math.min(1, this.credits / this.price(t.id)), price: this.price(t.id), ready: this.tankState(t.id) === 'buyable' };
  }
  buyTank(id) {
    if (this.tankState(id) !== 'buyable') return false;
    const t = getTank(id); if (t.premium) this.data.gold -= t.gold; else this.data.credits -= this.price(id); this.data.tanks[id] = { xp: 0, up: {} }; if (this.data.via) delete this.data.via[id]; if (this.data.deal) this.data.deal = this.data.deal.filter((q) => q !== id); if (this.data.goal === id) delete this.data.goal; this.save(); return true;
  }
  /** { state: max | locked | poor | buyable, step, cost, level } */
  upgradeState(id, k) {
    const step = this.step(id, k); if (step >= MAX_STEP) return { state: 'max', step };
    const cost = Math.round(STEP_COST[step] * TIER_COST[getTank(id).tier]), level = STEP_LEVEL[step];
    return { step, cost, level, state: !this.owns(id) || this.level(id) < level ? 'locked' : this.credits < cost ? 'poor' : 'buyable' };
  }
  buyUpgrade(id, k) {
    const s = this.upgradeState(id, k); if (s.state !== 'buyable') return false;
    this.data.credits -= s.cost; this.data.tanks[id].up[k] = s.step + 1; this.save(); return true;
  }
  /** Připíše odměnu za bitvu a vrátí její rozpis. */
  reward(id, { stats, state, difficulty, reason = null, hp = 0 }) {
    const k = (state === 'won' ? 1.5 : 1) * (DIFF_BONUS[difficulty] ?? 1), before = this.level(id);
    const xp = Math.round((60 + stats.damage * 0.25 + stats.kills * 110 + (stats.capture || 0) * 2) * k), credits = Math.round((125 + stats.damage * 0.8 + stats.kills * 160 + (stats.capture || 0) * 3.5) * k * (getTank(id).creditBonus || 1) * (getTank(id).type === 'spg' ? 1.6 : 1) / 10) * 10;
    const battle = { stats, state, reason, hp, tank: id }, missions = countMissions(this.data.missions, battle), medals = earnedMedals(battle), day = countDaily(this.daily(), battle);
    for (const m of medals) this.data.medals[m.id] = this.medal(m.id) + 1;
    const bonus = missions.reduce((a, m) => a + m.credits, 0) + medals.length * MEDAL_CREDITS + day.done.reduce((a, m) => a + m.credits, 0) + (day.all ? DAILY_ALL : 0);
    if (this.owns(id)) this.data.tanks[id].xp += xp;
    this.data.credits += credits + bonus; this.save();
    return { xp, credits, bonus, missions, medals, daily: day.done, dailyAll: day.all, before, after: this.level(id) };
  }
}
