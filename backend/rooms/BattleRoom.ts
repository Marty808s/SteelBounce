import { Room, type Client } from "colyseus";
import { Vector3 } from "three";
import { Match, TICK } from "../../frontend/src/game/Match.js";
import { sharedMapData } from "../../frontend/src/environment/MapData.js";
import { MAPS, getMap } from "../../frontend/src/environment/maps/index.js";
import { TREE, getTank, tierBand } from "../../frontend/src/tank/TankRegistry.js";
import { makeCommand } from "../../frontend/src/tank/TankSim.js";
import { DIFFICULTY } from "../../frontend/src/ai/AIController.js";
import { BattleState, TankState } from "./BattleState.js";
import { accounts } from "../accounts/index.js";
import { status, type RoomView } from "../status.js";

const MAX_TEAM = 4;
/** Kolikrát za sekundu se bitva spočítá a pošle její stav; mezi stavy si prohlížeč pohyb dopočítá */
const LOOP_HZ = 30;
/** Stav během bitvy posílá společný takt, ne časovač místnosti */
const BY_HAND = 2 ** 31 - 1;
const LOBBY_PATCH_HZ = 10;
/** Odpočet před bitvou, když je místnost plná nebo ji zakladatel spustí (sekundy) */
const START_WAIT = 5;
/** Rychlá hra: jak dlouho se čeká na lidi, než volná místa doplní počítač (sekundy) */
const FILL_WAIT = 30;
/** Jak dlouho má hráč po výpadku na návrat (sekundy) */
const RECONNECT_WAIT = 20;
/** Za jak dlouho po konci bitvy se místnost otevře pro odvetu (milisekundy) */
const RESET_WAIT = 3000;
/** Hotové zprávy: první tři slyší jen vlastní tým, zbylé všichni. Texty má prohlížeč ve svém jazyce. */
const SAY_COUNT = 6;
const SAY_TEAM = 3;
const NAMES = ["Havran", "Jestřáb", "Medvěd", "Kanec", "Zmije", "Vlk", "Sokol", "Jezevec", "Orel", "Krkavec", "Kuna", "Los"];
/** Bez písmen a číslic, které se pletou (O a 0, I a 1) */
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const usedCodes = new Set<string>();

type Config = { size?: number; map?: string; coop?: boolean; bots?: boolean; difficulty?: string };
type JoinOptions = Config & { name?: string; tank?: string; invite?: boolean; tier?: number; token?: string; tz?: number };
/** user = číslo účtu, 0 = hráč bez přihlášení; tz = posun jeho časového pásma kvůli denním úkolům */
type Auth = { name: string; tank: string; user: number; tz: number };
type CommandMessage = {
  seq?: number;
  throttle?: number;
  steer?: number;
  brake?: boolean;
  fire?: boolean;
  repair?: boolean;
  smoke?: boolean;
  shell?: number;
  flat?: boolean;
  aim?: { x: number; y: number; z: number } | null;
};

function newCode(): string {
  for (;;) {
    let code = "";
    for (let i = 0; i < 5; i++) code += LETTERS[Math.floor(Math.random() * LETTERS.length)];
    if (!usedCodes.has(code)) {
      usedCodes.add(code);
      return code;
    }
  }
}

function shuffled<T>(list: readonly T[]): T[] {
  return list.map((item) => [Math.random(), item] as const).sort((a, b) => a[0] - b[0]).map((pair) => pair[1]);
}

function cleanName(raw: unknown): string {
  return String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
}

function cleanTank(raw: unknown): string {
  try {
    return getTank(String(raw || "vosa")).id;
  } catch {
    return "vosa";
  }
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function packValue(value: unknown): unknown {
  if (value == null || typeof value !== "object") return value;
  if (typeof (value as { toArray?: unknown }).toArray === "function") {
    return (value as { toArray: () => number[] }).toArray();
  }
  if ("x" in value && "y" in value && "z" in value) {
    const v = value as { x: number; y: number; z: number };
    return [v.x, v.y, v.z];
  }
  return value;
}

function packEvent(event: Record<string, unknown>): Record<string, unknown> {
  const packed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) packed[key] = packValue(value);
  return packed;
}

/** Všechny bitvy jedou v jednom taktu: časovač pro každou zvlášť budil server zbytečně často, což je na sdíleném VPS drahé. */
const running = new Set<BattleRoom>();
let beat: ReturnType<typeof setInterval> | null = null;
function everyBeat(): void {
  for (const room of running) {
    try {
      room.beat();
    } catch (error) {
      console.error("Bitva spadla, místnost se zavírá:", error);
      running.delete(room);
      void room.disconnect();
    }
  }
}
function join(room: BattleRoom): void {
  running.add(room);
  beat ??= setInterval(everyBeat, Math.floor(1000 / LOOP_HZ));
}
function leave(room: BattleRoom): void {
  running.delete(room);
  if (!running.size && beat) {
    clearInterval(beat);
    beat = null;
  }
}

export class BattleRoom extends Room<{ state: BattleState }> {
  maxClients = 2;
  state = new BattleState();
  match: Match | null = null;
  commands = new Map<string, ReturnType<typeof makeCommand>>();
  acks = new Map<string, { seq: number; age: number; at: number }>();
  said = new Map<string, number[]>();
  /** Kdo je kdo: hráč v místnosti → účet */
  members = new Map<string, Auth>();
  /** Odeslaná měření odezvy: hráč → čas odeslání */
  pings = new Map<string, number>();
  acc = 0;
  last = 0;
  /** Zakladatel nechce čekat na zbylé hráče */
  early = false;
  /** Rychlá hra spojuje dvojice sousedních stupňů (1 a 2, 3 a 4, …); tady je ten nižší. 0 = bez omezení (pozvaní) */
  tier = 0;

  messages = {
    start: (client: Client) => {
      if (!this.#isHost(client) || !this.#canStart()) return;
      this.early = true;
      this.#updateLobby();
    },
    config: (client: Client, message: Config) => {
      if (!this.#isHost(client) || !this.state.invite) return;
      this.#configure(message);
      this.early = false;
      this.#updateLobby();
    },
    tank: (client: Client, tank: unknown) => {
      const player = this.state.players.get(client.sessionId);
      const next = cleanTank(tank);
      const user = this.members.get(client.sessionId)?.user;
      if (user && !accounts()?.owns(user, next)) return;
      if (this.state.phase === "lobby" && player && this.#fits(next)) player.tank = next;
    },
    /** Přestup do druhého týmu, když je tam místo */
    team: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (this.state.phase !== "lobby" || !player || this.state.coop) return;
      if (this.#humans().filter((p) => p.team === 1 - player.team).length >= this.state.size) return;
      player.team = 1 - player.team;
      this.early = false;
      this.#updateLobby();
    },
    /** Hráč zavřel výsledky a čeká na odvetu */
    ready: (client: Client) => {
      const player = this.state.players.get(client.sessionId);
      if (!player || player.ready) return;
      player.ready = true;
      if (this.state.phase === "lobby") this.#updateLobby();
    },
    pong: (client: Client) => {
      const sent = this.pings.get(client.sessionId);
      const player = this.state.players.get(client.sessionId);
      if (sent === undefined || !player) return;
      this.pings.delete(client.sessionId);
      const ms = clamp(performance.now() - sent, 1, 999);
      player.ping = Math.round(player.ping ? player.ping * 0.6 + ms * 0.4 : ms);
    },
    say: (client: Client, raw: unknown) => this.#say(client, Number(raw)),
    cmd: (client: Client, message: CommandMessage) => {
      if (this.state.phase !== "running" || !this.match) return;
      const cmd = makeCommand();
      cmd.throttle = clamp(Number(message?.throttle) || 0, -1, 1);
      cmd.steer = clamp(Number(message?.steer) || 0, -1, 1);
      cmd.brake = !!message?.brake;
      cmd.fire = !!message?.fire;
      cmd.repair = !!message?.repair;
      cmd.smoke = !!message?.smoke;
      cmd.shell = message?.shell ? 1 : 0;
      cmd.flat = !!message?.flat;
      if (message?.aim) cmd.aim = new Vector3(Number(message.aim.x) || 0, Number(message.aim.y) || 0, Number(message.aim.z) || 0);
      // stisk, podle kterého server ještě nepočítal, se novějším povelem nesmí ztratit
      const waiting = this.acks.get(client.sessionId)?.age === 0 ? this.commands.get(client.sessionId) : null;
      if (waiting?.fire) cmd.fire = true;
      if (waiting?.repair) cmd.repair = true;
      if (waiting?.smoke) cmd.smoke = true;
      this.commands.set(client.sessionId, cmd);
      this.acks.set(client.sessionId, { seq: Number(message?.seq) || 0, age: 0, at: performance.now() });
    },
  };

  onCreate(options: JoinOptions): void {
    this.roomId = this.state.code = newCode();
    this.state.invite = !!options?.invite;
    this.tier = this.state.invite ? 0 : tierBand(getTank(cleanTank(options?.tank)).tier);
    this.#configure(this.state.invite ? options : { size: options?.size, map: "random", bots: true, coop: false, difficulty: "veteran" });
    this.#newRound();
    status.rooms.add(this);
    if (this.state.invite) this.setPrivate(true);
    this.clock.setInterval(() => this.#second(), 1000);
    this.clock.setInterval(() => this.#ping(), 2000);
  }

  /** Pro přehled správce a počty online */
  view(): RoomView {
    const s = this.state;
    const humans = this.#humans().filter((p) => this.commands.has(p.id));
    return { phase: s.phase, map: s.mapId, size: s.size, coop: s.coop, invite: s.invite, humans: humans.map((p) => p.name), bots: s.players.size - this.#humans().length, time: Math.round(this.match?.time ?? 0) };
  }

  onDispose(): void {
    leave(this);
    status.rooms.delete(this);
    usedCodes.delete(this.state.code);
  }

  onAuth(_client: Client, options: JoinOptions): Auth {
    const user = options?.token ? accounts()?.who(options.token) : null;
    if (options?.token && !user) throw new Error("Přihlášení vypršelo. Přihlaste se znovu.");
    const name = user ? user.name : cleanName(options?.name);
    if (name.length < 2) throw new Error("Zadejte uživatelské jméno o délce 2 až 16 znaků.");
    const tank = cleanTank(options?.tank);
    if (!this.#fits(tank)) throw new Error("Server má novější verzi hry. Obnovte stránku klávesami Ctrl+F5.");
    if (user && !accounts()!.owns(user.id, tank)) throw new Error("Tenhle tank v garáži nemáte.");
    if (!user && accounts()?.nameTaken(name)) throw new Error("Tohle jméno patří hráči s účtem. Zvolte jiné, nebo se přihlaste.");
    return { name, tank, user: user?.id ?? 0, tz: Number(options?.tz) || 0 };
  }

  onJoin(client: Client): void {
    const auth = client.auth as Auth;
    this.members.set(client.sessionId, auth);
    const player = new TankState();
    player.id = client.sessionId;
    player.name = auth.name;
    player.tank = auth.tank;
    player.team = this.#smallerTeam();
    this.state.players.set(client.sessionId, player);
    this.commands.set(client.sessionId, makeCommand());
    if (this.state.phase === "lobby") this.#updateLobby();
  }

  /** Výpadek spojení: během bitvy tank zastaví a chvíli počká, jestli se hráč vrátí. */
  onDrop(client: Client): void {
    if (this.state.phase !== "running") {
      this.#remove(client.sessionId);
      return;
    }
    this.commands.set(client.sessionId, makeCommand());
    // Když se nevrátí včas, Colyseus zavolá onLeave.
    this.allowReconnection(client, RECONNECT_WAIT).catch(() => {});
  }

  onLeave(client: Client): void {
    this.#remove(client.sessionId);
  }

  /** Patří tank do dvojice stupňů, pro kterou je místnost? */
  #fits(tank: string): boolean {
    return !this.tier || tierBand(getTank(tank).tier) === this.tier;
  }

  #isHost(client: Client): boolean {
    return this.state.phase === "lobby" && client.sessionId === this.state.host;
  }

  #humans(): TankState[] {
    return [...this.state.players.values()].filter((player) => !player.bot);
  }

  #capacity(): number {
    return this.state.coop ? this.state.size : this.state.size * 2;
  }

  #smallerTeam(): number {
    if (this.state.coop) return 0;
    const humans = this.#humans();
    return humans.filter((p) => p.team === 0).length <= humans.filter((p) => p.team === 1).length ? 0 : 1;
  }

  /** Volby zakladatele; velikost nejde zmenšit pod počet hráčů, kteří už čekají. */
  #configure(c: Config): void {
    const s = this.state;
    const n = this.#humans().length;
    const split = s.coop && c?.coop === false; // konec společné hry: hráči se rozdělí proti sobě
    if (c?.coop !== undefined) s.coop = !!c.coop;
    if (c?.bots !== undefined) s.bots = !!c.bots;
    if (c?.difficulty !== undefined && Object.hasOwn(DIFFICULTY, c.difficulty)) s.difficulty = c.difficulty;
    if (c?.size !== undefined) s.size = clamp(Math.floor(Number(c.size)) || 1, 1, MAX_TEAM);
    if (n > MAX_TEAM) s.coop = false;
    while (this.#capacity() < n) s.size++;
    if (c?.map !== undefined) {
      const next = MAPS.some((m) => m.id === c.map) ? String(c.map) : "random";
      if (next !== s.mapChoice || !s.mapId) {
        s.mapChoice = next;
        this.#pickMap();
      }
    }
    if (s.coop) for (const player of this.#humans()) player.team = 0;
    else {
      if (split) this.#humans().forEach((player, i) => (player.team = i % 2));
      for (const player of this.#humans()) {
        if (this.#humans().filter((p) => p.team === player.team).length > s.size) player.team = 1 - player.team;
      }
    }
    this.#publish();
  }

  #publish(): void {
    const size = this.state.size;
    this.maxClients = this.#capacity();
    void this.setMatchmaking({ maxClients: this.maxClients, metadata: { size, tier: this.tier, mapId: this.state.mapId, phase: this.state.phase } });
    if (this.state.phase === "lobby" && this.clients.length < this.maxClients && this.locked) void this.unlock();
  }

  #pickMap(): void {
    const others = MAPS.filter((m) => m.id !== this.state.mapId);
    this.state.mapId = this.state.mapChoice === "random" ? (shuffled(others)[0] ?? MAPS[0]).id : this.state.mapChoice;
  }

  /** Připraví místnost na další bitvu. */
  #newRound(): void {
    this.match = null;
    for (const id of this.members.keys()) if (!this.commands.has(id)) this.members.delete(id);
    this.acks.clear();
    this.early = false;
    for (const [id, player] of [...this.state.players.entries()]) {
      if (player.bot || !this.commands.has(id)) this.state.players.delete(id);
      else player.ready = false;
    }
    if (this.state.round > 0 && this.state.mapChoice === "random") this.#pickMap();
    this.state.seed = (Math.random() * 1e9) | 0;
    this.state.matchState = "running";
    this.state.winnerTeam = -1;
    this.state.phase = "lobby";
    this.state.wait = this.state.invite ? 0 : FILL_WAIT;
    leave(this);
    this.patchRate = 1000 / LOBBY_PATCH_HZ;
    this.#publish();
    this.#updateLobby();
  }

  #remove(id: string): void {
    this.pings.delete(id);
    this.commands.delete(id);
    this.said.delete(id);
    const tank = this.match?.byId.get(id);
    if (tank?.alive) {
      tank.alive = false;
      tank.hp = 0;
    }
    if (this.state.phase === "lobby" && this.state.players.delete(id)) {
      this.early = false;
      this.#updateLobby();
    }
  }

  /** Je kdo proti komu? */
  #canStart(): boolean {
    const humans = this.#humans();
    if (!humans.length) return false;
    return this.state.coop || this.state.bots || (humans.some((p) => p.team === 0) && humans.some((p) => p.team === 1));
  }

  /** Určí zakladatele a podle obsazení spustí nebo zruší odpočet. */
  #updateLobby(): void {
    const humans = this.#humans();
    if (!humans.some((p) => p.id === this.state.host)) this.state.host = humans[0]?.id ?? "";
    // plná místnost pozvaných čeká na zakladatele, rychlá hra se rozjede sama
    const full = humans.length >= this.#capacity() && humans.every((p) => p.ready);
    const go = this.#canStart() && (this.early || (full && !this.state.invite));
    if (!go) this.state.countdown = 0;
    else if (!this.state.countdown) this.state.countdown = START_WAIT;
  }

  /** Změří odezvu hráčů. Komu minulé měření ještě nedorazilo, tomu se nové neposílá, dokud nevyprší. */
  #ping(): void {
    const now = performance.now();
    for (const client of this.clients) {
      const sent = this.pings.get(client.sessionId);
      if (sent !== undefined && now - sent < 5000) continue;
      this.pings.set(client.sessionId, now);
      client.send("ping");
    }
  }

  /** Jednou za sekundu v čekárně */
  #second(): void {
    if (this.state.phase !== "lobby") return;
    if (this.state.countdown > 0) {
      this.state.countdown--;
      if (this.state.countdown === 0) this.#begin();
      return;
    }
    if (this.state.invite || !this.#humans().some((p) => p.ready)) return;
    this.state.wait = Math.max(0, this.state.wait - 1);
    if (this.state.wait === 0) {
      this.early = true;
      this.#updateLobby();
    }
  }

  /** Hotová zpráva: nejvýš tři za pět sekund. Tanky řízené počítačem na ni reagují. */
  #say(client: Client, k: number): void {
    const from = this.match?.byId.get(client.sessionId);
    if (this.state.phase !== "running" || !this.match || !from || !Number.isInteger(k) || k < 0 || k >= SAY_COUNT) return;
    const now = Date.now();
    const recent = (this.said.get(client.sessionId) ?? []).filter((t) => now - t < 5000);
    if (recent.length >= 3) return;
    this.said.set(client.sessionId, [...recent, now]);
    if (from.alive && k === 0) this.match.rally("follow", from);
    if (from.alive && k === 1) this.match.rally("attack", from);
    if (from.alive && k === 2) this.match.rally("hold", from);
    for (const other of this.clients) {
      if (k >= SAY_TEAM || this.state.players.get(other.sessionId)?.team === from.team) other.send("say", { id: from.id, k });
    }
  }

  /** Volná místa obsadí tanky řízené počítačem, podobně silné jako tanky hráčů. */
  #addBots(): void {
    const s = this.state;
    const humans = this.#humans();
    const tier = Math.round(humans.reduce((sum, p) => sum + getTank(p.tank).tier, 0) / humans.length);
    const pools = new Map<number, ReturnType<typeof getTank>[]>();
    const poolOf = (k: number) => pools.get(k) ?? pools.set(k, shuffled(TREE.filter((t) => t.tier === k && t.type !== "spg"))).get(k)!;
    const added: { row: TankState; tier: number }[] = [];
    const names = shuffled(NAMES.filter((name) => !humans.some((p) => p.name === name)));
    let n = 0;
    for (const team of [0, 1]) {
      const fill = s.bots || (s.coop && team === 1);
      if (!fill) continue;
      for (let i = humans.filter((p) => p.team === team).length; i < s.size; i++, n++) {
        const row = new TankState();
        row.id = `bot${n}`;
        row.bot = true;
        row.team = team;
        row.name = names[n % names.length] ?? `Bot ${n + 1}`;
        added.push({ row, tier });
      }
    }
    // Rychlá hra míchá dva sousední stupně: komu chybí silnější hráč, dostane silnější posádku počítače
    if (this.tier) {
      const sum = (team: number) => humans.filter((p) => p.team === team).reduce((a, p) => a + getTank(p.tank).tier, 0) + added.filter((b) => b.row.team === team).reduce((a, b) => a + b.tier, 0);
      for (let i = 0; i < 16; i++) {
        const gap = sum(0) - sum(1), weak = gap > 0 ? 1 : 0;
        if (!gap) break;
        const up = added.find((b) => b.row.team === weak && b.tier === this.tier), down = added.find((b) => b.row.team !== weak && b.tier > this.tier);
        if (up) up.tier++;
        else if (down) down.tier--;
        else break;
      }
    }
    added.forEach(({ row, tier: k }, i) => {
      const pool = poolOf(k);
      row.tank = (pool[i % pool.length] ?? getTank("vosa")).id;
      s.players.set(row.id, row);
    });
  }

  #begin(): void {
    if (this.state.phase !== "lobby" || this.match) return;
    if (!this.#canStart()) {
      this.early = false;
      this.#updateLobby();
      return;
    }
    void this.lock();
    this.#addBots();
    const s = this.state;
    const rows = [...s.players.values()];
    const scale = DIFFICULTY[s.difficulty as keyof typeof DIFFICULTY].damage;
    this.match = new Match({
      map: sharedMapData(getMap(s.mapId)),
      humans: rows.filter((p) => !p.bot).map((p) => ({ id: p.id, tank: p.tank, name: p.name, team: p.team })),
      // ve společné hře počítač na nižší obtížnosti ubírá méně, v boji týmů platí pro všechny stejná pravidla
      crews: rows.filter((p) => p.bot).map((p) => ({ id: p.id, tank: p.tank, name: p.name, team: p.team, scale: s.coop && p.team === 1 ? scale : 1 })),
      enemies: 0,
      allies: 0,
      mode: "pvp",
      difficulty: s.difficulty,
      seed: s.seed,
    });
    s.round++;
    s.phase = "running";
    this.#publish();
    this.#sync();
    this.acc = 0;
    this.last = performance.now();
    this.patchRate = BY_HAND;
    join(this);
  }

  /** Jeden takt: výpočet, události a hned za nimi stav */
  beat(): void {
    const now = performance.now();
    const passed = now - this.last;
    this.last = now;
    this.#tick(passed);
    this.broadcastPatch();
  }

  /** Časovač serveru není přesný (hlavně na Windows), proto se počítá podle skutečně uplynulého času. */
  #tick(ms: number): void {
    if (!this.match || this.state.phase !== "running") return;
    this.acc = Math.min(this.acc + ms / 1000, 0.25);
    while (this.acc >= TICK && this.match.state === "running") {
      this.acc -= TICK;
      this.match.step(this.commands, TICK);
      for (const ack of this.acks.values()) ack.age += TICK;
    }
    const events = this.match.drain();
    if (events.length) this.broadcast("events", { t: this.match.time, list: events.map((event) => packEvent(event as Record<string, unknown>)) });
    this.#sync();
    if (this.match.state !== "running") {
      this.state.phase = "ended";
      this.#payOut();
      status.battleDone();
      this.clock.setTimeout(() => this.#newRound(), RESET_WAIT);
    }
  }

  /** Odměny přihlášeným hráčům za právě skončenou bitvu, podle čísel serveru */
  #payOut(): void {
    const match = this.match;
    const book = accounts();
    if (!match || !book) return;
    for (const tank of match.tanks) {
      const member = this.members.get(tank.id);
      if (!member?.user) continue;
      if (!this.commands.has(tank.id) && !tank.stats.damage) continue; // hned odešel a nic neudělal
      try {
        const won = match.winnerTeam === tank.team && match.state !== "draw";
        const state = match.state === "draw" ? "draw" : won ? "won" : "lost";
        const paid = book.reward(member.user, tank.config.id, { stats: tank.stats, state, reason: match.reason, hp: tank.alive ? tank.hp / tank.maxHp : 0, difficulty: null }, member.tz);
        if (paid) this.clients.find((c) => c.sessionId === tank.id)?.send("odmena", paid);
      } catch (error) {
        console.error("Odměna se nezapsala:", error);
      }
    }
  }

  #sync(): void {
    if (!this.match) return;
    this.state.time = this.match.time;
    this.state.matchState = this.match.state;
    this.state.reason = this.match.reason ?? "";
    this.state.winnerTeam = this.match.winnerTeam ?? -1;

    for (const tank of this.match.tanks) {
      const row = this.state.players.get(tank.id);
      if (!row) continue;
      row.x = tank.pos.x;
      row.y = tank.pos.y;
      row.z = tank.pos.z;
      row.qx = tank.quat.x;
      row.qy = tank.quat.y;
      row.qz = tank.quat.z;
      row.qw = tank.quat.w;
      row.yaw = tank.yaw;
      row.speed = tank.speed;
      row.turretYaw = tank.turretYaw;
      row.gunPitch = tank.gunPitch;
      row.hp = tank.hp;
      row.maxHp = tank.maxHp;
      row.reload = tank.reload;
      row.shell = tank.shell;
      row.alive = tank.alive;
      row.track = tank.modules.track;
      row.engine = tank.modules.engine;
      row.gun = tank.modules.gun;
      row.side = tank.brokenSide;
      row.cooldown = tank.repairCooldown;
      row.kills = tank.stats.kills;
      row.damage = Math.round(tank.stats.damage);
      const ack = this.acks.get(tank.id);
      row.ack = ack?.seq ?? 0;
      // skutečné stáří povelu v okamžiku tohohle stavu; počítat ho po dávkách kroků by kolísalo o celý takt
      row.ackAge = ack ? (this.last - ack.at) / 1000 - this.acc : 0;
    }
  }
}
