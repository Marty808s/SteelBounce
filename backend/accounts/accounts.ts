// Účty hráčů: registrace, přihlášení, záchranný kód a postup. Neví nic o webu, o ten se stará http.ts.
import { checkPassword, cleanRecovery, digest, hashPassword, newRecovery, newToken, recoveryDigest, same } from "./secrets.js";
import { importProfile, loadProfile, ownsTank, perform, playerClock, type Action, type Battle, type Outcome } from "./progress.js";
import type { Store, User } from "./store.js";

const SESSION_AGE = 90 * 864e5;
const MAX_ACTIONS = 40;
const RESERVED = ["admin", "administrator", "moderator", "steelbounce", "podpora", "support", "system", "server", "hrac", "player"];
const WEAK = new Set(["12345678", "123456789", "1234567890", "password", "password1", "heslo123", "heslo1234", "qwertyui", "qwertzui", "qwerty123", "11111111", "00000000", "asdfghjk", "abcd1234", "iloveyou", "steelbounce"]);

/** Chyba, kterou má vidět hráč; text k ní má prohlížeč ve svém jazyce */
export class AccountError extends Error {
  constructor(readonly code: string, readonly status = 400) {
    super(code);
  }
}
export type Login = { token: string; name: string; profile: unknown; admin: boolean; recovery?: string };

export const cleanAccountName = (raw: unknown): string => (typeof raw === "string" ? raw.normalize("NFKC").trim().replace(/\s+/g, " ") : "");
/** Jména, která se liší jen velikostí písmen, háčky nebo mezerami, patří stejnému hráči */
export const nameKey = (name: string): string => name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().replace(/[ _-]/g, "");

export class Accounts {
  constructor(private readonly store: Store, private readonly now: () => number = Date.now) {}
  /** Hráč dohrál bitvu s počítačem */
  onSolo: (() => void) | null = null;
  /** Porovnává se i při neznámém jménu, ať odpověď trvá stejně dlouho a nejde hádat, kdo má účet */
  private readonly nobody = hashPassword(newToken());

  private checkNew(name: string, password: unknown): asserts password is string {
    if (!/^[\p{L}\p{N}][\p{L}\p{N} _-]{1,14}[\p{L}\p{N}]$/u.test(name) || nameKey(name).length < 3) throw new AccountError("name");
    if (RESERVED.includes(nameKey(name))) throw new AccountError("taken", 409);
    this.checkNewPassword(name, password);
  }
  private checkNewPassword(name: string, password: unknown): asserts password is string {
    if (typeof password !== "string" || password.length < 8 || password.length > 200) throw new AccountError("password");
    if (WEAK.has(password.toLowerCase()) || nameKey(password) === nameKey(name) || new Set(password).size < 3) throw new AccountError("weak");
  }
  private open(user: number): string {
    const token = newToken();
    this.store.addSession(digest(token), user, this.now());
    return token;
  }
  private login(user: User): Login {
    return { token: this.open(user.id), name: user.name, profile: JSON.parse(user.profile), admin: this.store.isAdmin(user.id) };
  }

  async register(input: { name?: unknown; password?: unknown; progress?: unknown; tz?: unknown }): Promise<Login> {
    const name = cleanAccountName(input.name);
    const password = input.password;
    this.checkNew(name, password);
    const key = nameKey(name);
    if (this.store.byKey(key)) throw new AccountError("taken", 409);
    const recovery = newRecovery();
    const pass = await hashPassword(password);
    const profile = importProfile(input.progress, playerClock(this.now(), input.tz));
    let id: number;
    try {
      id = this.store.add(name, key, pass, recoveryDigest(recovery), profile, this.now());
    } catch {
      throw new AccountError("taken", 409); // stejné jméno ve stejnou chvíli
    }
    return { ...this.login(this.store.byId(id)!), recovery };
  }

  async signIn(input: { name?: unknown; password?: unknown }): Promise<Login> {
    const user = this.store.byKey(nameKey(cleanAccountName(input.name)));
    const password = typeof input.password === "string" ? input.password.slice(0, 200) : "";
    const ok = await checkPassword(password, user?.pass ?? (await this.nobody));
    if (!user || !ok) throw new AccountError("login", 401);
    return this.login(user);
  }

  /** Zapomenuté heslo: záchranný kód nastaví nové, sám se vymění a všechna zařízení se odhlásí */
  async recover(input: { name?: unknown; recovery?: unknown; password?: unknown }): Promise<Login> {
    const user = this.store.byKey(nameKey(cleanAccountName(input.name)));
    if (!user || cleanRecovery(input.recovery).length !== 20 || !same(recoveryDigest(input.recovery), user.recovery)) throw new AccountError("recovery", 401);
    this.checkNewPassword(user.name, input.password);
    const recovery = newRecovery();
    const pass = await hashPassword(input.password);
    const fresh = this.store.byId(user.id);
    if (!fresh || fresh.recovery !== user.recovery) throw new AccountError("recovery", 401); // kód mezitím někdo použil
    this.store.setSecrets(user.id, pass, recoveryDigest(recovery));
    this.store.endAll(user.id);
    return { ...this.login(this.store.byId(user.id)!), recovery };
  }

  /** Hráč podle přihlašovacího klíče */
  who(token: unknown): User | null {
    if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
    const key = digest(token);
    const session = this.store.session(key);
    if (!session) return null;
    const now = this.now();
    if (now - session.seen > SESSION_AGE) {
      this.store.endSession(key);
      return null;
    }
    if (now - session.seen > 36e5) this.store.touch(key, now);
    return this.store.byId(session.user) ?? null;
  }
  private need(token: unknown): User {
    const user = this.who(token);
    if (!user) throw new AccountError("session", 401);
    return user;
  }
  state(token: unknown): { name: string; profile: unknown; admin: boolean } {
    const user = this.need(token);
    return { name: user.name, profile: JSON.parse(user.profile), admin: this.store.isAdmin(user.id) };
  }
  /** Pustí dál jen účet, který majitel serveru označil jako správce (vps/ucet.sh spravce) */
  needAdmin(token: unknown): void {
    if (!this.store.isAdmin(this.need(token).id)) throw new AccountError("forbidden", 403);
  }
  signOut(token: unknown): void {
    if (typeof token === "string") this.store.endSession(digest(token));
  }
  private async confirm(token: unknown, password: unknown): Promise<User> {
    const user = this.need(token);
    if (typeof password !== "string" || !(await checkPassword(password.slice(0, 200), user.pass))) throw new AccountError("wrong", 403);
    return user;
  }
  /** Změna hesla odhlásí ostatní zařízení a vydá nový záchranný kód */
  async changePassword(token: unknown, input: { password?: unknown; next?: unknown }): Promise<Login> {
    const user = await this.confirm(token, input.password);
    this.checkNewPassword(user.name, input.next);
    const recovery = newRecovery();
    this.store.setSecrets(user.id, await hashPassword(input.next), recoveryDigest(recovery));
    this.store.endAll(user.id);
    return { ...this.login(this.store.byId(user.id)!), recovery };
  }
  async erase(token: unknown, password: unknown): Promise<void> {
    const user = await this.confirm(token, password);
    this.store.remove(user.id);
  }

  /** Nákupy a odměny v pořadí, v jakém je hráč udělal. Opakovaně poslaná akce se znovu neprovede. */
  act(token: unknown, list: unknown, tz: unknown): { results: ({ id: string } & Outcome)[]; profile: unknown } {
    const { id } = this.need(token);
    if (!Array.isArray(list) || list.length > MAX_ACTIONS || !list.every((a) => a && typeof a === "object" && typeof a.id === "string" && /^[\w-]{8,40}$/.test(a.id) && typeof a.type === "string")) throw new AccountError("request");
    const now = this.now();
    let solo = 0;
    const out = this.store.atomic(() => {
      const user = this.store.byId(id)!;
      const { profile, text } = loadProfile(user.profile, playerClock(now, tz));
      let battle = user.battle ? (JSON.parse(user.battle) as Battle) : null;
      const results = (list as Action[]).map((action) => {
        const done = this.store.action(id, action.id);
        if (done) return { id: action.id, ...(JSON.parse(done) as Outcome) };
        const { battle: next, ...outcome } = perform(profile, action, battle, now);
        if (next !== undefined) battle = next;
        if (action.type === "reward" && outcome.ok) solo++;
        this.store.addAction(id, action.id, JSON.stringify(outcome), now);
        return { id: action.id, ...outcome };
      });
      this.store.setProfile(id, text(), battle ? JSON.stringify(battle) : null, now);
      return { results, profile: JSON.parse(text()) };
    });
    for (; solo > 0; solo--) this.onSolo?.();
    return out;
  }

  // ---------- pro online bitvy ----------
  nameTaken(name: string): boolean {
    return !!this.store.byKey(nameKey(cleanAccountName(name)));
  }
  owns(user: number, tank: string): boolean {
    const row = this.store.byId(user);
    return !!row && ownsTank(loadProfile(row.profile, () => new Date(this.now())).profile, tank);
  }
  /** Odměna za online bitvu: čísla má server vlastní, od prohlížeče nic nepřebírá */
  reward(user: number, tank: string, battle: Record<string, unknown>, tz: unknown): { reward: unknown; profile: unknown } | null {
    const now = this.now();
    return this.store.atomic(() => {
      const row = this.store.byId(user);
      if (!row) return null;
      const { profile, text } = loadProfile(row.profile, playerClock(now, tz));
      const reward = profile.reward(tank, battle as never);
      this.store.setProfile(user, text(), row.battle, now);
      return { reward, profile: JSON.parse(text()) };
    });
  }

  /** Úklid a denní záloha; volá se každou hodinu */
  upkeep(): void {
    const now = this.now();
    this.store.tidy(now, SESSION_AGE);
    this.store.backup(new Date(now).toISOString().slice(0, 10));
  }
  // ---------- jen pro správce na serveru (vps/ucet.sh) ----------
  addGold(name: string, amount: number): number | null {
    return this.store.atomic(() => {
      const row = this.store.byKey(nameKey(cleanAccountName(name)));
      if (!row) return null;
      const { profile, text } = loadProfile(row.profile, () => new Date(this.now()));
      profile.addGold(Math.max(-profile.gold, Math.floor(amount) || 0));
      this.store.setProfile(row.id, text(), row.battle, row.seen);
      return profile.gold;
    });
  }
  /** Hráč ztratil heslo i kód: správce mu vydá nový kód a stará přihlášení skončí */
  freshRecovery(name: string): string | null {
    const row = this.store.byKey(nameKey(cleanAccountName(name)));
    if (!row) return null;
    const code = newRecovery();
    this.store.setSecrets(row.id, row.pass, recoveryDigest(code));
    this.store.endAll(row.id);
    return code;
  }
  setAdmin(name: string, on: boolean): boolean {
    const row = this.store.byKey(nameKey(cleanAccountName(name)));
    if (row) this.store.setAdmin(row.id, on);
    return !!row;
  }
  /** Denní počty bitev pro přehled správce */
  get daybook() {
    return this.store;
  }
  count(): number {
    return this.store.count();
  }
}
