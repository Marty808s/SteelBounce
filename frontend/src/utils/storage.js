// Jediná cesta k úložišti prohlížeče. Dokud hráč na začátku nepotvrdí ukládání, drží se všechno jen v paměti a zavřením stránky to zmizí.
let allowed = false;
const memory = new Map(), disk = () => { try { return globalThis.localStorage || null; } catch { return null; } }; // úložiště může být zakázané
const write = (k, v) => { try { if (v === null) disk()?.removeItem(k); else disk()?.setItem(k, v); } catch { /* plné nebo zakázané */ } };
export const storage = {
  getItem(k) { if (memory.has(k)) return memory.get(k); try { return disk()?.getItem(k) ?? null; } catch { return null; } },
  setItem(k, v) { if (allowed) write(k, String(v)); else memory.set(k, String(v)); },
  removeItem(k) { if (allowed) write(k, null); else memory.set(k, null); },
};
/** Hráč ukládání potvrdil: zapíše se i to, co se zatím drželo v paměti */
export function allowStorage() { allowed = true; for (const [k, v] of memory) write(k, v); memory.clear(); }
