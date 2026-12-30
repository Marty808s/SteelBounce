// Scéna hlavního menu: vybraný tank v dílně. Den, šero nebo noc podle hodin hráče.
import * as THREE from 'three';
import { Workshop, dayPhase, isWinter } from '../environment/Workshop.js';
import { TankView } from '../tank/TankView.js';
import { getTank } from '../tank/TankRegistry.js';
import { damp } from '../utils/math.js';

const MID = 0.3, SWAY = 0.62, FOCUS = new THREE.Vector3(-6, 0, -26);

export class Showroom {
  constructor(renderer, camera, quality) { this.renderer = renderer; this.camera = camera; this.quality = quality; this.yaw = 0.55; this.turn = 0; this.dir = 1; this.off = 0; this.view = null; this.next = 0; this.refresh(); }
  get scene() { return this.room.scene; }
  get sky() { return this.room.sky; }
  get air() { return this.room.air; }
  /** Postaví dílnu znovu, jen když se změnila denní doba nebo kvalita */
  refresh(quality = this.quality) {
    this.quality = quality; const now = new Date(), want = { phase: dayPhase(now), winter: isWinter(now), quality }, key = `${want.phase}${want.winter}${!quality.sharp && !quality.post}${!!quality.ultra}`; if (this.key0 === key) return; this.key0 = key;
    const old = this.room; this.view?.group.removeFromParent(); this.room = new Workshop(this.renderer, want); if (this.view) this.scene.add(this.view.group); old?.dispose();
  }
  setTank(id, camo = null) { const key = `${id}/${camo?.id || ''}`; if (this.key === key) return; this.key = key; this.view?.dispose(); this.view = new TankView(getTank(id), { number: '217', camo }); this.scene.add(this.view.group); }
  setScreen(name) { this.screen = name; if (name === 'main') this.refresh(); }
  update(dt, aspect) {
    this.t = (this.t || 0) + dt; if (this.t > this.next) { this.next = this.t + 30; if (this.screen === 'main') this.refresh(); }
    const v = this.view, d = v.config.dims, a = Math.atan2(Math.sin(this.yaw - MID), Math.cos(this.yaw - MID)); // kamera se pomalu houpe tak, aby za tankem zůstala vidět vrata
    if (a > SWAY) this.dir = -1; else if (a < -SWAY) this.dir = 1; if (this.drag) this.turn = 0; else { this.turn = damp(this.turn, this.dir * 0.05, 0.8, dt); this.yaw += dt * this.turn; }
    v.turret.rotation.y = Math.sin(this.t * 0.23) * 0.42; v.gun.rotation.x = -0.05 - Math.sin(this.t * 0.31) * 0.05; v.body.position.y = v.bp.lift + Math.sin(this.t * 46) * 0.0012;
    const both = this.screen === 'tanks' && this.narrow, want = both ? 0.045 : this.screen === 'main' ? 0.2 : 0.27; // v garáži stojí tank mezi dvěma panely
    this.off = damp(this.off, aspect > 1.2 ? want : 0, 4, dt); this.r = damp(this.r || 12, (d.length * 1.62 + 1.4) * (both ? 1.45 : 1), 4, dt);
    const c = this.camera; c.fov = 36; c.position.set(Math.sin(this.yaw) * this.r, 2.5, Math.cos(this.yaw) * this.r); c.lookAt(0, 1.15, 0);
    c.setViewOffset(1000 * aspect, 1000, -this.off * 1000 * aspect * 0.7, this.screen === 'main' ? 0 : 30, 1000 * aspect, 1000); c.updateProjectionMatrix(); c.updateMatrixWorld(); this.sky.update(dt, FOCUS);
    this.renderer.toneMappingExposure = this.room.look.exposure; this.room.update(dt, c, this.renderer.domElement.height);
  }
}
