// Hesla (scrypt), záchranné kódy a přihlašovací klíče.
import { createHash, randomBytes, randomInt, scrypt, timingSafeEqual } from "node:crypto";

const N = 32768;
const R = 8;
const P = 3;
const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // bez znaků, které se pletou

const derive = (password: string, salt: Buffer, n: number, r: number, p: number): Promise<Buffer> =>
  new Promise((resolve, reject) => {
    scrypt(password.normalize("NFKC"), salt, 32, { N: n, r, p, maxmem: 256 * n * r }, (error, key) => (error ? reject(error) : resolve(key)));
  });

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  return `scrypt$${N}$${R}$${P}$${salt.toString("base64")}$${(await derive(password, salt, N, R, P)).toString("base64")}`;
}
export async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [kind, n, r, p, salt, key] = stored.split("$");
  if (kind !== "scrypt" || !salt || !key) return false;
  const want = Buffer.from(key, "base64");
  return timingSafeEqual(await derive(password, Buffer.from(salt, "base64"), +n!, +r!, +p!), want);
}
/** Klíče a kódy jsou dlouhé a náhodné, stačí jim rychlý otisk */
export const digest = (text: string): string => createHash("sha256").update(text).digest("hex");
export const newToken = (): string => randomBytes(32).toString("base64url");
/** Záchranný kód: ABCDE-FGHJK-LMNPQ-RSTUV */
export const newRecovery = (): string => Array.from({ length: 4 }, () => Array.from({ length: 5 }, () => LETTERS[randomInt(LETTERS.length)]).join("")).join("-");
export const cleanRecovery = (raw: unknown): string => String(raw ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
export const recoveryDigest = (raw: unknown): string => digest(cleanRecovery(raw));
export const same = (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
