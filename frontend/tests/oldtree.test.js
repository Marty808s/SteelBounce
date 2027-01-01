// Převod uloženého postupu z výroby s 5 sériemi na 8 stupňů: hráč nesmí nic ztratit.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Profile, NEXT_TANK_LEVEL } from '../src/progress/Profile.js';
import { TANKS as ALL, getTank } from '../src/tank/TankRegistry.js';
import { exportBackup } from '../src/progress/backup.js';

const KEY = 'tankbattle.profile.v1', store = (v) => { const m = new Map([[KEY, v]]); return { getItem: (k) => m.get(k) ?? null, setItem: (k, x) => m.set(k, x) }; };
// takhle to počítala stará verze
const LEVELS = [0, 600, 1800, 3600, 6200], MUL = [0, 1, 1.6, 2.4, 3.2, 4.2], SERIES = { 1: 'vosa spatz zajac cricket wren', 2: 'rys vichr cep kroupa habicht dogge schutze hagel veter volk kopjo grom coyote bison rattler thunder kestrel lancer fletcher tempest topaz opal', 3: 'boure kladivo tvrz krupobiti sturmwind eber lanze frettchen gewitter sokol medved buran sekira vulkan maverick kodiak viper avalanche warden bulwark longbow leviathan jantar saphir', 4: 'hradba donner utes titan sovereign rubin', 5: 'bivoj koloss taran snapper dreadnought' };
const was = Object.fromEntries(Object.entries(SERIES).flatMap(([k, l]) => l.split(' ').map((id) => [id, +k]))), need = (id, l) => Math.round(LEVELS[l - 1] * MUL[was[id]]);
const TANKS = ALL.filter((t) => was[t.id]); // tanky přidané až po přechodu na 8 stupňů ve staré verzi nebyly
const oldLevel = (id, x) => { let l = 1; while (l < 5 && x >= need(id, l + 1)) l++; return l; };
const old = (tanks, over = {}) => JSON.stringify({ credits: 41234, gold: 777, camos: ['winter'], medals: {}, trained: true, campaign: { baterie: 1 }, tanks: Object.fromEntries(Object.entries(tanks).map(([id, xp]) => [id, { xp, up: { gun: 2, armor: 1 }, camo: 'winter' }])), ...over });

test('starý postup: všechny tanky, ocel, chrom, vylepšení i úrovně zůstanou', () => {
  assert.equal(Object.keys(was).length, TANKS.length);
  for (const at of [0, 0.01, 0.37, 0.99, 1]) for (let l = 1; l <= 5; l++) {
    const xp = (id) => (l === 5 ? Math.round(need(id, 5) * (1 + at)) : Math.floor(need(id, l) + (need(id, l + 1) - need(id, l) - 1) * at)), tanks = Object.fromEntries(TANKS.map((t) => [t.id, xp(t.id)])), p = new Profile(store(old(tanks)));
    assert.equal(p.credits, 41234); assert.equal(p.gold, 777); assert.ok(p.ownsCamo('winter')); assert.equal(p.missionStars('baterie'), 1);
    for (const t of TANKS) {
      assert.ok(p.owns(t.id)); assert.equal(p.level(t.id), oldLevel(t.id, xp(t.id)), `${t.id} úroveň ${l}+${at}`); assert.equal(p.step(t.id, 'gun'), 2); assert.equal(p.step(t.id, 'armor'), 1); assert.equal(p.camo(t.id)?.id, 'winter');
      if (l < 5) { const k = (xp(t.id) - need(t.id, l)) / (need(t.id, l + 1) - need(t.id, l)); assert.ok(Math.abs(p.progress(t.id).k - k) < 0.02, `${t.id}: ${p.progress(t.id).k} místo ${k}`); }
    }
  }
});
test('převod proběhne jen jednou, i ze zálohy', () => {
  const s = store(old({ vosa: 5000, vichr: 4000 })), a = new Profile(s), xp = [a.xp('vosa'), a.xp('vichr')]; const b = new Profile(s); assert.deepEqual([b.xp('vosa'), b.xp('vichr')], xp); assert.equal(b.credits, 41234); assert.deepEqual(new Profile(s).data, b.data);
  const c = new Profile(store('null')); assert.ok(c.restore(exportBackup(JSON.parse(old({ vosa: 5000, vichr: 4000 }))))); assert.deepEqual([c.xp('vosa'), c.xp('vichr')], xp); assert.ok(c.restore(a.backup())); assert.deepEqual([c.xp('vosa'), c.xp('vichr')], xp);
  const once = a.sane(a.data); assert.deepEqual(a.sane(once), once, 'stejný postup ze serveru se už nemění');
});
test('rozdělaný výzkum: co bylo odemčené, zůstane odemčené a za starou cenu', () => {
  // Titan vedl ke Snapperu, dnes je mezi stíhači
  const full = (id) => need(id, NEXT_TANK_LEVEL), s = store(old({ cricket: 9000, bison: full('bison'), kodiak: full('kodiak'), titan: full('titan') }, { credits: 190000 })), p = new Profile(s);
  assert.equal(p.price('snapper'), 190000); assert.equal(p.tankState('snapper'), 'buyable'); assert.equal(p.plan('snapper').from, 'titan'); assert.equal(new Profile(s).tankState('snapper'), 'buyable', 'platí i po novém načtení');
  assert.ok(p.buyTank('snapper')); assert.equal(p.credits, 0); assert.ok(!p.data.deal.includes('snapper'));
  // rozdělaná úroveň: cesta zůstává, jen není hotová
  const q = new Profile(store(old({ cricket: 9000, bison: 9000, kodiak: 9000, titan: need('titan', 3) }, { credits: 1e6 }))); assert.equal(q.tankState('snapper'), 'locked'); assert.equal(q.plan('snapper').step, 'snapper'); assert.equal(q.plan('snapper').level, 3); q.data.tanks.titan.xp = q.xpFor('titan', NEXT_TANK_LEVEL); assert.equal(q.tankState('snapper'), 'buyable');
  const r = new Profile(store(old({ vosa: 9000, vichr: full('vichr') }))); assert.equal(r.price('tvrz'), 47000); assert.equal(r.price('boure'), 42000); assert.equal(r.price('hradba'), getTank('hradba').price);
});
test('tank bez předchůdce v novém řádku zůstane a jde z něj pokračovat', () => {
  const p = new Profile(store(old({ zajac: 9000, volk: 9000, medved: 20000, utes: 20000 }, { credits: 1e6 }))); assert.ok(!p.owns('buran')); assert.ok(p.owns('utes')); assert.equal(p.tankState('taran'), 'buyable'); assert.ok(p.buyTank('taran'));
});
test('nový hráč staré cesty nedostane a podvržené se zahodí', () => {
  const p = new Profile(store('null')); assert.equal(p.data.via, undefined); p.data.credits = 1e6; p.data.tanks.titan = { xp: 1e6, up: {} }; assert.equal(p.tankState('snapper'), 'locked');
  const q = p.sane({ ...p.data, via: { snapper: ['titan', 'vosa'], bivoj: ['vosa'], x: 1 }, deal: ['nic', 'vosa', 'rys'] }); assert.deepEqual(q.via, { snapper: ['titan'] }); assert.deepEqual(q.deal, ['rys']);
});
