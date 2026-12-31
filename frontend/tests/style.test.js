// Styl továrny nesmí přepsat jiné obrazovky (stalo se: prázdné místo ve stromu zmenšilo výběr map na čtvereček).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const css = readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8'), menu = readFileSync(new URL('../src/ui/Menu.js', import.meta.url), 'utf8');

test('styl: rámeček s výběrem map nemá žádný obecný styl navíc', () => {
  assert.match(menu, /<div class="slot"><\/div>/); assert.doesNotMatch(css.replaceAll('.field>.slot', ''), /\.slot\b/);
});
