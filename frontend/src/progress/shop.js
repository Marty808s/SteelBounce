// Obchod se zlaťáky.
//
// SKUTEČNÉ PLATBY NEJSOU ZAPOJENÉ. Než se zapnou, je potřeba:
//  1. server s účty hráčů: zlaťáky musí být uložené tam, stav v prohlížeči si každý může přepsat,
//  2. platební brána, která po zaplacení sama zavolá server (hra sama zlaťáky nikdy nepřipisuje),
//  3. ceny s DPH, obchodní podmínky a pravidla pro vrácení peněz.
// Potom TEST_MODE odstranit, doplnit price a napojit openCheckout().

/** Zkušební režim: chrom zdarma na vyzkoušení prémiových tanků. Jen při spuštění na vlastním počítači, na veřejné adrese je vypnutý. */
export const isLocal = (host) => ['localhost', '127.0.0.1', '[::1]'].includes(host);
export const TEST_MODE = isLocal(globalThis.location?.hostname);
export const TEST_GOLD = 3000;
/** price: null = cena zatím není určená a balíček nejde koupit */
export const PACKS = [
  { id: 'gold-500', gold: 500, price: null },
  { id: 'gold-1500', gold: 1500, price: null },
  { id: 'gold-4000', gold: 4000, price: null },
  { id: 'gold-10000', gold: 10000, price: null },
];
/** Otevře platbu na serveru prodejce. Zatím neexistuje, proto vrací false. */
export const canCheckout = () => false;
