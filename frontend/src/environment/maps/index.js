// Registr map. Novou mapu stačí popsat jedním souborem a přidat sem.
import udoli from './udoli.js';
import zima from './zima.js';
import mesto from './mesto.js';
import pevnost from './pevnost.js';
export const MAPS = [udoli, pevnost, zima, mesto];
export const getMap = (id) => MAPS.find((m) => m.id === id) || MAPS[0];
