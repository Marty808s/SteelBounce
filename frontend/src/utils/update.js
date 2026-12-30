// Nová verze hry: otevřená stránka si jí všimne a obnoví se sama. Nikdy během bitvy, jen v hlavní nabídce.
const MINE = typeof __BUILD_ID__ === 'undefined' ? '' : __BUILD_ID__, EVERY = 60000;
let fresh = '';
const look = async () => { if (!MINE || fresh) return; try { const r = await fetch(`./version.json?${Date.now()}`, { cache: 'no-store' }), { id } = await r.json(); if (r.ok && typeof id === 'string' && id && id !== MINE) fresh = id; } catch { /* server se zrovna restartuje */ } };
/** Obnoví stránku, pokud vyšla nová verze. Kvůli jedné verzi jen jednou, aby se stránka netočila dokola, kdyby prohlížeč vracel starou */
function reload(hash = '') {
  if (!fresh || history.state?.updated === fresh) return false;
  const u = new URL(location.href); if (hash) u.hash = hash; history.replaceState({ ...history.state, updated: fresh }, '', u); location.reload(); return true;
}
/** ready() = teď to hráče nevyruší; before() = co se má stihnout před obnovením */
export function watchUpdates({ ready, before, show }) {
  let busy = false; look(); setInterval(() => { if (!document.hidden) look(); }, EVERY); document.addEventListener('visibilitychange', () => { if (!document.hidden) look(); });
  setInterval(async () => {
    if (!fresh || busy || !ready() || history.state?.updated === fresh) return;
    busy = true; show(); await before().catch(() => {}); await new Promise((r) => setTimeout(r, 2500 + Math.random() * 4000)); // server mezitím naběhne a stránky se neobnoví všechny naráz
    if (!ready() || !reload()) busy = false;
  }, 1000);
}
/** Do online bitvy se starou verzí ne: obnoví se a vrátí na obrazovku Online hra */
export async function updateNow() { await look(); return reload('#online'); }
