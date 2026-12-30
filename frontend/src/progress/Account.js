// Účet hráče v prohlížeči. Bez přihlášení se postup ukládá jen sem, s účtem rozhoduje server:
// nákup nebo odměna se ukáže hned, zároveň odejde na server a ten pošle zpět, jak to je doopravdy.
import { Profile } from './Profile.js';

const KEY = 'steel-bounce.ucet';
const id = () => (globalThis.crypto?.randomUUID?.() || `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
const copy = (o) => JSON.parse(JSON.stringify(o));

export class PlayerProfile extends Profile {
  /** storage = úložiště prohlížeče, api(cesta, data, klíč) = dotaz na server */
  constructor(storage, api, now) {
    super(storage, now); this.disk = storage; this.api = api; this.account = null; this.queue = []; this.sending = false; this.wait = 0;
    /** onChange = server postup opravil nebo doplnil; onSignedOut = přihlášení přestalo platit */
    this.onChange = null; this.onSignedOut = null; this.lost = false;
    try { const s = JSON.parse(storage?.getItem(KEY) || 'null'); if (s?.token && s.name && s.data) { this.queue = Array.isArray(s.queue) ? s.queue : []; this.#enter(s); } } catch { /* poškozený záznam: hráč se přihlásí znovu */ }
  }
  get name() { return this.account?.name || ''; }
  /** Jen aby se ukázalo tlačítko; data správce hlídá server */
  get admin() { return !!this.account?.admin; }
  get token() { return this.account?.token || null; }
  /** Bez účtu ukládá postup jako dřív, s účtem jen kopii pro rychlý start */
  save() {
    if (!this.account) { super.save(); return; }
    try { this.disk?.setItem(KEY, JSON.stringify({ ...this.account, data: this.data, queue: this.queue })); } catch { /* úložiště nemusí být dostupné */ }
  }
  #enter({ token, name, data, admin }) { this.account = { token, name, admin: !!admin }; this.data = this.sane(data); this.save(); }
  #guest() { this.account = null; this.queue = []; try { this.disk?.removeItem(KEY); } catch { /* nic */ } this.data = new Profile(this.disk, this.now).data; }
  #adopt(profile) { const old = JSON.stringify(this.data); this.data = this.sane(profile); this.save(); if (JSON.stringify(this.data) !== old) this.onChange?.(); }
  get tz() { return this.now().getTimezoneOffset(); }

  // ---------- přihlášení ----------
  async #login(path, body) { const r = await this.api(path, { ...body, tz: this.tz }); this.queue = []; this.lost = false; this.#enter({ token: r.token, name: r.name, data: r.profile, admin: r.admin }); this.onChange?.(); return r.recovery || null; }
  /** Dosavadní postup z tohoto prohlížeče se nahraje do nového účtu. Vrací záchranný kód. */
  register(name, password) { return this.#login('registrace', { name, password, progress: copy(this.data) }); }
  signIn(name, password) { return this.#login('prihlaseni', { name, password }); }
  recover(name, recovery, password) { return this.#login('obnova', { name, recovery, password }); }
  async changePassword(password, next) { await this.flush(); const r = await this.api('heslo', { password, next }, this.token); this.#enter({ token: r.token, name: r.name, data: r.profile, admin: r.admin }); return r.recovery; }
  async signOut() { await this.flush(); const t = this.token; this.#guest(); this.onChange?.(); await this.api('odhlaseni', {}, t).catch(() => {}); }
  async erase(password) { await this.api('smazani', { password }, this.token); this.#guest(); this.onChange?.(); }
  /** Načte postup ze serveru: při startu hry a po online bitvě */
  async refresh() {
    if (!this.account) return; await this.flush(); if (!this.account || this.queue.length) return;
    try { const t = this.token, r = await this.api('stav', {}, t); if (t === this.token && !this.queue.length) { const was = this.admin; this.account.admin = !!r.admin; this.#adopt(r.profile); if (was !== this.admin) this.onChange?.(); } } catch (e) { this.#failed(e); }
  }

  // ---------- akce ----------
  #push(type, data = {}) { const a = { id: id(), type, ...data }; this.queue.push(a); this.save(); this.flush(); return a.id; }
  #failed(e) {
    if (e?.code === 'session') { this.#guest(); this.lost = true; this.onSignedOut?.(); return; }
    this.wait = Math.min(60, (this.wait || 2.5) * 2); clearTimeout(this.timer); this.timer = setTimeout(() => this.flush(), this.wait * 1000); this.timer?.unref?.();
  }
  /** Odešle čekající akce. Když server neodpovídá, zkusí to později; akce mají číslo, takže se nic nezapočítá dvakrát. */
  flush() { return this.sending ? this.sending : (this.sending = this.#send().finally(() => { this.sending = false; })); }
  async #send() {
    while (this.account && this.queue.length) {
      const list = this.queue.slice(0, 30), t = this.token;
      try {
        const r = await this.api('akce', { list, tz: this.tz }, t); if (t !== this.token) return;
        this.queue = this.queue.slice(list.length); this.wait = 0; if (this.queue.length) this.save(); else this.#adopt(r.profile);
      } catch (e) {
        if (e?.code === 'request') { this.queue = this.queue.slice(list.length); this.save(); continue; } // server jim nerozumí, znovu je neposílat
        this.#failed(e); return;
      }
    }
  }
  get offline() { return !!this.account && this.wait > 0; }

  buyTank(tank) { const ok = super.buyTank(tank); if (ok && this.account) this.#push('buyTank', { tank }); return ok; }
  buyUpgrade(tank, part) { const ok = super.buyUpgrade(tank, part); if (ok && this.account) this.#push('buyUpgrade', { tank, part }); return ok; }
  setCamo(tank, camo) { const ok = super.setCamo(tank, camo); if (ok && this.account) this.#push('setCamo', { tank, camo: camo ?? null }); return ok; }
  setGoal(tank) { super.setGoal(tank); if (this.account) this.#push('setGoal', { tank }); }
  finishTraining(credits) { const n = super.finishTraining(credits); if (this.account) this.#push('training'); return n; }
  reset() { super.reset(); if (this.account) this.#push('reset'); }
  /** S účtem se záloha nahrát nedá, postup drží server */
  restore(text) { return this.account ? false : super.restore(text); }
  /** Zkušební chrom jen bez účtu */
  addGold(n) { if (!this.account) super.addGold(n); }
  /** Začátek bitvy s počítačem; server si zapíše čas, aby pak odměna dávala smysl */
  startBattle({ tank, difficulty, mission = null }) { this.battle = this.account ? this.#push('start', { tank, difficulty, mission }) : null; }
  /** Konec bitvy s počítačem: { reward, mission } */
  finishBattle(tank, result, mission = null, stars = 0) {
    const reward = super.reward(tank, result), m = mission ? super.finishMission(mission, stars) : null;
    if (this.account && this.battle) { const { stats, state, reason, hp } = result; this.#push('reward', { battle: this.battle, stats: Object.fromEntries(Object.entries(stats).map(([k, v]) => [k, Math.round(v)])), state, reason, hp, stars }); this.battle = null; }
    return { reward, mission: m };
  }
  /** Odměna, kterou za online bitvu spočítal server */
  adoptOnline({ reward, profile }) { if (this.account) { if (!this.queue.length) { this.data = this.sane(profile); this.save(); } else this.flush(); } return reward; }
}

/** Dotaz na server. Chyba má `code`, ke kterému má Menu text. */
export const makeApi = (base, get = (...a) => fetch(...a)) => async (path, body = {}, token = null) => {
  let r, d = null;
  try { r = await get(`${base}/api/${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(body), keepalive: !!body.off, signal: AbortSignal.timeout(15000) }); d = await r.json(); } catch { /* níž */ }
  if (r?.ok && d) return d; throw Object.assign(new Error(d?.error || 'offline'), { code: d?.error || 'offline' });
};
