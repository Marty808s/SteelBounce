// Verze, kterou hráč vidí v nabídce. Datum doplní sestavení, ať se u nahlášené chyby pozná, co hráč měl.
export const STAGE = 'Alpha', VERSION = '0.1', BUILD = typeof __BUILD__ === 'undefined' ? '' : __BUILD__, YEAR = 2026, MAIL = 'info@steelbounce.com';
export const versionText = () => `${STAGE} ${VERSION}${BUILD ? ` (${BUILD})` : ''}`;
/** Odkaz na nahlášení chyby s předvyplněnou verzí a prohlížečem */
export const bugLink = (subject) => `mailto:${MAIL}?subject=${encodeURIComponent(`${subject}: Steel Bounce ${versionText()}`)}&body=${encodeURIComponent(`\n\n---\n${versionText()}\n${globalThis.navigator?.userAgent || ''}`)}`;
