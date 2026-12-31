// Pozná, jestli se hra ovládá prsty, nebo myší. Samotný dotykový displej nestačí: má ho i spousta notebooků a monitorů u počítače.

/**
 * touch = ukázat dotykové ovládání, mobile = telefon nebo tablet.
 * coarse = hlavní ukazovátko je prst, anyFine = je připojená aspoň nějaká myš nebo touchpad.
 */
export function detect({ ua = '', points = 0, coarse = false, anyFine = false }) {
  const mobile = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && points > 1); // iPad se vydává za Mac, ten ale dotykový displej nemá
  // telefon může mít i dotykové pero, které se hlásí jako přesné ukazovátko. U počítače naopak stačí jakákoli myš a dotyk se nezapne.
  return { mobile, touch: points > 0 && coarse && (mobile || !anyFine) };
}

/** Klávesy, které patří hře. Hlasitost, tlačítko zpět ani klávesnice na displeji se nepočítají. */
export const isGameKey = (e) => /^(Key[A-Z]|Digit|Arrow|Space|Shift|Tab|Enter|Numpad)/.test(e.code || '') && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '');

/**
 * Platí to, čím hráč naposledy hýbal. start = co vyšlo z detect().
 * touch = hraje se na displeji, keys = na telefonu nebo tabletu s klávesnicí bez myši: jezdí se klávesami, míří prstem.
 */
export class Modality {
  constructor({ mobile = false, touch = false, anyFine = false } = {}) { this.mobile = mobile; this.touch = touch; this.keys = false; this.fine = anyFine && !mobile; this.moves = 0; this.keyAt = -1e9; }
  pointer(e, now) {
    if (e.pointerType === 'mouse') { if (e.type === 'pointermove' && this.touch && ++this.moves < 4) return; this.fine = true; this.touch = this.keys = false; return; }
    if (e.type !== 'pointerdown' || (e.pointerType === 'pen' && !this.mobile)) return; // pero u počítače je kreslicí tablet, tedy myš
    this.moves = 0; if (this.keys && now - this.keyAt < 3000) return; // kdo zrovna jezdí klávesami, prstem jen míří a tlačítka mu neblikají
    this.touch = true; this.keys = false;
  }
  key(now) { this.keyAt = now; if (!this.touch) return; if (this.fine) this.touch = false; else this.keys = true; }
}

/** Aktuální stav, čtou ho nabídky i bitva */
export const device = { touch: false, mobile: false, keys: false };
const media = (q) => !!globalThis.matchMedia?.(q).matches;
/** iPhone neumí stránku přepnout na celou obrazovku, jde to jen přes ikonu na ploše. Běží hra v prohlížeči, a ne z plochy? */
export const needsHomeIcon = () => device.mobile && !document.documentElement.requestFullscreen && !navigator.standalone && !media('(display-mode: standalone)') && !media('(display-mode: fullscreen)');
const read = () => ({ anyFine: media('(any-pointer: fine)'), ...detect({ ua: navigator.userAgent, points: navigator.maxTouchPoints || 0, coarse: media('(pointer: coarse)'), anyFine: media('(any-pointer: fine)') }) });

/** Sleduje zařízení. choice() vrací 'auto', 'mouse' nebo 'touch'; change() se zavolá při každém přepnutí. Vrátí funkci, která stav přepočítá. */
export function watchDevice(choice, change) {
  let m = new Modality(read()); const root = document.documentElement;
  const update = () => {
    const c = choice(), touch = c === 'touch' || (c !== 'mouse' && m.touch), keys = touch && c !== 'touch' && m.keys; device.mobile = m.mobile;
    if (touch === device.touch && keys === device.keys) return; const was = device.touch; device.touch = touch; device.keys = keys; root.classList.toggle('touch', touch); root.classList.toggle('keys', keys); if (was !== touch) change?.(touch);
  };
  const seen = (e) => { m.pointer(e, performance.now()); update(); };
  addEventListener('pointermove', seen, true); addEventListener('pointerdown', seen, true); addEventListener('keydown', (e) => { if (isGameKey(e)) { m.key(performance.now()); update(); } }, true);
  // složení notebooku do tabletu, připojení klávesnice nebo myši
  for (const q of ['(pointer: coarse)', '(any-pointer: fine)']) matchMedia(q).addEventListener?.('change', () => { m = new Modality(read()); update(); });
  update(); return update;
}
