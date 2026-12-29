// Procedurální bezešvé textury. Vše vzniká při načtení, hra nestahuje žádné obrázky.
import * as THREE from 'three';
import { Noise2D, clamp, smoothstep, lerp } from './math.js';
import { groundSheet } from './groundTiles.js';

const hex = (h) => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
export const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const rgb = (c) => (typeof c === 'string' ? hex(c) : c);

function finish(data, size, srgb, ch = THREE.RGBAFormat) {
  const t = new THREE.DataTexture(data, size, size, ch);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

/** fn(u, v) -> [r, g, b, výška 0..1, drsnost 0..1]; vrátí barvu, normálu a drsnost */
export function makeTile(size, fn, { bump = 2, rough = true } = {}) {
  const col = new Uint8Array(size * size * 4), H = new Float32Array(size * size), ro = rough ? new Uint8Array(size * size * 4) : null;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, p = fn(i / size, j / size);
    col[k * 4] = clamp(p[0], 0, 255); col[k * 4 + 1] = clamp(p[1], 0, 255); col[k * 4 + 2] = clamp(p[2], 0, 255);
    H[k] = p[3]; col[k * 4 + 3] = clamp(p[3] * 255, 0, 255);
    if (ro) { ro[k * 4] = 255; ro[k * 4 + 1] = clamp((p[4] ?? 0.9) * 255, 0, 255); ro[k * 4 + 2] = clamp((p[5] ?? 0) * 255, 0, 255); ro[k * 4 + 3] = 255; }
  }
  const nor = new Uint8Array(size * size * 4), s = bump * size / 128;
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const w = (a, b) => H[((b + size) % size) * size + ((a + size) % size)];
    const dx = (w(i - 1, j) - w(i + 1, j)) * s, dy = (w(i, j - 1) - w(i, j + 1)) * s, l = Math.hypot(dx, dy, 1), k = (j * size + i) * 4;
    nor[k] = (dx / l * 0.5 + 0.5) * 255; nor[k + 1] = (dy / l * 0.5 + 0.5) * 255; nor[k + 2] = (1 / l * 0.5 + 0.5) * 255; nor[k + 3] = 255;
  }
  return { col, nor, map: finish(col, size, true), normalMap: finish(nor, size, false), roughnessMap: ro ? finish(ro, size, false) : null };
}

const N = new Noise2D(77), N2 = new Noise2D(5);
const cache = new Map();
const once = (key, f) => { if (!cache.has(key)) cache.set(key, f()); return cache.get(key); };

// ---------- terén ----------
export const groundTile = (kind, c, size = 512) => once(`g${kind}${c}${size}`, () => groundSheet(kind, c, size));

// ---------- pancíř ----------
export const camoTile = (id, p) => once(`camo${id}`, () => {
  const nA = new Noise2D(p.seed), nB = new Noise2D(p.seed + 9), C = p.colors.map(rgb);
  const cells = []; const rr = new Noise2D(p.seed);
  for (let i = 0; i < 26; i++) cells.push([(rr.perm[i] / 255), (rr.perm[i + 40] / 255), rr.perm[i + 80] % C.length]);
  return makeTile(512, (u, v) => {
    let c = C[0];
    if (p.style === 'blob') {
      const a = nA.fbm(u * 3, v * 3, 3, 3), b = nB.fbm(u * 3, v * 3, 3, 3);
      if (C[1] && a > 0.08) c = C[1];
      if (C[2] && b > 0.17) c = C[2];
    } else if (p.style === 'stripe') {
      const w = nA.fbm(u * 2, v * 2, 3, 2) * 0.5, s = Math.sin((u * 2 + v * 2 + w) * Math.PI * 2);
      if (s > 0.35) c = C[1]; else if (C[2] && s < -0.78) c = C[2];
    } else if (p.style === 'splinter') {
      let d = 9;
      for (const q of cells) { let dx = Math.abs(u - q[0]), dy = Math.abs(v - q[1]); dx = Math.min(dx, 1 - dx); dy = Math.min(dy, 1 - dy); const e = Math.max(dx * 1.2 + dy * 0.4, dy); if (e < d) { d = e; c = C[q[2]]; } }
    }
    const f = N.fbm(u * 40, v * 40, 3, 40), m = N2.fbm(u * 6, v * 6, 4, 6), streak = N.get(u * 60, v * 5, 0) * 0 + N2.get(u * 64, v * 4, 64);
    const chip = smoothstep(0.42, 0.5, N.fbm(u * 28, v * 28, 4, 28) + m * 0.35);
    const k = 1 + m * 0.28 + f * 0.10 + streak * 0.07;
    const col = mix3(c.map((x) => x * k), [92, 84, 72], chip * 0.7);
    return [...col, 0.5 + f * 0.17 - chip * 0.03, clamp(0.68 + m * 0.35 + f * 0.15 - chip * 0.2, 0.3, 1), chip * 0.5];
  }, { bump: 0.7 });
});

// ---------- stavby ----------
const T = {
  plaster: (u, v) => { const f = N.fbm(u * 20, v * 20, 4, 20), m = N2.fbm(u * 3, v * 3, 4, 3), g = smoothstep(0.35, 0, v % 1) * 0; const e = N2.fbm(u * 9 + 3, v * 9, 4, 9), cr = smoothstep(0.37, 0.4, m + e * 0.12), rim = smoothstep(0.31, 0.37, m + e * 0.12) - cr, rain = N.fbm(u * 22, v * 2, 3, 22), br = Math.min(smoothstep(0, 0.12, (v * 18) % 1), smoothstep(0, 0.07, (u * 9 + (Math.floor(v * 18) % 2) * 0.5) % 1)); return [...mix3(mix3([225, 218, 200], [158, 104, 80], cr * (0.55 + br * 0.3)), [196, 184, 162], rim * 0.6).map((c) => c * (1 + f * 0.1 + m * 0.12 + rain * 0.13 + e * 0.07 - g)), 0.6 + f * 0.16 - cr * (0.3 - br * 0.1), 0.95]; },
  brick: (u, v) => { const r = Math.floor(v * 16), x = u * 8 + (r % 2) * 0.5, bx = x % 1, by = (v * 16) % 1; const mort = Math.min(smoothstep(0, 0.07, bx), smoothstep(1, 0.93, bx), smoothstep(0, 0.14, by), smoothstep(1, 0.86, by)); const id = N.get(Math.floor(x) % 8 * 3.7 + 0.5, r * 2.3 + 0.5), f = N2.fbm(u * 40, v * 40, 3, 40); return [...mix3([150, 142, 130], [146 + id * 40, 82 + id * 26, 62 + id * 18], mort).map((c) => c * (1 + f * 0.25)), mort * 0.7 + f * 0.15, 0.95]; },
  stone: (u, v) => { const w = N.fbm(u * 6, v * 6, 2, 6) * 0.12, r = Math.floor(v * 7 + w), x = u * 5 + (r % 2) * 0.45 + w, bx = ((x % 1) + 1) % 1, by = (((v * 7 + w) % 1) + 1) % 1; const m = Math.min(smoothstep(0, 0.1, bx), smoothstep(1, 0.9, bx), smoothstep(0, 0.13, by), smoothstep(1, 0.87, by)); const id = N2.get(Math.floor(x) * 3.1 + 0.5, r * 2.7 + 0.5), f = N.fbm(u * 30, v * 30, 4, 30); return [...mix3([92, 86, 76], [152 + id * 40, 144 + id * 36, 128 + id * 30], m).map((c) => c * (1 + f * 0.35)), m * 0.7 + f * 0.3, 0.95]; },
  tiles: (u, v) => { const r = Math.floor(v * 14), x = u * 14, by = (v * 14) % 1, arc = Math.sin((x % 1) * Math.PI), id = N.get(Math.floor(x) * 2.3 + 0.5, r * 1.7 + 0.5), f = N2.fbm(u * 20, v * 20, 3, 20); const h = arc * 0.5 + (1 - by) * 0.5; return [...[146 + id * 44, 92 + id * 30, 72 + id * 24].map((c) => c * (0.55 + h * 0.6) * (1 + f * 0.35)), h, 0.9]; },
  wood: (u, v) => { const x = u * 9, b = x % 1, id = N.get(Math.floor(x) * 5.3 + 0.5, 1.5), g = N2.get(u * 90, v * 3, 90) * 0.5 + N.fbm(u * 45, v * 6, 3, 45) * 0.7, gap = Math.min(smoothstep(0, 0.06, b), smoothstep(1, 0.94, b)); return [...[118 + id * 34, 92 + id * 27, 66 + id * 20].map((c) => c * (0.35 + gap * 0.65) * (1 + g * 0.35)), gap * 0.7 + g * 0.15, 0.92]; },
  concrete: (u, v) => { const f = N.fbm(u * 30, v * 30, 4, 30), m = N2.fbm(u * 4, v * 4, 4, 4), s = Math.min(smoothstep(0, 0.012, (v * 3) % 1), smoothstep(1, 0.988, (v * 3) % 1)); return [...[148, 144, 134].map((c) => c * (0.82 + s * 0.18) * (1 + f * 0.12 + m * 0.35)), 0.4 + s * 0.25 + f * 0.25, 0.93]; },
  metal: (u, v) => { const w = Math.sin(u * 16 * Math.PI * 2) * 0.5 + 0.5, m = N.fbm(u * 5, v * 5, 5, 5), ru = smoothstep(0.2, 0.5, m + N2.fbm(u * 24, v * 24, 3, 24) * 0.3) * 0.7; return [...mix3([172, 174, 172], [122, 72, 44], ru).map((c) => c * (0.72 + w * 0.3)), w, 0.55 + ru * 0.4, 0.5 - ru * 0.5]; },
  // natřený plech: hladká barva, u svarů a v koutech prokvétá rez
  paint: (u, v) => { const m = N.fbm(u * 3 + 5, v * 3, 5, 3), f = N2.fbm(u * 24, v * 24, 3, 24), ru = smoothstep(0.2, 0.46, m + f * 0.3), s = Math.min(Math.abs((v * 2) % 1 - 0.5), Math.abs((u * 2 + (v < 0.5 ? 0.5 : 0)) % 1 - 0.5)) < 0.006 ? 1 : 0; return [...mix3([222, 220, 212], [138, 84, 54], ru * 0.85).map((c) => c * (0.93 + f * 0.1 + m * 0.12 - s * 0.16)), 0.5 + f * 0.05 - ru * 0.12 + s * 0.2, 0.58 + ru * 0.34, 0]; },
  plate: (u, v) => { const m = N.fbm(u * 4, v * 4, 5, 4), f = N2.fbm(u * 26, v * 26, 3, 26), ru = smoothstep(-0.12, 0.3, m + f * 0.35); return [...mix3([92, 86, 80], [150, 92, 58], ru).map((c) => c * (0.8 + f * 0.35 + m * 0.3)), 0.5 + f * 0.3 + ru * 0.15, 0.7 + ru * 0.28, 0.5 - ru * 0.5]; },
  adobe: (u, v) => { const f = N.fbm(u * 26, v * 26, 4, 26), m = N2.fbm(u * 4, v * 4, 4, 4), c = smoothstep(0.05, 0, Math.abs(N.fbm(u * 7, v * 7, 3, 7))) * 0.4; return [...[196, 154, 110].map((q) => q * (1 + f * 0.16 + m * 0.28 - c * 0.35)), 0.5 + f * 0.35 - c * 0.5, 0.97]; },
  burlap: (u, v) => { const r = Math.floor(v * 6), x = u * 4 + (r % 2) * 0.5, a = Math.sin((x % 1) * Math.PI), b = Math.sin(((v * 6) % 1) * Math.PI), h = Math.pow(Math.max(a, 0), 0.35) * Math.pow(Math.max(b, 0), 0.5), f = N.fbm(u * 60, v * 60, 2, 60); return [...[150, 132, 94].map((c) => c * (0.4 + h * 0.65) * (1 + f * 0.25)), h, 0.98]; },
  bark: (u, v) => { const r = Math.abs(N.fbm(u * 14, v * 3, 4, 0) * 0 + N2.fbm(u * 12, v * 6, 4, 12)); const h = clamp(r * 2.4, 0, 1); return [...[104, 84, 64].map((c) => c * (0.5 + h * 0.75)), h, 0.98]; },
  rock: (u, v) => { const r = 1 - Math.abs(N.fbm(u * 5, v * 5, 5, 5)) * 2, f = N2.fbm(u * 24, v * 24, 3, 24), h = clamp(0.4 + r * 0.35 + f * 0.3, 0, 1); return [...[158, 152, 142].map((c) => c * (0.55 + h * 0.55)), h, 0.95]; },
};
export const surfaceTile = (kind, size = 256) => once(`s${kind}${size}`, () => makeTile(size, T[kind], { bump: kind === 'concrete' || kind === 'plaster' || kind === 'adobe' ? 1.1 : 2.2 }));

/** Textura z 2D canvasu */
export function canvasTexture(w, h, draw, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
