// Kolizní svět: výškové pole terénu + kruhové a otočené obdélníkové překážky.
//
// Proč ne Rapier: hra je arkádová a tank je kinematický (drží se terénu).
// Vlastní řešení je výrazně lehčí, plně deterministické a běží i v Node.js,
// což se bude hodit pro autoritativní multiplayerový server.

import { clamp } from '../utils/math.js';

const CELL = 12;

export class CollisionWorld {
  /** @param heightField objekt s metodou heightAt(x, z) */
  constructor(heightField) {
    this.field = heightField;
    this.colliders = [];
    this.cells = new Map();
    this.stamp = 0;
  }

  add(c) {
    c.id = this.colliders.length;
    c.active = true;
    c._s = 0;
    if (c.kind === 'box') {
      c.cos = Math.cos(c.rot || 0);
      c.sin = Math.sin(c.rot || 0);
      c.bound = Math.hypot(c.hw, c.hd);
    } else c.bound = c.r;
    this.colliders.push(c);
    const x0 = Math.floor((c.x - c.bound) / CELL), x1 = Math.floor((c.x + c.bound) / CELL);
    const z0 = Math.floor((c.z - c.bound) / CELL), z1 = Math.floor((c.z + c.bound) / CELL);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const k = i * 4096 + j;
        let l = this.cells.get(k);
        if (!l) this.cells.set(k, (l = []));
        l.push(c);
      }
    return c;
  }

  /** Kopie pro další bitvu na stejné mapě: překážky se v ní ničí zvlášť, terén je společný */
  clone() {
    const w = new CollisionWorld(this.field), twin = new Map();
    for (const c of this.colliders) { const q = { ...c, _s: 0 }; twin.set(c, q); w.colliders.push(q); }
    for (const [k, l] of this.cells) w.cells.set(k, l.map((c) => twin.get(c)));
    return w;
  }

  query(x, z, r, cb) {
    const s = ++this.stamp;
    const x0 = Math.floor((x - r) / CELL), x1 = Math.floor((x + r) / CELL);
    const z0 = Math.floor((z - r) / CELL), z1 = Math.floor((z + r) / CELL);
    for (let i = x0; i <= x1; i++)
      for (let j = z0; j <= z1; j++) {
        const l = this.cells.get(i * 4096 + j);
        if (!l) continue;
        for (const c of l) {
          if (c._s === s || !c.active) continue;
          c._s = s;
          cb(c);
        }
      }
  }

  /** Vytlačení kruhu z překážky. Vrací {x,z} posun nebo null. */
  static pushOut(c, x, z, r) {
    if (c.kind === 'circle') {
      const dx = x - c.x, dz = z - c.z, d = Math.hypot(dx, dz), m = r + c.r;
      if (d >= m) return null;
      if (d < 1e-5) return { x: m, z: 0 };
      return { x: (dx / d) * (m - d), z: (dz / d) * (m - d) };
    }
    const dx = x - c.x, dz = z - c.z;
    const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
    const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd);
    let px = lx - qx, pz = lz - qz;
    const d = Math.hypot(px, pz);
    if (d >= r) return null;
    if (d > 1e-5) {
      const k = (r - d) / d;
      px *= k; pz *= k;
    } else {
      // střed kruhu je uvnitř – vytlač nejkratší cestou
      const ox = c.hw - Math.abs(lx) + r, oz = c.hd - Math.abs(lz) + r;
      if (ox < oz) { px = lx < 0 ? -ox : ox; pz = 0; }
      else { pz = lz < 0 ? -oz : oz; px = 0; }
    }
    return { x: px * c.cos + pz * c.sin, z: -px * c.sin + pz * c.cos };
  }

  /** Průsečík paprsku s jednou překážkou. Vrací t nebo Infinity, normálu zapíše do n. */
  static rayCollider(c, o, d, max, n) {
    if (c.shape) { // složený tvar: bere se nejbližší část
      let best = Infinity; const m = { x: 0, y: 0, z: 0 };
      for (const q of c.shape) { const t = CollisionWorld.rayCollider(q, o, d, Math.min(max, best), m); if (t < best) { best = t; n.x = m.x; n.y = m.y; n.z = m.z; } }
      return best;
    }
    if (c.kind === 'circle') {
      const ox = o.x - c.x, oz = o.z - c.z;
      const a = d.x * d.x + d.z * d.z;
      if (a < 1e-9) return Infinity;
      const b = ox * d.x + oz * d.z, q = ox * ox + oz * oz - c.r * c.r;
      const D = b * b - a * q;
      if (D < 0) return Infinity;
      const t = (-b - Math.sqrt(D)) / a;
      if (t < 0 || t > max) return Infinity;
      const y = o.y + d.y * t;
      if (y > c.y1 || y < c.y0) return Infinity;
      n.x = (ox + d.x * t) / c.r; n.y = 0; n.z = (oz + d.z * t) / c.r;
      return t;
    }
    const dx = o.x - c.x, dz = o.z - c.z;
    const lo = [dx * c.cos - dz * c.sin, o.y - (c.y0 + c.y1) / 2, dx * c.sin + dz * c.cos];
    const ld = [d.x * c.cos - d.z * c.sin, d.y, d.x * c.sin + d.z * c.cos];
    const h = [c.hw, (c.y1 - c.y0) / 2, c.hd];
    const hit = raySlab(lo, ld, h, max);
    if (!hit) return Infinity;
    const l = [0, 0, 0];
    l[hit.axis] = hit.sign;
    n.x = l[0] * c.cos + l[2] * c.sin; n.y = l[1]; n.z = -l[0] * c.sin + l[2] * c.cos;
    return hit.t;
  }

  /**
   * Paprsek proti terénu a překážkám.
   * opts.trees – 'hit' (výchozí), 'ignore', 'count' (spočítá stromy v cestě)
   * opts.from – překážky blíž než tolik metrů se přeskočí (terén ne)
   */
  raycast(o, d, max, opts = {}) {
    const res = { t: max, type: null, collider: null, normal: { x: 0, y: 1, z: 0 }, trees: 0 };
    const treeMode = opts.trees || 'hit';
    const s = ++this.stamp;
    const n = { x: 0, y: 0, z: 0 };
    // překážky – projdeme buňky podél paprsku
    const horiz = Math.hypot(d.x, d.z);
    const steps = Math.ceil((max * horiz) / (CELL * 0.5)) + 1;
    let last = null;
    for (let i = 0; i <= steps; i++) {
      const t = Math.min(max, horiz > 1e-6 ? (i * CELL * 0.5) / horiz : 0);
      if (t - CELL * 2 > res.t) break;
      const cx = Math.floor((o.x + d.x * t) / CELL), cz = Math.floor((o.z + d.z * t) / CELL);
      const k = cx * 4096 + cz;
      if (k === last) continue;
      last = k;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const l = this.cells.get((cx + a) * 4096 + cz + b);
        if (!l) continue;
        for (const c of l) {
          if (c._s === s || !c.active) continue;
          c._s = s;
          if (c.tree && treeMode === 'ignore') continue;
          if (opts.thin === 'ignore' && c.breakable && c.breakable <= 1) continue; // plot a lampa střelu ani zaměřovač nezastaví
          const tt = CollisionWorld.rayCollider(c, o, d, res.t, n);
          if (tt < (opts.from || 0)) continue;
          if (tt < res.t) {
            if (c.tree && treeMode === 'count') { res.trees++; continue; }
            res.t = tt; res.type = 'object'; res.collider = c;
            res.normal = { x: n.x, y: n.y, z: n.z };
          }
        }
      }
    }
    // terén – krokování s půlením
    const step = opts.step || 1.5;
    let pt = 0, above = o.y - this.field.heightAt(o.x, o.z);
    if (above > 0) {
      for (let t = step; pt < res.t; t += Math.max(step, above * 0.35)) {
        const tt = Math.min(t, res.t);
        const h = o.y + d.y * tt - this.field.heightAt(o.x + d.x * tt, o.z + d.z * tt);
        if (h <= 0) {
          let a = pt, b = tt;
          for (let i = 0; i < 10; i++) {
            const m = (a + b) / 2;
            if (o.y + d.y * m - this.field.heightAt(o.x + d.x * m, o.z + d.z * m) > 0) a = m; else b = m;
          }
          res.t = b; res.type = 'terrain'; res.collider = null;
          res.normal = this.field.normalAt(o.x + d.x * b, o.z + d.z * b);
          break;
        }
        above = h; pt = tt; t = tt;
        if (tt >= res.t) break;
      }
    }
    res.point = { x: o.x + d.x * res.t, y: o.y + d.y * res.t, z: o.z + d.z * res.t };
    return res;
  }
}

/** Paprsek proti kvádru se středem v počátku. h = poloviční rozměry. */
export function raySlab(o, d, h, max) {
  let t0 = 0, t1 = max, axis = -1, sign = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) {
      if (Math.abs(o[i]) > h[i]) return null;
      continue;
    }
    let a = (-h[i] - o[i]) / d[i], b = (h[i] - o[i]) / d[i], s = -1;
    if (a > b) { [a, b] = [b, a]; s = 1; }
    if (a > t0) { t0 = a; axis = i; sign = s; }
    if (b < t1) t1 = b;
    if (t0 > t1) return null;
  }
  if (axis < 0) return null;
  return { t: t0, axis, sign };
}
