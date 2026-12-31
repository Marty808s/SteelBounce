// Nastavení a poslední volby, uložené v prohlížeči.
import { storage } from '../utils/storage.js';
const KEY = 'tankbattle.settings.v1'; // původní název hry; neměnit, jinak hráči přijdou o uložená data
export const DEFAULTS = { quality: 'medium', view: 1, near: 0, last: 1.5, full: true, follow: true, xray: true, sensitivity: 1, volume: 0.7, music: 0.5, crew: true, invertY: false, fov: 55, fps: false, glow: true, motion: true, controls: 'auto', tank: 'vosa', map: 'udoli', enemies: 4, allies: 2, difficulty: 'recruit', mode: 'base', weather: 'random', lang: 'auto', teamSize: 1, roomSize: 2, roomMap: 'random', roomCoop: false, roomBots: true, roomDifficulty: 'veteran', informed: false };
/** Co vrátí tlačítko výchozího nastavení. Jazyk, tank, bojiště ani postup sem nepatří */
export const RESET = ['quality', 'view', 'near', 'last', 'full', 'follow', 'xray', 'sensitivity', 'volume', 'music', 'crew', 'invertY', 'fov', 'fps', 'glow', 'motion', 'controls'];
/** Verze s dabingem ukládala volbu hlášek slovem */
const fix = (s) => { if (typeof s.crew === 'string') s.crew = s.crew !== 'off'; return s; };
/** Telefon a tablet začínají na nízké grafice; kdo si ji už jednou zvolil, tomu zůstane */
export const forMobile = () => { DEFAULTS.quality = 'low'; };
export function loadSettings() { try { return { ...DEFAULTS, ...fix(JSON.parse(storage.getItem(KEY) || '{}')) }; } catch { return { ...DEFAULTS }; } }
export function saveSettings(s) { try { storage.setItem(KEY, JSON.stringify(s)); } catch { /* úložiště nemusí být dostupné */ } }
