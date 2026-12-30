// Hlásí serveru, že je hra otevřená, a přinese počet hráčů a bitev online. Číslo je náhodné a platí do obnovení stránky.
// V nabídce server odpoví hned, jak se něco změní; v bitvě stačí ozvat se občas.
const IN_BATTLE = 40000, ID = Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function startPresence(api, show, inMenu = () => true) {
  // při zavření nebo obnovení stránky se odhlásí hned, jinak by se počítala ještě dvě minuty
  let gone = false; addEventListener('pagehide', () => { gone = true; api('online', { id: ID, off: true }).catch(() => {}); }); addEventListener('pageshow', () => { gone = false; });
  let known = null;
  for (;;) {
    if (document.hidden || gone) { known = null; await sleep(500); continue; }
    const from = performance.now(), menu = inMenu(); let ok = false;
    try { const r = await api('online', { id: ID, known: menu ? known : null }); ok = Number.isFinite(r.online); if (!gone) show(ok ? r : null); known = ok ? `${r.online}/${r.battles}/${r.waiting}` : null; } catch { known = null; show(null); }
    // nejvýš jednou za vteřinu; když server neodpovídá, po deseti
    await sleep(ok ? Math.max(100, 1000 - (performance.now() - from)) : 10000);
    if (!menu) for (let t = 0; t < IN_BATTLE && !inMenu(); t += 500) await sleep(500);
  }
}
