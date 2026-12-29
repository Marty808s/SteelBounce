const KEY = 'steel-bounce.username';

// Adresa serveru: z .env (VITE_SERVER_URL), při vývoji backend na portu 5174, jinak stejná adresa jako hra.
export const SERVER_URL = import.meta.env.VITE_SERVER_URL || (import.meta.env.DEV ? `${location.protocol}//${location.hostname}:5174` : `${location.protocol}//${location.host}`);

export function cleanUsername(name) {
  return String(name || '').trim().replace(/\s+/g, ' ').slice(0, 16);
}

export function loadUsername() {
  try { return cleanUsername(localStorage.getItem(KEY) || ''); } catch { return ''; }
}

export function saveUsername(name) {
  const clean = cleanUsername(name);
  try { localStorage.setItem(KEY, clean); } catch { /* úložiště nemusí být dostupné */ }
  return clean;
}
