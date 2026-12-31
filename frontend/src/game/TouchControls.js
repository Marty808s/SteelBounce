// Dotykové ovládání bitvy: vlevo joystick, vpravo míření tahem a tlačítka. Výsledek předává do Input, takže zbytek hry nic nepozná.
import { tr } from '../i18n.js';
import { device } from '../utils/device.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), DEAD = 0.2, FULL = 0.85;
/** Osa joysticku: mrtvá zóna uprostřed, plný plyn už kousek před okrajem. Stupně šetří zprávy serveru. */
const axis = (v, steps) => { const a = clamp((Math.abs(v) - DEAD) / (FULL - DEAD), 0, 1); return a ? Math.sign(v) * Math.ceil(a * steps) / steps : 0; };
/** Posun palce (v násobcích poloměru, dolů a doprava kladně) → plyn a zatáčení jako u kláves */
export const stickToDrive = (x, y) => ({ throttle: axis(-y, 4) || 0, steer: axis(-x, 10) || 0 });

const ICON = {
  fire: '<circle cx="12" cy="12" r="6.5"/><path d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6"/>',
  scope: '<circle cx="10.5" cy="10.5" r="7"/><path d="M15.7 15.7L22 22M10.5 7v7M7 10.5h7"/>',
  zoom: '<path d="M3 9V3h6M21 9V3h-6M3 15v6h6M21 15v6h-6"/>',
  shell: '<path d="M8 21V10q0-5 4-8q4 3 4 8v11zM8 17h8"/>',
  smoke: '<path d="M7 18a4 4 0 0 1-.6-7.9A5.5 5.5 0 0 1 17 8.6 4.8 4.8 0 0 1 17 18z"/>',
  repair: '<path d="M20.5 6.5a5 5 0 0 1-6.6 6.2L7 19.6a2 2 0 0 1-2.8-2.8l6.9-6.9a5 5 0 0 1 6.2-6.6l-3 3 .5 2.7 2.7.5z"/>',
  pause: '<path d="M8 4v16M16 4v16"/>',
};
const btn = (k, extra = '') => `<button type="button" class="tb ${k}" data-k="${k}" tabindex="-1"><svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>${extra}</button>`;
const ORDER = { follow: 'KeyQ', attack: 'KeyE', hold: 'KeyC' };

export class TouchControls {
  /** hud = vrstva s bojovými údaji, onPause = tlačítko pauzy */
  constructor(hud, input, onPause) {
    this.input = input; this.hud = hud; this.onPause = onPause; this.fingers = new Map(); this.last = {};
    const L = this.el = document.createElement('div'); L.className = 'touch';
    L.innerHTML = `<div class="stick"><i></i></div>${btn('pause')}${btn('fire')}${btn('scope')}${btn('zoom')}${btn('shell', '<em></em>')}${btn('smoke', '<b></b>')}${btn('repair', '<b></b>')}`;
    hud.append(L); this.stick = L.querySelector('.stick'); this.knob = L.querySelector('.stick i'); this.b = Object.fromEntries([...L.querySelectorAll('.tb')].map((e) => [e.dataset.k, e]));
    L.addEventListener('pointerdown', (e) => this.#down(e)); addEventListener('pointermove', (e) => this.#move(e)); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, (e) => this.#up(e));
    L.addEventListener('contextmenu', (e) => e.preventDefault()); L.addEventListener('touchstart', (e) => e.preventDefault(), { passive: false }); // Safari by jinak posouvalo a zvětšovalo stránku
    hud.addEventListener('pointerdown', (e) => this.#hudTap(e)); input.onClear = () => this.reset();
  }
  #press(code) { this.input.pressed.add(code); }
  #down(e) {
    const I = this.input; if (!I.touch || !I.enabled) return; e.preventDefault(); const k = e.target.closest?.('.tb')?.dataset.k, f = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, k };
    if (k === 'pause') { this.onPause(); return; }
    if (k) this.b[k].classList.add('down');
    if (k === 'fire') { I.fire = true; I.clicked = true; f.look = true; f.slack = 9; } // z tlačítka střelby jde tahem rovnou mířit
    else if (k === 'scope') this.#press('ShiftLeft'); else if (k === 'zoom') this.#press('TouchZoom'); else if (k === 'shell') this.#press(this.last.shell ? 'Digit1' : 'Digit2'); else if (k === 'smoke') this.#press('KeyF'); else if (k === 'repair') this.#press('KeyR');
    else if (e.clientX < innerWidth * 0.42 && !this.driver && !device.keys) { this.driver = f; f.drive = true; this.#place(f); } else { f.look = true; f.slack = 3; }
    this.fingers.set(e.pointerId, f);
  }
  /** Joystick se postaví pod palec, ale nevyjede z obrazovky */
  #place(f) {
    const r = this.r = this.stick.offsetWidth / 2, x = clamp(f.x, r + 12, innerWidth * 0.42), y = clamp(f.y, r + 12, innerHeight - r - 12);
    this.stick.style.left = `${x - r}px`; this.stick.style.top = `${y - r}px`; this.stick.style.bottom = 'auto'; this.stick.classList.add('on'); f.cx = x; f.cy = y; this.#drive(f);
  }
  #drive(f) {
    let x = (f.x - f.cx) / this.r, y = (f.y - f.cy) / this.r; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    this.knob.style.transform = `translate(${(x * this.r * 0.8).toFixed(1)}px,${(y * this.r * 0.8).toFixed(1)}px)`; this.input.stick = stickToDrive(x, y);
  }
  #move(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return; const dx = e.clientX - f.x, dy = e.clientY - f.y;
    if (f.slack) { if (Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < f.slack) return; f.slack = 0; f.x = e.clientX; f.y = e.clientY; f.moved = true; return; } // drobné zachvění palce nesmí hnout mířením
    f.x = e.clientX; f.y = e.clientY; if (f.drive) { this.#drive(f); return; }
    if (f.look) { const k = clamp(900 / Math.min(innerWidth, innerHeight), 1.1, 2.3); this.input.dx += dx * k; this.input.dy += dy * k; }
  }
  #up(e) {
    const f = this.fingers.get(e.pointerId); if (!f) return; this.fingers.delete(e.pointerId); if (f.k) this.b[f.k].classList.remove('down');
    if (f.drive) this.#release(); else if (f.k === 'fire') this.input.fire = false; else if (!f.k && !f.moved && e.type === 'pointerup') this.input.tapped = true;
  }
  #release() { this.driver = null; this.input.stick = { throttle: 0, steer: 0 }; this.knob.style.transform = ''; this.stick.classList.remove('on'); this.stick.style.left = this.stick.style.top = this.stick.style.bottom = ''; }
  /** Klepnutí na povely, zprávy a počty tanků, které na počítači mají klávesy */
  #hudTap(e) {
    const I = this.input, q = (s) => e.target.closest?.(s); if (!I.touch || !I.enabled || this.el.contains(e.target)) return;
    const o = q('.orders [data-o]'), r = q('.radio span'); if (o) this.#press(ORDER[o.dataset.o]);
    else if (r) { const i = [...r.parentNode.children].indexOf(r); if (r.parentNode.classList.contains('open')) this.#press(`Digit${i + 1}`); else if (i) this.#press('KeyT'); else this.#board(); } else if (q('.hud-top') || q('.board')) this.#board(); else return;
    e.preventDefault();
  }
  #board() { const K = this.input.keys; if (!K.delete('Tab')) K.add('Tab'); }
  reset() { this.fingers.clear(); for (const b of Object.values(this.b)) b.classList.remove('down'); this.#release(); }
  /** Popisky a stav tlačítek podle tanku hráče */
  sync(p, rig, shells) {
    if (!this.input.touch) return; const set = (k, v, f) => { if (this.last[k] !== v) { this.last[k] = v; f(v); } }, C = (b, c) => (v) => this.b[b].classList.toggle(c, v);
    set('dead', !p.alive, (v) => { this.el.classList.toggle('dead', v); if (v) this.input.fire = false; });
    set('sniper', !!rig.sniper, (v) => { this.b.scope.classList.toggle('on', v); this.b.zoom.hidden = !v; });
    set('arc', !!p.config.gun.arc, (v) => { this.b.shell.hidden = v; });
    set('shell', p.shell, () => {}); set('shellName', tr(shells[p.shell].name), (v) => { this.b.shell.lastChild.textContent = v; });
    set('smokes', p.smokes, (v) => { this.b.smoke.lastChild.textContent = v; this.b.smoke.classList.toggle('off', !v); });
    const bad = Object.values(p.modules).some((v) => v > 0), wait = Math.ceil(p.repairCooldown || 0); set('need', bad && !wait, C('repair', 'need')); set('broken', !bad || wait > 0, C('repair', 'off')); set('wait', wait > 0 ? wait : '', (v) => { this.b.repair.lastChild.textContent = v; });
    set('loading', p.reload > 0, C('fire', 'wait'));
  }
}
