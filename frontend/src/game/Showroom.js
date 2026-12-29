// Scéna hlavního menu: vybraný tank na betonové ploše před hangárem.
import * as THREE from 'three';
import { Sky } from '../environment/Sky.js';
import { Buildings } from '../environment/Buildings.js';
import { TankView } from '../tank/TankView.js';
import { getTank } from '../tank/TankRegistry.js';
import { surfaceTile, groundTile } from '../utils/textures.js';
import { damp } from '../utils/math.js';

export class Showroom {
  constructor(renderer, camera) {
    this.camera = camera; const s = this.scene = new THREE.Scene();
    this.sky = new Sky(s, renderer, { sun: { elev: 24, azim: 62, color: '#ffe3b8', intensity: 3.7 }, sky: { top: '#4a74a4', horizon: '#dcd6c4', ground: '#6e6a55', cloud: 0.55 }, fog: { color: '#cfcab8', density: 0.0048 }, envIntensity: 0.6 }, { shadowSize: 2048, shadowRange: 26 });
    const t = surfaceTile('concrete'), g = groundTile('dirt', ['#5b4d38', '#7f7053']), rep = (x, n) => { const c = x.clone(); c.repeat.set(n, n); c.needsUpdate = true; return c; };
    const pad = new THREE.Mesh(new THREE.PlaneGeometry(46, 60), new THREE.MeshStandardMaterial({ map: rep(t.map, 11), normalMap: rep(t.normalMap, 11), roughness: 0.92, color: '#b9b5a6' })); pad.rotation.x = -Math.PI / 2; pad.position.set(4, 0, -8); pad.receiveShadow = true; s.add(pad);
    const gr = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), new THREE.MeshStandardMaterial({ map: rep(g.map, 170), roughness: 1 })); gr.rotation.x = -Math.PI / 2; gr.position.y = -0.06; gr.receiveShadow = true; s.add(gr);
    // vzdálené hřebeny za letištěm
    const hills = [], hi = [], N = 160; for (let i = 0; i <= N; i++) { const a = i / N * Math.PI * 2, h = 13 + 7 * Math.sin(a * 5 + 1) + 4 * Math.sin(a * 13) + 2 * Math.sin(a * 47) + 1.2 * Math.sin(a * 91); for (const [r, y] of [[190, -1], [235, Math.max(3, h)]]) hills.push(Math.sin(a) * r, y, Math.cos(a) * r); if (i < N) { const k = i * 2; hi.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } }
    const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(hills, 3)); hg.setIndex(hi); hg.computeVertexNormals(); s.add(new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ color: '#39452b', roughness: 1, side: THREE.DoubleSide, fog: true })));
    const o = [['hangar', 9, -22, 0.12], ['container', -13, -11, 0.5], ['container', -17, -14, 0.62, 1], ['tower', -22, -30, 0], ['sandbags', 15, -5, 0.9], ['crates', -9.6, -7, 0.4], ['crates', 13, -9, 1.4], ['barrier', -11, 2, 1.2], ['barrier', -12.2, 5.4, 1.3], ['hedgehog', 19, 2, 1], ['hedgehog', 21, -3, 2], ['bunker', 38, -26, -0.8], ['container', 21, -12, 1.3, 2]].map(([type, x, z, rot, v], index) => ({ type, x, z, y: 0, rot, v, index }));
    new Buildings(s, { objects: o, field: { heightAt: () => 0 } });
    this.air = { mist: 0.002, y: -1, h: 4, shaft: 0.1, cloud: 0 }; this.yaw = 0.7; this.off = 0; this.view = null;
  }
  setTank(id, camo = null) { const key = `${id}/${camo?.id || ''}`; if (this.key === key) return; this.key = key; this.view?.dispose(); this.view = new TankView(getTank(id), { number: '217', camo }); this.scene.add(this.view.group); }
  setScreen(name) { this.screen = name; }
  update(dt, aspect) {
    this.t = (this.t || 0) + dt; const v = this.view, d = v.config.dims; if (!this.drag) this.yaw += dt * 0.07;
    v.turret.rotation.y = Math.sin(this.t * 0.23) * 0.42; v.gun.rotation.x = -0.05 - Math.sin(this.t * 0.31) * 0.05; v.body.position.y = v.bp.lift + Math.sin(this.t * 46) * 0.0012;
    const both = this.screen === 'tanks' && this.narrow, want = both ? 0.045 : this.screen === 'main' ? 0.2 : 0.27; // v garáži stojí tank mezi dvěma panely
    this.off = damp(this.off, aspect > 1.2 ? want : 0, 4, dt); this.r = damp(this.r || 12, (d.length * 1.62 + 1.4) * (both ? 1.45 : 1), 4, dt);
    const c = this.camera; c.fov = 36; c.position.set(Math.sin(this.yaw) * this.r, 2.5, Math.cos(this.yaw) * this.r); c.lookAt(0, 1.15, 0);
    c.setViewOffset(1000 * aspect, 1000, -this.off * 1000 * aspect * 0.7, this.screen === 'main' ? 0 : 30, 1000 * aspect, 1000); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.sky.update(dt, new THREE.Vector3(0, 0, -3));
  }
}
