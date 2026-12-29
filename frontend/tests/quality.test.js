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
