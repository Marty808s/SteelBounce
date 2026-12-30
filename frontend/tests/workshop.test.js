import test from 'node:test';
import assert from 'node:assert/strict';
import { dayPhase, isWinter } from '../src/environment/Workshop.js';

test('dílna v menu: den, šero a noc podle hodin a ročního období', () => {
  const at = (m, h, min = 0) => dayPhase(new Date(2026, m, 28, h, min));
  assert.deepEqual([at(11, 5), at(11, 7, 30), at(11, 12), at(11, 16, 30), at(11, 20)], ['noc', 'sero', 'den', 'sero', 'noc']);
  assert.deepEqual([at(6, 3), at(6, 5, 30), at(6, 12), at(6, 21, 0), at(6, 23)], ['noc', 'sero', 'den', 'sero', 'noc']);
  assert.equal(isWinter(new Date(2026, 11, 30)), true); assert.equal(isWinter(new Date(2026, 6, 1)), false);
});
