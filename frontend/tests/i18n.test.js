// Každý text hry musí mít překlad do všech jazyků a stejné {hodnoty}.
import { DAILY } from '../src/progress/daily.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { UI } from '../src/i18n/ui.js';
import { TANK_TEXT } from '../src/i18n/tanks.js';
import { LANGS, detectLang, setLang, tr, tankDesc, inline } from '../src/i18n.js';
import { TANKS, NATIONS, getTank } from '../src/tank/TankRegistry.js';
import { TYPES } from '../src/tank/configs/define.js';
import { MAPS } from '../src/environment/maps/index.js';
import { DIFFICULTY } from '../src/ai/AIController.js';
import { QUALITY } from '../src/utils/quality.js';
import { UPGRADES } from '../src/progress/upgrades.js';
import { MISSIONS, MEDALS } from '../src/progress/missions.js';
import { CAMOS } from '../src/progress/camos.js';
import { LINES, SPEAKER } from '../src/ui/crew.js';
import { CONDITIONS } from '../src/environment/conditions.js';
import { SHELLS } from '../src/tank/TankSim.js';

test('překlady jsou úplné', () => {
  const keys = new Set(UI.map((r) => r[0])); assert.equal(keys.size, UI.length, 'klíč je v tabulce dvakrát');
  for (const r of UI) { assert.equal(r.length, LANGS.length, r[0]); const v = (s) => (s.match(/\{\w+\}/g) || []).sort().join(); for (const s of r) { assert.ok(s.trim(), r[0]); assert.equal(v(s), v(r[0]), `${r[0]} → ${s}`); } }
  const need = new Set(), src = (f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
  for (const f of ['ui/Menu.js', 'ui/Hud.js', 'game/Game.js', 'main.js']) for (const m of src(f).matchAll(/\btr\('([^']*)'/g)) need.add(m[1]);
  // texty, které se do tr() dostanou přes proměnnou
  for (const m of src('game/Game.js').matchAll(/#onlineError\(.*/g)) for (const q of m[0].matchAll(/'([^']*[áčďéěíňóřšťúůýžÁ-Ž][^']*)'/g)) need.add(q[1]);
  const hud = src('ui/Hud.js'); for (const m of hud.matchAll(/data-tr="([^"$]+)"/g)) need.add(m[1]);
  for (const line of hud.split('\n')) if (/^const (RESULT|BROKEN|FACE)|^  (art|he|ram|water|rear|side|front): '|#text\('(warn|zone span)'|e\.team === 0/.test(line)) for (const m of line.matchAll(/'([^']*[áčďéěíňóřšťúůýžÁ-Ž][^']*)'/g)) need.add(m[1]);
  for (const f of ['game/Rules.js', 'game/campaign.js']) for (const m of src(f).matchAll(/\b(?:text|name|desc|story|task): '([^']+)'/g)) need.add(m[1]);
  for (const m of hud.match(/export const SAY = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)) need.add(m[1]);
  for (const o of Object.values(LINES)) o.text.forEach((s) => need.add(s)); for (const s of Object.values(SPEAKER)) need.add(s);
  for (const m of src('game/Match.js').match(/const NAMES = \[(.*?)\]/)[1].matchAll(/'([^']+)'/g)) need.add(m[1]);
  for (const m of src('game/Training.js').matchAll(/\b(?:text|hint): '([^']+)'/g)) need.add(m[1]);
  for (const o of Object.values(CONDITIONS)) { need.add(o.name); need.add(o.desc); }
  need.add('Původní nátěr'); for (const k of ['korba', 'bok', 'strop']) need.add(k); need.add('Hráč');
  for (const o of [...Object.values(NATIONS), ...Object.values(TYPES), ...MAPS, ...Object.values(DIFFICULTY), ...Object.values(QUALITY), ...Object.values(UPGRADES), ...MISSIONS, ...DAILY, ...MEDALS, ...CAMOS, ...SHELLS]) for (const k of ['name', 'plural', 'subtitle', 'effect', 'text']) if (o[k]) need.add(o[k]);
  for (const o of Object.values(DIFFICULTY)) need.add(o.desc);
  assert.deepEqual([...need].filter((k) => k && !keys.has(k)), []); assert.deepEqual([...keys].filter((k) => !need.has(k)), [], 'překlad se nikde nepoužívá');
  for (const t of TANKS) { assert.equal(TANK_TEXT[t.id]?.length, LANGS.length - 1, t.id); assert.ok(TANK_TEXT[t.id].every((s) => s.length > 30)); }
});
test('v kódu nabídek nezůstal nepřeložený český text', () => {
  for (const f of ['Menu.js', 'Hud.js']) for (const [i, l] of readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8').split('\n').entries()) {
    if (/^\s*(\/\/|\/\*|\*)|^const (RESULT|BROKEN|FACE)|^export const SAY|^  (art|he|ram|water|rear|side|front): '|#text\('(warn|zone span)'|e\.team === 0/.test(l)) continue;
    const rest = l.replace(/\btr\('[^']*'/g, '').replace(/data-tr="[^"]*"/g, '').replace(/'Původní nátěr'/, '').replace(/\/\/.*$/, ''); assert.ok(!/[áčďéěíňóřšťúůýž]/i.test(rest), `${f}:${i + 1} ${rest.match(/.{0,40}[áčďéěíňóřšťúůýž].{0,30}/i)?.[0]}`);
  }
});
test('výběr jazyka podle prohlížeče', () => {
  assert.equal(detectLang(['cs-CZ', 'en']), 'cs'); assert.equal(detectLang(['de-AT']), 'de'); assert.equal(detectLang(['fr-FR', 'pl', 'en']), 'pl'); assert.equal(detectLang(['ja']), 'en'); assert.equal(detectLang(['SK']), 'sk');
  assert.equal(setLang('en'), 'en'); assert.equal(tr('Chybí {n} oceli', { n: 5 }), '5 steel short'); assert.ok(tankDesc(getTank('vosa')).startsWith('The tiny')); assert.equal(inline('Light tank'), 'light tank');
  setLang('de'); assert.equal(inline(tr('Těžký tank')), 'Schwerer Panzer'); setLang('cs'); assert.equal(tr('Zpět'), 'Zpět'); assert.equal(tr('Neznámý text'), 'Neznámý text');
});
