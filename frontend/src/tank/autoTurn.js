// Tank bez otočné věže se za myší natočí sám celou korbou. Jen když stojí a hráč sám nezatáčí.
// Zadarmo to není: otáčení korby rozevře zaměřovač stejně jako klávesy A a D a posádka musí znovu zamířit.
import { clamp } from '../utils/math.js';

/** Vrátí zatáčení (-1 až 1). st = { on } si pamatuje, že se právě otáčí, aby korba na kraji necukala. */
export function autoTurn(tank, cmd, st) {
  const L = tank.config.turret.limit, want = tank.wantYaw;
  if (!L || want === undefined || !tank.alive || !cmd.aim || cmd.throttle || cmd.steer || cmd.brake || tank.modules.track > 0) { st.on = false; return cmd.steer; }
  const a = Math.abs(want); if (a > L * 1.02) st.on = true; else if (a < L * 0.55) st.on = false;
  return st.on ? Math.sign(want) * clamp((a - L * 0.35) * 4, 0.2, 1) : 0;
}
