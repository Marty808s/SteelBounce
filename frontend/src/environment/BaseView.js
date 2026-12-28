// Základna v terénu: kruh kopírující povrch, oblouk s průběhem obsazování a vlajka.
import * as THREE from 'three';
const NONE = new THREE.Color('#e6dfc4'), OURS = new THREE.Color('#7fc24f'), THEIRS = new THREE.Color('#e5533b'), SHUT = new THREE.Color('#8d8a7c');
const SEG = 120;

export class BaseView {
  constructor(scene, base, field) {
    this.base = base; this.group = new THREE.Group(); scene.add(this.group); this.t = 0;
    const strip = (r0, r1) => {
      const p = new Float32Array((SEG + 1) * 6), idx = [];
      for (let i = 0; i <= SEG; i++) {
        const a = -i / SEG * Math.PI * 2;
        [r0, r1].forEach((r, k) => { const x = base.x + Math.sin(a) * r, z = base.z + Math.cos(a) * r; p.set([x, field.heightAt(x, z) + 0.14, z], (i * 2 + k) * 3); });
        if (i < SEG) { const q = i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); }
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(idx);
      const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: NONE, transparent: true, opacity: 0.6, side: THREE.DoubleSide, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.renderOrder = 2; this.group.add(m); return m;
    };
    this.ring = strip(base.r - 0.45, base.r + 0.45); this.arc = strip(base.r - 2.1, base.r - 0.9); this.arc.material.opacity = 0.85; this.arc.geometry.setDrawRange(0, 0);
    const y = field.heightAt(base.x, base.z), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 9, 10), new THREE.MeshStandardMaterial({ color: '#cfccc0', roughness: 0.5, metalness: 0.5 })); pole.position.set(base.x, y + 4.5, base.z); pole.castShadow = true; this.group.add(pole);
    this.cloth = new THREE.Mesh(new THREE.PlaneGeometry(3, 1.8, 14, 5).translate(1.5, 0, 0), new THREE.MeshStandardMaterial({ color: NONE, roughness: 0.9, side: THREE.DoubleSide })); this.cloth.castShadow = true; this.cloth.position.set(base.x, y + 5, base.z); this.group.add(this.cloth); this.y = y; this.rest = this.cloth.geometry.attributes.position.array.slice();
  }
  update(dt) {
    const b = this.base, k = b.points / 100, c = !b.open ? SHUT : b.owner === 0 ? OURS : b.owner === 1 ? THEIRS : NONE; this.t += dt; const s = Math.min(1, dt * 5);
    this.ring.material.color.lerp(c, s); this.arc.material.color.copy(this.ring.material.color); this.cloth.material.color.lerp(c, s); this.ring.material.opacity = b.contested ? 0.45 + 0.35 * Math.sin(this.t * 9) : b.open ? 0.65 : 0.35;
    this.arc.geometry.setDrawRange(0, Math.round(k * SEG) * 6);
    this.cloth.position.y += (this.y + 3.4 + 4.6 * k - this.cloth.position.y) * Math.min(1, dt * 3); // vlajka stoupá s obsazením
    const p = this.cloth.geometry.attributes.position, a = p.array, r = this.rest; for (let i = 0; i < a.length; i += 3) { const x = r[i]; a[i + 2] = Math.sin(x * 2.4 - this.t * 6) * 0.13 * x; a[i + 1] = r[i + 1] - x * x * 0.03 + Math.sin(x * 1.7 - this.t * 4.4) * 0.04 * x; } p.needsUpdate = true; if ((this.nf = (this.nf || 0) + 1) % 3 === 0) this.cloth.geometry.computeVertexNormals();
    this.cloth.rotation.y = 0.5 + Math.sin(this.t * 0.4) * 0.25;
  }
  dispose() { this.group.traverse((o) => { o.material?.dispose(); }); }
}
