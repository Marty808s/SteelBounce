// Světelný sloup nad místem, kam má hráč ve výcviku dojet nebo střílet.
import * as THREE from 'three';
export class Beacon {
  constructor(scene, field) {
    this.field = field; this.t = 0;
    this.mesh = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 34, 28, 1, true).translate(0, 17, 0), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uT: { value: 0 } },
      vertexShader: 'varying vec2 vU; void main(){ vU=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying vec2 vU; uniform float uT; void main(){ float a=pow(1.-vU.y,1.6)*(.34+.12*sin(uT*3.+vU.y*22.)); gl_FragColor=vec4(1.,.74,.16,a); }' }));
    this.mesh.renderOrder = 6; this.mesh.visible = false; scene.add(this.mesh);
  }
  set(goal) { this.goal = goal; if (goal) this.mesh.position.set(goal.x, this.field.heightAt(goal.x, goal.z) - 0.5, goal.z); }
  /** U cíle sloup mizí, aby nezakrýval výhled; nad tankem svítí až výš. */
  update(dt, pos) {
    const g = this.goal; this.mesh.visible = !!g && (!g.place || Math.hypot(pos.x - g.x, pos.z - g.z) > 12); if (!g) return; this.mesh.scale.set(g.place ? 1 : 0.35, 1, g.place ? 1 : 0.35); this.mesh.position.y = this.field.heightAt(g.x, g.z) + (g.place ? -0.5 : 7);
    this.mesh.material.uniforms.uT.value += dt; }
  dispose() { this.mesh.material.dispose(); }
}
