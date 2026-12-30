// Účty běží, jen když je k dispozici databáze v Node.js (od verze 22.13). Bez ní hra funguje dál, jen bez přihlášení.
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Accounts } from "./accounts.js";

let ready: Accounts | null = null;
export const accounts = (): Accounts | null => ready;
export const dataDir = (): string => process.env.DATA_DIR || join(dirname(fileURLToPath(import.meta.url)), "..", "data");

export async function startAccounts(dir: string | null = dataDir()): Promise<Accounts | null> {
  try {
    const [{ openStore }, { Accounts }] = await Promise.all([import("./store.js"), import("./accounts.js")]);
    ready = new Accounts(openStore(dir));
    return ready;
  } catch (error) {
    console.error("Účty nejsou k dispozici, hra poběží bez přihlášení. Potřebují Node.js 22.13 nebo novější.", error instanceof Error ? error.message : error);
    return null;
  }
}
