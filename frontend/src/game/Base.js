// Základna: kruh uprostřed bojiště. Kdo v něm stojí bez soupeře, obsazuje; při 100 bodech vyhrává.
export const OPEN_AT = 40;
/** Body za sekundu pro jeden, dva a víc tanků v kruhu */
const RATE = [0, 1.1, 1.7, 2.1];

export class Base {
  constructor([x, z], r = 20) { this.x = x; this.z = z; this.r = r; this.points = 0; this.owner = -1; this.count = [0, 0]; this.contested = false; this.open = false; this.openAt = OPEN_AT; this.speed = 1; this.pace = [1, 1]; this.hold = false; } // hold: základnu bráníme, vlastní body nepřibývají
  inside(t) { return t.alive && Math.hypot(t.pos.x - this.x, t.pos.z - this.z) < this.r; }

  /** Vrátí událost, když se změní, kdo obsazuje. */
  step(dt, time, tanks) {
    const opened = !this.open && time >= this.openAt; if (opened) this.open = true;
    if (!this.open) return null;
    this.count[0] = this.count[1] = 0;
    for (const t of tanks) if (this.inside(t)) this.count[t.team]++;
    const [a, b] = this.count, was = this.owner; this.contested = a > 0 && b > 0;
    if (a && b) { /* oba v kruhu: body stojí */ } else if (a || b) {
      const team = a ? 0 : 1, v = RATE[Math.min(3, a || b)] * this.speed * this.pace[team] * dt;
      if (this.owner !== team && this.points > 0) this.points = Math.max(0, this.points - v * 2.5); // nejdřív se maže náskok soupeře
      else if (!(this.hold && team === 0)) {
        this.owner = team; this.points = Math.min(100, this.points + v);
        for (const t of tanks) if (t.team === team && this.inside(t)) t.stats.capture += v / (a || b);
      }
    } else this.points = Math.max(0, this.points - 0.6 * dt);
    if (!this.points) this.owner = a && !b ? 0 : b && !a ? 1 : -1;
    if (opened) return { type: 'base', what: 'open' };
    return this.owner !== was && this.owner >= 0 ? { type: 'base', what: 'capture', team: this.owner } : null;
  }
  /** Zásah obsazujícího tanku ubere část bodů. */
  interrupt(t, share) { if (this.owner === t.team && this.inside(t)) this.points = Math.max(0, this.points - share * 45); }
}
