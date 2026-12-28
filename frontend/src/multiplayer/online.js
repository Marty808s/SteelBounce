const KEY = 'steel-bounce.username';

export const SERVER_URL = process.env.VITE_SERVER_URL || `${location.protocol}//${location.host}`;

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
