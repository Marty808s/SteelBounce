// Databáze účtů: jeden soubor SQLite. Hesla ani záchranné kódy se v něm v čitelné podobě neukládají.
import { DatabaseSync } from "node:sqlite";
import { existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

const KEEP_BACKUPS = 14;

export type User = { id: number; name: string; pass: string; recovery: string; profile: string; battle: string | null; created: number; seen: number };

export function openStore(dir: string | null) {
  if (dir) mkdirSync(dir, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(dir ? join(dir, "ucty.db") : ":memory:");
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL, key TEXT NOT NULL UNIQUE, pass TEXT NOT NULL, recovery TEXT NOT NULL,
      profile TEXT NOT NULL, battle TEXT, created INTEGER NOT NULL, seen INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, seen INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user);
    CREATE TABLE IF NOT EXISTS actions (
      user INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, id TEXT NOT NULL, result TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (user, id)
    );
  `);
  const q = {
    byKey: db.prepare("SELECT * FROM users WHERE key = ?"),
    byId: db.prepare("SELECT * FROM users WHERE id = ?"),
    add: db.prepare("INSERT INTO users (name, key, pass, recovery, profile, created, seen) VALUES (?, ?, ?, ?, ?, ?, ?)"),
    secrets: db.prepare("UPDATE users SET pass = ?, recovery = ? WHERE id = ?"),
    profile: db.prepare("UPDATE users SET profile = ?, battle = ?, seen = ? WHERE id = ?"),
    remove: db.prepare("DELETE FROM users WHERE id = ?"),
    session: db.prepare("SELECT user, seen FROM sessions WHERE token = ?"),
    addSession: db.prepare("INSERT INTO sessions (token, user, seen) VALUES (?, ?, ?)"),
    touch: db.prepare("UPDATE sessions SET seen = ? WHERE token = ?"),
    endSession: db.prepare("DELETE FROM sessions WHERE token = ?"),
    endAll: db.prepare("DELETE FROM sessions WHERE user = ?"),
    oldSessions: db.prepare("DELETE FROM sessions WHERE seen < ?"),
    action: db.prepare("SELECT result FROM actions WHERE user = ? AND id = ?"),
    addAction: db.prepare("INSERT INTO actions (user, id, result, at) VALUES (?, ?, ?, ?)"),
    oldActions: db.prepare("DELETE FROM actions WHERE at < ?"),
    count: db.prepare("SELECT count(*) AS n FROM users"),
  };
  return {
    byKey: (key: string) => q.byKey.get(key) as User | undefined,
    byId: (id: number) => q.byId.get(id) as User | undefined,
    add: (name: string, key: string, pass: string, recovery: string, profile: string, now: number) => Number(q.add.run(name, key, pass, recovery, profile, now, now).lastInsertRowid),
    setSecrets: (id: number, pass: string, recovery: string) => void q.secrets.run(pass, recovery, id),
    setProfile: (id: number, profile: string, battle: string | null, now: number) => void q.profile.run(profile, battle, now, id),
    remove: (id: number) => void q.remove.run(id),
    session: (token: string) => q.session.get(token) as { user: number; seen: number } | undefined,
    addSession: (token: string, user: number, now: number) => void q.addSession.run(token, user, now),
    touch: (token: string, now: number) => void q.touch.run(now, token),
    endSession: (token: string) => void q.endSession.run(token),
    endAll: (user: number) => void q.endAll.run(user),
    action: (user: number, id: string) => (q.action.get(user, id) as { result: string } | undefined)?.result,
    addAction: (user: number, id: string, result: string, now: number) => void q.addAction.run(user, id, result, now),
    count: () => (q.count.get() as { n: number }).n,
    tidy(now: number, sessionAge: number): void {
      q.oldSessions.run(now - sessionAge);
      q.oldActions.run(now - 7 * 864e5);
    },
    /** Všechno, nebo nic: při chybě se změny vrátí */
    atomic<T>(work: () => T): T {
      db.exec("BEGIN IMMEDIATE");
      try {
        const out = work();
        db.exec("COMMIT");
        return out;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
    /** Denní záloha; vrací true, když dnešní ještě nebyla. Starší než 14 dní se mažou. */
    backup(day: string): boolean {
      if (!dir) return false;
      const folder = join(dir, "zalohy");
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      const file = join(folder, `ucty-${day}.db`);
      if (existsSync(file)) return false;
      db.prepare("VACUUM INTO ?").run(file);
      const old = readdirSync(folder).filter((f) => /^ucty-\d{4}-\d\d-\d\d\.db$/.test(f)).sort().slice(0, -KEEP_BACKUPS);
      for (const f of old) rmSync(join(folder, f));
      return true;
    },
    close: () => db.close(),
  };
}
export type Store = ReturnType<typeof openStore>;
