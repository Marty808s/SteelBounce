import { storage } from '../utils/storage.js';
const KEY = 'steel-bounce.username';

// Adresa serveru: z .env (VITE_SERVER_URL), při vývoji backend na portu 5174, jinak stejná adresa jako hra.
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:5174` : `${location.protocol}//${location.host}`);

/** Kód místnosti: pět znaků bez těch, které se pletou */
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 5);
/** Kód z odkazu ?mistnost=ABCDE; z adresy se hned odstraní, aby se při obnovení stránky nepřipojoval znovu */
export function codeFromLink() {
  const u = new URL(location.href), c = cleanCode(u.searchParams.get('mistnost')); if (!c) return '';
  u.searchParams.delete('mistnost'); history.replaceState(null, '', u); return c;
}
export const roomLink = (code) => { const u = new URL(location.href); u.search = ''; u.hash = ''; u.searchParams.set('mistnost', code); return String(u); };

export function cleanUsername(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
}

export function loadUsername() {
  try { return cleanUsername(storage.getItem(KEY) || ''); } catch { return ''; }
}

export function saveUsername(name) {
  const clean = cleanUsername(name);
  try { storage.setItem(KEY, clean); } catch { /* úložiště nemusí být dostupné */ }
  return clean;
}
