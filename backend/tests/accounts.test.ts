// Účty: hesla, záchranný kód, nákupy a odměny. Spuštění: npm test -w backend
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { Accounts, AccountError, nameKey } from "../accounts/accounts.js";
import { openStore } from "../accounts/store.js";
import { accountApi } from "../accounts/http.js";
import { playerClock } from "../accounts/progress.js";

type P = { credits: number; gold: number; tanks: Record<string, { xp: number; up: Record<string, number> }>; trained: boolean; campaign: Record<string, number> };
const make = () => {
  const clock = { t: Date.UTC(2027, 0, 5, 12) };
  return { clock, book: new Accounts(openStore(null), () => clock.t) };
};
const fails = (code: string) => (error: unknown) => error instanceof AccountError && error.code === code;
let n = 0;
const action = (type: string, rest: object = {}) => ({ id: `akce-${String(++n).padStart(6, "0")}`, type, ...rest });

test("registrace, přihlášení a špatné heslo", async () => {
  const { book } = make();
  const a = await book.register({ name: "Žlutý Kůň", password: "tajne-heslo-1" });
  assert.match(a.recovery!, /^([A-Z2-9]{5}-){3}[A-Z2-9]{5}$/);
  assert.equal(book.who(a.token)?.name, "Žlutý Kůň");
  const b = await book.signIn({ name: "zluty kun", password: "tajne-heslo-1" });
  assert.equal(b.name, "Žlutý Kůň");
  assert.notEqual(a.token, b.token);
  await assert.rejects(book.signIn({ name: "Žlutý Kůň", password: "tajne-heslo-2" }), fails("login"));
  await assert.rejects(book.signIn({ name: "Nikdo", password: "tajne-heslo-1" }), fails("login"));
  await assert.rejects(book.signIn({ name: { $ne: 1 }, password: ["x"] }), fails("login"));
  await assert.rejects(book.register({ name: "ZLUTY_KUN", password: "jine-heslo-99" }), fails("taken"));
  book.signOut(b.token);
  assert.equal(book.who(b.token), null);
  assert.ok(book.who(a.token));
});
test("jména a hesla, která neprojdou", async () => {
  const { book } = make();
  for (const name of ["ab", "", "<script>", "a".repeat(17), " _x", "jméno'; DROP", 5, null]) await assert.rejects(book.register({ name, password: "tajne-heslo-1" }), fails("name"), String(name));
  await assert.rejects(book.register({ name: "Admin", password: "tajne-heslo-1" }), fails("taken"));
  for (const password of ["krátké", 12345678, undefined, "x".repeat(201)]) await assert.rejects(book.register({ name: "Pepa", password }), fails("password"));
  for (const password of ["Password", "aaaaaaaaaa", "pepa pepa"]) await assert.rejects(book.register({ name: "pepapepa", password }), fails("weak"), password);
  assert.equal(nameKey("Ďas-1"), nameKey("das 1"));
});
test("současná registrace stejného jména projde jen jednou", async () => {
  const { book } = make();
  const all = await Promise.allSettled([1, 2, 3].map(() => book.register({ name: "Rychlý", password: "tajne-heslo-1" })));
  assert.equal(all.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(book.count(), 1);
});
test("záchranný kód nastaví nové heslo, podruhé už neplatí a odhlásí ostatní", async () => {
  const { book } = make();
  const a = await book.register({ name: "Tonda", password: "stare-heslo-1" });
  await assert.rejects(book.recover({ name: "Tonda", recovery: "AAAAA-AAAAA-AAAAA-AAAAA", password: "nove-heslo-22" }), fails("recovery"));
  await assert.rejects(book.recover({ name: "Tonda", recovery: "", password: "nove-heslo-22" }), fails("recovery"));
  const b = await book.recover({ name: "tonda", recovery: a.recovery!.toLowerCase().replaceAll("-", " "), password: "nove-heslo-22" });
  assert.equal(book.who(a.token), null);
  assert.ok(book.who(b.token));
  assert.notEqual(b.recovery, a.recovery);
  await assert.rejects(book.recover({ name: "Tonda", recovery: a.recovery, password: "nove-heslo-33" }), fails("recovery"));
  await assert.rejects(book.signIn({ name: "Tonda", password: "stare-heslo-1" }), fails("login"));
  await book.signIn({ name: "Tonda", password: "nove-heslo-22" });
  const c = await book.changePassword(b.token, { password: "nove-heslo-22", next: "treti-heslo-3" });
  assert.equal(book.who(b.token), null);
  await assert.rejects(book.changePassword(c.token, { password: "spatne", next: "ctvrte-heslo-4" }), fails("wrong"));
  await assert.rejects(book.erase(c.token, "spatne"), fails("wrong"));
  await book.erase(c.token, "treti-heslo-3");
  assert.equal(book.count(), 0);
  assert.equal(book.who(c.token), null);
  await book.register({ name: "Tonda", password: "uplne-nove-1" });
});
test("přihlášení vyprší po 90 dnech bez hraní", async () => {
  const { book, clock } = make();
  const a = await book.register({ name: "Tonda", password: "stare-heslo-1" });
  clock.t += 80 * 864e5;
  assert.ok(book.who(a.token));
  clock.t += 80 * 864e5;
  assert.ok(book.who(a.token), "používání platnost prodlouží");
  clock.t += 91 * 864e5;
  assert.equal(book.who(a.token), null);
});
test("postup z prohlížeče: chrom a prémiové tanky se nepřenesou, zbytek má strop", async () => {
  const { book } = make();
  const a = await book.register({ name: "Podvodník", password: "tajne-heslo-1", progress: { credits: 9e15, gold: 1e6, tanks: { rys: { xp: 9e9, up: { gun: 2 } }, jantar: { xp: 5, up: {} }, neznamy: {} }, camos: ["winter", "x"] } });
  const p = a.profile as P;
  assert.equal(p.gold, 0);
  assert.equal(p.credits, 500_000);
  assert.ok(p.tanks.rys && p.tanks.rys.xp < 50_000 && p.tanks.rys.up.gun === 2);
  assert.ok(!p.tanks.jantar && !p.tanks.neznamy && p.tanks.vosa);
  for (const progress of [undefined, "text", [], { tanks: 5, credits: "NaN", missions: { active: "x" } }]) {
    const q = (await book.register({ name: `Hráč ${++n}`, password: "tajne-heslo-1", progress })).profile as P;
    assert.equal(q.credits, 3000);
  }
});
test("nákupy počítá server a stejnou akci neprovede dvakrát", async () => {
  const { book } = make();
  const { token } = await book.register({ name: "Kupec", password: "tajne-heslo-1", progress: { credits: 20_000, tanks: { vosa: { xp: 1e6, up: {} } } } });
  const buy = action("buyTank", { tank: "rys" });
  let r = book.act(token, [buy, action("buyTank", { tank: "hradba" }), action("buyTank", { tank: "__proto__" }), action("nesmysl"), action("buyUpgrade", { tank: "vosa", part: "constructor" }), action("addGold", { n: 5000 })], 0);
  assert.deepEqual(r.results.map((x) => x.ok), [true, false, false, false, false, false]);
  assert.equal((r.profile as P).credits, 14_500);
  r = book.act(token, [buy], 0);
  assert.equal(r.results[0]!.ok, true);
  assert.equal((r.profile as P).credits, 14_500);
  assert.equal((r.profile as P).gold, 0);
  r = book.act(token, [action("training"), action("training")], 0);
  assert.equal((r.profile as P).credits, 19_500);
  for (const list of [null, {}, [{}], [{ id: "x", type: "reset" }], Array.from({ length: 41 }, () => action("reset"))]) assert.throws(() => book.act(token, list, 0), fails("request"));
  assert.throws(() => book.act("spatny-klic-spatny-klic", [], 0), fails("session"));
  assert.equal(book.addGold("kupec", 3000), 3000);
  r = book.act(token, [action("buyTank", { tank: "jantar" })], 0);
  assert.equal(r.results[0]!.ok, true);
  assert.equal((r.profile as P).gold, 200);
});
test("odměna: jen za bitvu, která začala, jednou a v mezích možností", async () => {
  const { book, clock } = make();
  const { token } = await book.register({ name: "Střelec", password: "tajne-heslo-1" });
  const stats = { kills: 1e9, damage: 1e12, shots: 1e9, pens: 1e9, capture: 1e9 };
  assert.equal(book.act(token, [action("reward", { battle: "akce-000000", stats, state: "won" })], 0).results[0]!.ok, false);
  const start = action("start", { tank: "vosa", difficulty: "elite" });
  assert.equal(book.act(token, [start, action("reward", { battle: start.id, stats, state: "won" })], 0).results[1]!.ok, false, "hned po začátku ne");
  clock.t += 120_000;
  const r = book.act(token, [action("reward", { battle: start.id, stats, state: "won", hp: 1 }), action("reward", { battle: start.id, stats, state: "won", hp: 1 })], 0);
  assert.deepEqual(r.results.map((x) => x.ok), [true, false]);
  assert.ok((r.profile as P).credits < 60_000, String((r.profile as P).credits));
  assert.equal(book.act(token, [action("start", { tank: "hradba" })], 0).results[0]!.ok, false, "cizí tank");
  assert.equal(book.act(token, [action("start", { tank: "vosa", mission: "neexistuje", difficulty: "x" })], 0).results[0]!.ok, true);
});
test("kampaň: mise se nedají přeskočit", async () => {
  const { CAMPAIGN } = await import("../../frontend/src/game/campaign.js");
  const { book, clock } = make();
  const { token } = await book.register({ name: "Kapitán", password: "tajne-heslo-1" });
  assert.equal(book.act(token, [action("start", { tank: "vosa", mission: CAMPAIGN[3]!.id })], 0).results[0]!.ok, false);
  const s = action("start", { tank: "vosa", mission: CAMPAIGN[0]!.id });
  book.act(token, [s], 0);
  clock.t += 90_000;
  const r = book.act(token, [action("reward", { battle: s.id, stats: {}, state: "won", stars: 1 })], 0);
  assert.equal((r.profile as P).campaign[CAMPAIGN[0]!.id], 1);
});
test("online odměna a vlastnictví tanku", async () => {
  const { book } = make();
  const a = await book.register({ name: "Online", password: "tajne-heslo-1" });
  const id = book.who(a.token)!.id;
  assert.ok(book.owns(id, "vosa") && !book.owns(id, "hradba") && !book.owns(999, "vosa"));
  const paid = book.reward(id, "vosa", { stats: { damage: 900, kills: 2, capture: 0, shots: 9, pens: 8, bounced: 0 }, state: "won", reason: "destroy", hp: 0.5, difficulty: null }, 0)!;
  assert.ok((paid.profile as P).credits > 4000);
  assert.deepEqual((book.state(a.token).profile as P).credits, (paid.profile as P).credits);
  assert.ok(book.nameTaken("ONLINE") && !book.nameTaken("Offline"));
});
test("hodiny hráče: půlnoc podle jeho pásma", () => {
  const t = Date.UTC(2027, 0, 5, 23, 30);
  assert.equal(playerClock(t, -60)().getDate(), 6);
  assert.equal(playerClock(t, 300)().getDate(), 5);
  assert.equal(playerClock(t, -60)().getHours(), 0);
  assert.ok(Number.isFinite(+playerClock(t, "x")()));
});
test("soubor: hesla v něm nejsou čitelná a zálohy se střídají", async () => {
  const dir = mkdtempSync(join(tmpdir(), "ucty-"));
  const clock = { t: Date.UTC(2027, 0, 1) };
  const store = openStore(dir);
  const book = new Accounts(store, () => clock.t);
  const a = await book.register({ name: "Tajný", password: "velmi-tajne-heslo" });
  for (let i = 0; i < 20; i++) {
    book.upkeep();
    book.upkeep();
    clock.t += 864e5;
  }
  const files = readdirSync(join(dir, "zalohy")).sort();
  assert.equal(files.length, 14);
  assert.equal(files.at(-1), "ucty-2027-01-20.db");
  const raw = readFileSync(join(dir, "zalohy", files.at(-1)!)).toString("latin1");
  for (const secret of ["velmi-tajne-heslo", a.token, a.recovery!, a.recovery!.replaceAll("-", "")]) assert.ok(!raw.includes(secret));
  store.close();
  const again = new Accounts(openStore(dir), () => clock.t);
  assert.equal(again.who(a.token)?.name, "Tajný");
});
test("web: adresy, příliš mnoho pokusů a velké zprávy", async () => {
  const { book } = make();
  const api = accountApi(book);
  const server = createServer((req, res) => void api(req, res));
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`;
  const post = async (path: string, body: unknown, headers: Record<string, string> = {}) => {
    const r = await fetch(url + path, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
    return { status: r.status, data: (await r.json()) as Record<string, any> };
  };
  const a = await post("registrace", { name: "Webař", password: "tajne-heslo-1" });
  assert.equal(a.status, 200);
  const auth = { authorization: `Bearer ${a.data.token}` };
  assert.equal((await post("stav", {}, auth)).data.name, "Webař");
  assert.equal((await post("stav", {})).status, 401);
  assert.equal((await post("toString", {})).status, 404);
  assert.equal((await post("stav", "{špatně", auth)).status, 400);
  assert.equal((await post("stav", { x: "y".repeat(70_000) }, auth)).status, 413);
  assert.equal((await fetch(`${url}stav`)).status, 405);
  assert.deepEqual((await post("prihlaseni", { name: "Webař", password: "tajne-heslo-1" }, { "x-forwarded-proto": "http" })).data, { error: "off" });
  let last = 0;
  for (let i = 0; i < 11; i++) last = (await post("prihlaseni", { name: "Webař", password: "spatne-heslo" }, { "x-forwarded-for": "1.2.3.4, 9.9.9.9" })).status;
  assert.equal(last, 429);
  assert.equal((await post("prihlaseni", { name: "Webař", password: "tajne-heslo-1" }, { "x-forwarded-for": "9.9.9.9, 5.5.5.5" })).status, 200, "jiná adresa se přihlásí");
  server.close();
});
