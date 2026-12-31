// Továrna: rozložení stromu zleva doprava a cíl, na který hráč šetří.
import test from 'node:test';
import assert from 'node:assert/strict';
import { TREE, NATIONS, getTank } from '../src/tank/TankRegistry.js';
import { layoutTree, pathTo, colX } from '../src/ui/factoryTree.js';
import { ROAD } from '../src/tank/ranks.js';
import { Profile } from '../src/progress/Profile.js';

const lists = Object.keys(NATIONS).map((n) => [n, TREE.filter((t) => t.nation === n)]);
const inside = (v, a, b) => v > Math.min(a, b) + 0.01 && v < Math.max(a, b) - 0.01;
test('strom: sloupec je stupeň, řádek druh a dělí se jen jednou, za prvním tankem', () => {
  for (const [n, list] of lists) {
    const L = layoutTree(list), kids = (id) => list.filter((t) => t.parent === id); assert.equal(L.cards.size, list.length); assert.equal(L.rows.length, 5, n); assert.equal(list.filter((t) => t.tier === 1).length, 1);
    for (const t of list) {
      const c = L.cards.get(t.id); assert.equal(c.x, colX(t.tier)); assert.ok(kids(t.id).length <= (t.parent ? 1 : 5), t.id); if (!t.parent) continue; const p = getTank(t.parent); assert.ok(p.tier < t.tier); if (p.parent) assert.equal(p.type, t.type, `${t.id} přechází mezi druhy`);
      assert.equal(c.y, L.rows.find((r) => r.type === t.type).y); assert.deepEqual(pathTo(t.id, list).at(-1), t.id); assert.equal(pathTo(t.id, list)[0], list.find((q) => !q.parent).id);
    }
    assert.equal(L.gaps.length + list.length - 1, 35, 'každé prázdné místo je připravené');
  }
});
test('koleje jsou vodorovné a svislé, nekříží se a nevedou přes karty ani názvy řádků', () => {
  for (const [n, list] of lists) {
    const L = layoutTree(list), segs = L.tracks.flatMap((t) => t.points.slice(1).map((p, i) => ({ row: t.type, a: t.points[i], b: p }))).concat(L.later.map(([x, y, to]) => ({ row: 'later', a: [x, y], b: [to, y] })));
    for (const s of segs) assert.ok(s.a[0] === s.b[0] || s.a[1] === s.b[1], n);
    // křížení: vodorovná a svislá se protnou uvnitř obou. Kmen za prvním tankem se v uzlu jen dělí
    for (const h of segs) if (h.a[1] === h.b[1]) for (const v of segs) if (v.a[0] === v.b[0]) assert.ok(!(inside(v.a[0], h.a[0], h.b[0]) && inside(h.a[1], v.a[1], v.b[1])), `${n}: ${JSON.stringify([h, v])}`);
    const boxes = [...L.cards.values()].map((c) => [c.x - c.w / 2, c.x + c.w / 2, c.y - c.h / 2, c.y + c.h / 2]).concat(L.labels.map((q) => [q.x - q.w / 2, q.x + q.w / 2, q.y - 20, q.y + 20]));
    for (const s of segs) for (const [x0, x1, y0, y1] of boxes) assert.ok(!(Math.max(s.a[0], s.b[0]) > x0 + 0.01 && Math.min(s.a[0], s.b[0]) < x1 - 0.01 && Math.max(s.a[1], s.b[1]) > y0 && Math.min(s.a[1], s.b[1]) < y1), `${n}: kolej přes kartu`);
    for (const [i, a] of boxes.entries()) for (const b of boxes.slice(i + 1)) assert.ok(a[1] <= b[0] || b[1] <= a[0] || a[3] <= b[2] || b[3] <= a[2], `${n}: karty se překrývají`);
  }
});
test('cesta na stejný stupeň stojí v každém řádku stejně', () => {
  for (const [, list] of lists) for (const t of list) assert.equal(pathTo(t.id, list).reduce((a, id) => a + getTank(id).price, 0), ROAD[t.tier], t.id);
  for (const id of ['bivoj', 'koloss', 'taran', 'snapper', 'dreadnought']) assert.equal(getTank(id).tier, 8); assert.equal(getTank('lanze').tier, 6);
});
const make = (over = {}) => { const mem = {}, st = { getItem: (k) => mem[k] ?? null, setItem: (k, v) => (mem[k] = v) }, p = new Profile(st); Object.assign(p.data, over); return [p, st]; };
test('cíl: sám ukáže na další tank, vzdálený cíl vede po krocích a po koupi zmizí', () => {
  const [p, st] = make({ credits: 7000 }); assert.ok(['rys'].includes(p.goal('vosa')));
  p.setGoal('bivoj'); assert.equal(p.goal('vosa'), 'bivoj'); let g = p.plan('bivoj'); assert.equal(g.step, 'tvrz'); assert.equal(g.from, 'vosa'); assert.equal(g.level, 1); assert.equal(g.steel, 7000 / g.price); assert.ok(!g.ready);
  assert.equal(new Profile(st).goal(), 'bivoj', 'cíl se ukládá');
  p.data.tanks.vosa.xp = 5000; p.data.credits = 1e6; assert.ok(p.plan('bivoj').ready); p.setGoal('tvrz'); assert.ok(p.buyTank('tvrz')); assert.notEqual(p.goal('vosa'), 'tvrz');
  p.data.goal = 'nesmysl'; assert.ok(p.goal('vosa')); for (const t of TREE) p.data.tanks[t.id] ||= { xp: 0, up: {} }; assert.equal(p.goal('vosa'), null);
});
