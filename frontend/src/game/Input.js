// Klávesnice a myš. Bez uzamčení kurzoru (např. uvnitř rámu) funguje náhradní volný režim.
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.dx = this.dy = 0; this.wheel = 0; this.fire = false; this.enabled = false; this.free = false; this.locked = false; this.mx = 0.5; this.my = 0.5;
    addEventListener('keydown', (e) => { if (!this.enabled) return; if (['Tab', 'Space', 'ShiftLeft', 'AltLeft'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.fire = false; });
    document.addEventListener('mousemove', (e) => { if (!this.active && !(this.enabled && this.busy)) return; /* rozhlížet se jde i ve chvíli, než prohlížeč kurzor zase schová */ this.dx += e.movementX; this.dy += e.movementY; this.mx = e.clientX / innerWidth; this.my = e.clientY / innerHeight; });
    document.addEventListener('mousedown', (e) => { if (!this.active) return; if (e.button === 0) { this.fire = true; this.clicked = true; } if (e.button === 2) this.pressed.add('Mouse2'); });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.fire = false; });
    addEventListener('wheel', (e) => { if (this.active) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => { if (this.enabled) e.preventDefault(); });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === this.el; if (was && !this.locked) { if (performance.now() - (this.fillAt || -1e4) < 1500) this.#afterFill(); else this.onUnlock?.(); }
      if (this.locked && !this.want) { this.locked = false; document.exitPointerLock(); } // zámek dorazil pozdě, hráč už je zase v pauze
      if (this.locked) { this.everLocked = true; this.free = false; this.onLock?.(); } });
  }
  get active() { return this.enabled && (this.locked || this.free); }
  /** Schová a uzamkne kurzor. Chrome to po klávese Esc zhruba vteřinu odmítá, proto to chvíli zkouší znovu. */
  async lock(gesture = false) { this.want = true; this.busy = (this.busy || 0) + 1; try { return await this.#lock(gesture); } finally { this.busy--; } }
  async #lock(gesture) {
    if (this.locked) return true; if (gesture === 'click') this.tries = (this.tries || 0) + 1; // klávesy se nepočítají, jinak by pár stisků WASD zapnulo volnou myš
    const turn = this.turn = (this.turn || 0) + 1, end = performance.now() + (this.everLocked ? 2600 : 250);
    do {
      for (const o of [{ unadjustedMovement: true }, undefined]) {
        try { const p = this.el.requestPointerLock(o); if (p) await Promise.race([p, new Promise((r) => setTimeout(r, 700))]); /* prohlížeč někdy neodpoví vůbec */ else await new Promise((r) => setTimeout(r, 120)); } catch { /* zatím ne */ }
        if (this.locked || document.pointerLockElement === this.el) { if (!this.want) { document.exitPointerLock(); return false; } this.locked = this.everLocked = true; this.#fill(); return true; } // celá obrazovka až po zámku: spotřebuje kliknutí a zámek by pak prohlížeč odmítl
      }
      await new Promise((r) => setTimeout(r, 180));
    } while (performance.now() < end && turn === this.turn && this.want);
    // tady uzamčení nefunguje (hra vložená do jiné stránky nebo opakovaně odmítnutý klik): náhradní režim s volnou myší
    if (!this.everLocked && turn === this.turn && (window.top !== window || this.tries >= 3)) { this.free = true; return true; }
    return false;
  }
  /** Celá obrazovka: na více monitorech se myš nemá kam ztratit a hra je bez lišty prohlížeče */
  #fill() { if (!this.full || document.fullscreenElement || window.top !== window || performance.now() - (this.fillAt || -1e4) < 1500) return; this.fillAt = performance.now(); try { document.documentElement.requestFullscreen?.({ navigationUI: 'hide' })?.catch(() => {}); } catch { /* prohlížeč to nedovolil */ } }
  /** Přechod na celou obrazovku může zámek pustit a hra se kvůli tomu nemá zastavit. Esc ale ruší obojí, a to pauza být má. */
  async #afterFill() { await new Promise((r) => setTimeout(r, 600)); if (this.locked) return; if (!document.fullscreenElement || !(await this.lock())) this.onUnlock?.(); }
  release() { this.want = false; this.fillAt = null; this.turn = (this.turn || 0) + 1; this.free = false; this.fire = false; if (document.pointerLockElement) document.exitPointerLock(); }
  /** Bitva běží, ale kurzor není zamčený? Vrátí true, když už je čas hráče zastavit, dřív než mu myš uteče z okna. */
  loose(dt) { if (this.active || !this.enabled) { this.gap = 0; return false; } this.gap = (this.gap || 0) + dt; if (this.gap < (this.busy ? 1.8 : 0.3)) return false; this.gap = 0; return true; }
  /** Ve volném režimu otáčí kameru i kurzor u okraje okna */
  edge(dt) { if (!this.free) return; const e = 0.08, f = (v) => (v < e ? -(1 - v / e) : v > 1 - e ? 1 - (1 - v) / e : 0); this.dx += f(this.mx) * 900 * dt; this.dy += f(this.my) * 450 * dt; }
  take() { const r = { dx: this.dx, dy: this.dy, wheel: this.wheel, pressed: this.pressed, clicked: this.clicked }; this.dx = this.dy = this.wheel = 0; this.pressed = new Set(); this.clicked = false; return r; }
  clear() { this.take(); this.keys.clear(); this.fire = false; }
}
