// Záběr po zničení: od střelce po dráze střely až k místu zásahu.
import * as THREE from 'three';
import { TankView } from '../tank/TankView.js';
const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const KILLCAM_TIME = 6.5;

export class KillCam {
  /** death: { from, pos, dir, pen } z Match, tank: zničený tank, wreck: jeho vrak */
  constructor(scene, world, death, tank, wreck, camo) {
    this.scene = scene; this.t = 0; this.death = death; this.wreck = wreck; this.tank = tank;
    const a = this.a = death.from.clone(), b = this.b = death.pos.clone(), d = this.d = b.clone().sub(a), l = this.len = Math.max(1, d.length()); d.divideScalar(l);
    this.side = new THREE.Vector3(d.z, 0, -d.x).normalize();
    // kamera začíná za střelcem, pokud tam není zeď
    const back = d.clone().setY(0).normalize().negate(), up = a.clone(); up.y += 2.4; const free = world.collision.raycast(up, back, 11, { trees: 'ignore', step: 0.6 }); this.p0 = up.addScaledVector(back, (free.type ? Math.max(0, free.t - 1) : 11)); this.p0.y = Math.max(this.p0.y, world.field.heightAt(this.p0.x, this.p0.z) + 1.5);
    const near = Math.min(l * 0.6, 8.5); this.p1 = b.clone().addScaledVector(d, -near).addScaledVector(this.side, near * 0.45); this.p1.y += 2.2; this.p1.y = Math.max(this.p1.y, world.field.heightAt(this.p1.x, this.p1.z) + 1.2);
    // nepoškozený tank v poloze, ve které byl zasažen
    this.ghost = new TankView(tank.config, { number: '', camo }); this.ghost.sync(tank, 1, 0); scene.add(this.ghost.group); wreck.setVisible(false);
    const end = b.clone().addScaledVector(d, death.pen ? 1.4 : 0), full = end.distanceTo(a), mat = this.mat = new THREE.MeshBasicMaterial({ color: '#ff5a32', transparent: true, opacity: 0.9, depthTest: false, fog: false, toneMapped: false });
    this.line = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8).translate(0, 0.5, 0), mat); this.line.position.copy(a); this.line.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d); this.full = full; this.line.renderOrder = 20;
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.2, 0.28, 32), new THREE.MeshBasicMaterial({ color: '#ffd24a', transparent: true, depthTest: false, side: THREE.DoubleSide, fog: false, toneMapped: false })); this.ring.position.copy(b); this.ring.renderOrder = 21; scene.add(this.line, this.ring);
  }
  get done() { return this.t >= KILLCAM_TIME; }
  /** Přepíše kameru; volá se až po běžné kameře. */
  update(dt, cam) {
    this.t += dt; const k = smooth((this.t - 0.9) / 2.1), look = this.look ||= new THREE.Vector3();
    cam.position.lerpVectors(this.p0, this.p1, k); if (this.t > 3) cam.position.addScaledVector(this.side, -(this.t - 3) * 0.35);
    look.copy(this.b).lerp(this.a.clone().addScaledVector(this.d, Math.min(this.len, 30)), (1 - k) * 0.35); cam.lookAt(look); look.addScaledVector(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), -cam.position.distanceTo(look) * 0.13); cam.lookAt(look); // střed děje vpravo od popisu
    const fov = 40 - 6 * k; if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    this.line.scale.set(1 + (1 - k) * Math.min(2, this.len / 90), this.full * smooth((this.t - 0.6) / 1.9), 1 + (1 - k) * Math.min(2, this.len / 90)); this.ring.visible = k > 0.85; this.ring.lookAt(cam.position); this.ring.scale.setScalar(1 + 0.25 * Math.sin(this.t * 7));
  }
  dispose() { this.ghost.dispose(); this.wreck.setVisible(true); for (const m of [this.line, this.ring]) { m.removeFromParent(); m.geometry.dispose(); m.material.dispose(); } }
}
