// Srážky tanků: hybnost, natočení a poškození podle hmotnosti, rychlosti a strany, kterou tank narazil.
import { clamp } from '../utils/math.js';

/** Pod touhle rychlostí (m/s) se tanky jen odstrčí */
export const RAM_MIN = 3.5;
const FACE = { front: 0.5, side: 1, rear: 1.1 };
const weight = (t) => t.config.stats.mass * (t.alive ? 1 : 2);

/** Kterou stranou je tank natočený ve směru (x, z) */
export function faceTo(t, x, z) { const c = Math.sin(t.yaw) * x + Math.cos(t.yaw) * z; return c > 0.7 ? 'front' : c < -0.7 ? 'rear' : 'side'; }

/** Kolik ublíží náraz tanku `t` rychlostí v do tanku `by`, který je ve směru (x, z) */
export function ramDamage(t, by, v, x, z) {
  if (v < RAM_MIN) return 0; const a = weight(t), b = weight(by), face = faceTo(t, x, z), armor = t.config.armor.hull[face];
  const d = 2.2 * v * v * (b / (a + b)) * clamp(Math.sqrt(a * b / (a + b) / 12), 0.8, 2.2) * FACE[face] * clamp(100 / (armor + 40), 0.5, 1.25);
  return Math.min(d, t.maxHp * 0.4);
}

/** Předá si hybnost. n = směr od `a` k `b`, at = místo dotyku. Vrátí rychlost, jakou se k sobě tanky blížily. */
export function collide(a, b, n, at) {
  const v = (a.moveX() - b.moveX()) * n.x + (a.moveZ() - b.moveZ()) * n.z; if (v <= 0.5) return 0;
  const ma = weight(a), mb = weight(b), j = v * 1.1 * ma * mb / (ma + mb);
  a.shove(-n.x * j / ma, -n.z * j / ma, at); b.shove(n.x * j / mb, n.z * j / mb, at); return v;
}
