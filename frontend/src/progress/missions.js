// Úkoly a medaile. Čisté funkce nad statistikou jedné bitvy:
// { stats, state, reason, tank, hp } – hp je podíl zbylých životů (0 až 1).
const S = (k) => (b) => b.stats[k] || 0;
/** goal = kolik je potřeba; get = přínos jedné bitvy; single = musí se stihnout v jediné bitvě */
export const MISSIONS = [
  { id: 'kills', text: 'Zničte 10 tanků', goal: 10, credits: 1500, get: S('kills') },
  { id: 'wins', text: 'Vyhrajte 3 bitvy', goal: 3, credits: 1500, get: (b) => (b.state === 'won' ? 1 : 0) },
  { id: 'bounce', text: 'Odrazte pancířem 15 střel', goal: 15, credits: 1500, get: S('bounced') },
  { id: 'damage', text: 'Způsobte 8 000 bodů poškození', goal: 8000, credits: 1750, get: S('damage') },
  { id: 'capture', text: 'Získejte 100 bodů za obsazování základny', goal: 100, credits: 1500, get: (b) => Math.floor(b.stats.capture || 0) },
  { id: 'kills3', text: 'Zničte 3 tanky v jedné bitvě', goal: 3, single: true, credits: 1250, get: S('kills') },
  { id: 'modules', text: 'Vyřaďte 8 částí nepřátelských tanků', goal: 8, credits: 1250, get: S('modules') },
  { id: 'houses', text: 'Rozbijte 15 překážek', goal: 15, credits: 1250, get: S('houses') },
  { id: 'pens8', text: 'Prorazte pancíř 8× v jedné bitvě', goal: 8, single: true, credits: 1250, get: S('pens') },
  { id: 'trees', text: 'Poražte 30 stromů', goal: 30, credits: 750, get: S('trees') },
  { id: 'alive', text: 'Přežijte 4 bitvy do konce', goal: 4, credits: 1250, get: (b) => (b.hp > 0 ? 1 : 0) },
  { id: 'bounce5', text: 'Odrazte 5 střel v jedné bitvě', goal: 5, single: true, credits: 1250, get: S('bounced') },
];
export const ACTIVE = 3;
const byId = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
export const getMission = (id) => byId[id];

export const freshMissions = () => ({ active: MISSIONS.slice(0, ACTIVE).map((m) => ({ id: m.id, have: 0 })), next: ACTIVE, done: 0 });
export function cleanMissions(m) {
  const base = freshMissions(); if (!m || !Array.isArray(m.active)) return base;
  const active = []; for (const a of m.active) if (byId[a?.id] && !active.some((q) => q.id === a.id) && active.length < ACTIVE) active.push({ id: a.id, have: Math.min(byId[a.id].goal, Math.max(0, +a.have || 0)) });
  const r = { active, next: Math.max(0, m.next | 0) % MISSIONS.length, done: Math.max(0, m.done | 0) }; while (r.active.length < ACTIVE) draw(r); return r;
}
/** Přidá další úkol, který zrovna neběží. */
function draw(m, at = m.active.length) {
  for (let i = 0; i < MISSIONS.length; i++) { const q = MISSIONS[m.next]; m.next = (m.next + 1) % MISSIONS.length; if (!m.active.some((a) => a.id === q.id)) { m.active.splice(at, 0, { id: q.id, have: 0 }); return; } }
}
/** Započítá bitvu. Vrátí splněné úkoly a rovnou je nahradí novými. */
export function countMissions(m, battle) {
  const done = [];
  for (const a of [...m.active]) {
    const q = byId[a.id], v = Math.max(0, q.get(battle));
    a.have = q.single ? (v >= q.goal ? q.goal : Math.max(a.have, Math.min(v, q.goal - 1))) : Math.min(q.goal, a.have + v);
    if (a.have < q.goal) continue;
    done.push(q); m.done++; const i = m.active.indexOf(a); draw(m, i); m.active.splice(m.active.indexOf(a), 1);
  }
  return done;
}

export const MEDAL_CREDITS = 150;
export const MEDALS = [
  { id: 'bounce', name: 'Steel Bounce', text: 'Pancíř odrazil 5 střel v jedné bitvě', color: '#f08a24', ok: (b) => b.stats.bounced >= 5 },
  { id: 'hunter', name: 'Lovec', text: 'Tři zničené tanky v jedné bitvě', color: '#b63a24', ok: (b) => b.stats.kills >= 3 },
  { id: 'crusher', name: 'Drtič', text: 'Pět zničených tanků v jedné bitvě', color: '#7c1f14', ok: (b) => b.stats.kills >= 5 },
  { id: 'sniper', name: 'Ostrostřelec', text: 'Aspoň 6 výstřelů a 80 % z nich průstřel', color: '#2f6a78', ok: (b) => b.stats.shots >= 6 && b.stats.pens / b.stats.shots >= 0.8 },
  { id: 'david', name: 'David', text: 'Zničený tank vyššího stupně', color: '#4c5f9c', ok: (b) => b.stats.bigger >= 1 },
  { id: 'conqueror', name: 'Dobyvatel', text: 'Výhra obsazením základny, aspoň 50 bodů je vašich', color: '#3f7a4a', ok: (b) => b.state === 'won' && b.reason === 'capture' && b.stats.capture >= 50 },
  { id: 'untouched', name: 'Nedotčený', text: 'Výhra bez ztráty jediného života', color: '#c9a23a', ok: (b) => b.state === 'won' && !b.stats.taken },
  { id: 'brink', name: 'O vlásek', text: 'Výhra s méně než desetinou životů', color: '#8a3f6a', ok: (b) => b.state === 'won' && b.hp > 0 && b.hp < 0.1 },
  { id: 'mechanic', name: 'Sabotér', text: 'Čtyři vyřazené části soupeřů v jedné bitvě', color: '#5d6a72', ok: (b) => b.stats.modules >= 4 },
  { id: 'demolition', name: 'Demolice', text: 'Deset rozbitých překážek v jedné bitvě', color: '#8a5a34', ok: (b) => b.stats.houses >= 10 },
];
export const earnedMedals = (b) => MEDALS.filter((m) => m.ok(b));
