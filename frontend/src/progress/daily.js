// Denní úkoly: každý den tři nové (snadný, bojový a těžší), o půlnoci místního času se vymění.
// Výběr závisí jen na datu, takže všichni hráči mají ten den stejné. Čisté funkce, nic neukládají.
const S = (k) => (b) => b.stats[k] || 0;
const POOL = [
  [ // snadné
    { id: 'd-games', text: 'Odehrajte 3 bitvy', goal: 3, credits: 1500, get: () => 1 },
    { id: 'd-alive', text: 'Přežijte 2 bitvy do konce', goal: 2, credits: 1500, get: (b) => (b.hp > 0 ? 1 : 0) },
    { id: 'd-trees', text: 'Poražte 15 stromů', goal: 15, credits: 1500, get: S('trees') },
    { id: 'd-houses', text: 'Zbořte 2 budovy', goal: 2, credits: 1500, get: S('houses') },
    { id: 'd-pens', text: 'Prorazte pancíř 12×', goal: 12, credits: 1500, get: S('pens') },
  ],
  [ // bojové
    { id: 'd-kills', text: 'Zničte 5 tanků', goal: 5, credits: 2500, get: S('kills') },
    { id: 'd-damage', text: 'Způsobte 4 000 bodů poškození', goal: 4000, credits: 2500, get: S('damage') },
    { id: 'd-wins', text: 'Vyhrajte 2 bitvy', goal: 2, credits: 2500, get: (b) => (b.state === 'won' ? 1 : 0) },
    { id: 'd-bounce', text: 'Odrazte pancířem 8 střel', goal: 8, credits: 2500, get: S('bounced') },
    { id: 'd-modules', text: 'Vyřaďte 5 částí nepřátelských tanků', goal: 5, credits: 2500, get: S('modules') },
  ],
  [ // těžší
    { id: 'd-far', text: 'Prorazte pancíř 5× na víc než 150 metrů', goal: 5, credits: 3500, get: S('far') },
    { id: 'd-three', text: 'Zničte 3 tanky v jedné bitvě', goal: 3, single: true, credits: 3500, get: S('kills') },
    { id: 'd-fresh', text: 'Vyhrajte s víc než polovinou životů', goal: 1, credits: 3500, get: (b) => (b.state === 'won' && b.hp > 0.5 ? 1 : 0) },
    { id: 'd-big', text: 'Způsobte 2 500 bodů poškození v jedné bitvě', goal: 2500, single: true, credits: 3500, get: S('damage') },
  ],
];
/** Odměna navíc, když hráč stihne všechny tři */
export const DAILY_ALL = 5000;
const byId = Object.fromEntries(POOL.flat().map((q) => [q.id, q]));
export const DAILY = Object.values(byId), getDaily = (id) => byId[id];

/** Den podle hodin hráče: 2026-01-31 */
export const dayKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
/** Kolik minut zbývá do půlnoci */
export const minutesLeft = (d) => Math.max(1, Math.ceil((new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1) - d) / 60000));

/** Každá skupina se prochází po řadě, každá jinak dlouhá, takže stejná trojice přijde znovu až za sto dní. */
function pick(day) {
  const n = Math.round(Date.parse(`${day}T00:00:00Z`) / 864e5);
  return [POOL[0][(n * 2) % 5], POOL[1][(n * 3 + Math.floor(n / 5)) % 5], POOL[2][n % 4]].map((q) => ({ id: q.id, have: 0 }));
}
/** Vrátí stav pro dnešek. Posunutí hodin zpátky nové úkoly nedá. */
export function today(state, now) {
  const day = dayKey(now); if (state?.day && state.day >= day) return state;
  return { day, list: pick(day), total: state?.total || 0 };
}
export function cleanDaily(d) {
  if (!d || !/^\d{4}-\d\d-\d\d$/.test(d.day) || Number.isNaN(Date.parse(d.day))) return null;
  const list = pick(d.day); for (const q of list) q.have = Math.min(byId[q.id].goal, Math.max(0, +d.list?.find((a) => a?.id === q.id)?.have || 0));
  return { day: d.day, list, total: Math.max(0, d.total | 0) };
}
export const dailyDone = (d) => d.list.filter((q) => q.have >= byId[q.id].goal).length;
/** Započítá bitvu a vrátí právě splněné úkoly; `all` = tímhle se splnily všechny tři */
export function countDaily(d, battle) {
  const done = [];
  for (const a of d.list) {
    const q = byId[a.id]; if (a.have >= q.goal) continue; const v = Math.max(0, q.get(battle));
    a.have = q.single ? (v >= q.goal ? q.goal : Math.max(a.have, Math.min(v, q.goal - 1))) : Math.min(q.goal, a.have + v);
    if (a.have >= q.goal) { done.push(q); d.total++; }
  }
  return { done, all: done.length > 0 && dailyDone(d) === d.list.length };
}
