// Odhad průstřelu pro barvu kruhu. Počítá i s rozptylem: na malé místo, vedle kterého rána často dopadne, nesvítí zelená.
import { Vector3 } from 'three';
import { SHELLS } from '../tank/TankSim.js';
import { clamp } from '../utils/math.js';

const _o = new Vector3(), _s = new Vector3(), _u = new Vector3();
/** Šance, že střela z děla `p` prorazí v místě `q` (0 až 1). Stejná pravidla jako Match */
export function pierce(p, q) {
  const g = p.config.gun, S = SHELLS[g.arc ? 0 : p.shell];
  if (S.id === 'ap' && !g.splash && q.cos < 0.36 && g.penetration < q.armor * 3) return 0;
  return clamp((1.15 - q.armor / Math.max(q.cos, 0.3) / (g.penetration * S.pen)) / 0.3, 0, 1);
}
/** Bod dopadu `at`, směr `d` a dálka: přidá osm ran v rozptylu kolem */
export function hitChance(p, foe, q, at, d, dist) {
  let sum = pierce(p, q) * 2, n = 2; _s.set(d.z, 0, -d.x).normalize(); _u.crossVectors(d, _s);
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4, r = p.dispersion * dist * (i % 2 ? 0.45 : 0.2);
    const h = foe.intersect(_o.copy(at).addScaledVector(d, -12).addScaledVector(_s, Math.cos(a) * r).addScaledVector(_u, Math.sin(a) * r), d, 26);
    if (h) { sum += pierce(p, h); n++; } else n += 0.5;
  }
  return sum / n;
}
