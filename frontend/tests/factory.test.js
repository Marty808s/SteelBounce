// Továrna: rozložení stromu zleva doprava a cíl, na který hráč šetří.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE, NATIONS } from '../src/tank/TankRegistry.js';
import { layoutTree } from '../src/ui/factoryTree.js';
import { Profile } from '../src/progress/Profile.js';

test('strom: jeden začátek vlevo, sloupec je série, haly se nepřekrývají a koleje vedou jen doprava', () => {
  for (const n of Object.keys(NATIONS)) {
    const list = TREE.filter((t) => t.nation === n), L = layoutTree(list); assert.equal(L.at.size, list.length); assert.equal(new Set([...L.at.values()].map(String)).size, list.length, n); assert.equal(list.filter((t) => L.at.get(t.id)[0] === 0).length, 1);
    for (const t of list) { const [c, r] = L.at.get(t.id); assert.equal(c, t.tier - 1); assert.ok(r >= 0 && r < L.rows); for (const p of [t.parent, t.alt]) if (p) assert.ok(L.at.get(p)[0] < c, `${t.id} ← ${p}`); }
  }
});
const make = (over = {}) => { const mem = {}, st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, p = new Profile(st); Object.assign(p.data, over); return [p, st]; };
test('cíl: sám ukáže na další tank, vzdálený cíl vede po krocích a po koupi zmizí', () => {
  const [p, st] = make({ credits: 7000 }); assert.ok(['cep', 'rys', 'vichr', 'kroupa'].includes(p.goal('vosa')));
  p.setGoal('bivoj'); assert.equal(p.goal('vosa'), 'bivoj'); let g = p.plan('bivoj'); assert.equal(g.step, 'vichr'); assert.equal(g.from, 'vosa'); assert.equal(g.level, 1); assert.equal(g.steel, 7000 / g.price); assert.ok(!g.ready);
  assert.equal(new Profile(st).goal(), 'bivoj', 'cíl se ukládá');
  p.data.tanks.vosa.xp = 5000; p.data.credits = 1e6; assert.ok(p.plan('bivoj').ready); p.setGoal('vichr'); assert.ok(p.buyTank('vichr')); assert.notEqual(p.goal('vosa'), 'vichr');
  p.data.goal = 'nesmysl'; assert.ok(p.goal('vosa')); for (const t of TREE) p.data.tanks[t.id] ||= { xp: 0, up: {} }; assert.equal(p.goal('vosa'), null);
});
