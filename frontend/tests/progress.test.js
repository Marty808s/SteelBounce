import test from 'node:test';
import assert from 'node:assert/strict';
import { Profile, NEXT_TANK_LEVEL } from '../src/progress/Profile.js';
import { DAILY, DAILY_ALL, getDaily, dailyDone, minutesLeft } from '../src/progress/daily.js';
import { applyUpgrades, UPGRADES } from '../src/progress/upgrades.js';
import { TREE, PREMIUM, NATIONS, getTank } from '../src/tank/TankRegistry.js';

const store = (v) => { const m = new Map(v ? [['tankbattle.profile.v1', v]] : []); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) }; };
const battle = (d, k, state = 'won') => ({ stats: { damage: d, kills: k }, state, difficulty: 'recruit' });

test('strom: rodič je ze stejného národa a o stupeň níž, každý národ má startovní tank', () => {
  for (const t of [...TREE, ...PREMIUM]) if (t.parent) { const p = getTank(t.parent); assert.equal(p.nation, t.nation); assert.equal(p.tier, t.tier - 1); assert.ok(t.price > 0); }
  for (const n of Object.keys(NATIONS)) assert.equal(TREE.filter((t) => t.nation === n && !t.parent).length, 1);
});
test('zamčený tank nejde koupit, po dosažení úrovně a peněz ano', () => {
  const p = new Profile(store()); assert.equal(p.tankState('rys'), 'locked'); assert.equal(p.buyTank('rys'), false);
  p.data.credits = 1e6; assert.equal(p.tankState('rys'), 'locked');
  p.data.tanks.vosa.xp = p.xpFor('vosa', NEXT_TANK_LEVEL); p.data.credits = 10; assert.equal(p.tankState('rys'), 'poor'); assert.equal(p.buyTank('rys'), false);
  p.data.credits = 14000; assert.ok(p.buyTank('rys')); assert.equal(p.credits, 0); assert.ok(p.owns('rys')); assert.equal(p.buyTank('rys'), false);
});
test('vylepšení: podmínka úrovně, cena a skutečný účinek', () => {
  const p = new Profile(store()); assert.equal(p.buyUpgrade('vosa', 'gun'), false);
  p.data.tanks.vosa.xp = 1e6; p.data.credits = 1e6; for (let i = 0; i < 3; i++) assert.ok(p.buyUpgrade('vosa', 'gun')); assert.equal(p.buyUpgrade('vosa', 'gun'), false);
  assert.ok(p.config('vosa').gun.damage > getTank('vosa').gun.damage); assert.equal(getTank('vosa').gun.damage, 85, 'základ se nesmí změnit');
  for (const t of [...TREE, ...PREMIUM]) { const c = applyUpgrades(t, Object.fromEntries(Object.keys(UPGRADES).map((k) => [k, 3]))); assert.ok(c.stats.hp > t.stats.hp && c.gun.reload < t.gun.reload && c.stats.speed > t.stats.speed && c.gun.dispersion < t.gun.dispersion && c.armor.hull.front > t.armor.hull.front); }
});
test('odměna, uložení a poškozený záznam', () => {
  const s = store(), p = new Profile(s), r = p.reward('vosa', battle(1800, 4)); assert.ok(r.after > r.before && r.credits > 0);
  assert.ok(p.reward('vosa', battle(1800, 4, 'lost')).xp < r.xp);
  const q = new Profile(s); assert.equal(q.xp('vosa'), p.xp('vosa')); assert.equal(q.credits, p.credits);
  assert.equal(new Profile(store('{rozbité')).credits, 3000); assert.equal(new Profile(store('{"credits":"x","tanks":{"neznamy":{}}}')).owned().length, 5);
  assert.doesNotThrow(() => new Profile(null).save());
});
test('zrušené tanky vrátí kredity právě jednou', () => {
  const s = store(JSON.stringify({ credits: 100, tanks: { vosa: { xp: 700, up: {} }, alg: { xp: 10, up: { gun: 2 } } } })), p = new Profile(s);
  assert.equal(p.credits, 100 + 15000 + 3000 + 7000); assert.equal(p.xp('vosa'), 700); assert.equal(new Profile(s).credits, p.credits); assert.ok(p.owns('cricket') && p.owns('wren'));
});
test('tempo: první nový tank zhruba za 2 až 6 výher', () => {
  const p = new Profile(store()); let n = 0; while (p.tankState('rys') !== 'buyable' && n < 50) { p.reward('vosa', battle(1900, 3)); n++; } console.log('výher do Rysa:', n); assert.ok(n >= 2 && n <= 6);
});
test('každý národ má 11 tanků (SSSR a Německo 12) a obra série E, a k tanku s druhým rodičem vedou obě cesty', () => {
  for (const n of Object.keys(NATIONS)) { const L = TREE.filter((t) => t.nation === n); assert.equal(L.length, ['su', 'de'].includes(n) ? 12 : 11, n); assert.equal(L.filter((t) => t.tier === 5).length, 1, n); }
  for (const t of TREE.filter((q) => q.alt)) for (const via of [t.parent, t.alt]) {
    assert.equal(getTank(via).tier, t.tier - 1);
    const p = new Profile(store()); p.data.credits = 1e6; assert.equal(p.tankState(t.id), 'locked');
    p.data.tanks[via] = { xp: p.xpFor(via, NEXT_TANK_LEVEL), up: [] }; assert.ok(p.buyTank(t.id), `${t.id} přes ${via}`);
  }
});

test('prémiové tanky: jen za zlaťáky, vydělávají víc, bitvami se zlaťáky nezískají', () => {
  const p = new Profile(store()); p.data.credits = 1e9; assert.equal(p.gold, 0); assert.equal(p.tankState('jantar'), 'poor'); assert.equal(p.buyTank('jantar'), false);
  for (let i = 0; i < 30; i++) p.reward('vosa', battle(3000, 5)); assert.equal(p.gold, 0);
  p.addGold(3000); assert.ok(p.buyTank('jantar')); assert.equal(p.gold, 200); assert.equal(p.credits > 9e8, true);
  p.addGold(3000); p.data.tanks.boure = { xp: 0, up: {} }; const a = p.reward('jantar', battle(2000, 1, 'lost')).credits, b = p.reward('boure', battle(2000, 1, 'lost')).credits; assert.ok(a > b * 1.35);
  p.reset(); assert.ok(p.owns('jantar')); assert.equal(p.gold, 3200); assert.equal(p.credits, 3000);
  // ne silnější než běžné tanky téhož stupně
  for (const t of PREMIUM) { const same = TREE.filter((q) => q.tier === t.tier && q.type === t.type), max = (f) => Math.max(...same.map(f)); assert.ok(t.stats.hp <= max((q) => q.stats.hp) * 1.15 && t.gun.penetration <= max((q) => q.gun.penetration) * 1.05 && t.gun.damage / t.gun.reload <= max((q) => q.gun.damage / q.gun.reload) * 1.05, t.id); }
});
test('úkoly: postup, splnění, odměna a nový úkol místo hotového', () => {
  const p = new Profile(store()), w = (stats, o = {}) => ({ stats: { damage: 0, kills: 0, ...stats }, state: 'won', difficulty: 'recruit', hp: 1, ...o }); assert.equal(p.data.missions.active.length, 3);
  let r = p.reward('vosa', w({ kills: 4 })); assert.equal(r.missions.length, 0); r = p.reward('vosa', w({ kills: 7 })); assert.deepEqual(r.missions.map((m) => m.id), ['kills']);
  const c = p.credits; r = p.reward('vosa', w({})); assert.deepEqual(r.missions.map((m) => m.id), ['wins']); assert.equal(p.credits, c + r.credits + r.bonus); assert.ok(r.bonus >= 3000);
  const a = p.data.missions.active.map((q) => q.id); assert.equal(new Set(a).size, 3); assert.ok(!a.includes('kills'));
  for (let i = 0; i < 200; i++) { p.reward('vosa', w({ kills: 6, damage: 3000, bounced: 6, capture: 60, modules: 5, houses: 3, pens: 9, trees: 12, shots: 9 })); assert.equal(new Set(p.data.missions.active.map((q) => q.id)).size, 3); } assert.ok(p.data.missions.done > 100);
});
test('medaile: podmínky a počítání', () => {
  const p = new Profile(store()), ids = (stats, o) => p.reward('vosa', { stats: { damage: 0, kills: 0, taken: 100, shots: 0, ...stats }, state: 'won', difficulty: 'recruit', hp: 0.5, ...o }).medals.map((m) => m.id);
  assert.deepEqual(ids({}), []); assert.deepEqual(ids({ bounced: 5 }), ['bounce']); assert.deepEqual(ids({ kills: 5 }), ['hunter', 'crusher']); assert.deepEqual(ids({ capture: 60 }, { reason: 'capture' }), ['conqueror']); assert.deepEqual(ids({}, { hp: 0.05 }), ['brink']); assert.deepEqual(ids({ bounced: 9 }, { state: 'lost', hp: 0 }), ['bounce']); assert.equal(p.medal('bounce'), 2);
});
test('kamufláž: koupí se jednou, nasadí na kterýkoli tank a uloží', () => {
  const s = store(), p = new Profile(s); assert.equal(p.setCamo('vosa', 'winter'), false); p.data.credits = 7000; assert.ok(p.setCamo('vosa', 'winter')); assert.equal(p.credits, 1000); assert.ok(p.setCamo('wren', 'winter')); assert.equal(p.credits, 1000); assert.equal(p.setCamo('rys', 'winter'), false);
  const q = new Profile(s); assert.equal(q.camo('vosa').id, 'winter'); q.setCamo('vosa', null); assert.equal(new Profile(s).camo('vosa'), null); assert.ok(new Profile(s).ownsCamo('winter'));
});
test('záloha: přenese postup, poškozený text odmítne a nic nezmění', () => {
  const p = new Profile(store()); p.data.credits = 54321; p.addGold(777); p.data.tanks.rys = { xp: 4000, up: { gun: 2 } }; p.data.camos.push('night'); p.setCamo('rys', 'night'); p.data.medals.bounce = 4; const code = p.backup();
  const q = new Profile(store()); assert.ok(q.restore(`  ${code.slice(0, 40)}\n${code.slice(40)} `)); assert.equal(q.credits, 54321); assert.equal(q.gold, 777); assert.equal(q.xp('rys'), 4000); assert.equal(q.step('rys', 'gun'), 2); assert.equal(q.camo('rys').id, 'night'); assert.equal(q.medal('bounce'), 4);
  for (const bad of ['', 'ahoj', code.slice(0, -3), code.replace('.', '.x')]) assert.equal(q.restore(bad), false); assert.equal(q.credits, 54321);
});

test('denní úkoly: tři na den, odměna jednou, o půlnoci nové, posun hodin zpátky nepomůže', () => {
  let t = new Date(2026, 11, 29, 23, 30); const s = store(), p = new Profile(s, () => t), all = { damage: 9000, kills: 9, bounced: 20, modules: 9, houses: 5, pens: 20, trees: 40, far: 9 }, w = { stats: all, state: 'won', difficulty: 'recruit', hp: 1 };
  assert.equal(p.daily().list.length, 3); assert.equal(minutesLeft(t), 30); const first = p.daily().list.map((q) => q.id); let bonus = 0, done = 0, whole = 0;
  for (let i = 0; i < 4; i++) { const c = p.credits, r = p.reward('vosa', w); assert.equal(p.credits, c + r.credits + r.bonus); done += r.daily.length; whole += r.dailyAll ? 1 : 0; bonus += r.daily.reduce((a, q) => a + q.credits, 0); }
  assert.equal(done, 3); assert.equal(whole, 1); assert.equal(bonus, 7500); assert.ok(DAILY_ALL > 0); assert.equal(dailyDone(p.daily()), 3);
  assert.equal(dailyDone(new Profile(s, () => t).daily()), 3, 'uloží se'); t = new Date(2026, 11, 28, 12); assert.equal(dailyDone(p.daily()), 3);
  t = new Date(2026, 11, 30, 0, 1); assert.equal(dailyDone(p.daily()), 0); assert.notDeepEqual(p.daily().list.map((q) => q.id), first);
  const seen = new Set(); for (let i = 0; i < 40; i++) { t = new Date(2027, 0, 1 + i, 9); const L = p.daily().list.map((q) => q.id); assert.equal(new Set(L).size, 3); L.forEach((q) => seen.add(q)); } assert.equal(seen.size, DAILY.length, 'vystřídají se všechny');
  const q = new Profile(store('{"daily":{"day":"zítra","list":[]}}'), () => t); assert.equal(q.daily().list.length, 3); assert.ok(getDaily('d-games'));
});
