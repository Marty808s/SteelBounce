// Zem zblízka: stébla, kamínky a hroudy kreslené do plátna, z jejich výšky vzniká normála i hloubka.
import { Noise2D, makeRng, clamp, smoothstep } from './math.js';
import { makeTile, mix3, rgb } from './textures.js';

const N = new Noise2D(77), N2 = new Noise2D(5);
/** Dvojice pláten (barva, výška) s bezešvým kreslením: co přesahuje okraj, objeví se i naproti */
function sheets(size) {
  const mk = () => { const c = document.createElement('canvas'); c.width = c.height = size; return c.getContext('2d', { willReadFrequently: true }); }, col = mk(), hei = mk(); hei.fillStyle = '#000'; hei.fillRect(0, 0, size, size);
  const wrap = (x, y, r, f) => { for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) { if (x + dx < -r || y + dy < -r || x + dx > size + r || y + dy > size + r) continue; for (const g of [col, hei]) { g.save(); g.translate(x + dx, y + dy); f(g, g === hei); g.restore(); } } };
  return { col, hei, wrap };
}
const css = (c, k = 1, a = 1) => `rgba(${c.map((v) => Math.max(0, Math.min(255, v * k | 0))).join(',')},${a})`;

function stones(S, r, n, lo, hi, tone) {
  const u = S.col.canvas.width / 512;
  for (let i = 0; i < n; i++) {
    const R = (lo + (hi - lo) * r() ** 3) * u, e = 0.6 + r() * 0.4, a = r() * 6.28, c = tone[(r() * tone.length) | 0], k = 0.75 + r() * 0.45, P = Array.from({ length: 9 }, (_, j) => { const t = j / 9 * 6.283, q = R * (0.82 + r() * 0.3); return [Math.cos(t) * q, Math.sin(t) * q * e]; });
    S.wrap(r() * 512 * u, r() * 512 * u, R * 1.4, (g, H) => {
      g.rotate(a); if (!H) { g.fillStyle = 'rgba(0,0,0,.35)'; g.beginPath(); g.ellipse(0, 0, R * 1.18, R * e * 1.18, 0, 0, 7); g.fill(); }
      g.beginPath(); P.forEach((p, j) => { const q = P[(j + 1) % 9]; j ? 0 : g.moveTo((p[0] + P[8][0]) / 2, (p[1] + P[8][1]) / 2); g.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2); });
      const gr = g.createRadialGradient(0, 0, 0, 0, 0, R); if (H) { const v = 120 + Math.min(1, R / (8 * u)) * 120; gr.addColorStop(0, `rgb(${v},${v},${v})`); gr.addColorStop(0.65, `rgb(${v * 0.9},${v * 0.9},${v * 0.9})`); gr.addColorStop(1, `rgb(${v * 0.35},${v * 0.35},${v * 0.35})`); } else { gr.addColorStop(0, css(c, k * 1.08)); gr.addColorStop(1, css(c, k * 0.72)); } g.fillStyle = gr; g.fill();
    });
  }
}
function blades(S, r, n, A, B, snow) {
  const u = S.col.canvas.width / 512;
  for (let i = 0; i < n; i++) {
    const l = (7 + r() * 15) * u, w = (0.7 + r() * 0.9) * u, a = r() * 6.28, b = (r() - 0.5) * l * 0.8, t = i / n, c = mix3(mix3(A, [70, 62, 36], r() * 0.35), B, r()), k = 0.5 + t * 0.62;
    S.wrap(r() * 512 * u, r() * 512 * u, l * 1.2, (g, H) => { g.rotate(a); g.lineCap = 'round'; g.lineWidth = w * (H ? 1.5 : 1.2); const v = 40 + t * 190; g.strokeStyle = H ? `rgb(${v},${v},${v})` : css(c, k, snow ? 0.5 : 1); g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.5, b * 0.3, l, b); g.stroke(); });
  }
}

export function groundSheet(kind, [a, b], size) {
  const A = rgb(a), B = rgb(b), S = sheets(size), r = makeRng(kind.length * 31 + size % 7), light = A[0] + A[1] + A[2] > 480, sandy = !light && A[0] > 130;
  S.col.fillStyle = css(mix3(A, B, 0.4)); S.col.fillRect(0, 0, size, size);
  const st = [mix3(B, [150, 144, 132], 0.55), mix3(A, [108, 100, 90], 0.6), mix3(B, [190, 184, 170], 0.45)];
  if (kind === 'grass' && !light && !sandy) blades(S, r, 5200, A, B);
  if (kind === 'grass' && light) stones(S, r, 60, 1, 3, [[205, 214, 226]]);
  if (kind === 'grass' && sandy) stones(S, r, 420, 0.8, 5, st);
  if (kind === 'dirt') stones(S, r, 620, 1, 9, st); if (kind === 'road') stones(S, r, 1700, 1.2, 7.5, st);
  const C = S.col.getImageData(0, 0, size, size).data, D = S.hei.getImageData(0, 0, size, size).data, own = kind === 'grass' && !light && !sandy ? 1 : 0;
  return makeTile(size, (u, v) => {
    const k = ((v * size) | 0) * size + ((u * size) | 0), dr = D[k * 4] / 255, big = N.fbm(u * 5, v * 5, 4, 5), f = N.fbm(u * 28, v * 28, 4, 28);
    if (kind === 'rock') { // vrstvy a pukliny
      const w = N2.fbm(u * 4, v * 4, 3, 4) * 0.25, cr = Math.abs(N.fbm(u * 6, v * 12, 5, 6)), c2 = Math.abs(N2.fbm(u * 9, v * 5, 4, 9)), g = N2.fbm(u * 48, v * 48, 3, 48), lay = Math.sin((v * 9 + w * 3 + big * 0.7) * 6.283) * 0.5 + 0.5, h = clamp(0.62 + lay * 0.2 - smoothstep(0.09, 0, cr) * 0.55 - smoothstep(0.05, 0, c2) * 0.35 + g * 0.3, 0, 1);
      return [...mix3(A, B, clamp(h * 0.9 + big * 0.5, 0, 1)).map((c) => c * (0.5 + h * 0.62)), h];
    }
    if (own) { const c = [C[k * 4], C[k * 4 + 1], C[k * 4 + 2]], q = 0.92 + big * 0.55; return [...c.map((x) => x * q), clamp(0.12 + dr * 0.8 + f * 0.12, 0, 1)]; }
    // hlína, písek a sníh: hroudy a vlnky, kamínky navrch
    const clod = N2.fbm(u * 13, v * 13, 4, 13), rip = sandy ? Math.sin((v * 22 + N.fbm(u * 4, v * 4, 3, 4) * 2.4) * 6.283) * 0.045 : 0, base = clamp(0.34 + clod * (light ? 0.3 : 0.55) + f * (light ? 0.14 : 0.3) + rip, 0.02, 0.8), on = dr > 0.05, h = clamp(on ? Math.max(base, base * 0.55 + dr * 0.55) : base, 0, 1);
    const g = mix3(A, B, clamp(0.4 + big * 0.7 + f * 0.6 + rip, 0, 1)).map((c) => c * (light ? 0.93 + base * 0.14 : 0.66 + base * 0.62)); return [...(on ? mix3(g, [C[k * 4], C[k * 4 + 1], C[k * 4 + 2]], light ? 0.5 : 0.85) : g), h];
  }, { bump: (kind === 'rock' ? 3 : kind === 'grass' ? (light ? 0.9 : 1.5) : 2.2), rough: false });
}
