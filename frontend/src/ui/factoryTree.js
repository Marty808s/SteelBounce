// Rozložení továrny: sloupec = stupeň 1 až 8, řádek = jeden druh tanků. Strom se dělí jen jednou, za prvním tankem.
// Vychází z tanks/ranks.js, takže nově přidaný tank si místo najde sám. Souřadnice jsou v jednotkách plánu W × H.
import { TYPE_ORDER } from '../tank/configs/define.js';
import { TIERS } from '../tank/ranks.js';

export const W = 1000, H = 540;
const TOP = 34, FIRST = 160, GUTTER = 82, COL = (W - FIRST - GUTTER) / (TIERS - 1), BUS = 151;
/** Poloviční šířka karty; první tank má místa víc */
export const half = (tier) => (tier === 1 ? 62 : COL * 0.46);
export const colX = (tier) => (tier === 1 ? FIRST / 2 : FIRST + GUTTER + COL * (tier - 1.5));

/**
 * list = tanky jedné země bez prémiových. Vrátí:
 * rows: [{ type, y }], cards: Map(id → { x, y, w, h }), labels: [{ type, x, y, w }],
 * tracks: [{ to, type, points }] koleje k tanku `to` (null = od začátku k názvu řádku), later: volné konce, gaps: prázdná místa
 */
export function layoutTree(list) {
  const root = list.find((t) => !t.parent), types = TYPE_ORDER.filter((k) => list.some((t) => t !== root && t.type === k)), step = (H - TOP) / types.length, h = step * 0.85;
  const rows = types.map((type, i) => ({ type, y: TOP + (i + 0.5) * step })), rootY = TOP + (H - TOP) / 2, cards = new Map([[root.id, { x: colX(1), y: rootY, w: half(1) * 2, h }]]);
  const labels = [], tracks = [], later = [], gaps = [], lx = FIRST + GUTTER / 2 + 1, lw = GUTTER - 12;
  for (const { type, y } of rows) {
    const line = list.filter((t) => t !== root && t.type === type).sort((a, b) => a.tier - b.tier); labels.push({ type, x: lx, y, w: lw });
    const x0 = colX(1) + half(1); tracks.push({ to: null, type, points: y === rootY ? [[x0, y], [lx - lw / 2, y]] : [[x0, rootY], [BUS, rootY], [BUS, y], [lx - lw / 2, y]] });
    let from = lx + lw / 2; for (const t of line) { const x = colX(t.tier), w = half(t.tier); cards.set(t.id, { x, y, w: w * 2, h }); tracks.push({ to: t.id, type, points: [[from, y], [x - w, y]] }); from = x + w; }
    if (line.at(-1).tier < TIERS) later.push([from, y, W - 8]);
    for (let k = 2; k <= TIERS; k++) if (!line.some((t) => t.tier === k)) gaps.push([colX(k), y]);
  }
  return { rows, cards, labels, tracks, later, gaps };
}
/** Celá cesta od začátku k tanku */
export function pathTo(id, list) { const by = new Map(list.map((t) => [t.id, t])), out = []; for (let t = by.get(id); t; t = by.get(t.parent)) out.unshift(t.id); return out; }
