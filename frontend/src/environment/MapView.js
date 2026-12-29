// Vizuální podoba mapy: spojuje oblohu, terén, vegetaci a budovy.
import * as THREE from 'three';
import { Trace } from './Trace.js';
import { Snowfall } from './Snowfall.js';
import { Sky } from './Sky.js';
import { Terrain } from './Terrain.js';
import { Vegetation } from './Vegetation.js';
import { Buildings } from './Buildings.js';

export class MapView {
  constructor(scene, renderer, data, quality) {
    this.sky = new Sky(scene, renderer, data.def.look, { shadowSize: quality.shadow, shadowRange: quality.shadowRange, ultra: quality.ultra });
    this.renderer = renderer; this.trace = quality.trace ? new Trace(data.field.half, quality.trace) : null;
    this.terrain = new Terrain(scene, data, quality, this.trace);
    this.vegetation = new Vegetation(scene, data, quality, this.trace);
    this.buildings = new Buildings(scene, data, quality);
    const L = data.def.look, fall = L.fall === 'snow' ? 'blizzard' : L.fall || (L.snowfall ? 'snow' : null); if (fall) this.snowfall = new Snowfall(scene, Math.round(3500 * quality.particles), fall);
    this.terrain.setReach(quality.view || 1); this.frustum = new THREE.Frustum(); this.m = new THREE.Matrix4();
  }
  /** Dohled platí pro všechno: trávu, stromy, keře a kameny, terén i stíny */
  setReach(quality) { this.vegetation.setReach(quality); this.terrain.setReach(quality.view); this.sky.setReach(quality.shadowRange); }
  update(dt, camera, focus) {
    this.frustum.setFromProjectionMatrix(this.m.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    this.sky.update(dt, focus); this.terrain.update(dt); this.trace?.flush(this.renderer); this.buildings.update(dt); this.snowfall?.update(dt, camera); this.vegetation.update(dt, camera, this.frustum);
  }
  dispose() { this.sky.dispose(); this.terrain.dispose(); this.vegetation.dispose(); this.trace?.dispose(); }
}
