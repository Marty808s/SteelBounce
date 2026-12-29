import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptScale } from '../src/utils/quality.js';

test('pružné rozlišení ubírá při nízkých FPS, vrací se a nejde pod 70 %', () => {
  const s = { scale: 1 }; for (let i = 0; i < 20; i++) adaptScale(s, 60); assert.equal(s.scale, 1);
  adaptScale(s, 30); adaptScale(s, 60); adaptScale(s, 30); adaptScale(s, 30); assert.equal(s.scale, 1, 'krátké škubnutí nic nemění');
  adaptScale(s, 30); assert.equal(s.scale, 0.9); for (let i = 0; i < 60; i++) adaptScale(s, 30); assert.equal(s.scale, 0.7);
  for (let i = 0; i < 400; i++) adaptScale(s, 60); assert.equal(s.scale, 1);
});

test('Ultra při volném výkonu kreslí jemněji, a když to ubere FPS, vrátí se', () => {
  const s = { scale: 1 }; for (let i = 0; i < 60; i++) adaptScale(s, 144, 1.5); assert.equal(s.scale, 1.5);
  for (let i = 0; i < 12; i++) adaptScale(s, s.scale > 1.2 ? 100 : 144, 1.5); assert.ok(s.scale <= 1.3); assert.ok(s.scale >= 1);
  const t = { scale: 1 }; for (let i = 0; i < 60; i++) adaptScale(t, 45, 1.5); assert.equal(t.scale, 0.7, 'slabší počítač dál ubírá');
});

test('dohled: posuvníky prodlouží trávu, ostrý kruh jde nastavit zvlášť', async () => {
  const { qualityOf, reachOf } = await import('../src/utils/quality.js');
  for (const quality of ['medium', 'high', 'ultra']) {
    const a = qualityOf({ quality, view: 1 }), b = qualityOf({ quality, view: 3 }), n = qualityOf({ quality, view: 1, near: 120 });
    assert.ok(b.haze[1] > a.haze[1] && b.treeNear > a.treeNear && b.detail < a.detail && b.shadowRange > a.shadowRange); assert.equal(b.grassRange, a.grassRange);
    assert.equal(n.grassRange, 120); assert.ok(n.grass > a.grass && n.far[1] > 120 && n.haze[1] > n.far[1]);
    for (let near = 20; near <= 120; near += 20) for (const view of [0.5, 1, 2, 3]) { const q = qualityOf({ quality, view, near }); assert.ok(q.far[1] > q.grassRange && q.haze[1] > q.far[1] && q.haze[1] <= 750); }
    assert.equal(reachOf({ quality, view: 3 }), Math.round(b.haze[1]));
  }
  assert.equal(qualityOf({ quality: 'low', view: 1 }).grass, 0);
});
