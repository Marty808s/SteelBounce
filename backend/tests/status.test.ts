// Stav serveru: počty, právo správce a zápis po dnech
import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Accounts } from "../accounts/accounts.js";
import { openStore } from "../accounts/store.js";
import { accountApi } from "../accounts/http.js";
import { Status, dayOf, type RoomView } from "../status.js";
import { verdict, serverBody } from "../../frontend/src/ui/ServerView.js";

const room = (v: Partial<RoomView>) => ({ view: () => ({ phase: "running", map: "zima", size: 2, coop: false, invite: false, humans: ["Pepa"], bots: 3, time: 65, ...v }) });

test("počty online: otevřené hry, bitvy a čekající", () => {
  const clock = { t: 1e12 };
  const s = new Status(() => clock.t);
  s.seen("aaaaaaaa1", "1.1.1.1");
  s.seen("aaaaaaaa1", "1.1.1.1");
  s.seen("aaaaaaaa2", "1.1.1.1");
  s.seen("x", "1.1.1.1");
  s.seen({ $ne: 1 }, "1.1.1.1");
  s.seen("aaaaaaaa3", "1.1.1.1");
  s.gone("aaaaaaaa3");
  assert.deepEqual(s.online(), { online: 2, battles: 0, waiting: 0 });
  s.rooms.add(room({ humans: ["A", "B", "C"] }));
  s.rooms.add(room({ phase: "lobby", humans: ["D"] }));
  s.rooms.add(room({ phase: "lobby", invite: true, humans: ["E"] }));
  assert.deepEqual(s.online(), { online: 5, battles: 1, waiting: 1 });
  s.rooms.clear();
  clock.t += 140_000;
  assert.equal(s.online().online, 0);
});
test("z jedné adresy se počet nedá nafouknout", () => {
  const s = new Status();
  for (let i = 0; i < 500; i++) s.seen(`falesny-${i}`, "2.2.2.2");
  assert.equal(s.online().online, 20);
});
test("bitvy se sčítají po dnech a mění se o půlnoci v Praze", () => {
  const clock = { t: Date.UTC(2027, 0, 5, 22, 30) };
  const s = new Status(() => clock.t);
  s.book = openStore(null);
  s.battleDone();
  s.battleDone();
  s.soloDone();
  s.seen("aaaaaaaa1", "1.1.1.1");
  s.closeMinute();
  clock.t += 36e5;
  assert.equal(dayOf(clock.t), "2027-01-06");
  s.battleDone();
  const o = s.overview();
  assert.deepEqual(o.days.map((d) => ({ ...d })), [{ day: "2027-01-06", battles: 1, solo: 0, peak: 0 }, { day: "2027-01-05", battles: 2, solo: 1, peak: 1 }]);
  assert.deepEqual({ ...o.totals }, { battles: 3, solo: 1 });
});
test("zaseknutí se zapíše s tím, kdo za něj může", () => {
  const s = new Status();
  s.load(5, 3);
  s.stalled(180, false);
  s.closeMinute();
  const o = s.overview();
  assert.equal(o.history[0]!.worst, 180);
  assert.equal(o.stalls[0]!.own, false);
  assert.equal(verdict(o)[0], "bad");
  assert.match(verdict(o)[1]!, /poskytovatele/);
});
test("měření pozná zdržení hlavního vlákna", async () => {
  const s = new Status();
  s.watch();
  await new Promise((r) => setTimeout(r, 200));
  const end = performance.now() + 250;
  while (performance.now() < end);
  await new Promise((r) => setTimeout(r, 100));
  const hit = s.overview().stalls.find((x) => x.ms >= 150);
  assert.ok(hit);
  assert.equal(hit.own, true);
});
test("přehled dostane jen správce, počty každý i bez šifrování", async () => {
  const store = openStore(null);
  const book = new Accounts(store);
  const s = new Status();
  s.book = book.daybook;
  s.rooms.add(room({ humans: ["<img src=x>"] }));
  const api = accountApi(book, { status: s });
  const server = createServer((req, res) => void api(req, res)).listen(0, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/`;
  const ask = async (path: string, token = "", headers = {}) => {
    const r = await fetch(url + path, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${token}`, ...headers }, body: '{"id":"aaaaaaaa1"}' });
    return { status: r.status, body: (await r.json()) as Record<string, never> };
  };
  try {
    const a = await book.register({ name: "Majitel", password: "tajne-heslo-1" });
    assert.equal(a.admin, false);
    assert.equal((await ask("prehled")).status, 401);
    assert.equal((await ask("prehled", a.token)).status, 403);
    assert.deepEqual((await ask("online", "", { "x-forwarded-proto": "http" })).body, { online: 1, battles: 1, waiting: 0 });
    assert.equal((await ask("prehled", a.token, { "x-forwarded-proto": "http" })).status, 403);
    assert.equal(book.setAdmin("nikdo", true), false);
    assert.equal(book.setAdmin("majitel", true), true);
    const ok = await ask("prehled", a.token);
    assert.equal(ok.status, 200);
    assert.equal((await ask("stav", a.token)).body.admin, true);
    assert.ok(!serverBody(ok.body).includes("<img"));
    book.setAdmin("Majitel", false);
    assert.equal((await ask("prehled", a.token)).status, 403);
    book.setAdmin("Majitel", true);
    await book.erase(a.token, "tajne-heslo-1");
    const b = await book.register({ name: "Majitel", password: "tajne-heslo-1" });
    assert.equal((await ask("prehled", b.token)).status, 403);
  } finally {
    server.close();
  }
});
test("dotaz na počty počká a odpoví hned po změně", async () => {
  const s = new Status();
  assert.deepEqual(await s.whenChanged(undefined), { online: 0, battles: 0, waiting: 0 });
  assert.deepEqual(await s.whenChanged("9/9/9"), { online: 0, battles: 0, waiting: 0 });
  const from = performance.now();
  const wait = Promise.all([s.whenChanged("0/0/0"), s.whenChanged("0/0/0")]);
  setTimeout(() => s.rooms.add(room({ phase: "lobby", humans: ["A"] })), 300);
  const keep = setInterval(() => {}, 50);
  const [a, b] = await wait;
  clearInterval(keep);
  assert.deepEqual([a, b], [{ online: 1, battles: 0, waiting: 1 }, { online: 1, battles: 0, waiting: 1 }]);
  const took = performance.now() - from;
  assert.ok(took > 280 && took < 1200, `${took}`);
});
