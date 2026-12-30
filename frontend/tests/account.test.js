// Účet v prohlížeči: fronta akcí, výpadek serveru a oprava podle serveru.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PlayerProfile } from '../src/progress/Account.js';
import { Profile } from '../src/progress/Profile.js';

const disk = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) }; };
const fail = (code) => Object.assign(new Error(code), { code });
/** Zjednodušený server: nákup provede jen jednou podle čísla akce */
const server = () => {
  const s = { down: false, dropAnswer: false, calls: [], done: new Set(), profile: new Profile(null), valid: true };
  s.api = async (path, body, token) => {
    if (s.down) throw fail('offline'); s.calls.push(path); if (token && !s.valid) throw fail('session');
    if (path === 'registrace') { s.profile.data = s.profile.sane(body.progress); return { token: 'klic', name: body.name, recovery: 'KOD', profile: structuredClone(s.profile.data) }; }
    if (path === 'akce') { for (const a of body.list) { if (s.done.has(a.id)) continue; s.done.add(a.id); if (a.type === 'buyTank') s.profile.buyTank(a.tank); } if (s.dropAnswer) { s.dropAnswer = false; throw fail('offline'); } }
    return { name: 'x', profile: structuredClone(s.profile.data) };
  };
  return s;
};
const rich = (P) => { P.data.credits = 60000; P.data.tanks.vosa.xp = 1e6; P.save(); };

test('bez účtu se nic neposílá a postup zůstane v prohlížeči', () => {
  const d = disk(), s = server(), P = new PlayerProfile(d, s.api); rich(P); assert.ok(P.buyTank('rys')); P.startBattle({ tank: 'vosa', difficulty: 'elite' }); const r = P.finishBattle('vosa', { stats: { damage: 100, kills: 1, capture: 0 }, state: 'won', difficulty: 'elite' });
  assert.ok(r.reward.credits > 0 && r.mission === null); assert.deepEqual(s.calls, []); assert.equal(new PlayerProfile(d, s.api).credits, P.credits);
});
test('registrace nahraje postup, nákup projde a po odhlášení se vrátí postup z prohlížeče', async () => {
  const d = disk(), s = server(), P = new PlayerProfile(d, s.api); rich(P); assert.equal(await P.register('Pepa', 'heslo'), 'KOD'); assert.equal(P.name, 'Pepa'); assert.equal(P.credits, 60000);
  assert.ok(P.buyTank('rys')); await P.flush(); assert.equal(s.profile.credits, 46000); assert.equal(P.credits, 46000); assert.equal(P.queue.length, 0); P.addGold(999); assert.equal(P.gold, 0); assert.equal(P.restore(new Profile(null).backup()), false);
  await P.signOut(); assert.equal(P.name, ''); assert.equal(P.credits, 60000); assert.ok(!P.owns('rys')); assert.ok(!d.m.has('steel-bounce.ucet'));
});
test('výpadek: akce počká, přežije zavření stránky a nezapočítá se dvakrát', async () => {
  const d = disk(), s = server(), P = new PlayerProfile(d, s.api); rich(P); await P.register('Pepa', 'heslo'); s.down = true; assert.ok(P.buyTank('rys')); await P.flush(); assert.ok(P.offline); assert.equal(P.queue.length, 1);
  const Q = new PlayerProfile(d, s.api); assert.equal(Q.name, 'Pepa'); assert.ok(Q.owns('rys')); s.down = false; s.dropAnswer = true; await Q.flush(); assert.equal(Q.queue.length, 1, 'odpověď se ztratila'); await Q.flush(); assert.equal(Q.queue.length, 0); assert.equal(s.profile.credits, 46000); assert.equal(Q.credits, 46000); assert.ok(!Q.offline);
});
test('přepsaný postup server opraví, neplatné přihlášení hráče odhlásí', async () => {
  const d = disk(), s = server(), P = new PlayerProfile(d, s.api); rich(P); await P.register('Pepa', 'heslo'); let n = 0, out = 0; P.onChange = () => n++; P.onSignedOut = () => out++;
  P.data.credits = 9e9; P.data.gold = 5e5; await P.refresh(); assert.equal(P.credits, 60000); assert.equal(P.gold, 0); assert.equal(n, 1); await P.refresh(); assert.equal(n, 1, 'beze změny se nic nepřekresluje');
  s.valid = false; await P.refresh(); assert.equal(out, 1); assert.equal(P.name, ''); assert.ok(P.lost);
});
test('poškozený záznam účtu hru nerozbije', () => { for (const v of ['{', '5', '{"token":"a"}', '{"token":"a","name":"b","data":{"tanks":7},"queue":9}']) { const d = disk(); d.setItem('steel-bounce.ucet', v); assert.ok(new PlayerProfile(d, server().api).owns('vosa')); } });
