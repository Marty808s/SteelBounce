// Klávesnice a myš. Bez uzamčení kurzoru (např. uvnitř rámu) funguje náhradní volný režim.
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.dx = this.dy = 0; this.wheel = 0; this.fire = false; this.enabled = false; this.free = false; this.locked = false; this.mx = 0.5; this.my = 0.5;
    addEventListener('keydown', (e) => { if (!this.enabled) return; if (['Tab', 'Space', 'ShiftLeft', 'AltLeft'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = false; });
    document.addEventListener('mousemove', (e) => { if (!this.active) return; this.dx += e.movementX; this.dy += e.movementY; this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; });
    document.addEventListener('mousedown', (e) => { if (!this.active) return; if (e.button === 0) { this.fire = true; this.clicked = true; } if (e.button === 2) this.pressed.add('Mouse2'); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; });
    addEventListener('wheel', (e) => { if (this.active) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === this.el; if (was && !this.locked) this.onUnlock?.(); if (this.locked) this.onLock?.(); });
  }
  get active() { return this.enabled && (this.locked || this.free); }
  async lock() {
    this.free = false;
    try { const p = this.el.requestPointerLock({ unadjustedMovement: true }); if (p) await p; return true; } catch (e) {
      try { const p = this.el.requestPointerLock(); if (p) await p; await new Promise((r) => setTimeout(r, 120)); if (this.locked) return true; } catch { /* zkusíme volný režim */ }
      // Chrome po klávese ESC zámek asi vteřinu odmítá – pak stačí kliknout znovu
      if (!this.everLocked && !this.locked) { this.free = true; return true; }
      return false;
    }
  }
  release() { this.free = false; this.fire = false; if (document.pointerLockElement) document.exitPointerLock(); }
  /** Ve volném režimu otáčí kameru i kurzor u okraje okna */
  edge(dt) { if (!this.free) return; const e = 0.08, f = (v) => (v < e ? -(1 - v / e) : v > 1 - e ? 1 - (1 - v) / e : 0); this.dx += f(this.mx) * 900 * dt; this.dy += f(this.my) * 450 * dt; }
  take() { const r = { dx: this.dx, dy: this.dy, wheel: this.wheel, pressed: this.pressed, clicked: this.clicked }; this.dx = this.dy = this.wheel = 0; this.pressed = new Set(); this.clicked = false; return r; }
  clear() { this.take(); this.keys.clear(); this.fire = false; }
}
