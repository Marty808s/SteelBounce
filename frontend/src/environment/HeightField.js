// Výškové pole terénu sdílené fyzikou, AI i grafikou.
import { clamp } from '../utils/math.js';

export class HeightField {
  constructor(size, cells) {
    this.size = size; this.cells = cells; this.half = size / 2; this.step = size / cells;
    this.n = cells + 1;
    this.h = new Float32Array(this.n * this.n);
    this.water = null; this.playHalf = this.half - 25;
    this.grip = null; this.gripN = 0;
  }
  at(i, j) { return this.h[clamp(j, 0, this.n - 1) * this.n + clamp(i, 0, this.n - 1)]; }
  heightAt(x, z) {
    const u = clamp((x + this.half) / this.step, 0, this.cells - 1e-4), v = clamp((z + this.half) / this.step, 0, this.cells - 1e-4);
    const i = u | 0, j = v | 0, a = u - i, b = v - j, n = this.n, h = this.h, k = j * n + i;
    // shodné dělení na trojúhelníky jako u vykreslené sítě
    if (a + b <= 1) return h[k] + (h[k + 1] - h[k]) * a + (h[k + n] - h[k]) * b;
    return h[k + n + 1] + (h[k + n] - h[k + n + 1]) * (1 - a) + (h[k + 1] - h[k + n + 1]) * (1 - b);
  }
  /** Zamrzlá hladina: tank po ní klouže */
  iceAt(x, z) {
    if (!this.ice) return false;
    const i = Math.round((x + this.half) / this.step), j = Math.round((z + this.half) / this.step);
    return i >= 0 && j >= 0 && i < this.n && j < this.n && this.ice[j * this.n + i] > 0.25;
  }
  normalAt(x, z) {
    const e = 1.2;
    const dx = this.heightAt(x - e, z) - this.heightAt(x + e, z), dz = this.heightAt(x, z - e) - this.heightAt(x, z + e);
    const l = Math.hypot(dx, 2 * e, dz);
    return { x: dx / l, y: (2 * e) / l, z: dz / l };
  }
  /** Přilnavost povrchu: silnice 1.1, tráva 1, bahno/písek méně. */
  gripAt(x, z) {
    if (!this.grip) return 1;
    const i = clamp(((x + this.half) / this.size) * this.gripN, 0, this.gripN - 1) | 0;
    const j = clamp(((z + this.half) / this.size) * this.gripN, 0, this.gripN - 1) | 0;
    return this.grip[j * this.gripN + i];
  }
}
