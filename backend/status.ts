// Stav serveru: kdo je online, kolik běží bitev, jak je počítač vytížený a kdy se zasekl.
// Veřejná je jen trojice čísel z online(), zbytek vidí jen účet označený jako správce.
import { cpus, freemem, totalmem, uptime } from "node:os";

/** Jak často se kontroluje, jestli server nestál, a od jakého zpoždění se to počítá jako zaseknutí (ms) */
const CHECK = 50;
const STALL = 50;
const CPU_EVERY = 5000;
/** Prohlížeč se hlásí každých 40 s, na pozadí nejméně jednou za minutu */
const HERE = 130_000;
const PER_ADDRESS = 20;
/** Jak dlouho smí dotaz čekat na změnu a kolik jich smí čekat naráz */
const WAIT = 10_000;
const MAX_WAITING = 3000;
const HISTORY = 180;
const LAST_STALLS = 12;

export type RoomView = { phase: string; map: string; size: number; coop: boolean; invite: boolean; humans: string[]; bots: number; time: number };
export type Day = { day: string; battles: number; solo: number; peak: number };
type Minute = { t: number; online: number; battles: number; cpu: number; game: number; worst: number; stalls: number };
type Stall = { t: number; ms: number; own: boolean };
/** Kam se zapisují denní počty; bez databáze se drží jen do restartu */
export type DayBook = { addDay: (day: string, battles: number, solo: number, online: number) => void; days: (limit: number) => Day[]; totals: () => { battles: number; solo: number }; count: () => number };

const keyOf = (v: { online: number; battles: number; waiting: number }): string => `${v.online}/${v.battles}/${v.waiting}`;
const dayFormat = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Prague", year: "numeric", month: "2-digit", day: "2-digit" });
export const dayOf = (now: number): string => dayFormat.format(now);

function cpuTimes(): { idle: number; all: number } {
  let idle = 0;
  let all = 0;
  for (const { times } of cpus()) {
    idle += times.idle;
    all += times.user + times.nice + times.sys + times.idle + times.irq;
  }
  return { idle, all };
}

export class Status {
  readonly rooms = new Set<{ view: () => RoomView }>();
  book: DayBook | null = null;
  private readonly here = new Map<string, { ip: string; until: number }>();
  private readonly history: Minute[] = [];
  private readonly stalls: Stall[] = [];
  private minute = { worst: 0, stalls: 0, cpu: 0, game: 0, n: 0 };
  private peak = 0;
  private readonly waiting = new Set<{ known: string; until: number; done: (v: ReturnType<Status["online"]>) => void }>();
  private look: ReturnType<typeof setInterval> | null = null;
  private cpu = 0;
  private game = 0;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly now: () => number = Date.now) {}

  /** Spustí měření zátěže a zasekávání */
  watch(): void {
    if (this.timer) return;
    let last = performance.now();
    let used = process.cpuUsage();
    let machine = cpuTimes();
    let game = process.cpuUsage();
    let since = last;
    let minute = last;
    this.timer = setInterval(() => {
      const t = performance.now();
      const spent = process.cpuUsage(used);
      used = process.cpuUsage();
      const late = t - last - CHECK;
      last = t;
      // když hra v té době sama počítala, je to její práce; jinak ji zastavil někdo zvenku
      if (late >= STALL) this.stalled(late, (spent.user + spent.system) / 1000 > late / 2);
      if (t - since < CPU_EVERY) return;
      const next = cpuTimes();
      const mine = process.cpuUsage(game);
      const all = next.all - machine.all;
      this.load(all > 0 ? 100 * (1 - (next.idle - machine.idle) / all) : 0, (mine.user + mine.system) / 10 / (t - since));
      machine = next;
      game = process.cpuUsage();
      since = t;
      if (t - minute >= 60_000) {
        minute = t;
        this.closeMinute();
      }
    }, CHECK);
    this.timer.unref();
  }

  stalled(ms: number, own: boolean): void {
    this.minute.stalls++;
    this.minute.worst = Math.max(this.minute.worst, ms);
    this.stalls.unshift({ t: this.now(), ms: Math.round(ms), own });
    this.stalls.length = Math.min(this.stalls.length, LAST_STALLS);
  }
  load(cpu: number, game: number): void {
    this.cpu = cpu;
    this.game = game;
    this.minute.cpu += cpu;
    this.minute.game += game;
    this.minute.n++;
  }
  closeMinute(): void {
    const m = this.minute;
    const { online, battles } = this.online();
    this.history.push({ t: this.now(), online, battles, cpu: Math.round(m.cpu / (m.n || 1)), game: Math.round(m.game / (m.n || 1)), worst: Math.round(m.worst), stalls: m.stalls });
    if (this.history.length > HISTORY) this.history.shift();
    this.minute = { worst: 0, stalls: 0, cpu: 0, game: 0, n: 0 };
    this.note(0, 0, Math.max(this.peak, online));
    this.peak = 0;
  }

  /** Prohlížeč se hlásí náhodným číslem, které platí do obnovení stránky a nikam se neukládá */
  seen(id: unknown, ip: string): void {
    if (typeof id !== "string" || !/^[\w-]{8,40}$/.test(id)) return;
    const now = this.now();
    let same = 0;
    for (const [key, h] of this.here) {
      if (h.until < now) this.here.delete(key);
      else if (h.ip === ip && key !== id) same++;
    }
    if (same >= PER_ADDRESS) return;
    this.here.set(id, { ip, until: now + HERE });
    this.peak = Math.max(this.peak, this.here.size);
  }
  gone(id: unknown): void {
    if (typeof id === "string") this.here.delete(id);
  }
  /** Čísla pro všechny hráče */
  online(): { online: number; battles: number; waiting: number } {
    const now = this.now();
    let open = 0;
    let playing = 0;
    let battles = 0;
    let waiting = 0;
    for (const h of this.here.values()) if (h.until >= now) open++;
    for (const room of this.rooms) {
      const v = room.view();
      playing += v.humans.length;
      if (v.phase === "running") battles++;
      else if (v.phase === "lobby" && !v.invite) waiting += v.humans.length;
    }
    return { online: Math.max(open, playing), battles, waiting };
  }

  /** Počká, až se čísla změní oproti `known`, nejdéle WAIT ms. Prohlížeč se tak nemusí ptát pořád dokola */
  whenChanged(known: unknown): Promise<ReturnType<Status["online"]>> {
    const now = this.online();
    if (typeof known !== "string" || known !== keyOf(now) || this.waiting.size >= MAX_WAITING) return Promise.resolve(now);
    return new Promise((done) => {
      this.waiting.add({ known, until: performance.now() + WAIT, done });
      if (this.look) return;
      this.look = setInterval(() => {
        const next = this.online();
        const key = keyOf(next);
        for (const w of this.waiting) {
          if (w.known === key && performance.now() < w.until) continue;
          this.waiting.delete(w);
          w.done(next);
        }
        if (this.waiting.size || !this.look) return;
        clearInterval(this.look);
        this.look = null;
      }, 400);
      this.look.unref();
    });
  }

  battleDone(): void {
    this.note(1, 0, 0);
  }
  soloDone(): void {
    this.note(0, 1, 0);
  }
  private note(battles: number, solo: number, online: number): void {
    if (!battles && !solo && !online) return;
    try {
      this.book?.addDay(dayOf(this.now()), battles, solo, online);
    } catch (error) {
      console.error("Počty se nezapsaly:", error);
    }
  }

  /** Všechno pro správce */
  overview() {
    return {
      ...this.online(),
      now: this.now(),
      rooms: [...this.rooms].map((r) => r.view()).slice(0, 60),
      cpu: Math.round(this.cpu),
      game: Math.round(this.game),
      cores: cpus().length,
      memory: { used: totalmem() - freemem(), all: totalmem(), game: process.memoryUsage.rss() },
      up: { game: Math.round(process.uptime()), machine: Math.round(uptime()) },
      stalls: this.stalls,
      history: this.history,
      accounts: this.book?.count() ?? 0,
      totals: this.book?.totals() ?? { battles: 0, solo: 0 },
      days: this.book?.days(14) ?? [],
    };
  }
}
export const status = new Status();
