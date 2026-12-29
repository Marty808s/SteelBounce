// Nastavení a poslední volby, uložené v prohlížeči.
const KEY = 'tankbattle.settings.v1'; // původní název hry; neměnit, jinak hráči přijdou o uložená data
export const DEFAULTS = { quality: 'medium', view: 1, near: 0, last: 1.5, full: true, follow: true, xray: true, sensitivity: 1, volume: 0.7, music: 0.5, crew: true, invertY: false, fov: 55, fps: false, glow: true, motion: true, tank: 'vosa', map: 'udoli', enemies: 4, allies: 2, difficulty: 'recruit', mode: 'base', weather: 'random', lang: 'auto', teamSize: 1, roomSize: 2, roomMap: 'random', roomCoop: false, roomBots: true, roomDifficulty: 'veteran' };
/** Verze s dabingem ukládala volbu hlášek slovem */
const fix = (s) => { if (typeof s.crew === 'string') s.crew = s.crew !== 'off'; return s; };
export function loadSettings() { try { return { ...DEFAULTS, ...fix(JSON.parse(localStorage.getItem(KEY) || '{}')) }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* úložiště nemusí být dostupné */ } }
