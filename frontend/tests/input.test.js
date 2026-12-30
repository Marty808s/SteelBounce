import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.addEventListener = () => {}; globalThis.document = { addEventListener() {}, pointerLockElement: null };
const { Input } = await import('../src/game/Input.js');

test('bitva se nezamčenou myší neběží dál: krátký výpadek projde, delší zavolá hráče', () => {
  const i = new Input({}); i.enabled = true; i.locked = true; assert.equal(i.loose(5), false);
  i.locked = false; assert.equal(i.loose(0.2), false); i.locked = true; i.loose(0.1); i.locked = false; assert.equal(i.loose(0.2), false, 'počítadlo se po zamčení vynuluje'); assert.equal(i.loose(0.2), true);
  i.busy = 1; assert.equal(i.loose(1), false, 'prohlížeč zámek po Esc chvíli odmítá'); assert.equal(i.loose(1), true);
  i.free = true; assert.equal(i.loose(9), false, 've vložené stránce se hraje s volnou myší');
});

test('zámek myši se nikdy nežádá v přímém režimu, ten na dvou monitorech pouští kurzor ven', async () => {
  const asked = [], el = { requestPointerLock: async (o) => { asked.push(o); if (asked.length > 1) document.pointerLockElement = el; else throw new Error('ještě ne'); } }; globalThis.window ??= { top: null }; const i = new Input(el); i.enabled = true; i.everLocked = true;
  assert.equal(await i.lock('click'), true); assert.deepEqual(asked, [undefined, undefined]); assert.equal(i.free, false); document.pointerLockElement = null;
});
