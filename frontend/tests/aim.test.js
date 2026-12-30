// Míření: dělo jde za myší, ne za rohem domu, za kterým tank stojí.
import test from 'node:test';
import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { ThirdPersonCamera } from '../src/camera/ThirdPersonCamera.js';
import { CollisionWorld } from '../src/physics/CollisionWorld.js';

const field = { heightAt: () => 0, normalAt: () => ({ x: 0, y: 1, z: 0 }), water: null, playHalf: 300 };
/** Tank v počátku, kamera 13 m za ním a 5 m vysoko, dům 6 m vysoký začíná v dálce `z` a sahá jen doleva od osy */
function scene(z, tanks = []) {
  const collision = new CollisionWorld(field); collision.add({ kind: 'box', x: 10, z: z + 4, hw: 10, hd: 4, cos: 1, sin: 0, y0: 0, y1: 6, active: true });
  const rig = new ThirdPersonCamera(new PerspectiveCamera()); rig.smoothDist = 13; rig.camera.position.set(0, 5, -13); const self = { team: 0 };
  const pitch = (dx) => { rig.dir.set(dx, -0.02, 1).normalize(); const p = rig.aimPoint({ world: { collision }, tanks: [self, ...tanks] }, self, new Vector3()); return Math.atan2(p.y - 2, Math.hypot(p.x, p.z)) * 180 / Math.PI; };
  return { rig, pitch };
}
test('míření: roh blízkého domu dělem neškubne a dálka na zdi zůstane pravdivá', () => {
  for (const z of [8, 20, 45, 75]) { const { rig, pitch } = scene(z), wall = pitch(0.02); assert.ok(Math.abs(rig.aimDist - (z + 13)) < 1.5, `dálka ${rig.aimDist}`); const open = pitch(-0.02); assert.ok(Math.abs(wall - open) < 1.2, `${z} m: ${wall} × ${open}`); }
});
test('míření: na spatřeného soupeře za rohem se bere jeho dálka', () => {
  const foe = { alive: true, team: 1, pos: new Vector3(3, 1.5, 120), config: { dims: { height: 2.6, length: 7 } }, intersect: () => null }, { rig, pitch } = scene(20, [foe]); pitch(0.022); assert.ok(rig.near && Math.abs(rig.aimDist - 133) < 2, String(rig.aimDist));
});
test('míření: vedle hřebene střechy žádná neviditelná zeď a hřeben sám střelu zastaví', async () => {
  const { addColliders, OBJECTS } = await import('../src/environment/objectDefs.js');
  const over = (type, x, y) => { const W = new CollisionWorld(field); addColliders(W, { type, x: 0, z: 0, rot: 0, index: 0 }, 0); return W.raycast(new Vector3(x, y, -60), new Vector3(0, 0, 1), 120).type; };
  for (const [type, w, eave, ridge] of [['house', 7.6, 3.3, 6.6], ['farmhouse', 7.1, 3, 6.2], ['barn', 9.7, 3.9, 7.4], ['tenement', 10.6, 10.4, 13.8], ['depot', 13.6, 5.2, 7.4]]) {
    assert.equal(over(type, w * 0.42, eave + (ridge - eave) * 0.45), null, `${type}: nad okapem je volno`); assert.equal(over(type, 0, ridge - 0.3), 'object', `${type}: hřeben`); assert.equal(over(type, 0, ridge + 0.5), null, `${type}: nad hřebenem`); assert.equal(over(type, w * 0.45, eave - 0.3), 'object', `${type}: zeď`); assert.ok(OBJECTS[type].shot.length > 4);
  }
});
