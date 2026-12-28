// Společné matematické funkce, náhoda a šum. Bez závislosti na prohlížeči.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** Exponenciální tlumení nezávislé na délce snímku. */
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const approach = (v, target, step) =>
  v < target ? Math.min(v + step, target) : Math.max(v - step, target);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (Math.PI * 2);
  if (a < 0) a += Math.PI * 2;
  return a - Math.PI;
};
export const lerpAngle = (a, b, t) => a + wrapAngle(b - a) * t;

/** Deterministický generátor (mulberry32) – stejné semínko dá stejnou mapu. */
export function makeRng(seed) {
  let s = seed >>> 0;
  const rng = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  rng.range = (a, b) => a + (b - a) * rng();
  rng.int = (a, b) => Math.floor(rng.range(a, b + 1));
  rng.pick = (arr) => arr[Math.floor(rng() * arr.length)];
  rng.gauss = () => {
    const u = Math.max(rng(), 1e-9);
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rng());
  };
  return rng;
}

/** Gradientní 2D šum. Parametr `period` umožní bezešvé dlaždice textur. */
export class Noise2D {
  constructor(seed = 1) {
    const rng = makeRng(seed);
    const p = Array.from({ length: 256 }, (_, i) => i);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      [p[i], p[j]] = [p[j], p[i]];
    }
    this.perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) this.perm[i] = p[i & 255];
    this.gx = new Float32Array(256);
    this.gy = new Float32Array(256);
    for (let i = 0; i < 256; i++) {
      this.gx[i] = Math.cos((i / 256) * Math.PI * 2);
      this.gy[i] = Math.sin((i / 256) * Math.PI * 2);
    }
  }
  /** Hodnota zhruba v rozsahu -1..1 */
  get(x, y, period = 0) {
    let x0 = Math.floor(x), y0 = Math.floor(y);
    const fx = x - x0, fy = y - y0;
    let x1 = x0 + 1, y1 = y0 + 1;
    if (period) {
      x0 = ((x0 % period) + period) % period;
      y0 = ((y0 % period) + period) % period;
      x1 %= period; y1 %= period;
      if (x1 < 0) x1 += period;
      if (y1 < 0) y1 += period;
    }
    const P = this.perm;
    const g = (ix, iy, dx, dy) => {
      const h = P[P[ix & 255] + (iy & 255)];
      return this.gx[h] * dx + this.gy[h] * dy;
    };
    const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10);
    const v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
    return 1.5 * lerp(
      lerp(g(x0, y0, fx, fy), g(x1, y0, fx - 1, fy), u),
      lerp(g(x0, y1, fx, fy - 1), g(x1, y1, fx - 1, fy - 1), u), v);
  }
  fbm(x, y, oct = 4, period = 0) {
    let a = 0.5, s = 0, f = 1;
    for (let i = 0; i < oct; i++) {
      s += a * this.get(x * f + i * 17 * (period ? 0 : 1), y * f, period ? period * f : 0);
      a *= 0.5; f *= 2;
    }
    return s;
  }
}
