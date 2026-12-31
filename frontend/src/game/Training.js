// Výcvik: krátká bitva s nehybnými cíli, která krok po kroku ukáže ovládání a pravidla.
// Nezná grafiku; hra jí předává úhel kamery a události zápasu.

import { SMOKES } from './smoke.js';
import { device } from '../utils/device.js';
import { coverOf } from './spotting.js';

/** Rozmístění na mapě Zelené údolí (louky na jihu) */
export const TRAINING = { map: 'udoli', tank: 'vosa', start: [-91, -125, 1.35], mark: [-50, -116], side: ['zajac', 0, -117, 0], front: ['dogge', -13, -80, -2.34], soft: ['hagel', -31, -31, 1.22], bush: [-74, -20], base: [-63, -85] };
export const TRAINING_CREDITS = 5000;

const near = (t, [x, z], r) => Math.hypot(t.pos.x - x, t.pos.z - z) < r;
/** Každý krok: text, volitelná nápověda, start() a hotovo podle done() nebo události on() */
const STEPS = [
  { text: 'Rozhlédněte se: pohněte myší doleva a doprava.', touch: { text: 'Rozhlédněte se: táhněte prstem po pravé půlce displeje.' }, done: (g) => g.turned > 1.2 },
  { text: 'Klávesami W, S, A, D dojeďte ke žluté značce.', touch: { text: 'Joystickem vlevo dojeďte ke žluté značce.' }, mark: TRAINING.mark, done: (g) => near(g.player, TRAINING.mark, 7) },
  { text: 'Namiřte na bok tanku, počkejte, až se kruh stáhne, a vystřelte levým tlačítkem. Zelený kruh znamená jistý průstřel.', hint: 'Shift nebo kolečko přepne na zaměřovač.', touch: { text: 'Namiřte na bok tanku, počkejte, až se kruh stáhne, a klepněte na velké tlačítko. Zelený kruh znamená jistý průstřel.', hint: 'Tlačítko s lupou přepne na zaměřovač.' }, target: 'side', done: (g) => !g.targets.side.alive },
  { text: 'Tenhle tank má silné čelo. Střelte na něj a uvidíte, jak se střela odrazí.', hint: 'Červený kruh znamená, že pancíř odolá.', target: 'front', on: (g, e) => e.type === 'impact' && e.target === 'front' && (e.result === 'bounce' || e.result === 'ricochet' || e.result === 'pen') },
  { text: 'Boky a záď jsou slabší. Objeďte ho a prorazte mu bok.', target: 'front', done: (g) => !g.targets.front.alive, on: (g, e) => e.type === 'impact' && e.target === 'front' && e.result === 'pen' },
  { text: 'Klávesou 2 nabijte tříštivou střelu a zasáhněte dělostřelectvo. Na slabý pancíř bolí nejvíc.', hint: 'Klávesou 1 se vrátíte k průbojné.', touch: { text: 'Tlačítkem se střelou přepněte na tříštivou a zasáhněte dělostřelectvo. Na slabý pancíř bolí nejvíc.', hint: 'Dalším klepnutím se vrátíte k průbojné.' }, target: 'soft', on: (g, e) => e.type === 'impact' && e.target === 'soft' && e.shell === 1 && e.damage > 0 },
  { text: 'Přetrhl se vám pás a tank stojí. Klávesou R ho hned opravíte.', touch: { text: 'Přetrhl se vám pás a tank stojí. Tlačítkem s klíčem ho hned opravíte.' }, start: (g) => { g.player.repairCooldown = 0; g.player.guard.track = 0; g.player.breakModule('track'); g.player.modules.track = 1e6; g.match.events.push({ type: 'module', id: g.player.id, module: 'track', on: true }); }, done: (g) => !g.player.modules.track },
  { text: 'Zajeďte ke značce za křoví a zastavte. Přes křoví vás soupeř uvidí až zblízka.', hint: 'Oko vedle rychlosti ukazuje, z jaké dálky jste vidět. Zelené znamená schovaný, červené odhalený.', mark: TRAINING.bush, done: (g) => near(g.player, TRAINING.bush, 7) && Math.abs(g.player.speed) < 0.5 && coverOf(g.player, g.match.world, 0, 1) > 0.7 },
  { text: 'Klávesou F vypusťte kouř. Přes clonu vás nikdo neodhalí, ale střely jí proletí.', hint: 'Na bitvu máte dva granáty.', touch: { text: 'Tlačítkem s mrakem vypusťte kouř. Přes clonu vás nikdo neodhalí, ale střely jí proletí.' }, start: (g) => { g.player.smokes = SMOKES; g.player.smokeWait = 0; }, done: (g) => g.player.smokes < SMOKES },
  { text: 'Vjeďte do kruhu a obsaďte základnu. Body přibývají, jen když v kruhu nestojí soupeř.', mark: TRAINING.base, start: (g) => { g.player.shell = 0; g.match.base.open = true; g.match.base.speed = 7; }, done: (g) => g.match.base.points >= 100 },
];

export class Training {
  constructor(match) {
    this.match = match; this.player = match.player; this.turned = 0; this.step = -1; this.wait = 0; this.done = false; this.targets = {};
    for (const k of ['side', 'front', 'soft']) { const [id, x, z, yaw] = TRAINING[k], t = this.targets[k] = match.addTarget(k, id, [x, z, yaw]); t.maxHp = t.hp = k === 'soft' ? 400 : 160; }
    this.#next();
  }
  get total() { return STEPS.length; }
  get text() { const s = STEPS[this.step]; return (device.touch && s?.touch?.text) || s?.text || ''; }
  get hint() { const s = STEPS[this.step]; return (device.touch && s?.touch?.hint) || s?.hint || ''; }
  /** Bod, který má hráč najít */
  get goal() { const s = STEPS[this.step]; if (!s) return null; if (s.mark) return { x: s.mark[0], z: s.mark[1], place: true }; const t = s.target && this.targets[s.target]; return t ? { x: t.pos.x, z: t.pos.z } : null; }
  #next() { this.step++; if (this.step >= STEPS.length) { this.done = true; this.match.finish('won', 'training'); return; } STEPS[this.step].start?.(this); }
  look(delta) { this.turned += Math.abs(delta); }
  /** Zpracuje události kroku; vrací true, když se přešlo na další úkol. */
  update(dt, events) {
    if (this.done) return false; const s = STEPS[this.step];
    if (!this.wait && ((s.done && s.done(this)) || (s.on && events.some((e) => s.on(this, e))))) this.wait = 1.1; // chvilka na to, aby hráč viděl výsledek
    if (this.wait) { this.wait -= dt; if (this.wait <= 0) { this.wait = 0; this.#next(); return true; } }
    return false;
  }
}
