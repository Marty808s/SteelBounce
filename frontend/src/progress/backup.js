// Záloha postupu do souboru nebo textového kódu. Kontrolní součet pozná poškozený nebo neúplný text.
const HEAD = 'SB1';
const sum = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(36); };
const enc = (s) => { let b = ''; for (const c of new TextEncoder().encode(s)) b += String.fromCharCode(c); return btoa(b); };
const dec = (s) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)));

export function exportBackup(data) { const body = enc(JSON.stringify(data)); return `${HEAD}.${sum(body)}.${body}`; }
/** Vrátí data, nebo null, když text není platná záloha. */
export function importBackup(text) {
  const [head, check, body] = String(text).replace(/\s+/g, '').split('.');
  if (head !== HEAD || !body || sum(body) !== check) return null;
  try { const d = JSON.parse(dec(body)); return d && typeof d === 'object' && d.tanks ? d : null; } catch { return null; }
}
