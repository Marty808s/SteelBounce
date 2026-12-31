import test from 'node:test';
import assert from 'node:assert/strict';
const { detect, Modality, isGameKey } = await import('../src/utils/device.js');
const { stickToDrive } = await import('../src/game/TouchControls.js');
const ANDROID = 'Mozilla/5.0 (Linux; Android 15; Pixel 9)', MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', WIN = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)', CROS = 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)';

test('dotykové ovládání dostane telefon a tablet, ne počítač s dotykovým monitorem', () => {
  const t = (ua, points, coarse, anyFine) => detect({ ua, points, coarse, anyFine }).touch;
  assert.equal(t(ANDROID, 5, true, false), true); assert.equal(t(ANDROID, 5, true, true), true, 'telefon s perem'); assert.equal(t(MAC, 5, true, false), true, 'iPad'); assert.equal(t(MAC, 0, false, true), false, 'Mac');
  assert.equal(t(WIN, 10, false, true), false, 'notebook s dotykovým displejem'); assert.equal(t(WIN, 10, true, true), false, 'dotykový monitor a myš'); assert.equal(t(WIN, 10, true, false), true, 'tablet s Windows bez klávesnice');
  assert.equal(t(CROS, 10, false, true), false, 'Chromebook s klávesnicí'); assert.equal(t(CROS, 10, true, false), true, 'Chromebook složený do tabletu');
});
test('platí to, čím hráč naposledy hýbal', () => {
  const finger = { type: 'pointerdown', pointerType: 'touch' }, mouse = { type: 'pointermove', pointerType: 'mouse' };
  const pc = new Modality({ anyFine: true }); pc.pointer(finger, 0); assert.equal(pc.touch, true); pc.key(1); assert.equal(pc.touch, false, 'klávesa na počítači vrátí myš a klávesnici');
  pc.pointer(finger, 9000); for (let i = 0; i < 4; i++) pc.pointer(mouse, 9001); assert.equal(pc.touch, false, 'myš taky'); pc.pointer({ type: 'pointerdown', pointerType: 'pen' }, 9999); assert.equal(pc.touch, false, 'kreslicí tablet je myš');
  const tel = new Modality({ mobile: true, touch: true }); tel.key(100); assert.deepEqual([tel.touch, tel.keys], [true, true], 'mobil s klávesnicí dál míří prstem'); tel.pointer(finger, 500); assert.equal(tel.keys, true, 'míření za jízdy tlačítka nevrací'); tel.pointer(finger, 5000); assert.equal(tel.keys, false);
});
test('psaní jména ani hlasitost telefonu ovládání nepřepnou', () => {
  assert.equal(isGameKey({ code: 'KeyW' }), true); assert.equal(isGameKey({ code: 'KeyW', target: { tagName: 'INPUT' } }), false); assert.equal(isGameKey({ code: 'AudioVolumeUp' }), false); assert.equal(isGameKey({ code: '' }), false);
});
test('joystick: mrtvá zóna, plný plyn a směry jako klávesy', () => {
  assert.deepEqual(stickToDrive(0.1, -0.1), { throttle: 0, steer: 0 }); assert.deepEqual(stickToDrive(0, -1), { throttle: 1, steer: 0 }); assert.deepEqual(stickToDrive(-1, 0), { throttle: 0, steer: 1 }); assert.equal(stickToDrive(0, 1).throttle, -1);
  const half = stickToDrive(0, -0.5).throttle; assert.ok(half > 0 && half < 1);
});
