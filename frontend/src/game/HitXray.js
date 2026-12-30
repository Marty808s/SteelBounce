// Rentgen zásahu: po vlastním zásahu ukáže v rohu průhledného soupeře, dráhu střely a zasažené části.
// Kreslí se až po hlavní scéně do výřezu, který na displeji drží Hud.
import * as THREE from 'three';
import { getBlueprint } from '../tank/TankView.js';
import { getTank } from '../tank/TankRegistry.js';

const TIME = 3.6, FLY = 0.32;
const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const ghostMat = () => new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color('#8fc4dc') }, uK: { value: 1 } },
  vertexShader: 'varying vec3 vN,vP; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); vP=p.xyz; vN=normalMatrix*normal; gl_Position=projectionMatrix*p; }',
  fragmentShader: 'uniform vec3 uC; uniform float uK; varying vec3 vN,vP; void main(){ float f=1.-abs(dot(normalize(vN),normalize(vP))); gl_FragColor=vec4(uC*(.085+.62*pow(f,1.9))*uK,1.); }' });
const solidMat = () => new THREE.ShaderMaterial({
  uniforms: { uC: { value: new THREE.Color() } }, vertexShader: 'varying vec3 vN; void main(){ vN=normalMatrix*normal; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
  fragmentShader: 'uniform vec3 uC; varying vec3 vN; void main(){ gl_FragColor=vec4(uC*(.45+.55*max(0.,dot(normalize(vN),normalize(vec3(.3,.8,.6))))),1.); }' });

/** Pás jako obruč kolem krajních kol */
function trackShape(gear) {
  const P = []; for (const w of gear.wheels) for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, r = w.r + 0.05; P.push([w.z + Math.cos(a) * r, w.y + Math.sin(a) * r]); }
  P.sort((a, b) => a[0] - b[0] || a[1] - b[1]); const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), half = (L) => { const h = []; for (const p of L) { while (h.length > 1 && turn(h[h.length - 2], h[h.length - 1], p) <= 0) h.pop(); h.push(p); } h.pop(); return h; };
  const H = [...half(P), ...half([...P].reverse())], cx = H.reduce((s, p) => s + p[0], 0) / H.length, cy = H.reduce((s, p) => s + p[1], 0) / H.length, V = (k) => H.map(([x, y]) => { const l = Math.hypot(x - cx, y - cy); return new THREE.Vector2(cx + (x - cx) * (1 - k / l), cy + (y - cy) * (1 - k / l)); });
  const s = new THREE.Shape(V(0)); s.holes.push(new THREE.Path(V(0.12).reverse())); return new THREE.ExtrudeGeometry(s, { depth: gear.trackWidth, bevelEnabled: false }).translate(0, 0, -gear.trackWidth / 2).rotateY(-Math.PI / 2);
}

export class HitXray {
  constructor(renderer) {
    this.r = renderer; this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(24, 1.7, 0.5, 80); this.t = TIME; this.ghosts = new Map();
    this.color = { idle: new THREE.Color('#7f9dad'), hit: new THREE.Color('#ff4a30'), old: new THREE.Color('#f0a030') };
    const beam = (c) => new THREE.MeshBasicMaterial({ color: c, toneMapped: false, transparent: true, depthTest: false }); this.beam = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 8).translate(0, 0.5, 0), beam('#ffd24a')); this.inner = new THREE.Mesh(this.beam.geometry, beam('#ff7a3a'));
    this.shell = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.42, 14), beam('#fff2c8')); this.ring = new THREE.Mesh(new THREE.RingGeometry(0.17, 0.24, 28), beam('#ffd24a')); this.ring.material.side = THREE.DoubleSide;
    this.frag = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array(20 * 6), 3)), new THREE.LineBasicMaterial({ color: '#ffb060', transparent: true, depthTest: false, toneMapped: false }));
    for (const o of [this.beam, this.inner, this.shell, this.ring, this.frag]) { o.renderOrder = 5; o.frustumCulled = false; this.scene.add(o); }
  }
  get on() { return this.t < TIME; }
  #ghost(config) {
    const key = config.id; if (this.ghosts.has(key)) return this.ghosts.get(key);
    const bp = getBlueprint(config), g = new THREE.Group(), N = { hull: new THREE.Group(), turret: new THREE.Group(), gun: new THREE.Group(), barrel: new THREE.Group() }, mat = ghostMat(), hot = ghostMat(), d = config.dims, own = [], solid = {}, skin = [];
    N.turret.position.set(...config.turret.pivot); N.gun.position.set(...config.gun.pivot); N.gun.add(N.barrel); N.turret.add(N.gun); N.hull.add(N.turret); g.add(N.hull);
    for (const [n, by] of Object.entries(bp.nodes)) for (const [m, geo] of Object.entries(by)) if (m === 'paint' || m === 'metal') { const o = new THREE.Mesh(geo, n === 'barrel' ? hot : mat); o.renderOrder = 2; N[n].add(o); if (m === 'paint') skin.push(o); }
    const part = (k, node, geo, x, y, z) => { own.push(geo); const o = new THREE.Mesh(geo, solid[k] ||= solidMat()); o.position.set(x, y, z); node.add(o); };
    const w = d.width, l = d.length, h = d.height; part('engine', N.hull, new THREE.BoxGeometry(w * 0.26, h * 0.2, l * 0.17), 0, h * 0.32, -l * 0.27); for (const s of [-1, 1]) for (let i = 0; i < 4; i++) part('engine', N.hull, new THREE.CylinderGeometry(w * 0.03, w * 0.035, h * 0.13, 10).rotateZ(-s * 0.6), s * w * 0.09, h * 0.45, -l * 0.27 + (i - 1.5) * l * 0.042);
    part('gun', N.gun, new THREE.BoxGeometry(w * 0.09, w * 0.1, w * 0.2), 0, 0, -w * 0.12); part('gun', N.gun, new THREE.CylinderGeometry(w * 0.028, w * 0.028, w * 0.3, 12).rotateX(Math.PI / 2), 0, 0, w * 0.1);
    const tr = trackShape(bp.gear); part('trackL', g, tr, bp.gear.trackX, 0, 0); part('trackR', g, tr, -bp.gear.trackX, 0, 0);
    const G = { g, N, mat, hot, solid, own, skin }; this.ghosts.set(key, G); return G;
  }
  /** e = událost zásahu, t = zasažený tank */
  show(e, t) {
    const G = this.#ghost(getTank(t.config.id)), inv = _q.copy(t.quat).invert(); if (this.G) this.scene.remove(this.G.g); this.G = G; this.scene.add(G.g); this.t = 0;
    G.N.turret.rotation.y = t.turretYaw; G.N.gun.rotation.x = -t.gunPitch; G.g.scale.setScalar(t.config.scale || 1); G.g.updateMatrixWorld(true);
    const p = new THREE.Vector3().copy(e.pos).sub(t.pos).applyQuaternion(inv), d = this.d = new THREE.Vector3().copy(e.dir).applyQuaternion(inv).normalize(), L = t.config.dims.length;
    // zásahová plocha je hrubší než model: bod posuneme na skutečný plech
    const ray = new THREE.Raycaster(p.clone().addScaledVector(d, -L), d, 0, L * 2), hit = ray.intersectObjects(G.skin, false)[0], n = new THREE.Vector3(0, 0, 1);
    if (hit) { p.copy(hit.point); n.copy(hit.face.normal).transformDirection(hit.object.matrixWorld); } else n.copy(d).negate(); if (n.dot(d) > 0) n.negate();
    this.p = p; this.pen = e.result === 'pen'; this.len = this.pen ? Math.min(2.4, t.config.dims.width * 0.62) : 2.6; this.out = this.pen ? d.clone() : d.clone().addScaledVector(n, -2 * d.dot(n)).normalize();
    const A = this.frag.geometry.attributes.position, c = p.clone().addScaledVector(d, this.pen ? 0.25 : 0); for (let i = 0; i < 20; i++) { const s = _v.set(Math.random() - 0.5, Math.random() - 0.5, Math.random() - 0.5).multiplyScalar(this.pen ? 1.1 : 1.8).add(this.out).normalize(), k = 0.4 + Math.random() * (this.pen ? this.len * 0.8 : 0.7); A.setXYZ(i * 2, c.x, c.y, c.z); A.setXYZ(i * 2 + 1, c.x + s.x * k, c.y + s.y * k, c.z + s.z * k); } A.needsUpdate = true;
    this.ring.position.copy(p).addScaledVector(n, 0.02); this.ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
    const broke = new Set(e.parts || []), side = t.brokenSide > 0 ? 'trackL' : 'trackR'; this.state = {}; for (const k of ['engine', 'gun', 'trackL', 'trackR']) { const m = k.startsWith('track') ? 'track' : k, mine = m !== 'track' || k === side; this.state[k] = mine && broke.has(m) ? 'hit' : mine && t.modules[m] > 0 ? 'old' : 'idle'; }
    this.dead = !!e.dead; this.yaw = Math.atan2(-d.x, -d.z) + (d.x * Math.cos(0.6) > 0 ? 0.85 : -0.85); this.far = Math.max(L, t.config.dims.width * 1.3) * 1.8; this.mid = t.config.dims.height * 0.45;
  }
  update(dt) {
    if (!this.on) return false; this.t += dt; const k = Math.min(1, this.t / FLY), after = Math.max(0, this.t - FLY), a = Math.min(1, after / 0.16), G = this.G, S = 7, put = (m, at, dir, l) => { m.position.copy(at); m.quaternion.setFromUnitVectors(UP, dir); m.scale.set(1, Math.max(0.001, l), 1); };
    put(this.beam, _v.copy(this.p).addScaledVector(this.d, -S), this.d, S * k); put(this.inner, this.p, this.out, this.len * a); this.inner.visible = after > 0; this.beam.material.opacity = 1 - Math.min(0.55, after * 0.6); this.inner.material.color.set(this.pen ? '#ff7a3a' : '#cfd6da');
    this.shell.position.copy(this.p).addScaledVector(this.d, -S * (1 - k)); if (after > 0) this.shell.position.copy(this.p).addScaledVector(this.out, this.len * a); this.shell.quaternion.setFromUnitVectors(UP, after > 0 ? this.out : this.d); this.shell.visible = a < 1 || !this.pen;
    this.frag.visible = after > 0; this.frag.material.opacity = Math.max(0, 1 - Math.max(0, after - 0.5) * 0.5); this.ring.visible = after > 0; this.ring.scale.setScalar(1 + Math.max(0, 0.5 - after) * 2.4);
    const blink = after > 0 ? 0.7 + 0.3 * Math.cos(after * 9) : 0; for (const [n, st] of Object.entries(this.state)) { const u = G.solid[n].uniforms.uC.value; if (st === 'hit') u.copy(this.color.idle).lerp(this.color.hit, blink); else u.copy(this.color[st]); }
    for (const m of [G.mat, G.hot]) m.uniforms.uC.value.set(this.dead && after > 0 ? '#c4553c' : '#8fc4dc');
    const y = this.yaw + this.t * 0.09, e = 0.36; this.cam.position.set(Math.sin(y) * Math.cos(e) * this.far, this.mid + Math.sin(e) * this.far, Math.cos(y) * Math.cos(e) * this.far); this.cam.lookAt(0, this.mid, 0); return this.on;
  }
  /** box = výřez na obrazovce v bodech CSS */
  render(box) {
    if (!this.on || !box?.width) return; const r = this.r, auto = r.autoClear, sh = r.shadowMap.autoUpdate, y = innerHeight - box.bottom; this.cam.aspect = box.width / box.height; this.cam.updateProjectionMatrix();
    this.old ||= new THREE.Color(); r.getClearColor(this.old); const al = r.getClearAlpha(); r.setRenderTarget(null); r.shadowMap.autoUpdate = false; r.autoClear = true; r.setClearColor('#22323c', 1); r.setViewport(box.left, y, box.width, box.height); r.setScissor(box.left, y, box.width, box.height); r.setScissorTest(true);
    r.render(this.scene, this.cam);
    r.setScissorTest(false); r.setViewport(0, 0, innerWidth, innerHeight); r.setClearColor(this.old, al); r.autoClear = auto; r.shadowMap.autoUpdate = sh;
  }
  hide() { this.t = TIME; }
  dispose() { for (const G of this.ghosts.values()) { G.own.forEach((g) => g.dispose()); [G.mat, G.hot, ...Object.values(G.solid)].forEach((m) => m.dispose()); } this.ghosts.clear(); for (const o of [this.beam, this.shell, this.ring, this.frag]) { o.geometry.dispose(); o.material.dispose(); } this.inner.material.dispose(); }
}
