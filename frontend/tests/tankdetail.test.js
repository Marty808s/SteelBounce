// Podrobné modely: každý tank se postaví, nemá vadné vrcholy a vejde se do rozpočtu trojúhelníků.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { set: () => true, get: (t, k) => (k === 'createImageData' || k === 'getImageData' ? (w, h) => ({ data: new Uint8ClampedArray((w | 0) * (h | 0) * 4 || 4) }) : () => ({ addColorStop() {} })) }) }) };
const { getBlueprint, setTankDetail } = await import('../src/tank/TankView.js'), { TANKS, getTank } = await import('../src/tank/TankRegistry.js');
const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

test('podrobné tanky jsou celé a nejsou příliš náročné', () => {
  setTankDetail(true); const pick = ['eber', ...TANKS.filter((t) => t.tier === 5).map((t) => t.id), 'buran', ...TANKS.filter((t, i) => i % 6 === 0).map((t) => t.id)];
  for (const id of pick) {
    const b = getBlueprint(getTank(id)); let near = 0, far = 0;
    for (const m of Object.values(b.nodes)) for (const [k, g] of Object.entries(m)) { near += tris(g); if (!k.endsWith('~')) far += tris(g); assert.ok(g.attributes.position.array.every(Number.isFinite), `${id} ${k}`); }
    assert.ok(near > far * 1.6, `${id}: chybí drobnosti`); near += tris(b.nearLink) * b.path.count * 2 + Object.values(b.kinds).reduce((s, k) => s + tris(k.near) * k.list.length * 2, 0);
    assert.ok(near < 260000, `${id}: zblízka ${near | 0}`); assert.ok(far < 26000, `${id}: zdálky ${far | 0}`); assert.ok(b.lift >= 0 && b.lift <= 0.15, id);
  }
  setTankDetail(false); assert.ok(!getBlueprint(getTank('eber')).nearLink, 'nižší kvalita zůstává lehká');
});
