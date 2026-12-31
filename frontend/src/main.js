import './ui/style.css';
import './ui/touch.css';
import { Game } from './game/Game.js';
import { tr } from './i18n.js';

const $ = (id) => document.getElementById(id);
try {
  const game = new Game({ canvas: $('view'), hud: $('hud'), menu: $('menu'), load: $('load') });
  if (import.meta.env.DEV || location.hash === '#debug') window.game = game; // pro ladění a testy
  game.init().catch(fail);
} catch (e) { fail(e); }

function fail(e) {
  console.error(e);
  $('load').hidden = false;
  $('load').querySelector('b').textContent = tr('Hru se nepodařilo spustit');
  $('load').querySelector('span').textContent = /WebGL/i.test(String(e)) ? tr('Prohlížeč neposkytl WebGL 2. Zapněte v Chrome hardwarovou akceleraci a stránku obnovte.') : String(e.message || e);
}
