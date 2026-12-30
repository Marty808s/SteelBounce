// Adresy /api/... pro účty. Kontroluje velikost, počet pokusů a převádí chyby na odpovědi.
import type { IncomingMessage, ServerResponse } from "node:http";
import { AccountError, type Accounts } from "./accounts.js";
import type { Status } from "../status.js";

const MAX_BODY = 64 * 1024;
const TOO_MANY = "many";

/** Počítadlo pokusů: nejvýš `max` za `ms` na jeden klíč */
class Limit {
  private readonly hits = new Map<string, { n: number; until: number }>();
  constructor(private readonly max: number, private readonly ms: number) {}
  hit(key: string): void {
    const now = Date.now();
    if (this.hits.size > 20_000) for (const [k, h] of this.hits) if (h.until < now) this.hits.delete(k);
    const h = this.hits.get(key);
    if (!h || h.until < now) {
      this.hits.set(key, { n: 1, until: now + this.ms });
      return;
    }
    if (++h.n > this.max) throw new AccountError(TOO_MANY, 429);
  }
}

/** Skutečná adresa hráče: před serverem stojí nginx na stejném počítači a připisuje ji na konec hlavičky */
export function addressOf(req: IncomingMessage): string {
  const direct = req.socket.remoteAddress ?? "?";
  if (!/^(::ffff:)?127\.|^::1$/.test(direct)) return direct;
  return String(req.headers["x-forwarded-for"] ?? "").split(",").at(-1)?.trim() || direct;
}

async function readJson(req: IncomingMessage & { body?: unknown }): Promise<Record<string, unknown>> {
  let raw: unknown = req.body;
  if (raw === undefined) {
    const parts: Buffer[] = [];
    let size = 0;
    for await (const part of req) {
      size += (part as Buffer).length;
      if (size > MAX_BODY) throw new AccountError("request", 413);
      parts.push(part as Buffer);
    }
    raw = Buffer.concat(parts).toString("utf8") || "{}";
  }
  try {
    const body = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (body && typeof body === "object" && !Array.isArray(body)) return body;
  } catch {
    /* níž */
  }
  throw new AccountError("request");
}

type Route = (body: Record<string, unknown>, token: string, ip: string) => unknown;

export function accountApi(accounts: Accounts, { dev = false, status = null as Status | null } = {}) {
  const register = new Limit(12, 36e5);
  const guess = new Limit(40, 10 * 60_000);
  const perName = new Limit(10, 10 * 60_000);
  const busy = new Limit(240, 60_000);
  // počty online se ptají častěji a ve škole může být za jednou adresou víc hráčů; nesmí jim to ubrat pokusy pro účty
  const often = new Limit(1500, 60_000);
  const tryName = (body: Record<string, unknown>, ip: string): void => {
    guess.hit(ip);
    perName.hit(`${ip}/${String(body.name ?? "").slice(0, 40).toLowerCase()}`);
  };
  const routes: Record<string, Route> = {
    registrace: (body, _token, ip) => {
      register.hit(ip);
      return accounts.register(body);
    },
    prihlaseni: (body, _token, ip) => {
      tryName(body, ip);
      return accounts.signIn(body);
    },
    obnova: (body, _token, ip) => {
      tryName(body, ip);
      return accounts.recover(body);
    },
    // kolik lidí hraje; bez přihlášení, proto jen počty
    online: (body, _token, ip) => {
      if (body.off) status?.gone(body.id);
      else status?.seen(body.id, ip);
      return status?.whenChanged(body.known) ?? {};
    },
    prehled: (_body, token) => {
      accounts.needAdmin(token);
      return status?.overview() ?? {};
    },
    stav: (_body, token) => accounts.state(token),
    akce: (body, token) => accounts.act(token, body.list, body.tz),
    odhlaseni: (_body, token) => {
      accounts.signOut(token);
      return {};
    },
    heslo: (body, token, ip) => {
      guess.hit(ip);
      return accounts.changePassword(token, body);
    },
    smazani: async (body, token, ip) => {
      guess.hit(ip);
      await accounts.erase(token, body.password);
      return {};
    },
  };

  return async (req: IncomingMessage & { body?: unknown }, res: ServerResponse): Promise<void> => {
    const send = (status: number, data: unknown): void => {
      res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
      res.end(JSON.stringify(data));
    };
    const origin = req.headers.origin;
    // při vývoji běží hra na jiném portu než server; na ostrém serveru je všechno na jedné adrese
    if (dev && origin && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
      res.setHeader("access-control-allow-origin", origin);
      res.setHeader("access-control-allow-headers", "content-type, authorization");
      if (req.method === "OPTIONS") {
        res.writeHead(204);
        res.end();
        return;
      }
    }
    try {
      const name = (req.url ?? "").split("?")[0]!.split("/").filter(Boolean).at(-1) ?? "";
      const route = Object.hasOwn(routes, name) ? routes[name] : undefined;
      if (!route) throw new AccountError("request", 404);
      if (req.method !== "POST" || !String(req.headers["content-type"] ?? "").startsWith("application/json")) throw new AccountError("request", 405);
      // stará adresa http://IP nemá šifrování, heslo by šlo po cestě přečíst
      if (!dev && name !== "online" && req.headers["x-forwarded-proto"] === "http") throw new AccountError("off", 403);
      const ip = addressOf(req);
      (name === "online" ? often : busy).hit(ip);
      const token = /^Bearer (\S+)$/.exec(req.headers.authorization ?? "")?.[1] ?? "";
      send(200, await route(await readJson(req), token, ip));
    } catch (error) {
      if (error instanceof AccountError) send(error.status, { error: error.code });
      else {
        console.error("Účty:", error);
        send(500, { error: "server" });
      }
    }
  };
}
