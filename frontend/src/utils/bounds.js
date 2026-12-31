/** Kde na obrázku leží tank: obdélník bodů, které se liší od pozadí v rohu. Tenké antény se nepočítají, zbytečně by obrázek zmenšily */
export function bounds(d, W, H, tol = 40, pad = 3) {
  let x0 = W, y0 = H, x1 = 0, y1 = 0; for (let y = 0; y < H; y++) { let n = 0, a = W, b = 0; for (let x = 0; x < W; x++) { const i = (y * W + x) * 4; if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > tol) { n++; if (x < a) a = x; if (x > b) b = x; } } if (n > 8) { x0 = Math.min(x0, a); x1 = Math.max(x1, b); y0 = Math.min(y0, y); y1 = y; } }
  return x1 < x0 ? [0, 0, W, H] : [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(W, x1 + 1 + pad), Math.min(H, y1 + 1 + pad)];
}
