// Kamera za tankem + zaměřovač (přiblížený pohled z děla).
import * as THREE from 'three';
import { clamp, damp } from '../utils/math.js';

const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _t = new THREE.Vector3();
const FOVS = [26, 13, 6.5];
/** Budovy a zídky do téhle vzdálenosti nemění, kam dělo míří */
const CLOSE = 80;

export class ThirdPersonCamera {
  constructor(camera) {
    this.camera = camera; this.yaw = 0; this.pitch = -0.12; this.dist = 13; this.smoothDist = 13; this.sniper = false; this.zoom = 0;
    this.focus = new THREE.Vector3(); this.shake = 0; this.baseFov = 55; this.first = true; this.dir = new THREE.Vector3(0, 0, 1);
  }
  reset(yaw) { this.yaw = yaw; this.pitch = -0.1; this.dist = 13; this.sniper = false; this.first = true; this.was = null; this.shake = 0; this.last = null; this.switched = false; }
  look(dx, dy, sens, invert) {
    if (this.sky) { // dělostřelecký pohled: myš posouvá bod na mapě
      const k = this.height * 0.0017 * sens, s = Math.sin(this.yaw), c = Math.cos(this.yaw), v = dy * (invert ? -1 : 1);
      this.target.x += -c * dx * k - s * v * k; this.target.z += s * dx * k - c * v * k; return;
    }
    const k = 0.0022 * sens * (this.sniper ? FOVS[this.zoom] / 55 : 1);
    this.yaw -= dx * k; this.pitch = clamp(this.pitch - dy * k * (invert ? -1 : 1), this.sniper ? -0.4 : -0.95, 0.42);
  }
  /** Kolečko: přiblížení až do zaměřovače a zpět */
  wheel(s) {
    if (this.sky) { const h = this.height + s * 14; if (h < 35) this.toggleSniper(); else this.height = Math.min(h, 135); return; }
    if (this.sniper) { const z = this.zoom - s; if (z < 0) this.toggleSniper(); else this.zoom = Math.min(z, FOVS.length - 1); return; }
    const d = this.dist + s * 1.8; if (d < 6.5) { this.dist = 6.5; this.toggleSniper(); } else this.dist = Math.min(d, 24);
  }
  toggleSniper() {
    this.sniper = !this.sniper; this.zoom = 0; this.switched = true;
    if (this.gunner && this.sniper) { this.height = 80; const d = Math.max(60, Math.min(this.aimDist || 120, 260)); this.target = new THREE.Vector3(this.focus.x + Math.sin(this.yaw) * d, 0, this.focus.z + Math.cos(this.yaw) * d); }
    else if (this.gunner && this.target) { this.yaw = Math.atan2(this.target.x - this.focus.x, this.target.z - this.focus.z); this.pitch = -0.1; }
  }
  /** Dotykové tlačítko přiblížení: dokola všechny stupně, bez opuštění zaměřovače */
  cycleZoom() { if (this.sky) this.height = this.height > 100 ? 45 : this.height > 60 ? 125 : 80; else if (this.sniper) this.zoom = (this.zoom + 1) % FOVS.length; }
  /** Pohled shora, který má jen dělostřelectvo */
  get sky() { return this.sniper && this.gunner; }
  get zoomLabel() { return this.sniper && !this.sky ? `${Math.round(55 / FOVS[this.zoom])}×` : ''; }

  update(dt, sim, view, world) {
    this.gunner = !!sim.config.gun.arc;
    if (this.switched) { // přepnutí do zaměřovače a zpět nesmí posunout místo, na které se míří
      this.switched = false; if (!this.gunner) { if (this.sniper) { view.gun.getWorldPosition(_p); } else { _p.copy(this.focus); _p.y += sim.config.dims.height + 1.35; } this.#keepAim(_p); }
    }
    this.dir.set(Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), Math.cos(this.yaw) * Math.cos(this.pitch));
    const cam = this.camera, dims = sim.config.dims, g = view.group.position;
    // střed sledování: vodorovně těsně, svisle měkce – nerovnosti neházejí obrazem
    if (this.first) { this.focus.copy(g); this.first = false; }
    this.#follow('x', g.x, dt); this.#follow('z', g.z, dt); this.focus.y = damp(this.focus.y, g.y, 9, dt);
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const sh = this.shake ** 2 * 0.35;
    let fov = this.baseFov;
    if (this.sky) {
      const T = this.target, l = world.field.playHalf; T.x = clamp(T.x, -l, l); T.z = clamp(T.z, -l, l); T.y = damp(T.y, world.field.heightAt(T.x, T.z), 8, dt);
      const back = this.height * 0.42; cam.position.set(T.x - Math.sin(this.yaw) * back, T.y + this.height, T.z - Math.cos(this.yaw) * back); this.dir.copy(T).sub(cam.position).normalize();
    } else if (this.sniper) {
      // přesně v ose děla: kdyby byla kamera výš, kruh by zblízka ujížděl od kříže
      view.gun.getWorldPosition(_p); cam.position.copy(_p); fov = FOVS[this.zoom];
      const h = world.field.heightAt(_p.x, _p.z) + 0.4; if (cam.position.y < h) cam.position.y = h;
    } else {
      _t.copy(this.focus); _t.y += dims.height + 1.35;
      _d.copy(this.dir).negate();
      const hit = world.collision.raycast(_t, _d, this.dist + 0.6, { trees: 'ignore', step: 0.6 });
      const want = hit.type ? Math.max(1.5, hit.t - 0.6) : this.dist;
      this.smoothDist = want < this.smoothDist ? damp(this.smoothDist, want, 22, dt) : damp(this.smoothDist, want, 5, dt);
      cam.position.copy(_t).addScaledVector(_d, this.smoothDist);
      const h = world.field.heightAt(cam.position.x, cam.position.z) + 0.7; if (cam.position.y < h) cam.position.y = h;
      // když nás zeď přitlačí k tanku, zvedneme kameru, aby nebyla uvnitř modelu
      if (this.smoothDist < 6) cam.position.y += (6 - this.smoothDist) * 0.25;
    }
    if (world.field.water != null && !this.sky && cam.position.y < world.field.water + 0.45) cam.position.y = world.field.water + 0.45; // kamera zůstává nad hladinou
    if (sh > 0) { cam.position.x += (Math.random() - 0.5) * sh; cam.position.y += (Math.random() - 0.5) * sh; }
    cam.lookAt(_t.copy(cam.position).add(this.dir));
    const f = damp(cam.fov, fov, 16, dt); if (Math.abs(f - cam.fov) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    cam.updateMatrixWorld();
  }

  /** Tlumené sledování, které počítá s tím, že se tank během snímku pohyboval; obyčejné tlumení by při nestejně dlouhých snímcích tankem na obrazovce cukalo */
  #follow(k, to, dt) {
    const from = this.was?.[k] ?? to; (this.was ||= {})[k] = to; if (dt <= 0) return;
    const lag = (to - from) / dt / 26; this.focus[k] = Math.abs(to - from) > 5 ? to : to - lag + (this.focus[k] - from + lag) * Math.exp(-26 * dt);
  }

  /** Vzdálenost prvního místa za blízkými budovami */
  #past(world) { const h = world.collision.raycast(_p, this.dir, 700, { trees: 'ignore', thin: 'ignore', step: 1.2, from: CLOSE }); return h.type ? h.t : 400; }

  /** Natočí pohled tak, aby z místa `from` zůstal kříž na bodu, na který se mířilo doteď */
  #keepAim(from) {
    if (!this.last || this.lastDist < 12) return; const d = _d.copy(this.last).sub(from), l = d.length(); if (l < 8) return;
    this.yaw = Math.atan2(d.x, d.z); this.pitch = clamp(Math.asin(clamp(d.y / l, -1, 1)), this.sniper ? -0.4 : -0.95, 0.42); this.dir.copy(d).divideScalar(l);
  }

  /**
   * Bod ve světě pod středem obrazovky, na který má dělo mířit. Kamera je výš než dělo, takže záleží i na vzdálenosti:
   * když je kříž na spatřeném protivníkovi nebo těsně u něj, bere se jeho vzdálenost, i kdyby byl napůl za překážkou nebo hrbolem.
   */
  aimPoint(match, self, out, seen = null, hidden = null) {
    const skip = this.sniper ? 0.5 : this.smoothDist * 0.95; _p.copy(this.camera.position).addScaledVector(this.dir, skip);
    const hit = match.world.collision.raycast(_p, this.dir, 700, { trees: 'ignore', thin: 'ignore', step: 1.2 }); let t = hit.t, near = null; this.under = null;
    for (const o of match.tanks) { if (o === self || hidden?.(o)) continue; const h = o.intersect(_p, this.dir, t); if (h && h.t < t) { t = h.t; this.under = o; } }
    if (!hit.type && !this.under) t = 400;
    if (!this.sky && !this.under?.alive) for (const o of match.tanks) {
      if (!o.alive || o.team === self.team || (seen && !seen(o))) continue; const c = _t.copy(o.pos); c.y += o.config.dims.height * 0.55; c.sub(_p); const k = c.dot(this.dir); if (k < 6 || k > 700) continue;
      const off = Math.sqrt(Math.max(0, c.lengthSq() - k * k)), lim = o.config.dims.length * 0.42 + 1 + k * 0.006; if (off < lim && (!near || off / lim < near.q)) near = { q: off / lim, t: k };
    }
    // Kamera je výš než dělo: kdyby se mířilo na blízkou zeď, dělo by se u každého rohu domu prudce sklopilo. Míří se proto za ni, tam, kam ukazuje myš.
    let real = t; if (near) real = t = near.t;
    else if (hit.type === 'object' && !this.under && !this.sniper && t < CLOSE) t = this.#past(match.world);
    this.near = !!near && !this.under; this.aimDist = real + skip; out.copy(_p).addScaledVector(this.dir, t); if (!this.sky) { (this.last ||= new THREE.Vector3()).copy(out); this.lastDist = this.aimDist; }
    return out;
  }
}
