// Navigační mřížka a hledání cesty A*.

import { clamp } from '../utils/math.js';
import { CollisionWorld } from '../physics/CollisionWorld.js';

export class NavGrid {
  constructor(field, collision, cell = 5) {
    this.cell = cell;
    this.half = field.playHalf;
    this.n = Math.floor((this.half * 2) / cell);
    const N = this.n * this.n;
    this.cost = new Float32Array(N); // 0 = neprůjezdné
    this.cellCost = (i, j) => {
      const x = this.wx(i), z = this.wx(j);
      const ny = field.normalAt(x, z).y;
      const depth = field.water == null ? 0 : field.water - field.heightAt(x, z);
      let c = 1 + (1 - ny) * 14 + (depth > 0.2 ? 2.5 : 0);
      if (ny < 0.83 || depth > 1.15 || i < 1 || j < 1 || i > this.n - 2 || j > this.n - 2) c = 0;
      if (c) collision.query(x, z, 3, (o) => {
        if (!CollisionWorld.pushOut(o, x, z, 2.6)) return;
        if (o.breakable) c = c && c + (o.breakable > 3 ? 5 : 1.2); else c = 0;
      });
      return c;
    };
    for (let j = 0; j < this.n; j++) for (let i = 0; i < this.n; i++) this.cost[j * this.n + i] = this.cellCost(i, j);
    this.#keepLargestRegion();
    this.g = new Float32Array(N); this.from = new Int32Array(N); this.mark = new Int32Array(N); this.run = 0;
  }
  /** Po zřícení budovy se otevřou nové cesty. */
  refresh(x, z, r) { for (let j = this.ci(z - r); j <= this.ci(z + r); j++) for (let i = this.ci(x - r); i <= this.ci(x + r); i++) this.cost[j * this.n + i] = this.cellCost(i, j); }
  /** Nedostupné plošiny a kapsy vyřadí, aby se k nim AI nesnažila dojet. */
  #keepLargestRegion() {
    const n = this.n, comp = new Int32Array(n * n);
    let c = 0, best = 0, size = 0;
    for (let s = 0; s < n * n; s++) {
      if (!this.cost[s] || comp[s]) continue;
      const q = [s]; comp[s] = ++c; let k = 0;
      while (q.length) {
        const id = q.pop(); k++;
        for (const o of [id + 1, id - 1, id + n, id - n]) if (this.cost[o] && !comp[o]) { comp[o] = c; q.push(o); }
      }
      if (k > size) { size = k; best = c; }
    }
    for (let s = 0; s < n * n; s++) if (comp[s] !== best) this.cost[s] = 0;
  }
  wx(i) { return -this.half + (i + 0.5) * this.cell; }
  ci(x) { return clamp(Math.floor((x + this.half) / this.cell), 0, this.n - 1); }
  isFree(x, z) { return Math.abs(x) < this.half && Math.abs(z) < this.half && this.cost[this.ci(z) * this.n + this.ci(x)] > 0; }

  randomFree(rng, R = this.half) {
    for (let k = 0; k < 60; k++) {
      const x = rng.range(-R, R), z = rng.range(-R, R);
      if (this.isFree(x, z)) return { x, z };
    }
    return { x: 0, z: 0 };
  }

  #nearest(i, j) {
    if (this.cost[j * this.n + i]) return j * this.n + i;
    for (let r = 1; r < 9; r++) for (let b = -r; b <= r; b++) for (let a = -r; a <= r; a++) {
      if (Math.max(Math.abs(a), Math.abs(b)) !== r) continue;
      const x = i + a, y = j + b;
      if (x >= 0 && y >= 0 && x < this.n && y < this.n && this.cost[y * this.n + x]) return y * this.n + x;
    }
    return -1;
  }

  /** Vrací seznam bodů {x,z}, nebo null. */
  findPath(x0, z0, x1, z1) {
    const n = this.n, start = this.#nearest(this.ci(x0), this.ci(z0)), goal = this.#nearest(this.ci(x1), this.ci(z1));
    if (start < 0 || goal < 0) return null;
    const run = ++this.run, gi = goal % n, gj = (goal / n) | 0;
    const heap = [], key = [];
    const push = (id, k) => {
      let i = heap.length; heap.push(id); key.push(k);
      while (i) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p; }
      heap[i] = id; key[i] = k;
    };
    const pop = () => {
      const top = heap[0], id = heap.pop(), k = key.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = i * 2 + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && key[c + 1] < key[c]) c++;
          if (key[c] >= k) break;
          heap[i] = heap[c]; key[i] = key[c]; i = c;
        }
        heap[i] = id; key[i] = k;
      }
      return top;
    };
    const H = (id) => { const a = Math.abs((id % n) - gi), b = Math.abs(((id / n) | 0) - gj); return Math.max(a, b) + 0.414 * Math.min(a, b); };
    this.g[start] = 0; this.from[start] = -1; this.mark[start] = run;
    push(start, H(start));
    let found = false, guard = 0;
    while (heap.length && guard++ < 40000) {
      const id = pop();
      if (id === goal) { found = true; break; }
      const i = id % n, j = (id / n) | 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) {
        if (!a && !b) continue;
        const x = i + a, y = j + b;
        if (x < 0 || y < 0 || x >= n || y >= n) continue;
        const nid = y * n + x, c = this.cost[nid];
        if (!c) continue;
        if (a && b && (!this.cost[j * n + x] || !this.cost[y * n + i])) continue; // neřezat rohy
        const g = this.g[id] + c * (a && b ? 1.414 : 1);
        if (this.mark[nid] === run && this.g[nid] <= g) continue;
        this.mark[nid] = run; this.g[nid] = g; this.from[nid] = id;
        push(nid, g + H(nid));
      }
    }
    if (!found) return null;
    const ids = [];
    for (let id = goal; id >= 0; id = this.from[id]) ids.push(id);
    ids.reverse();
    // vyhlazení: vynechej body, mezi kterými je volná přímá cesta
    const out = [];
    let a = 0;
    while (a < ids.length - 1) {
      let b = Math.min(ids.length - 1, a + 10);
      while (b > a + 1 && !this.#clear(ids[a], ids[b])) b--;
      out.push({ x: this.wx(ids[b] % n), z: this.wx((ids[b] / n) | 0) });
      a = b;
    }
    return out;
  }
  #clear(p, q) {
    const n = this.n, x0 = p % n, y0 = (p / n) | 0, x1 = q % n, y1 = (q / n) | 0;
    const s = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    for (let i = 0; i <= s; i++) {
      const c = this.cost[Math.round(y0 + ((y1 - y0) * i) / s) * n + Math.round(x0 + ((x1 - x0) * i) / s)];
      if (!c || c > 3.2) return false;
    }
    return true;
  }
}
