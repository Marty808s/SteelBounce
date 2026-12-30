import test from 'node:test';
import assert from 'node:assert/strict';

test('bez potvrzení se do prohlížeče nic nezapíše, po potvrzení všechno', async () => {
  const disk = new Map([['stare', 'x']]); globalThis.localStorage = { getItem: (k) => disk.get(k) ?? null, setItem: (k, v) => disk.set(k, v), removeItem: (k) => disk.delete(k) };
  const { storage, allowStorage } = await import('../src/utils/storage.js');
  storage.setItem('a', 1); storage.removeItem('stare'); assert.deepEqual([...disk], [['stare', 'x']]); assert.equal(storage.getItem('a'), '1'); assert.equal(storage.getItem('stare'), null);
  allowStorage(); assert.deepEqual([...disk], [['a', '1']]); storage.setItem('b', 2); assert.equal(disk.get('b'), '2'); storage.removeItem('a'); assert.equal(disk.has('a'), false); delete globalThis.localStorage;
});
