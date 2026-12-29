// Rozložení továrny: sloupec = série A až E, řádek = linie jednoho druhu tanků.
// Vychází jen z dat o tancích, takže nově přidaný tank si místo najde sám.
const LINES = ['light', 'medium', 'heavy', 'td', 'spg'];

/** Vrátí { rows, at: Map(id -> [sloupec, řádek]), last: [[poslední tank linie, řádek]] } */
export function layoutTree(list) {
  const root = list.find((t) => !t.parent), line = new Map(), byId = new Map(list.map((t) => [t.id, t])), taken = new Set();
  // nejdřív tanky, které navazují na svůj druh, ty mají v linii přednost
  const order = [...list].filter((t) => t !== root).sort((a, b) => a.tier - b.tier || (byId.get(b.parent)?.type === b.type) - (byId.get(a.parent)?.type === a.type));
  for (const t of order) {
    const p = byId.get(t.parent); let k = t.tier > 3 && p !== root && p.type !== t.type ? line.get(p.id) : t.type; // odbočka na konci stromu pokračuje v řádku předchůdce
    while (taken.has(`${t.tier}/${k}`)) k += '+'; // druhá větev stejného druhu dostane vlastní řádek nad ním, blíž k předchůdci
    taken.add(`${t.tier}/${k}`); line.set(t.id, k);
  }
  const rank = (k) => LINES.indexOf(k.replace(/\++$/, '')) + (k.match(/\+/g) || []).length * -0.1, keys = [...new Set(line.values())].sort((a, b) => rank(a) - rank(b));
  const at = new Map([[root.id, [0, (keys.length - 1) / 2]]]); for (const [id, k] of line) at.set(id, [byId.get(id).tier - 1, keys.indexOf(k)]);
  const last = keys.map((k, i) => [[...line].filter(([, q]) => q === k).map(([id]) => byId.get(id)).sort((a, b) => b.tier - a.tier)[0], i]);
  return { rows: keys.length, at, last };
}
