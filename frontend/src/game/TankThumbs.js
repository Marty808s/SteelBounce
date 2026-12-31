// Obrázky tanků do výzkumného stromu. Hotové jsou v src/assets/thumbs (tools/make-thumbs.py);
// tank, který tam obrázek ještě nemá, se vyfotí za běhu.
import * as THREE from 'three';
import { TankView } from '../tank/TankView.js';
import { getTank } from '../tank/TankRegistry.js';
import { bounds } from '../utils/bounds.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const READY = Object.fromEntries(Object.entries(import.meta.glob('../assets/thumbs/*.webp', { query: '?inline', import: 'default', eager: true })).map(([p, u]) => [p.split('/').pop().slice(0, -5), u]));

export class TankThumbs {
  constructor(renderer) { this.r = renderer; this.cache = new Map(); }
  /** Nový prvek s obrázkem tanku */
  get(id) {
    if (READY[id]) { const i = new Image(); i.src = READY[id]; i.alt = ''; return i; }
    const c = this.draw(id), k = document.createElement('canvas'); k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); return k;
  }
  /** Obrázek oříznutý těsně podle tanku i s dělem, na malé karty v továrně */
  cut(id) {
    const k = document.createElement('canvas'), src = this.get(id), done = (c) => { k.width = c.width; k.height = c.height; k.getContext('2d').drawImage(c, 0, 0); };
    this.cuts ||= new Map(); if (this.cuts.has(id)) { done(this.cuts.get(id)); return k; }
    const work = () => {
      const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true }); c.width = W; c.height = H; g.drawImage(src, 0, 0);
      const [x0, y0, x1, y1] = bounds(g.getImageData(0, 0, W, H).data, W, H), o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height); this.cuts.set(id, o); done(o);
    };
    if (src.tagName === 'IMG' && !(src.complete && src.naturalWidth)) src.decode().then(work, () => {}); else work(); return k;
  }
  draw(id) {
    if (this.cache.has(id)) return this.cache.get(id);
    const r = this.r, W = 480, H = 220, out = document.createElement('canvas'); out.width = W; out.height = H;
    if (!this.scene) {
      const s = this.scene = new THREE.Scene(); s.background = new THREE.Color('#d6cda9'); const pm = new THREE.PMREMGenerator(r); s.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; pm.dispose(); s.environmentIntensity = 0.55;
      const l = new THREE.DirectionalLight('#fff2dc', 3.2); l.position.set(6, 8, 5); s.add(l); this.cam = new THREE.PerspectiveCamera(19.5, W / H, 1, 60);
    }
    const c = getTank(id), v = new TankView(c, { number: '' }); this.scene.add(v.group);
    // všechny tanky ve stejném měřítku, aby šlo porovnat velikost
    this.cam.position.set(14.5, 4.6, 11.5); this.cam.lookAt(0, 1.25, 1.45);
    const size = r.getSize(new THREE.Vector2()), pr = r.getPixelRatio(), tone = r.toneMapping, sh = r.shadowMap.autoUpdate;
    r.setPixelRatio(1); r.setSize(W, H, false); r.toneMapping = THREE.NoToneMapping; r.render(this.scene, this.cam); out.getContext('2d').drawImage(r.domElement, 0, 0, W, H);
    r.toneMapping = tone; r.shadowMap.autoUpdate = sh; r.setPixelRatio(pr); r.setSize(size.x, size.y, false); v.dispose();
    this.cache.set(id, out); return out;
  }
}
