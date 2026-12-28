// Jazyky hry. Český text v kódu je zároveň klíč, překlady jsou v src/i18n/ui.js a src/i18n/tanks.js.
// Nový jazyk: řádek v LANGS a jeden sloupec navíc v obou souborech. Úplnost hlídá tests/i18n.test.js.
import { UI } from './i18n/ui.js';
import { TANK_TEXT } from './i18n/tanks.js';

/** Pořadí odpovídá sloupcům překladů */
export const LANGS = [
  { id: 'cs', name: 'Čeština', locale: 'cs-CZ' }, { id: 'sk', name: 'Slovenčina', locale: 'sk-SK' }, { id: 'en', name: 'English', locale: 'en-GB' }, { id: 'de', name: 'Deutsch', locale: 'de-DE' }, { id: 'pl', name: 'Polski', locale: 'pl-PL' },
];
const FALLBACK = 'en';
const index = new Map(UI.map((r) => [r[0], r]));
let at = 0;

/** První jazyk z nastavení prohlížeče, který hra umí; jinak angličtina */
export function detectLang(list = globalThis.navigator?.languages ?? []) {
  for (const l of list) { const k = String(l).toLowerCase().split('-')[0]; if (LANGS.some((q) => q.id === k)) return k; }
  return list.length ? FALLBACK : 'cs';
}
/** choice: kód jazyka, nebo 'auto' */
export function setLang(choice) {
  const id = LANGS.some((l) => l.id === choice) ? choice : detectLang(); at = LANGS.findIndex((l) => l.id === id);
  if (globalThis.document) document.documentElement.lang = id; return id;
}
export const lang = () => LANGS[at].id;
export const locale = () => LANGS[at].locale;

/** Stejné české slovo s jiným překladem se odlišuje poznámkou za #, ta se nikdy nezobrazí.
 * Přeloží text a doplní {hodnoty}. Chybějící překlad ukáže český text. */
export function tr(text, values) {
  const s = (at && index.get(text)?.[at]) || text.replace(/#.*$/, '');
  return values ? s.replace(/\{(\w+)\}/g, (m, k) => values[k] ?? m) : s;
}
export const tankDesc = (t) => (at && TANK_TEXT[t.id]?.[at - 1]) || t.desc;
/** Malé písmeno uprostřed věty; německá podstatná jména zůstávají s velkým */
export const inline = (s) => (lang() === 'de' ? s : s.charAt(0).toLowerCase() + s.slice(1));
