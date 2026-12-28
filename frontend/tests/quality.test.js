import test from 'node:test';
import assert from 'node:assert/strict';
import { adaptScale } from '../src/utils/quality.js';

test('pružné rozlišení ubírá při nízkých FPS, vrací se a nejde pod 70 %', () => {
  const s = { scale: 1 }; for (let i = 0; i < 20; i++) adaptScale(s, 60); assert.equal(s.scale, 1);
  adaptScale(s, 30); adaptScale(s, 60); adaptScale(s, 30); adaptScale(s, 30); assert.equal(s.scale, 1, 'krátké škubnutí nic nemění');
  adaptScale(s, 30); assert.equal(s.scale, 0.9); for (let i = 0; i < 60; i++) adaptScale(s, 30); assert.equal(s.scale, 0.7);
  for (let i = 0; i < 400; i++) adaptScale(s, 60); assert.equal(s.scale, 1);
});
