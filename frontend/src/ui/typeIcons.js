// Vlastní znaky druhů vozidel: siluety z boku, hlavní vpravo. Záměrně žádné kosočtverce ani trojúhelníky z jiných her.
const n = (v) => +v.toFixed(2);
/** Pásový podvozek s vyříznutými koly */
const gear = (x0, x1, h, wheels) => { const r = h / 2, y = 22 - h, R = r - 1.1, w = (x1 - x0 - h) / (wheels - 1); return `M${x0 + r} ${y}H${x1 - r}a${r} ${r} 0 0 1 0 ${h}H${x0 + r}a${r} ${r} 0 0 1 0-${h}z${Array.from({ length: wheels }, (_, i) => `M${n(x0 + r + i * w - R)} ${22 - r}a${R} ${R} 0 1 0 ${2 * R} 0a${R} ${R} 0 1 0-${2 * R} 0z`).join('')}`; };
const icon = (d) => `<svg class="ty" viewBox="0 0 48 24" aria-hidden="true"><path fill-rule="evenodd" d="${d}"/></svg>`;
export const TYPE_ICON = {
  // malý a nízký, krátké tenké dělo
  light: icon(`${gear(10, 33, 6, 4)}M10 15l2-3.2h17l4.5 3.2zM15 11l1.4-4.4h7.8L25.8 11zM26 7.8h8.5v1.4H26z`),
  // zkosená korba, oblá věž, delší dělo
  medium: icon(`${gear(5, 34, 6.6, 5)}M4.5 14.6L8 10.6h20.5l6.8 4zM11.5 9.8c.4-3.4 2.6-5.2 7-5.2s6.3 1.8 7.2 5.2zM26 6.3h15.5v1.7H26z`),
  // dlouhá vysoká korba, mohutná věž, silné dělo s úsťovou brzdou
  heavy: icon(`${gear(1, 37, 7.4, 6)}M1.5 13.8V9.6h31l5 4.2zM7 8.8V3.4L9.5 1.8h12.7l4.3 3.2v3.8zM27.3 4.7H42V4h4.5v4H42v-.700H27.3z`),
  // bez věže: nízký klín a dlouhé dělo
  td: icon(`${gear(3, 35, 6.4, 5)}M3 14.8L5.5 7.6h13.8L36.5 14.8zM26 9.3l20-.600v1.8l-16 .600z`),
  // otevřená plošina a krátká houfnice namířená k nebi
  spg: icon(`${gear(5, 34, 6.2, 5)}M5 15v-2.8h26.5l3.5 2.8zM8 11.4V5.2h2.2l1.5 6.2zM15 11.4l1.6-3.6 4.8 2.4 1 1.2zM17 7.2L31.7-.2l2 3.9L19 11.1z`),
};
