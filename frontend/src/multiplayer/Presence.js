// Hlásí serveru, že je hra otevřená, a přinese počet hráčů a bitev online. Číslo je náhodné a platí do obnovení stránky.
const EVERY = 40000, ID = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
export function startPresence(api, show) {
  const tick = async () => {
    if (document.hidden) return;
    try { const r = await api('online', { id: ID }); show(Number.isFinite(r.online) ? r : null); } catch { show(null); }
  };
  tick(); setInterval(tick, EVERY); document.addEventListener('visibilitychange', tick);
  // při zavření nebo obnovení stránky se odhlásí hned, jinak by se počítala ještě dvě minuty
  addEventListener('pagehide', () => { api('online', { id: ID, off: true }).catch(() => {}); }); addEventListener('pageshow', (e) => { if (e.persisted) tick(); });
}
