// Verze, kterou hráč vidí v nabídce. Datum doplní sestavení, ať se u nahlášené chyby pozná, co hráč měl.
export const STAGE = 'Alpha', VERSION = '0.1', BUILD = typeof __BUILD__ === 'undefined' ? '' : __BUILD__, YEAR = 2026, MAIL = 'info@steelbounce.com', OPERATOR = 'Jakub Vlnas'; // provozovatel v části Vaše údaje
export const versionText = () => `${STAGE} ${VERSION}${BUILD ? ` (${BUILD})` : ''}`;
/** Odkaz na nahlášení chyby s předvyplněnou verzí a prohlížečem */
export const bugLink = (subject) => `mailto:${MAIL}?subject=${encodeURIComponent(`${subject}: Steel Bounce ${versionText()}`)}&body=${encodeURIComponent(`\n\n---\n${versionText()}\n${globalThis.navigator?.userAgent || ''}`)}`;
/** Přihlašování je zatím schované. true = tlačítko se vrátí všem; do té doby se k němu dostane jen ten, kdo zná adresu končící #ucet */
export const LOGIN = false, secretLogin = () => globalThis.location?.hash === '#ucet';
