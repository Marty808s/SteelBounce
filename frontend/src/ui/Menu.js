// Nabídky: hlavní menu, výběr tanku a mapy, příprava bitvy, nastavení, pauza, výsledek.
import { spotBase } from '../game/spotting.js';
import { layoutTree, pathTo, colX, W, H } from './factoryTree.js';
import { TIERS } from '../tank/ranks.js';
import { tr, tankDesc, inline, locale, lang, LANGS } from '../i18n.js';
import { LOGIN, MAIL, OPERATOR, STAGE, YEAR, bugLink, secretLogin, versionText } from '../version.js';
import licence from '../assets/licence.txt?raw';
import logo from '../assets/logo/steel-bounce.svg';
import { TREE, PREMIUM, NATIONS, getTank, tierBand } from '../tank/TankRegistry.js';
import { TYPES, TYPE_ORDER } from '../tank/configs/define.js';
import { UPGRADES, MAX_STEP, applyUpgrades } from '../progress/upgrades.js';
import { MAX_LEVEL, NEXT_TANK_LEVEL, DIFF_BONUS } from '../progress/Profile.js';
import { MEDALS, MEDAL_CREDITS, getMission } from '../progress/missions.js';
import { DAILY_ALL, getDaily, dailyDone, minutesLeft } from '../progress/daily.js';
import { CAMOS } from '../progress/camos.js';
import { cleanCode } from '../multiplayer/online.js';
import { PACKS, TEST_MODE, TEST_GOLD, canCheckout } from '../progress/shop.js';
import { CONDITIONS } from '../environment/conditions.js';
import { TRAINING_CREDITS } from '../game/Training.js';
import { MODES } from '../game/Rules.js';
import { CAMPAIGN, STAR_SHARE, FINALE_CAMO, starsOf } from '../game/campaign.js';
import { MAPS, getMap } from '../environment/maps/index.js';
import { DIFFICULTY } from '../ai/AIController.js';
import { TYPE_ICON } from './typeIcons.js';
import { device, needsHomeIcon } from '../utils/device.js';
import { DEFAULTS, RESET } from '../game/Settings.js';
import { serverView } from './ServerView.js';
import { QUALITY, qualityOf, reachOf } from '../utils/quality.js';

/** Bez HTTPS prohlížeč moderní kopírování nedovolí, proto je tu i starší způsob */
async function copyText(t) {
  try { await navigator.clipboard.writeText(t); return true; } catch {}
  const a = document.createElement('textarea'); a.value = t; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* nejde to */ } a.remove(); return ok;
}
const el = (h) => { const t = document.createElement('template'); t.innerHTML = h.trim(); return t.content.firstElementChild; };
const kmh = (v) => Math.round(v * 3.6);
const num = (n) => Math.round(n).toLocaleString(locale());
/** Fotky map (vyrábí je tools/make-map-photos.py) */
const PHOTOS = Object.fromEntries(Object.entries(import.meta.glob('../assets/maps/*.webp', { import: 'default', eager: true })).map(([p, u]) => [p.split('/').pop().replace('.webp', ''), u])), mapPhoto = (id) => PHOTOS[id] || '';
const FLAG = {
  cs: '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#fff" d="M0 0h30v10H0z"/><path fill="#d7141a" d="M0 10h30v10H0z"/><path fill="#11457e" d="M0 0l15 10L0 20z"/></svg>',
  de: '<svg class="flag" viewBox="0 0 30 18" aria-hidden="true"><path d="M0 0h30v6H0z"/><path fill="#d00" d="M0 6h30v6H0z"/><path fill="#ffce00" d="M0 12h30v6H0z"/></svg>',
  su: '<svg class="flag" viewBox="0 0 30 20" aria-hidden="true"><path fill="#c8201c" d="M0 0h30v20H0z"/><path fill="#ffd400" d="M0 14h30v2H0z"/></svg>',
  us: `<svg class="flag" viewBox="0 0 30 18" aria-hidden="true"><path fill="#fff" d="M0 0h30v18H0z"/><path fill="#b22234" d="${[0, 1, 2, 3, 4, 5, 6].map((i) => `M0 ${(i * 36 / 13).toFixed(2)}h30v1.38H0z`).join('')}"/><path fill="#3c3b6e" d="M0 0h12.5v9.7H0z"/><path fill="#fff" d="${[0, 1, 2, 3].map((y) => [0, 1, 2, 3, 4].map((x) => `M${1.2 + x * 2.3} ${1.2 + y * 2.2}h.9v.9h-.9z`).join('')).join('')}"/></svg>`,
  gb: '<svg class="flag" viewBox="0 0 30 18" aria-hidden="true"><path fill="#012169" d="M0 0h30v18H0z"/><path stroke="#fff" stroke-width="3.6" d="M0 0l30 18M30 0L0 18"/><path stroke="#c8102e" stroke-width="1.5" d="M0 0l30 18M30 0L0 18"/><path stroke="#fff" stroke-width="6" d="M15 0v18M0 9h30"/><path stroke="#c8102e" stroke-width="3.4" d="M15 0v18M0 9h30"/></svg>',
};

/** Chrom: leštěná matice. Ocel: ingot. */
const LOCK = '<svg class="padlock" viewBox="0 0 20 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="3" d="M5 11V7a5 5 0 0 1 10 0v4"/><rect x="2" y="10" width="16" height="12" rx="2" fill="currentColor"/></svg>';
const COIN = '<svg class="coin" viewBox="0 0 24 24" aria-hidden="true"><path fill="#7f98a8" d="M7 2h10l6 10-6 10H7L1 12z"/><path fill="#dbe9f0" d="M7 2h10l6 10H1z"/><path fill="#f8fcfe" d="M8.2 4h7.6l1.5 2.5H6.7z"/><circle cx="12" cy="12" r="5" fill="#33434e"/><path fill="none" stroke="#a9c0cc" stroke-width="1.2" d="M8.3 14.4a4.4 4.4 0 0 0 7.4 0"/></svg>';
const STEEL = '<svg class="coin" viewBox="0 0 26 24" aria-hidden="true"><path fill="#8d979c" d="M6 6h14l5 13H1z"/><path fill="#c9d1d4" d="M8 4h10l2 4H6z"/><path fill="#5f696e" d="M1 19h24v2.5H1z"/><path fill="#e8743b" d="M9.5 11h7l1.2 3.5H8.3z"/></svg>';
const GLYPH = { bounce: 'M4 7l8 9 8-10M20 6h-4.5M20 6v4.5', hunter: 'M12 4v5M12 15v5M4 12h5M15 12h5M12 11.5v1', crusher: 'M6 6l12 12M18 6L6 18', sniper: 'M12 12m-6.5 0a6.5 6.5 0 1 0 13 0a6.5 6.5 0 1 0-13 0M12 11.5v1', david: 'M12 19V5M6 11l6-6 6 6', conqueror: 'M7 20V4l11 4-11 4.5', untouched: 'M12 4l7 2.5V12c0 4-3 6.5-7 8-4-1.5-7-4-7-8V6.5z', brink: 'M4 13h4l2-6 4 11 2-5h4', mechanic: 'M7 17l6-6M13 11a3.8 3.8 0 0 1 5-5l-2.5 2.5 1 1 2.5-2.5a3.8 3.8 0 0 1-5 5', demolition: 'M5 20V10l4 2-1-5 4 3 3-6 4 7v9z' };
const medalIcon = (m) => `<svg class="medal" viewBox="0 0 60 84" aria-hidden="true"><path fill="${m.color}" d="M14 0h32v24L30 34 14 24z"/><path fill="#fff" opacity=".35" d="M26 0h8v31.5L30 34l-4-2.5z"/><circle cx="30" cy="56" r="25" fill="#8a6a22"/><circle cx="30" cy="56" r="22.5" fill="#e8c25c"/><circle cx="30" cy="56" r="17.5" fill="${m.color}"/><g transform="translate(16.8 42.8) scale(1.1)" fill="none" stroke="#fff6dc" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><path d="${GLYPH[m.id]}"/></g></svg>`;
/** Rozmístění hal na výkresu továrny: sloupec a řada. Sousední haly spojují koleje. */
/** Krátké jméno bez označení: „LT-3 Vosa“ → „Vosa“ */
const short = (t) => t.name.split(' ').pop();
/** Stupně, které online jezdí spolu, třeba „3 a 4“ */
const band = (id) => { const a = tierBand(getTank(id).tier); return `${a}–${a + 1}`; };
const stars = (bits) => `<span class="stars">${[1, 2, 4].map((b) => `<i class="${bits & b ? 'on' : ''}">★</i>`).join('')}</span>`;

const safe = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export class Menu {
  /** api: { settings, change(key, value), sound(kind), start(), resume(), restart(), quit(), mapCanvas(id) } */
  constructor(root, api) { this.root = root; this.api = api; this.stack = []; addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.current && ['tanks', 'research', 'campaign', 'battle', 'settings', 'about', 'shop', 'missions', 'backup', 'online', 'server'].includes(this.current)) { e.stopImmediatePropagation(); this.back(); } else if (e.code === 'Escape' && this.current === 'lobby') { e.stopImmediatePropagation(); this.api.cancelOnline(); } }); }
  hide() { this.root.innerHTML = ''; this.current = null; this.stack = []; this.root.className = ''; }
  open(name, data) { if (this.current && this.current !== name) this.stack.push(this.current); this.#render(name, data); }
  root_(name, data) { this.stack = []; this.current = null; this.#render(name, data); }
  back() { this.api.sound('ok'); this.#render(this.stack.pop() || 'main'); }
  #render(name, data) {
    this.current = name; this.root.className = `screen s-${name}`; this.root.innerHTML = ''; const n = this[name](data); this.root.append(n);
    n.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); this.open(b.dataset.go); })); n.querySelectorAll('[data-do]').forEach((b) => b.addEventListener('click', () => { this.api.sound(b.dataset.do === 'start' ? 'start' : 'ok'); this.api[b.dataset.do](); })); n.querySelectorAll('[data-goal-open]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); this.open('tanks', b.dataset.goalOpen); })); n.querySelectorAll('[data-back]').forEach((b) => b.addEventListener('click', () => this.back())); n.querySelector('[data-cancel]')?.addEventListener('click', () => { this.api.sound('ok'); this.api.cancelOnline(); }); n.querySelectorAll('button').forEach((b) => b.addEventListener('mouseenter', () => this.api.sound('hover'))); this.api.onScreen?.(name);
  }
  /** Server doplnil nebo opravil postup: překreslí jen obrazovky, které ho ukazují */
  refresh() { if (!['main', 'shop', 'missions', 'campaign', 'research', 'tanks'].includes(this.current)) return; const st = this.stack; this.#render(this.current, this.current === 'tanks' ? this.shown : undefined); this.stack = st; }
  /** Překreslí otevřenou obrazovku, cesta zpět zůstane */
  redraw() { const st = this.stack; this.#render(this.current); this.stack = st; }
  #set(k, v, again) { this.api.sound('ok'); this.api.change(k, v); if (again) { const st = this.stack; this.#render(this.current); this.stack = st; } }

  /** Stav účtu, viditelný ve všech nabídkách */
  #money() { const P = this.api.profile; return `<div class="money">${STEEL}<b>${num(P.credits)}</b><span>${tr('oceli')}</span><button class="gold" data-go="shop" title="${tr('Obchod')}">${COIN}<b>${num(P.gold)}</b><span>${tr('chromu')}</span></button></div>`; }
  #level(id) {
    const p = this.api.profile.progress(id);
    return `<div class="lvl"><b>${tr('Úroveň {n}', { n: p.level })}</b><i style="--v:${p.k}"></i><span>${p.level === MAX_LEVEL ? tr('nejvyšší') : tr('{a} / {b} zkušeností', { a: num(p.have), b: num(p.need) })}</span></div>`;
  }
  /** Proč tank ještě nejde koupit */
  #lockText(id) { const t = getTank(id), P = this.api.profile, a = getTank(P.from(id).sort((p, q) => P.level(q) - P.level(p))[0] || t.parent); return P.owns(a.id) ? tr('Potřebuje {t} na úrovni {n}, teď má {m}', { t: a.name, n: NEXT_TANK_LEVEL, m: P.level(a.id) }) : tr('Nejdřív získejte {t}', { t: a.name }); }

  /** Kolik denních úkolů je hotových; po splnění všech zmizí */
  #liveText() { const l = this.live; return !l ? '' : [tr('Online: {n}', { n: num(l.online) }), tr('Bitev: {n}', { n: num(l.battles) }), l.waiting ? tr('Čeká na bitvu: {n}', { n: num(l.waiting) }) : ''].filter(Boolean).map((s) => `<span>${s}</span>`).join(''); }
  #live() { return `<p class="counts">${this.#liveText()}</p>`; }
  /** Čísla o hráčích online ze serveru; null = server neodpovídá */
  setLive(l) { this.live = l; const p = this.root.querySelector('.counts'); if (p) p.innerHTML = this.#liveText(); }
  /** Vyšla nová verze, stránka se za chvilku obnoví */
  updating() { this.root.querySelector('.fresh')?.remove(); this.root.append(el(`<p class="fresh" role="status">${tr('Je tu nová verze hry. Stránka se za chvilku obnoví.')}</p>`)); }
  /** Přehled pro správce */
  server() { return serverView(this.api.account()); }
  /** Má se nabízet přihlášení? Kdo už přihlášený je, svůj účet vidí vždycky */
  #login() { return LOGIN || secretLogin() || !!this.api.account().name; }
  /** Úplně první spuštění: co je to za verzi a co se ukládá. Dál se jde až po potvrzení */
  welcome(next) {
    const n = el(`<div class="center welcome"><section class="sheet"><h2>${tr('Než začnete')}</h2><p><b>${STAGE}.</b> ${tr('Hra je ve vývoji, něco může zlobit.')}</p><p>${tr('Tanky, ocel, nastavení a přezdívka se ukládají do tohoto prohlížeče. Když smažete jeho data, přijdete o ně.')}</p><p>${tr('V online bitvě uvidí vaši přezdívku ostatní hráči. Hra nemá reklamy, měření návštěvnosti ani cookies.')}</p><div class="ok"><button class="play" data-ok>${tr('Rozumím, pokračovat')}</button><button class="plain" data-no title="${tr('Po zavření stránky o postup přijdete.')}">${tr('Hrát bez ukládání')}</button><button class="plain" data-go="privacy">${tr('Jaké údaje ukládáme')}</button></div></section></div>`);
    // persist: ať prohlížeč postup nesmaže, když mu dojde místo
    if (next) this.after = next; n.querySelector('[data-ok]').addEventListener('click', () => { this.api.sound('ok'); this.api.allowStorage(); this.api.change('informed', true); navigator.storage?.persist?.().catch(() => {}); this.after(); }); n.querySelector('[data-no]').addEventListener('click', () => { this.api.sound('ok'); this.after(); }); return n;
  }
  #dailyBadge() { const d = this.api.profile.daily(), n = dailyDone(d); return n < d.list.length ? `<em class="new">${tr('dnes {a} z {b}', { a: n, b: d.list.length })}</em>` : ''; }
  main() {
    const s = this.api.settings, t = getTank(s.tank);
    return el(`<div class="main"><header><h1><img class="logo" src="${logo}" alt="Steel Bounce"><em class="stage">${STAGE}</em></h1></header>${this.#money()}
      <nav><button class="play" data-go="battle">${tr('Hrát')}</button><button data-go="campaign">${tr('Kampaň')}<small>${tr('{a} z {b}', { a: CAMPAIGN.filter((m) => this.api.profile.missionStars(m.id) & 1).length, b: CAMPAIGN.length })}</small></button><button data-go="online">${tr('Online hra')}</button><button data-go="tanks">${tr('Garáž')}</button><button data-go="research">${tr('Továrna')}</button></nav>
      <nav class="more">${needsHomeIcon() ? `<button data-go="homeicon">${tr('Celá obrazovka')}</button>` : ''}<button data-do="train">${tr('Výcvik')}${this.api.profile.data.trained ? '' : `<em class="new">+${num(TRAINING_CREDITS)} ${tr('oceli')}</em>`}</button><button data-go="missions">${tr('Úkoly a medaile')}${this.#dailyBadge()}</button><button data-go="shop">${tr('Obchod')}</button><button data-go="settings">${tr('Nastavení')}</button><button data-go="about">${tr('O hře')}</button>${this.#login() ? `<button data-go="account">${this.api.account().name ? safe(this.api.account().name) : tr('Přihlásit se')}</button>` : ''}${this.api.account().admin ? `<button data-go="server">${tr('Stav serveru')}</button>` : ''}</nav>${this.#live()}
      <aside><h2>${t.name}</h2><p>${tr('{t}. Bojiště: {m}.', { t: tr(t.cls), m: tr(getMap(s.map).name) })}</p>${this.#level(t.id)}${this.#goal()}</aside><footer><span>${versionText()}</span><span>${tr('Hra je ve vývoji, něco může zlobit.')} <a href="${safe(bugLink(tr('Chyba')))}">${tr('Nahlásit chybu')}</a></span><button data-go="privacy">${tr('Vaše údaje')}</button><span>© ${YEAR} Steel Bounce. ${tr('Všechna práva vyhrazena.')}</span></footer></div>`);
  }
  /** Kampaň: dvanáct misí a zadání té vybrané */
  campaign(id) {
    const P = this.api.profile, next = P.nextMission(), d = CAMPAIGN.find((m) => m.id === (id || this.mission)) || next || CAMPAIGN[0]; this.mission = d.id; const bits = P.missionStars(d.id), open = P.missionOpen(d.id), s = this.api.settings, share = Math.round(d.reward * STAR_SHARE / 100) * 100;
    const n = el(`<div class="pick campaign"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Kampaň')}</h1><span class="sum">★ ${tr('{a} z {b}', { a: P.stars(), b: CAMPAIGN.length * 3 })}</span>${this.#money()}</header>
      <div class="ops">${CAMPAIGN.map((m, i) => { const b = P.missionStars(m.id), o = P.missionOpen(m.id); return `<button class="op ${o ? '' : 'shut'} ${b & 1 ? 'fin' : ''}" data-op="${m.id}" aria-pressed="${m.id === d.id}"><em>${i + 1}</em><b>${tr(m.name)}</b><span>${tr(getMap(m.map).name)}, ${inline(tr(CONDITIONS[m.weather].name))}</span>${o ? stars(b) : `<span class="stars">${tr('Zamčeno')}</span>`}</button>`; }).join('')}</div>
      <section class="sheet order"><div class="mapcut"></div><h2>${tr(d.name)}</h2><p>${tr(d.story)}</p><ul class="aims"><li class="${bits & 1 ? 'on' : ''}"><i>★</i><b>${tr(d.task)}</b><em>${num(d.reward)} ${STEEL}</em></li>${d.bonus.map((b, i) => `<li class="${bits & (2 << i) ? 'on' : ''}"><i>★</i><span>${tr(b.text, b.values)}</span><em>${num(share)} ${STEEL}</em></li>`).join('')}</ul>
      <div class="field"><label for="ct">${tr('Tank')}</label><select id="ct">${P.owned().map((t) => `<option value="${t.id}" ${t.id === s.tank ? 'selected' : ''}>${t.name}</option>`).join('')}</select></div>${P.ownsCamo(FINALE_CAMO) ? '' : `<p class="hint">${tr('Za celou kampaň dostanete kamufláž Broušená ocel, která se nedá koupit.')}</p>`}
      <button class="play" ${open ? '' : 'disabled'}>${open ? tr('Vyrazit') : tr('Nejdřív splňte předchozí misi')}</button></section></div>`);
    const c = this.api.mapCanvas(d.map), k = document.createElement('canvas'), [x, z] = d.base || d.goal || d.targets?.[0].at || d.path?.[2] || d.spawns?.[0] || [0, 0], S = c.width; k.width = 520; k.height = 170; const g = k.getContext('2d'), w = S * 0.6, h = w * 170 / 520, cx = (300 - x) / 600 * S, cy = (300 - z) / 600 * S, ox = Math.min(S - w, Math.max(0, cx - w / 2)), oy = Math.min(S - h, Math.max(0, cy - h / 2)); g.drawImage(c, ox, oy, w, h, 0, 0, 520, 170);
    const px = (cx - ox) / w * 520, py = (cy - oy) / h * 170; g.strokeStyle = '#b63a24'; g.lineWidth = 5; g.beginPath(); g.arc(px, py, 20, 0, 7); g.moveTo(px - 32, py); g.lineTo(px + 32, py); g.moveTo(px, py - 32); g.lineTo(px, py + 32); g.stroke(); n.querySelector('.mapcut').append(k);
    const again = (q) => { const st = this.stack; this.#render('campaign', q); this.stack = st; };
    n.querySelectorAll('[data-op]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); again(b.dataset.op); })); n.querySelector('#ct').addEventListener('change', (e) => { this.api.change('tank', e.target.value); }); n.querySelector('.play').addEventListener('click', () => { this.api.sound('start'); this.api.mission(d.id); }); return n;
  }
  /** Na co hráč právě šetří: nejbližší tank na cestě k cíli, úroveň a ocel */
  #goal(tag = 'button') {
    const P = this.api.profile, id = P.goal(this.api.settings.tank), g = id && P.plan(id); if (!g) return '';
    const t = getTank(g.step), bar = (l, v, k) => `<span class="gb"><em>${l}</em><i style="--v:${k}"></i><b>${v}</b></span>`;
    return `<${tag} class="goal ${g.ready ? 'ready' : ''}" ${tag === 'button' ? `data-goal-open="${t.id}"` : ''}><small>${g.ready ? tr('Jde postavit') : g.step === g.id ? tr('Stavíte') : tr('Cíl {t}, nejdřív', { t: short(getTank(g.id)) })}</small><strong>${t.name}</strong>${bar(tr('{t}, úroveň', { t: short(getTank(g.from)) }), `${g.level} / ${NEXT_TANK_LEVEL}`, g.xp)}${bar(tr('Ocel'), `${num(Math.min(P.credits, g.price))} / ${num(g.price)}`, g.steel)}</${tag}>`;
  }
  /** Panel v továrně: tank pod myší, bez najetí ten, na který hráč šetří */
  #about(id) {
    if (!id) return this.#goal(); const P = this.api.profile, t = getTank(id), bar = (l, v, k) => `<span class="gb"><em>${l}</em><i style="--v:${k}"></i><b>${v}</b></span>`, box = (cls, small, bars) => `<div class="goal ${cls}"><small>${small}</small><strong>${t.name}</strong>${bars}</div>`;
    if (P.owns(id)) { const q = P.progress(id); return box('ready', tr('Postaveno'), bar(tr('Úroveň {n}', { n: q.level }), q.level === MAX_LEVEL ? '' : `${num(q.have)} / ${num(q.need)}`, q.k)); }
    if (t.premium) return box('', tr('Stupeň {r}', { r: t.tier }), bar(tr('Chrom'), `${num(Math.min(P.gold, t.gold))} / ${num(t.gold)}`, Math.min(1, P.gold / t.gold)));
    const g = P.plan(id), st = P.tankState(id), small = st === 'buyable' ? tr('Jde postavit') : st === 'poor' ? tr('Chybí ocel') : tr('Zamčeno'); if (g?.step !== id) return box('', small, `<span class="gb"><em>${this.#lockText(id)}</em></span>`);
    return box(g.ready ? 'ready' : '', small, bar(tr('{t}, úroveň', { t: short(getTank(g.from)) }), `${g.level} / ${NEXT_TANK_LEVEL}`, g.xp) + bar(tr('Ocel'), `${num(Math.min(P.credits, g.price))} / ${num(g.price)}`, g.steel));
  }
  /** Továrna: výkres závodu jednoho národa. Vlevo začíná první tank, každý druh má svůj řádek a sloupce jsou stupně 1 až 8. */
  research(nation) {
    const P = this.api.profile; nation = this.nation = nation || this.nation || getTank(this.api.settings.tank).nation; const list = TREE.filter((t) => t.nation === nation), extra = PREMIUM.filter((t) => t.nation === nation), own = list.filter((t) => P.owns(t.id)).length, L = layoutTree(list), goal = P.goal(this.api.settings.tank);
    const pc = (v, of) => `${(v / of * 100).toFixed(3)}%`, line = (p) => p.map(([x, y], i) => `${i ? 'L' : 'M'}${x} ${y}`).join('');
    const lit = (q) => (q.to ? P.owns(q.to) || P.tankState(q.to) !== 'locked' : list.some((t) => t.parent && t.type === q.type && P.owns(t.id)));
    const rails = L.tracks.map((q) => ({ ...q, on: lit(q) })).sort((a, b) => a.on - b.on).map((q) => `<g class="rail ${q.on ? 'on' : ''}" data-rail="${q.to || `:${q.type}`}">${['ties', 'steel', 'gap'].map((k) => `<path class="${k}" d="${line(q.points)}"/>`).join('')}</g>`).join('');
    const n = el(`<div class="pick factory"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Továrna')}</h1>${this.#money()}</header>
      <div class="nats">${Object.entries(NATIONS).map(([c, q]) => `<button data-n="${c}" aria-pressed="${c === nation}">${FLAG[c]}<b>${tr(q.name)}</b></button>`).join('')}</div>
      <div class="plan"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${L.later.map(([x, y, to]) => `<path class="later" d="M${x} ${y}H${to}"/>`).join('')}${rails}</svg>
        ${Array.from({ length: TIERS }, (_, i) => `<span class="tierno" style="left:${pc(colX(i + 1), W)}" title="${tr('Stupeň {r}', { r: i + 1 })}">${i + 1}</span>`).join('')}${L.gaps.map(([x, y]) => `<button class="soon ${x > 900 ? 'edge' : ''}" style="left:${pc(x, W)};top:${pc(y, H)}" data-tip="${tr('Připravujeme')}" aria-label="${tr('Připravujeme')}"><i></i></button>`).join('')}
        ${L.labels.map((q) => `<span class="line" style="left:${pc(q.x, W)};top:${pc(q.y, H)};width:${pc(q.w, W)}">${TYPE_ICON[q.type]}<b>${tr(TYPES[q.type].plural)}</b></span>`).join('')}<div class="halls"></div>
        <div class="howto"><b>${tr('Jak se staví nový tank')}</b><p>${tr('Zkušenosti z bitev zvedají úroveň tanku. Od úrovně 2 jdou stavět vylepšení, na úrovni {n} se rozjede další hala. Obojí stojí ocel.', { n: NEXT_TANK_LEVEL })}</p></div>
        <div class="foot"><div class="about">${this.#about()}</div><p>${tr('Haly v provozu')}: <b>${tr('{a} z {b}', { a: own, b: list.length })}</b></p></div></div>
      <div class="extra">${extra.length ? `<h2>${tr('Prémiové tanky')}</h2>` : ''}<ul class="key"><li class="owned"><i></i>${tr('Postaveno')}</li><li class="buyable"><i></i>${tr('Jde postavit')}</li><li class="poor"><i></i>${tr('Chybí ocel')}</li><li class="locked"><i>${LOCK}</i>${tr('Zamčeno')}</li></ul></div></div>`), box = n.querySelector('.halls'), prem = n.querySelector('.extra');
    const card = (t, style) => {
      const st = P.tankState(t.id), level = P.level(t.id), price = t.premium ? `${num(t.gold)} ${COIN}` : `${num(P.price(t.id))} ${STEEL}`;
      const text = st === 'owned' ? `${tr('Postaveno')}<span class="dots">${[1, 2, 3, 4].map((k) => `<i class="${k <= level ? 'on' : ''}"></i>`).join('')}</span>` : `${st === 'locked' ? LOCK : ''}${price}`;
      // proužek u ceny ukazuje jediné: kolik oceli už hráč na tank má. Zamčený tank ho nemá
      const have = st === 'poor' && !t.premium ? Math.min(1, P.credits / P.price(t.id)) : 0;
      const b = el(`<button class="hall ${st} ${t.id === goal ? 'aim' : ''}" data-hall="${t.id}" style="${style}"><i class="roof"></i><b>${short(t)}${t.premium ? `<em>${tr('Stupeň {r}', { r: t.tier })}</em>` : ''}</b><span class="pic"></span><span class="st" style="--v:${have}">${text}</span></button>`);
      b.querySelector('.pic').append(this.api.thumbCut(t.id)); b.title = `${t.name}. ${st === 'owned' ? `${tr('Úroveň {n}', { n: level })}. ${tankDesc(t)}` : st === 'locked' ? this.#lockText(t.id) : st === 'poor' && !t.premium ? tr('Chybí {n} oceli', { n: num(P.price(t.id) - P.credits) }) : tankDesc(t)}`; b.addEventListener('click', () => { this.api.sound('ok'); this.open('tanks', t.id); }); return b;
    };
    for (const t of list) { const c = L.cards.get(t.id); box.append(card(t, `left:${pc(c.x, W)};top:${pc(c.y, H)};width:${pc(c.w, W)};height:${pc(c.h, H)}`)); } for (const t of extra) prem.querySelector('.key').before(card(t, ''));
    // po najetí se rozsvítí celá cesta od prvního tanku
    const about = n.querySelector('.about'), show = (id) => { about.innerHTML = this.#about(id); about.querySelector('[data-goal-open]')?.addEventListener('click', (e) => this.open('tanks', e.currentTarget.dataset.goalOpen)); const way = id && !getTank(id).premium ? pathTo(id, list) : [], row = way.length > 1 ? `:${getTank(id).type}` : ''; n.querySelector('.plan').classList.toggle('way', way.length > 1); for (const h of box.children) h.classList.toggle('path', way.includes(h.dataset.hall)); for (const r of n.querySelectorAll('[data-rail]')) { const on = way.includes(r.dataset.rail) || r.dataset.rail === row; r.classList.toggle('path', on); if (on) r.parentNode.append(r); } };
    for (const h of n.querySelectorAll('[data-hall]')) { for (const k of ['pointerenter', 'focus']) h.addEventListener(k, () => show(h.dataset.hall)); for (const k of ['pointerleave', 'blur']) h.addEventListener(k, () => show(null)); }
    n.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); const k = this.stack; this.#render('research', b.dataset.n); this.stack = k; }));
    return n;
  }
  /** Garáž: statistiky, vylepšení a nákup. Umí ukázat i tank, který hráč ještě nemá. */
  tanks(id) {
    const s = this.api.settings, P = this.api.profile; id = id || s.tank; this.shown = id; this.api.preview(id);
    if (this.fitTank !== id || this.current !== 'tanks') this.fit = null; this.fitTank = id; if (this.fit && P.owns(id)) this.api.tryCamo(id, this.fit);
    const own = P.owns(id), st = P.tankState(id), base = getTank(id), t = own ? P.config(id) : applyUpgrades(base), g = t.gun, bg = base.gun, a = t.armor;
    const row = (l, v, k, up) => `<tr class="${up ? 'up' : ''}"><th>${l}</th><td class="b"><i style="--v:${Math.min(1, k)}"></i></td><td>${v}</td></tr>`, cz = (v) => (lang() === 'en' ? String(v) : String(v).replace('.', ','));
    const ups = Object.entries(UPGRADES).map(([k, u]) => {
      const q = P.upgradeState(id, k), dots = Array.from({ length: MAX_STEP }, (_, i) => `<i class="${i < q.step ? 'on' : ''}"></i>`).join('');
      const act = q.state === 'max' ? `<span class="done">${tr('Hotovo')}</span>` : q.state === 'locked' ? `<span class="done">${tr('od úrovně {n}', { n: q.level })}</span>` : `<button data-up="${k}" ${q.state === 'poor' ? `disabled title="${tr('Nemáte dost oceli')}"` : ''}>${num(q.cost)}</button>`;
      return `<li><div><b>${tr(u.name)}</b><span>${tr(u.effect)}</span></div><span class="dots" title="${q.step} / ${MAX_STEP}">${dots}</span>${act}</li>`;
    }).join('');
    const action = own ? '' : base.premium ? `<button class="play" data-buy ${st === 'poor' ? 'disabled' : ''}>${tr('Koupit za {n}', { n: num(base.gold) })} ${COIN}</button>${st === 'poor' ? `<p class="lock">${tr('Chybí {n} chromu', { n: num(base.gold - P.gold) })}.</p>` : ''}` : st === 'locked' ? `<p class="lock">${this.#lockText(id)}.</p>` : `<button class="play" data-buy ${st === 'poor' ? 'disabled' : ''}>${tr('Koupit za {n}', { n: num(P.price(id)) })}</button>${st === 'poor' ? `<p class="lock">${tr('Chybí {n} oceli', { n: num(P.price(id) - P.credits) })}.</p>` : ''}`;
    const n = el(`<div class="pick garage"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Garáž')}</h1><button class="back" data-go="research">${tr('Továrna')}</button>${this.#money()}</header>
      <section class="sheet"><h2>${t.name}</h2><h3>${FLAG[t.nation]}${TYPE_ICON[t.type]}${tr('Stupeň {r}', { r: t.tier })}, ${inline(tr(t.cls))}${t.premium ? `<em class="prem">${tr('Prémiový, +40 % oceli')}</em>` : ''}</h3><p>${tankDesc(t)}</p>${own ? this.#level(id) : action}${own || base.premium ? '' : P.goal(s.tank) === id ? `<p class="aimed">${tr('Na tenhle tank teď šetříte')}</p>` : `<button class="aimset" data-aim>${tr('Dát jako cíl')}</button>`}<table>
      ${row(tr('Životy'), t.stats.hp, t.stats.hp / 3000, t.stats.hp > base.stats.hp)}${row(tr('Poškození'), g.damage, g.damage / 600, g.damage > bg.damage)}${row(tr('Průbojnost'), `${g.penetration} mm`, g.penetration / 290, g.penetration > bg.penetration)}${row(tr('Nabíjení'), `${cz(g.reload.toFixed(1))} s`, 2.05 / g.reload, g.reload < bg.reload)}${row(tr('Pancíř korby'), `${a.hull.front}/${a.hull.side}/${a.hull.rear}`, a.hull.front / 290, a.hull.front > base.armor.hull.front)}${row(tr('Pancíř věže'), `${a.turret.front}/${a.turret.side}/${a.turret.rear}`, a.turret.front / 290, a.turret.front > base.armor.turret.front)}${row(tr('Rychlost'), `${kmh(t.stats.speed)} km/h`, t.stats.speed / 19.6, t.stats.speed > base.stats.speed)}${row(tr('Otáčení věže'), t.turret.limit ? `±${Math.round(t.turret.limit * 57.3)}°` : tr('dokola'), t.turret.limit ? t.turret.limit / Math.PI : 1, false)}${row(tr('Viditelnost'), `${spotBase(t)} m`, spotBase(t) / 280, false)}</table><small>${tr('Pancíř: čelo/bok/záď v milimetrech')}. ${tr('Viditelnost: z jaké dálky vás za jízdy odhalí soupeř, menší číslo je lepší.')}</small></section>
      ${own ? `<section class="sheet ups"><h2>${tr('Vylepšení')}</h2><ul>${ups}</ul><h2 class="sub">${tr('Kamufláž')}</h2><div class="camos">${[{ id: '', name: 'Původní nátěr', paint: { colors: ['#6b6f42', '#8a7a48', '#4b5534'] } }, ...CAMOS].map((c) => `<button data-c="${c.id}" aria-pressed="${(this.fit ?? (P.camo(id)?.id || '')) === c.id}" style="--a:${c.paint.colors[0]};--b:${c.paint.colors[1]};--c:${c.paint.colors[2]}" ><i></i><span>${tr(c.name)}</span><small>${!c.id ? tr('zdarma') : P.ownsCamo(c.id) ? tr('máte') : c.credits == null ? tr('za kampaň') : num(c.credits)}</small></button>`).join('')}</div>${this.#fitting()}</section>` : ''}
      <div class="tabs">${P.owned().filter((q) => q.nation === t.nation).map((q) => `<button data-t="${q.id}" aria-pressed="${q.id === id}"><b>${q.name}</b><span>${tr('Úroveň {n}', { n: P.level(q.id) })}</span></button>`).join('')}</div></div>`);
    const again = () => { const k = this.stack; this.#render('tanks', id); this.stack = k; };
    n.querySelectorAll('[data-t]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); this.api.change('tank', b.dataset.t); id = b.dataset.t; again(); }));
    n.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => { if (P.buyUpgrade(id, b.dataset.up)) { this.api.sound('start'); again(); } }));
    // kamufláž, kterou hráč nemá, se nejdřív jen ukáže na tanku; koupí se až tlačítkem
    n.querySelectorAll('[data-c]').forEach((b) => b.addEventListener('click', () => { const c = b.dataset.c; this.api.sound('ok'); if (c && !P.ownsCamo(c)) this.fit = c; else { this.fit = null; this.api.setCamo(id, c || null); } again(); }));
    if (this.fit) requestAnimationFrame(() => n.querySelector('.fitting')?.scrollIntoView({ block: 'nearest' })); // na nízké obrazovce by tlačítko Koupit nebylo vidět
    n.querySelector('[data-paint]')?.addEventListener('click', () => { const c = this.fit; this.fit = null; if (this.api.setCamo(id, c)) this.api.sound('start'); again(); }); n.querySelector('[data-unfit]')?.addEventListener('click', () => { this.fit = null; this.api.sound('ok'); again(); });
    n.querySelector('[data-aim]')?.addEventListener('click', () => { P.setGoal(id); this.api.sound('ok'); again(); }); n.querySelector('[data-buy]')?.addEventListener('click', () => { if (P.buyTank(id)) { this.api.sound('start'); this.api.change('tank', id); again(); } });
    // vlastněný tank otevřený z výzkumu se rovnou vybere do bitvy
    if (own && s.tank !== id) this.api.change('tank', id);
    return n;
  }
  /** Zkoušená kamufláž: cena a potvrzení */
  #fitting() {
    const P = this.api.profile, c = this.fit && CAMOS.find((q) => q.id === this.fit); if (!c) return ''; const short = c.credits != null && P.credits < c.credits;
    return `<div class="fitting"><b>${tr(c.name)}</b><span>${c.credits == null ? tr('Získáte ji za dokončení kampaně.') : short ? `${tr('Chybí {n} oceli', { n: num(c.credits - P.credits) })}.` : tr('Zatím jen zkouška, tuhle kamufláž nemáte. Koupíte ji jednou a půjde použít na všechny tanky.')}</span><div>${c.credits == null ? '' : `<button data-paint ${short ? 'disabled' : ''}>${tr('Koupit za {n}', { n: num(c.credits) })}</button>`}<button data-unfit>${tr('Zrušit')}</button></div></div>`;
  }
  #mapCards() {
    const s = this.api.settings, w = el(`<div class="maps photo"></div>`);
    for (const m of MAPS) { const b = el(`<button aria-pressed="${m.id === s.map}" title="${tr(m.subtitle)}"><img src="${mapPhoto(m.id)}" alt="" draggable="false"><b>${tr(m.name)}</b></button>`); b.addEventListener('click', () => this.#set('map', m.id, true)); w.append(b); } return w;
  }
  battle() {
    const s = this.api.settings, d = DIFFICULTY[s.difficulty], bonus = DIFF_BONUS[s.difficulty];
    const n = el(`<div class="pick battle"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Příprava bitvy')}</h1></header><section class="sheet">
      <div class="field"><label for="bt">${tr('Tank')}</label><select id="bt">${this.api.profile.owned().map((t) => `<option value="${t.id}" ${t.id === s.tank ? 'selected' : ''}>${t.name}, ${inline(tr(t.cls))}</option>`).join('')}</select></div>
      <div class="field"><label>${tr('Mapa')}</label><div class="slot"></div></div><p class="hint">${tr(getMap(s.map).subtitle)}</p>
      <div class="field"><label>${tr('Režim')}</label><div class="seg wrap">${Object.entries(MODES).map(([k, q]) => `<button data-m="${k}" aria-pressed="${k === s.mode}">${tr(q.name)}</button>`).join('')}</div></div><p class="hint">${tr(MODES[s.mode]?.desc || '')}</p>
      <div class="field"><label for="we">${tr('Počasí')}</label><select id="we"><option value="random">${tr('Náhodné')}</option>${Object.entries(CONDITIONS).map(([k, c]) => `<option value="${k}" ${s.weather === k ? 'selected' : ''}>${tr(c.name)}</option>`).join('')}</select></div>${CONDITIONS[s.weather] ? `<p class="hint">${tr(CONDITIONS[s.weather].desc)}</p>` : ''}
      <div class="field"><label for="en">${tr('Protivníci')}</label><input id="en" type="range" min="1" max="10" value="${s.enemies}"><output>${s.enemies}</output></div>
      <div class="field"><label for="al">${tr('Spojenci')}</label><input id="al" type="range" min="0" max="3" value="${s.allies}"><output>${s.allies}</output></div>
      <div class="field"><label>${tr('Obtížnost')}</label><div class="seg">${Object.values(DIFFICULTY).map((q) => `<button data-d="${q.id}" aria-pressed="${q.id === s.difficulty}">${tr(q.name)}</button>`).join('')}</div></div><p class="hint">${tr(d.desc)}${bonus > 1 ? ` ${tr('Odměna +{n} %.', { n: Math.round((bonus - 1) * 100) })}` : ''}</p>
      ${getTank(s.tank).type === 'spg' ? `<p class="hint"><b>${tr('Dělostřelectvo:')}</b> ${device.touch ? tr('zblízka střílíte rovně. Tlačítkem s lupou přepnete na pohled shora a střílíte obloukem přes překážky. Cíle vám hlásí spojenci, vezměte si aspoň dva.') : tr('zblízka střílíte rovně. Klávesou Shift přepnete na pohled shora a střílíte obloukem přes překážky. Cíle vám hlásí spojenci, vezměte si aspoň dva.')}</p>` : ''}${getTank(s.tank).turret?.limit && getTank(s.tank).type === 'td' ? `<p class="hint"><b>${tr('Stíhač bez věže:')}</b> ${device.touch ? tr('dělo míří jen dopředu. Když stojíte, korba se za mířením natočí sama, za jízdy zatáčejte joystickem.') : tr('dělo míří jen dopředu. Když stojíte, korba se za myší natočí sama, za jízdy zatáčejte klávesami A a D.')}</p>` : ''}
      <button class="play" data-do="start">${tr('Do boje')}</button></section></div>`);
    n.querySelector('.slot').append(this.#mapCards()); n.querySelector('#bt').addEventListener('change', (e) => this.#set('tank', e.target.value, true)); n.querySelector('#we').addEventListener('change', (e) => this.#set('weather', e.target.value, true)); n.querySelectorAll('[data-m]').forEach((b) => b.addEventListener('click', () => this.#set('mode', b.dataset.m, true))); n.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => this.#set('difficulty', b.dataset.d, true)));
    for (const [id, k] of [['en', 'enemies'], ['al', 'allies']]) { const i = n.querySelector(`#${id}`); i?.addEventListener('input', () => { i.nextElementSibling.textContent = i.value; this.api.change(k, +i.value); }); } return n;
  }
  online(data) {
    const s = this.api.settings, code = data?.code || this.roomCode || '', n = el(`<div class="pick battle net"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Online hra')}</h1></header><section class="sheet">${this.#live()}
      <div class="field"><label for="nick">${tr('Uživatelské jméno')}</label><input id="nick" type="text" maxlength="16" autocomplete="nickname" spellcheck="false" placeholder="${tr('2 až 16 znaků')}"></div>
      <div class="field"><label for="ot">${tr('Tank')}</label>${this.#tankSelect('ot', s.tank)}</div>
      ${data?.error ? `<p class="hint warn">${tr(data.error)}</p>` : ''}
      <h2 class="sub">${tr('Rychlá hra')}</h2>
      <div class="field"><label>${tr('Počet hráčů')}</label><div class="seg">${[1, 2, 3, 4].map((k) => `<button data-n="${k}" aria-pressed="${k === s.teamSize}">${k} v ${k}</button>`).join('')}</div></div>
      <p class="hint">${tr('Hraje se s kýmkoli, kdo zrovna čeká. Když se do půl minuty nesejde dost lidí, volná místa doplní počítač.')}</p>
      <p class="hint">${tr('Potkají se jen tanky ze sousedních stupňů. Teď hledáte bitvu pro stupně {s}.', { s: `<b class="qser">${band(s.tank)}</b>` })}</p>
      <p class="hint">${tr('Vylepšení z garáže tu neplatí, aby to bylo fér: každý jede se základní podobou svého tanku.')}</p>
      <button class="play" data-join>${tr('Hledat bitvu')}</button>
      <h2 class="sub">${tr('Hrát s kamarády')}</h2>
      <div class="friends"><button data-create>${tr('Založit místnost')}</button><span>${tr('nebo')}</span><input id="code" type="text" maxlength="5" autocomplete="off" spellcheck="false" placeholder="${tr('kód')}" aria-label="${tr('Kód místnosti')}"><button data-code>${tr('Připojit se')}</button></div></section></div>`);
    const nick = n.querySelector('#nick'), box = n.querySelector('#code'); if (this.api.account().name) nick.disabled = true; nick.value = this.api.account().name || this.api.username(); box.value = code;
    const go = (how) => { const name = this.api.account().name || this.api.setUsername(nick.value); if (name.length < 2) { nick.focus(); nick.classList.add('bad'); let w = n.querySelector('.warn'); if (!w) { w = el('<p class="hint warn"></p>'); n.querySelector('.sub').before(w); } w.textContent = tr('Zadejte jméno o délce 2 až 16 znaků'); return; } this.roomCode = ''; this.api.sound('start'); this.api.online(how); };
    const join = () => { const c = cleanCode(box.value); if (c.length < 5) { box.focus(); box.classList.add('bad'); return; } go({ code: c }); };
    nick.addEventListener('input', () => { this.api.setUsername(nick.value); nick.classList.remove('bad'); }); box.addEventListener('input', () => { box.value = cleanCode(box.value); this.roomCode = box.value; box.classList.remove('bad'); });
    n.querySelector('#ot').addEventListener('change', (e) => { this.api.change('tank', e.target.value); n.querySelector('.qser').textContent = band(e.target.value); }); n.querySelectorAll('[data-n]').forEach((b) => b.addEventListener('click', () => this.#set('teamSize', +b.dataset.n, true)));
    n.querySelector('[data-join]').addEventListener('click', () => go({})); n.querySelector('[data-create]').addEventListener('click', () => go({ invite: true })); n.querySelector('[data-code]').addEventListener('click', join);
    nick.addEventListener('keydown', (e) => { if (e.key === 'Enter') (box.value ? join : () => go({}))(); }); box.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });
    return n;
  }
  /** tier = jen tanky, které jezdí online spolu s tímto stupněm */
  #tankSelect(id, on, tier = 0) { return `<select id="${id}">${this.api.profile.owned().filter((t) => !tier || tierBand(t.tier) === tierBand(tier)).map((t) => `<option value="${t.id}" ${t.id === on ? 'selected' : ''}>${t.name}, ${inline(tr(t.cls))}</option>`).join('')}</select>`; }
  /** Čekárna. d = stav místnosti ze serveru; volby mění jen zakladatel. */
  lobby(d) {
    const map = getMap(d.mapId), me = d.players.find((p) => p.me), edit = d.invite && d.host && !d.wait;
    const team = (k) => { const L = d.players.filter((p) => p.team === k), free = Math.max(0, d.size - L.length), bot = d.bots || (d.coop && k === 1), swap = me && me.team !== k && free > 0 && !d.coop && !d.wait;
      return `<section><h2>${d.coop ? (k ? tr('Počítač') : tr('Váš tým')) : tr('Tým {n}', { n: k + 1 })}</h2><ul class="lobby">${L.map((p) => `<li class="${p.me ? 'me' : ''}"><b>${safe(p.name)}</b><span>${getTank(p.tank).name}</span>${p.ready ? '' : `<em>${tr('ještě ve výsledcích')}</em>`}</li>`).join('')}${`<li class="free">${bot ? tr('doplní počítač') : tr('volné místo')}</li>`.repeat(free)}</ul>${swap ? `<button class="swap" data-swap>${tr('Přejít do tohoto týmu')}</button>` : ''}</section>`; };
    const seg = (key, list, on) => `<div class="seg">${list.map(([v, t]) => `<button data-k="${key}" data-v="${v}" aria-pressed="${String(v) === String(on)}" ${edit ? '' : 'disabled'}>${t}</button>`).join('')}</div>`, canStart = d.host && !d.wait && (d.coop || d.bots || (d.players.some((p) => p.team === 0) && d.players.some((p) => p.team === 1)));
    const maps = `<select data-k="map" ${edit ? '' : 'disabled'}><option value="random">${tr('Náhodná')}</option>${MAPS.map((m) => `<option value="${m.id}" ${m.id === d.mapChoice ? 'selected' : ''}>${tr(m.name)}</option>`).join('')}</select>`;
    const n = el(`<div class="pick battle net room"><header><button class="back" data-cancel>${tr('Odejít')}</button><h1>${d.invite ? tr('Místnost') : `${d.size} v ${d.size}`}</h1></header><section class="sheet">
      ${d.invite ? `<div class="code"><span>${tr('Kód pro kamarády')}</span><b>${d.code}</b><button data-copy>${tr('Zkopírovat odkaz')}</button></div>` : ''}
      <div class="teams">${team(0)}${team(1)}</div>
      <div class="field"><label for="lt">${tr('Váš tank')}</label>${this.#tankSelect('lt', me?.tank, d.invite || !me ? 0 : getTank(me.tank).tier)}</div>${d.invite && !d.coop && Math.max(...d.players.map((p) => getTank(p.tank).tier)) - Math.min(...d.players.map((p) => getTank(p.tank).tier)) > 1 ? `<p class="hint warn">${tr('Pozor, jsou tu tanky vzdálených stupňů. Vyšší stupeň skoro vždycky vyhraje.')}</p>` : ''}
      ${d.invite ? `<div class="field"><label>${tr('Hraje se')}</label>${seg('coop', [[false, tr('Tým proti týmu')], [true, tr('Spolu proti počítači')]], d.coop)}</div>
      <div class="field"><label>${tr('Počet hráčů')}</label>${seg('size', [1, 2, 3, 4].map((k) => [k, `${k} v ${k}`]), d.size)}</div>
      <div class="field"><label>${tr('Volná místa')}</label>${seg('bots', [[true, tr('doplní počítač')], [false, tr('zůstanou prázdná')]], d.bots)}</div>
      ${d.bots || d.coop ? `<div class="field"><label>${tr('Obtížnost')}</label>${seg('difficulty', Object.values(DIFFICULTY).map((q) => [q.id, tr(q.name)]), d.difficulty)}</div>` : ''}
      <div class="field"><label>${tr('Mapa')}</label><div class="pickmap">${maps}<img src="${mapPhoto(map.id)}" alt=""></div></div>${d.mapChoice === 'random' ? `<p class="hint">${tr('Teď vyšla mapa {m}, po každé bitvě se vybere jiná.', { m: tr(map.name) })}</p>` : ''}` : `<div class="pickmap"><img src="${mapPhoto(map.id)}" alt=""></div><p class="hint">${tr('Mapa: {m}', { m: tr(map.name) })}</p>`}
      <p class="wait"></p>${d.host ? `<button class="play" data-start ${canStart ? '' : 'disabled'}>${d.invite ? tr('Začít bitvu') : tr('Začít bez čekání')}</button>` : ''}</section></div>`);
    const send = (k, v) => { this.api.sound('ok'); this.api.roomConfig({ [k]: v }); };
    n.querySelectorAll('button[data-k]').forEach((b) => b.addEventListener('click', () => { const k = b.dataset.k, v = b.dataset.v; send(k, k === 'size' ? +v : k === 'difficulty' ? v : v === 'true'); })); n.querySelector('select[data-k]')?.addEventListener('change', (e) => send('map', e.target.value));
    n.querySelector('#lt').addEventListener('change', (e) => { this.api.change('tank', e.target.value); this.api.lobby('tank', e.target.value); }); n.querySelector('[data-swap]')?.addEventListener('click', () => { this.api.sound('ok'); this.api.lobby('team'); }); n.querySelector('[data-start]')?.addEventListener('click', () => { this.api.sound('start'); this.api.lobby('start'); });
    n.querySelector('[data-copy]')?.addEventListener('click', async (e) => { const b = e.target, ok = await copyText(this.api.roomLink(d.code)); this.api.sound('ok'); b.textContent = ok ? tr('Zkopírováno') : this.api.roomLink(d.code); });
    n.querySelector('.wait').textContent = this.#waitText(d); return n;
  }
  #waitText(d) {
    if (d.ended) return tr('Bitva právě skončila, místnost se připravuje'); if (d.wait > 0) return tr('Bitva začne za {n} s', { n: d.wait });
    if (!d.invite) return d.fill > 0 ? tr('Čekání na další hráče, za {n} s volná místa doplní počítač', { n: d.fill }) : tr('Čekání na další hráče');
    if (d.host) return d.players.length > 1 || d.bots || d.coop ? '' : tr('Čekání na další hráče'); return tr('Bitvu spustí {n}', { n: d.players.find((p) => p.host)?.name || '' });
  }
  /** Odpočet se mění každou sekundu, proto se nepřekresluje celá obrazovka */
  lobbyWait(d) { const p = this.root.querySelector('.wait'), t = this.#waitText(d); if (p && p.textContent !== t) p.textContent = t; }
  missions() {
    const P = this.api.profile, M = P.data.missions, D = P.daily(), left = minutesLeft(new Date()), all = dailyDone(D) === D.list.length;
    const row = (q, have) => `<li class="${have >= q.goal ? 'fin' : ''}"><b>${tr(q.text)}</b><i style="--v:${have / q.goal}"></i><span>${have >= q.goal ? tr('Hotovo') : `${num(have)} / ${num(q.goal)}`}</span><em>${tr('{n} oceli', { n: num(q.credits) })}</em></li>`;
    return el(`<div class="pick missions"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Úkoly a medaile')}</h1>${this.#money()}</header>
      <section class="sheet"><h2>${tr('Denní úkoly')}</h2><p class="hint">${tr('Nové přijdou o půlnoci, za {h} h {m} min.', { h: Math.floor(left / 60), m: left % 60 })}</p><ul class="day">${D.list.map((a) => row(getDaily(a.id), a.have)).join('')}</ul><p class="allday ${all ? 'fin' : ''}">${all ? tr('Dnes máte hotovo, zítra přijdou další.') : tr('Za všechny tři dostanete navíc {n} oceli.', { n: num(DAILY_ALL) })}</p>
        <h2 class="sub">${tr('Dlouhodobé úkoly')}</h2><ul>${M.active.map((a) => row(getMission(a.id), a.have)).join('')}</ul><p class="hint">${tr('Odměnu dostanete hned po bitvě a místo hotového úkolu přijde nový. Splněno celkem: {n}.', { n: num(M.done) })}</p></section>
      <section class="sheet"><h2>${tr('Medaile')}</h2><p class="hint">${tr('Za každou medaili dostanete {n} oceli, a to i opakovaně.', { n: num(MEDAL_CREDITS) })}</p><div class="medals">${MEDALS.map((m) => { const k = P.medal(m.id); return `<div class="${k ? '' : 'none'}">${medalIcon(m)}<b>${tr(m.name)}</b><span>${tr(m.text)}</span><em>${k ? `${k}×` : tr('zatím nezískaná')}</em></div>`; }).join('')}</div></section></div>`);
  }
  shop() {
    const P = this.api.profile, n = el(`<div class="pick shop"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Obchod')}</h1>${this.#money()}</header>
      <section class="sheet"><h2>${tr('Chrom')}</h2><p>${tr('Chrom se v bitvách nezískává. Kupují se za něj prémiové tanky.')}</p><ul>${PACKS.map((p) => `<li>${COIN}<b>${num(p.gold)}</b><button disabled>${p.price && canCheckout() ? p.price : tr('Zatím nejde koupit')}</button></li>`).join('')}</ul>${TEST_MODE && !P.name ? `<div class="test"><b>${tr('Zkušební režim')}</b><p>${tr('Placení ještě není spuštěné. Na vyzkoušení si chrom přidejte zdarma.')}</p><button class="play" data-test>${tr('Přidat {n} na zkoušku', { n: num(TEST_GOLD) })}</button></div>` : ''}</section>
      <section class="prems"><p class="how">${tr('Prémiové tanky vydělávají o 40 % víc oceli. Nejsou silnější než ostatní tanky svého stupně.')}</p><div class="cards"></div></section></div>`), box = n.querySelector('.cards');
    for (const t of PREMIUM) { const own = P.owns(t.id), b = el(`<button class="card ${own ? 'owned' : ''}"><span class="pic"></span><b>${t.name}</b><span class="info">${FLAG[t.nation]}${tr('Stupeň {r}', { r: t.tier })}, ${inline(tr(t.cls))}</span><span class="st">${own ? tr('V garáži') : `${num(t.gold)} ${COIN}`}</span></button>`); b.firstElementChild.append(this.api.thumb(t.id)); b.addEventListener('click', () => { this.api.sound('ok'); this.open('tanks', t.id); }); box.append(b); }
    n.querySelector('[data-test]')?.addEventListener('click', () => { P.addGold(TEST_GOLD); this.api.sound('start'); const k = this.stack; this.#render('shop'); this.stack = k; }); return n;
  }
  /** Jaké údaje hra ukládá. Když se změní, co server zapisuje, musí se změnit i tenhle text. */
  privacy() {
    const L = [
      [tr('Kdo hru provozuje'), tr('Hru Steel Bounce provozuje a za údaje odpovídá {name}. S čímkoli kolem svých údajů se ozvěte na info@steelbounce.com.', { name: OPERATOR })],
      [tr('Bez účtu'), tr('Postup, nastavení a přezdívka zůstávají jen ve vašem prohlížeči. V online bitvě server zpracuje přezdívku a hru, ale po bitvě si je neukládá. Přezdívku uvidí ostatní hráči.')],
      [tr('S účtem'), tr('Na server se uloží zvolené jméno, otisk hesla a záchranného kódu, postup ve hře a kdy jste účet založili a naposledy hráli. Samotné heslo ani kód neznáme. E-mail, skutečné jméno ani věk nechceme.')],
      [tr('IP adresa'), tr('Webový server si jako každý jiný zapisuje, z jaké adresy a kdy se kdo připojil. Slouží to k ochraně před útoky a k hledání chyb a maže se to po 14 dnech.')],
      [tr('Kde to je'), tr('Na pronajatém serveru v Evropské unii u společnosti SwizCloud. Údaje neprodáváme a nikomu dalšímu je nedáváme. Hra nemá reklamy, měření návštěvnosti ani cookies.')],
      [tr('Jak dlouho a jak to smazat'), tr('Údaje účtu máme, dokud ho nesmažete. Uděláte to sami v nabídce Účet, ze záloh pak zmizí do 14 dnů. Můžete si také napsat o výpis svých údajů, jejich opravu nebo si stěžovat u úřadu pro ochranu osobních údajů.')],
      [tr('Proč to smíme ukládat'), tr('Údaje účtu potřebujeme, aby účet vůbec fungoval. Záznamy s IP adresou máme kvůli bezpečnosti serveru. K ničemu jinému je nepoužíváme.')],
    ];
    // dokud se přihlášení nenabízí, nemá smysl vysvětlovat účty
    if (!this.#login()) { L.splice(5, 2, [tr('Vaše práva'), tr('Můžete si napsat o výpis svých údajů, jejich opravu nebo smazání, nebo si stěžovat u úřadu pro ochranu osobních údajů.')]); L.splice(1, 2, [tr('Postup ve hře'), L[1][1]]); }
    return el(`<div class="pick backup privacy"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Vaše údaje')}</h1></header><section class="sheet">${L.map(([h, t]) => `<h3>${h}</h3><p>${t}</p>`).join('')}<small>${tr('Platí od {d}', { d: '30. 12. 2026' })}</small></section></div>`);
  }
  /** Účet: registrace, přihlášení, zapomenuté heslo; po přihlášení správa účtu. view = která část je vidět */
  account(data = {}) {
    const A = this.api.account(), ERR = {
      name: tr('Jméno musí mít 3 až 16 znaků: písmena, číslice, mezera, pomlčka nebo podtržítko.'), taken: tr('Tohle jméno už někdo má. Zkuste jiné.'), password: tr('Heslo musí mít aspoň 8 znaků.'), weak: tr('Tohle heslo se dá snadno uhodnout. Zvolte jiné.'),
      login: tr('Jméno nebo heslo nesedí.'), recovery: tr('Jméno nebo záchranný kód nesedí.'), wrong: tr('Současné heslo nesedí.'), many: tr('Moc pokusů za sebou. Zkuste to za pár minut.'), offline: tr('Server teď neodpovídá. Zkuste to za chvíli.'), off: tr('Přihlašování teď není k dispozici.'), session: tr('Přihlášení vypršelo. Přihlaste se znovu.'),
    };
    const view = data.view || (A.name ? 'home' : 'signIn'), again = (d) => { const st = this.stack; this.#render('account', d); this.stack = st; };
    const input = (id, label, type, extra = '') => `<label for="${id}">${label}</label><input id="${id}" type="${type}" autocapitalize="off" spellcheck="false" required ${extra}>`;
    const NAME = input('an', tr('Jméno'), 'text', 'maxlength="16" autocomplete="username"'), PASS = input('ap', tr('Heslo'), 'password', 'maxlength="200" autocomplete="current-password"'), NEW = input('ax', tr('Nové heslo'), 'password', 'minlength="8" maxlength="200" autocomplete="new-password"');
    const form = (title, text, fields, button, links = '') => `<form class="sheet acc"><h2>${title}</h2>${text}${fields}<p class="hint warn" role="alert"></p><button class="play" type="submit">${button}</button>${links ? `<nav class="alt">${links}</nav>` : ''}</form>`, link = (v, t) => `<button type="button" data-view="${v}">${t}</button>`;
    const body = {
      signIn: () => form(tr('Přihlášení'), data.lost ? `<p class="hint warn">${ERR.session}</p>` : '', NAME + PASS, tr('Přihlásit se'), link('register', tr('Založit účet')) + link('recover', tr('Zapomenuté heslo'))),
      register: () => form(tr('Nový účet'), `<p>${tr('S účtem uvidíte svoje tanky na každém počítači. Postup z tohoto prohlížeče se do něj nahraje.')}</p>`, NAME + input('ap', tr('Heslo'), 'password', 'minlength="8" maxlength="200" autocomplete="new-password"') + input('a2', tr('Heslo znovu'), 'password', 'maxlength="200" autocomplete="new-password"') + `<p class="hint">${tr('E-mail nechceme. Ukládáme jen jméno, otisk hesla a postup ve hře. Nedávejte sem svoje celé jméno.')}</p>`, tr('Založit účet'), link('signIn', tr('Už účet mám')) + `<button type="button" data-go="privacy">${tr('Jaké údaje ukládáme')}</button>`),
      recover: () => form(tr('Zapomenuté heslo'), `<p>${tr('Zadejte záchranný kód, který jste dostali při založení účtu.')}</p>`, NAME + input('ac', tr('Záchranný kód'), 'text', 'maxlength="30" autocomplete="off" placeholder="ABCDE-FGHJK-LMNPQ-RSTUV"') + NEW, tr('Nastavit nové heslo'), link('signIn', tr('Zpět na přihlášení'))),
      code: () => `<section class="sheet acc"><h2>${tr('Záchranný kód')}</h2><p>${tr('Uložte si ho. Je to jediný způsob, jak se dostat k účtu, když zapomenete heslo. Znovu už se neukáže.')}</p><output class="rescue">${safe(data.code)}</output><div class="seg"><button data-copy>${tr('Zkopírovat kód')}</button><button data-save>${tr('Stáhnout soubor')}</button></div><button class="play" data-view="home">${tr('Mám ho uložený')}</button></section>`,
      home: () => `<section class="sheet acc"><h2>${safe(A.name)}</h2><p>${A.offline ? tr('Server teď neodpovídá. Změny se uloží, jakmile to půjde.') : tr('Jste přihlášeni. Postup je uložený na serveru.')}</p><nav class="alt"><button data-view="password">${tr('Změnit heslo')}</button><button data-out>${tr('Odhlásit se')}</button><button data-view="erase">${tr('Smazat účet')}</button></nav></section>`,
      password: () => form(tr('Změnit heslo'), `<p>${tr('Ostatní zařízení se odhlásí a dostanete nový záchranný kód.')}</p>`, input('ap', tr('Současné heslo'), 'password', 'maxlength="200" autocomplete="current-password"') + NEW, tr('Změnit heslo'), link('home', tr('Zpět na účet'))),
      erase: () => form(tr('Smazat účet'), `<p>${tr('Tanky, ocel i chrom z účtu nadobro zmizí. Ze záloh serveru se údaje smažou do 14 dnů.')}</p>`, input('ap', tr('Současné heslo'), 'password', 'maxlength="200" autocomplete="current-password"'), tr('Smazat nadobro'), link('home', tr('Zpět na účet'))),
    }[view]();
    const n = el(`<div class="pick backup account"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Účet')}</h1></header>${body}</div>`), $ = (q) => n.querySelector(q), val = (id) => $(`#${id}`)?.value ?? '';
    n.querySelectorAll('[data-view]').forEach((b) => b.addEventListener('click', () => { this.api.sound('ok'); again({ view: b.dataset.view }); }));
    $('[data-out]')?.addEventListener('click', async () => { this.api.sound('ok'); await A.signOut(); again({}); });
    $('[data-copy]')?.addEventListener('click', async (e) => { const b = e.target; if (await copyText(data.code)) b.textContent = tr('Zkopírováno'); });
    $('[data-save]')?.addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([`Steel Bounce\n${tr('Jméno')}: ${A.name}\n${tr('Záchranný kód')}: ${data.code}\n`], { type: 'text/plain' })); a.download = 'steel-bounce-kod.txt'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
    const run = { signIn: () => A.signIn(val('an'), val('ap')), register: () => A.register(val('an'), val('ap')), recover: () => A.recover(val('an'), val('ac'), val('ax')), password: () => A.changePassword(val('ap'), val('ax')), erase: () => A.erase(val('ap')) }[view], warn = $('.warn[role]');
    $('form')?.addEventListener('submit', async (e) => {
      e.preventDefault(); const go = $('[type=submit]'); if (go.disabled) return; if (view === 'register' && val('ap') !== val('a2')) { warn.textContent = tr('Hesla nejsou stejná.'); return; }
      go.disabled = true; warn.textContent = ''; this.api.sound('ok');
      try { const code = await run(); if (this.current !== 'account') return; if (typeof code === 'string') again({ view: 'code', code }); else if (view === 'signIn') this.root_('main'); else again({}); } catch (x) { warn.textContent = ERR[x.code] || tr('Něco se nepovedlo. Zkuste to znovu.'); go.disabled = false; }
    });
    if (view !== 'home' && view !== 'code') setTimeout(() => $('input')?.focus(), 50); return n;
  }
  backup() {
    const code = this.api.backup(), n = el(`<div class="pick backup"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Záloha postupu')}</h1></header>
      <section class="sheet"><h2>${tr('Uložit')}</h2><p>${tr('Tanky a ocel jsou uložené jen v tomhle prohlížeči. Stáhněte si je do souboru, nebo si zkopírujte kód.')}</p><textarea readonly rows="5" aria-label="${tr('Kód zálohy')}"></textarea><div class="seg"><button data-save>${tr('Stáhnout soubor')}</button><button data-copy>${tr('Zkopírovat kód')}</button></div></section>
      <section class="sheet"><h2>${tr('Nahrát')}</h2><p>${tr('Vyberte soubor se zálohou, nebo sem vložte kód. Současný postup se tím přepíše.')}</p><textarea rows="5" aria-label="${tr('Kód k nahrání')}" placeholder="${tr('Sem vložte kód')}"></textarea><div class="seg"><button data-file>${tr('Vybrat soubor')}</button><button data-load>${tr('Nahrát postup')}</button></div><input type="file" accept=".txt,text/plain" hidden><p class="hint" role="status"></p></section></div>`);
    const [out, inp] = n.querySelectorAll('textarea'), say = (t) => { n.querySelector('[role=status]').textContent = t; }, file = n.querySelector('input'), load = n.querySelector('[data-load]'), copy = n.querySelector('[data-copy]'); out.value = code;
    out.addEventListener('focus', () => out.select());
    n.querySelector('[data-save]').addEventListener('click', () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([code], { type: 'text/plain' })); a.download = `steel-bounce-zaloha-${new Date().toISOString().slice(0, 10)}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); });
    copy.addEventListener('click', async () => { try { await navigator.clipboard.writeText(code); } catch { out.focus(); out.select(); document.execCommand('copy'); } copy.textContent = tr('Zkopírováno'); });
    n.querySelector('[data-file]').addEventListener('click', () => file.click()); file.addEventListener('change', async () => { if (file.files[0]) { inp.value = await file.files[0].text(); say(tr('Soubor je načtený, teď zvolte Nahrát postup.')); } });
    const calm = () => { delete load.dataset.sure; load.textContent = tr('Nahrát postup'); }; inp.addEventListener('input', calm);
    load.addEventListener('click', () => { if (!inp.value.trim()) return say(tr('Nejdřív vyberte soubor nebo vložte kód.')); if (!load.dataset.sure) { load.dataset.sure = 1; load.textContent = tr('Přepsat současný postup?'); return; } calm(); if (this.api.restore(inp.value)) { this.api.sound('start'); out.value = this.api.backup(); inp.value = ''; say(tr('Hotovo, postup je nahraný.')); } else say(tr('Tohle není platná záloha. Zkontrolujte, že je kód celý.')); });
    return n;
  }
  settings() {
    const s = this.api.settings, inGame = this.stack.includes('pause');
    const n = el(`<div class="pick"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Nastavení')}</h1></header><section class="sheet">
      <div class="field"><label for="la">${tr('Jazyk')}</label><select id="la"><option value="auto">${tr('Podle prohlížeče')}</option>${LANGS.map((l) => `<option value="${l.id}" lang="${l.id}" ${s.lang === l.id ? 'selected' : ''}>${l.name}</option>`).join('')}</select></div>
      <div class="field"><label>${tr('Grafika')}</label><div class="seg">${Object.entries(QUALITY).map(([k, q]) => `<button data-q="${k}" aria-pressed="${k === s.quality}">${tr(q.name)}</button>`).join('')}</div></div><p class="hint">${inGame ? tr('Změna grafiky se plně projeví v dalším zápase.') : s.quality === 'ultra' ? tr('Ultra je pro silné grafické karty. Když se hra trhá, zvolte Vysokou.') : tr('Pokud hra není plynulá, zvolte nižší kvalitu.')}</p>
      <div class="field"><label>${tr('Ovládání')}</label><div class="seg">${[['auto', tr('Samo')], ['mouse', tr('Klávesy a myš')], ['touch', tr('Dotyk')]].map(([k, t]) => `<button data-ctl="${k}" aria-pressed="${k === s.controls}">${t}</button>`).join('')}</div></div><div class="field"><label for="se">${device.touch ? tr('Citlivost míření') : tr('Citlivost myši')}</label><input id="se" type="range" min="0.3" max="2.5" step="0.1" value="${s.sensitivity}"><output>${s.sensitivity}</output></div><div class="field"><label for="vo">${tr('Hlasitost')}</label><input id="vo" type="range" min="0" max="1" step="0.05" value="${s.volume}"><output>${Math.round(s.volume * 100)} %</output></div><div class="field"><label for="mu">${tr('Hudba')}</label><input id="mu" type="range" min="0" max="1" step="0.05" value="${s.music}"><output>${Math.round(s.music * 100)} %</output></div><div class="field"><label for="fo">${tr('Zorné pole')}</label><input id="fo" type="range" min="45" max="75" step="1" value="${s.fov}"><output>${s.fov}°</output></div>${QUALITY[s.quality].grass ? `<div class="field"><label for="ne">${tr('Ostrá tráva do')}</label><input id="ne" type="range" min="20" max="120" step="5" value="${qualityOf(s).grassRange}"><output>${qualityOf(s).grassRange} m</output></div>` : ''}<div class="field"><label for="vi">${tr('Dohled (render distance)')}</label><input id="vi" type="range" min="0.5" max="2.5" step="0.1" value="${s.view}"><output>${reachOf(s)} m</output></div><div class="field"><label for="ls">${tr('Jak dlouho zůstává kouř a trosky')}</label><input id="ls" type="range" min="0.5" max="4" step="0.5" value="${s.last}"><output>${Math.round(s.last * 100)} %</output></div>
      <div class="field"><label for="iy">${tr('Obrátit svislou osu')}</label><input id="iy" type="checkbox" ${s.invertY ? 'checked' : ''}></div><div class="field"><label for="cr">${tr('Hlášky posádky')}</label><input id="cr" type="checkbox" ${s.crew ? 'checked' : ''}></div>${QUALITY[s.quality].post ? `<div class="field"><label for="gl">${tr('Záře a jemné stíny')}</label><input id="gl" type="checkbox" ${s.glow ? 'checked' : ''}></div>` : ''}${QUALITY[s.quality].ultra ? `<div class="field"><label for="mb">${tr('Rozmazání při pohybu')}</label><input id="mb" type="checkbox" ${s.motion ? 'checked' : ''}></div>` : ''}<div class="field"><label for="at">${device.touch ? tr('Stíhač se otáčí za mířením') : tr('Stíhač se otáčí za myší')}</label><input id="at" type="checkbox" ${s.follow ? 'checked' : ''}></div><div class="field"><label for="xr">${tr('Rentgen zásahu')}</label><input id="xr" type="checkbox" ${s.xray ? 'checked' : ''}></div><div class="field"><label for="fs">${tr('Celá obrazovka v bitvě')}</label><input id="fs" type="checkbox" ${s.full ? 'checked' : ''}></div><div class="field"><label for="fp">${tr('Zobrazit snímky/s')}</label><input id="fp" type="checkbox" ${s.fps ? 'checked' : ''}></div><div class="field"><label>${tr('Nastavení')}</label><div class="seg"><button class="defaults">${tr('Obnovit výchozí')}</button></div></div>${inGame ? '' : `<div class="field"><label>${tr('Postup')}</label><div class="seg">${this.api.account().name ? '' : `<button data-go="backup">${tr('Záloha postupu')}</button>`}<button class="wipe">${tr('Začít od začátku')}</button></div></div>`}</section></div>`);
    n.querySelectorAll('[data-ctl]').forEach((b) => b.addEventListener('click', () => this.#set('controls', b.dataset.ctl, true)));
    n.querySelectorAll('[data-q]').forEach((b) => b.addEventListener('click', () => this.#set('quality', b.dataset.q, true))); const R = (id, k, f) => { const i = n.querySelector(`#${id}`); i?.addEventListener('input', () => { this.api.change(k, +i.value); i.nextElementSibling.textContent = f(+i.value); }); }; R('se', 'sensitivity', String); R('vo', 'volume', (v) => `${Math.round(v * 100)} %`); R('mu', 'music', (v) => `${Math.round(v * 100)} %`); R('fo', 'fov', (v) => `${v}°`); R('vi', 'view', (v) => `${reachOf({ ...s, view: v })} m`); R('ne', 'near', (v) => `${v} m`); R('ls', 'last', (v) => `${Math.round(v * 100)} %`); n.querySelector('#cr').addEventListener('change', (e) => this.api.change('crew', e.target.checked)); const D = n.querySelector('.defaults'); D.addEventListener('click', () => { if (!D.dataset.sure) { D.dataset.sure = 1; D.textContent = tr('Opravdu obnovit?'); return; } this.api.sound('ok'); for (const k of RESET) if (s[k] !== DEFAULTS[k]) this.api.change(k, DEFAULTS[k]); const st = this.stack; this.#render('settings'); this.stack = st; this.root.querySelector('.defaults').textContent = tr('Obnoveno'); }); const w = n.querySelector('.wipe'); w?.addEventListener('click', () => { if (w.dataset.sure) { this.api.resetProgress(); w.textContent = tr('Postup je smazaný'); w.disabled = true; } else { w.dataset.sure = 1; w.textContent = tr('Opravdu smazat vše?'); } });
    // otazník u volby: krátké vysvětlení pro toho, kdo se v grafice nevyzná; otevřené je vždy jen jedno
    const why = { q: tr('Čím vyšší, tím hezčí obraz, ale víc práce pro grafickou kartu. Když se hra trhá, zkuste o stupeň nižší. Tohle pomůže nejvíc.'),
      fo: tr('Jak široký kus okolí vidíte. Větší číslo ukáže víc po stranách, ale všechno vypadá menší a dál.'),
      ne: tr('Do téhle vzdálenosti od tanku je tráva hustá a podrobná. Dál je hrubší. Víc metrů vypadá lépe, ale hra může zpomalit.'),
      vi: tr('Jak daleko se svět kreslí podrobně: tráva, stromy, stíny i tanky. Číslo říká, kam až sahá tráva. Když se hra trhá, uberte. Nepřátele uvidíte stejně daleko při každém nastavení.'),
      ls: tr('Jak dlouho po výbuchu visí kouř, hoří vraky a leží trosky. Víc vypadá působivěji, ale kouř může zakrýt výhled. Platí od dalšího zápasu.'),
      gl: tr('Oheň a slunce září a v koutech jsou jemné stíny. Vypnutí hru zrychlí.'),
      mb: tr('Při rychlém otočení se obraz lehce rozmaže jako ve filmu. Komu to vadí nebo se mu točí hlava, ať to vypne.'),
      xr: tr('Když někoho trefíte, vpravo se na chvilku ukáže průhledný tank, dráha střely a co jste mu poškodili. Červená část je právě zasažená, oranžová už byla rozbitá.'),
      at: device.touch ? tr('U tanků bez otočné věže. Když stojíte a míříte moc do strany, celý tank se otočí za mířením. Zaměřovač se přitom rozevře, takže je potřeba chvíli počkat.') : tr('U tanků bez otočné věže. Když stojíte a míříte moc do strany, celý tank se otočí za myší. Zaměřovač se přitom rozevře, takže je potřeba chvíli počkat. Mezerník otáčení podrží.'),
      ctl: tr('Samo: hra pozná telefon a tablet a řídí se tím, čím zrovna hýbete. Klávesa nebo myš přepne na klávesnici a myš, dotyk displeje na dotyková tlačítka.'),
      fs: device.touch ? tr('Bitva se otevře přes celý displej, bez lišt prohlížeče. Na iPhonu to prohlížeč neumí.') : tr('Bitva se otevře přes celý monitor. Hodí se hlavně k více monitorům, aby myš neutekla vedle. Klávesa Esc hru zastaví a myš uvolní.'),
      fp: tr('Ukáže, kolikrát za sekundu se obraz překreslí. Kolem 60 je hra plynulá, pod 30 se už trhá.') };
    for (const [id, text] of Object.entries(why)) {
      const f = n.querySelector(id === 'q' ? '[data-q]' : id === 'ctl' ? '[data-ctl]' : `#${id}`)?.closest('.field'); if (!f) continue; const L = f.querySelector('label'), c = el('<span class="ask"></span>'), b = el(`<button type="button" class="q" aria-expanded="false" aria-label="${tr('Co to dělá?')} ${L.textContent}">?</button>`), p = el(`<p class="why" hidden>${text}</p>`);
      L.replaceWith(c); c.append(L, b); f.after(p); b.addEventListener('click', () => { const open = p.hidden; n.querySelectorAll('.why').forEach((x) => (x.hidden = true)); n.querySelectorAll('.q').forEach((x) => x.setAttribute('aria-expanded', 'false')); p.hidden = !open; b.setAttribute('aria-expanded', String(open)); });
    }
    n.querySelector('#xr').addEventListener('change', (e) => this.api.change('xray', e.target.checked)); n.querySelector('#at').addEventListener('change', (e) => this.api.change('follow', e.target.checked)); n.querySelector('#fs').addEventListener('change', (e) => this.api.change('full', e.target.checked)); n.querySelector('#mb')?.addEventListener('change', (e) => this.api.change('motion', e.target.checked)); n.querySelector('#gl')?.addEventListener('change', (e) => this.api.change('glow', e.target.checked));
    n.querySelector('#la').addEventListener('change', (e) => this.#set('lang', e.target.value, true));
    n.querySelector('#iy').addEventListener('change', (e) => this.api.change('invertY', e.target.checked)); n.querySelector('#fp').addEventListener('change', (e) => this.api.change('fps', e.target.checked)); return n;
  }
  /** iPhone: návod, jak si hru přidat na plochu a hrát bez lišty prohlížeče */
  homeicon() {
    return el(`<div class="pick"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('Celá obrazovka')}</h1></header><section class="sheet"><p>${tr('iPhone neumí stránku přepnout na celou obrazovku sám. Pomůže ikona na ploše:')}</p><ol class="steps"><li>${tr('V Safari klepněte na Sdílet (čtvereček se šipkou). Když ho nevidíte, hledejte ho pod třemi tečkami.')}</li><li>${tr('Zvolte Přidat na plochu.')}</li><li>${tr('Hru pak spouštějte ikonou na ploše. Lišta s adresou zmizí.')}</li></ol><p class="hint">${tr('Hra z plochy si postup ukládá zvlášť. Přenesete ho přihlášením ke stejnému účtu.')}</p></section></div>`);
  }
  about() {
    const n = el(`<div class="pick"><header><button class="back" data-back>${tr('Zpět')}</button><h1>${tr('O hře')}</h1></header><section class="sheet"><p>${tr('Obsaďte základnu, nebo zničte všechny protivníky dřív, než vyprší čas. Střela musí pancíř prorazit: miřte na boky a záď, vyhněte se ostrým úhlům a před výstřelem zastavte, ať se kruh zaměřovače stáhne.')}</p>
      ${device.touch ? `<table class="keys"><tr><th>${tr('Joystick vlevo')}</th><td>${tr('jízda a otáčení korby')}</td></tr><tr><th>${tr('Tah vpravo')}</th><td>${tr('kamera, věž a dělo')}</td></tr><tr><th>${tr('Velké tlačítko')}</th><td>${tr('střelba, tahem z něj míříte dál')}</td></tr><tr><th>${tr('Lupa')}</th><td>${tr('zaměřovač, u dělostřelectva pohled shora')}</td></tr><tr><th>${tr('Střela')}</th><td>${tr('průbojná a tříštivá střela')}</td></tr><tr><th>${tr('Klíč')}</th><td>${tr('okamžitá oprava pásu, motoru a děla')}</td></tr><tr><th>${tr('Mrak')}</th><td>${tr('kouřová clona')}</td></tr><tr><th>${tr('Počty tanků')}</th><td>${tr('klepnutím otevřete tabulku hráčů')}</td></tr></table>` : `<table class="keys"><tr><th>W S</th><td>${tr('jízda vpřed, vzad')}</td></tr><tr><th>A D</th><td>${tr('otáčení korby')}</td></tr><tr><th>${tr('Myš')}</th><td>${tr('kamera, věž a dělo')}</td></tr><tr><th>${tr('Levé tlačítko')}</th><td>${tr('střelba')}</td></tr><tr><th>${tr('Kolečko')}</th><td>${tr('přiblížení')}</td></tr><tr><th>Shift</th><td>${tr('zaměřovač, u dělostřelectva pohled shora')}</td></tr><tr><th>${tr('Mezerník')}</th><td>${tr('brzda')}</td></tr><tr><th>1, 2</th><td>${tr('průbojná a tříštivá střela')}</td></tr><tr><th>Q, E, C</th><td>${tr('povely spojencům: ke mně, útok, držte místo')}</td></tr><tr><th>Tab</th><td>${tr('tabulka hráčů (držet)')}</td></tr><tr><th>R</th><td>${tr('okamžitá oprava pásu, motoru a děla')}</td></tr><tr><th>Esc</th><td>${tr('pauza')}</td></tr></table>`}
      <p class="legend"><i style="--c:#8fce5a"></i>${tr('jistý průstřel')} <i style="--c:#f0c040"></i>${tr('nejistý')} <i style="--c:#e5533b"></i>${tr('pancíř odolá')}</p><p>${tr('Tříštivá střela skoro nic neprorazí, ale ublíží i přes pancíř, snáz přetrhne pás a rychle boří zídky. Změna střely znamená nové nabití.')}</p><p>${tr('Do soupeře jde i narazit. Čím těžší a rychlejší jste, tím víc mu ublížíte. Najíždějte čelem, náraz do boku bolí nejvíc.')}</p><h2>${versionText()}</h2><p>${tr('Tohle je zkušební verze. Něco může zlobit, vlastnosti tanků i ceny se ještě změní. Když najdete chybu, napište nám, co jste zrovna dělali.')} <a href="${safe(bugLink(tr('Chyba')))}">${MAIL}</a></p>
      <h2>${tr('Autorská práva')}</h2><p>© ${YEAR} Steel Bounce. ${tr('Všechna práva vyhrazena.')} ${tr('Hru, její logo, modely, obrázky, zvuky ani texty nesmíte bez svolení kopírovat, upravovat nebo vydávat za vlastní. Videa a přímé přenosy z hraní zveřejňovat smíte, i když na nich vyděláváte.')}</p><p>${tr('Modely, textury i zvuky vznikly přímo pro tuto hru. Tanky, mapy a názvy jsou smyšlené.')} ${tr('Hra nemá nic společného s armádami, výrobci ani s jinými hrami.')}</p><h2>${tr('Co se ukládá')}</h2><p>${tr('Tanky, ocel, nastavení a přezdívka se ukládají do tohoto prohlížeče. Když smažete jeho data, přijdete o ně.')}</p><p>${tr('V online bitvě uvidí vaši přezdívku ostatní hráči. Hra nemá reklamy, měření návštěvnosti ani cookies.')}</p><p><button class="plain" data-go="privacy">${tr('Jaké údaje ukládáme')}</button></p><details><summary>${tr('Licence použitých součástí')}</summary><pre></pre></details></section></div>`); n.querySelector('pre').textContent = licence; return n;
  }
  pause() { const on = this.api.isOnline?.(); return el(`<div class="center${on ? ' live' : ''}"><h1>${on ? tr('Menu') : tr('Pauza')}</h1>${on ? `<p>${tr('Bitva běží dál, váš tank teď jen stojí.')}</p>` : ''}<nav><button class="play" data-do="resume">${tr('Pokračovat')}</button>${on ? '' : `<button data-do="restart">${tr('Restartovat')}</button>`}<button data-go="settings">${tr('Nastavení')}</button><button data-do="quit">${tr('Hlavní menu')}</button></nav></div>`); }
  result({ online = false, state, reason, stats, time, kills, foes, reward: r, tank, mission: M, mode, wave }) {
    const T = { won: [tr('Vítězství'), tr('Všichni protivníci jsou vyřazeni.')], lost: [tr('Porážka'), tr('Váš tank byl zničen.')], draw: [tr('Nerozhodně'), tr('Čas vypršel a protivník stále drží pozice.')] }[state], cap = { capture: state === 'won' ? tr('Základna je vaše.') : tr('Protivník obsadil základnu.'), waves: tr('Odrazili jste všechny vlny.'), held: tr('Základna vydržela.'), giant: tr('Obr je na šrot.'), reached: tr('Jste v cíli.'), hunted: tr('Všechny cíle jsou zničené.'), convoy: tr('Kolona je zastavená.'), escaped: tr('Kolona vám ujela.'), late: tr('Čas vypršel.') }[reason] || (mode === 'survival' && wave ? `${T[1]} ${tr('Došli jste do vlny {n}.', { n: wave })}` : T[1]), acc = stats.shots ? Math.round(stats.hits / stats.shots * 100) : 0;
    return el(`<div class="center result ${state}"><h1>${T[0]}</h1><p>${M ? `${tr(M.def.name)}: ` : ''}${cap}</p>${M ? `<ul class="aims">${[{ t: tr(M.def.task), b: 1 }, ...M.def.bonus.map((q, i) => ({ t: tr(q.text, q.values), b: 2 << i }))].map((q) => `<li class="${M.bits & q.b ? 'on' : ''}"><i>★</i><span>${q.t}</span></li>`).join('')}</ul>${M.camo ? `<p class="newlvl">${tr('Kampaň je dokončená. V garáži čeká kamufláž Broušená ocel.')}</p>` : ''}` : ''}<div class="gain"><div><b>+${num(r.xp)}</b><span>${tr('zkušeností')}</span></div><div><b>+${num(r.credits + r.bonus + (M?.credits || 0))}</b><span>${M?.credits ? tr('oceli, z toho {n} za misi', { n: num(M.credits) }) : r.bonus ? tr('oceli, z toho {n} za úkoly a medaile', { n: num(r.bonus) }) : tr('oceli')}</span></div></div>${this.#goal('div')}${r.medals.length || r.missions.length || r.daily.length ? `<div class="earned">${r.medals.map((m) => `<div title="${tr(m.text)}">${medalIcon(m)}<b>${tr(m.name)}</b></div>`).join('')}${r.missions.map((m) => `<div class="quest"><b>${tr('Úkol splněn')}</b><span>${tr(m.text)}</span></div>`).join('')}${r.daily.map((m) => `<div class="quest"><b>${tr('Denní úkol splněn')}</b><span>${tr(m.text)}</span></div>`).join('')}${r.dailyAll ? `<div class="quest"><b>${tr('Všechny denní úkoly')}</b><span>${tr('{n} oceli', { n: `+${num(DAILY_ALL)}` })}</span></div>` : ''}</div>` : ''}${this.#level(tank.id)}${r.after > r.before ? `<p class="newlvl">${tr('{t} má novou úroveň {n}.', { t: tank.name, n: r.after })} ${this.#news(tank.id, r)}</p>` : ''}<table><tr><th>${tr('Skóre')}</th><td>${num(stats.score)}</td></tr><tr><th>${tr('Zničené tanky')}</th><td>${tr('{a} z {b}', { a: kills, b: foes })}</td></tr><tr><th>${tr('Způsobené poškození')}</th><td>${stats.damage}</td></tr><tr><th>${tr('Výstřely a přesnost')}</th><td>${stats.shots}, ${acc} %</td></tr><tr><th>${tr('Průstřely')}</th><td>${stats.pens}</td></tr><tr><th>${tr('Odražené střely')}</th><td>${stats.bounced}</td></tr><tr><th>${tr('Doba boje')}</th><td>${Math.floor(time / 60)}:${String(Math.floor(time % 60)).padStart(2, '0')}</td></tr></table><nav>${M ? `<button class="play" data-do="toCampaign">${tr('Kampaň')}</button><button data-do="restart">${tr('Hrát znovu')}</button>` : `<button class="play" data-do="restart">${online ? tr('Zpět do místnosti') : tr('Hrát znovu')}</button>`}<button data-do="garage">${tr('Garáž')}</button><button data-do="quit">${tr('Hlavní menu')}</button></nav></div>`);
  }
  #news(id, r) {
    const next = TREE.filter((t) => this.api.profile.from(t.id).includes(id) && !this.api.profile.owns(t.id)).map((t) => t.name);
    if (next.length && r.before < NEXT_TANK_LEVEL && r.after >= NEXT_TANK_LEVEL) return tr('V továrně jde postavit: {t}.', { t: next.join(', ') });
    return [2, 3, 5].some((l) => l >  r.before && l  <= r.after) ? tr('V garáži čekají nová vylepšení.') : '';
  }
  trained(credits) { return el(`<div class="center result won"><h1>${tr('Výcvik splněn')}</h1><p>${tr('Teď už víte všechno, co potřebujete. První bitvu si dejte s obtížností Nováček.')}</p>${credits ? `<div class="gain"><div><b>+${num(credits)}</b><span>${tr('oceli')}</span></div></div>` : ''}<nav><button class="play" data-do="toBattle">${tr('Do boje')}</button><button data-do="quit">${tr('Hlavní menu')}</button></nav></div>`); }
  ready({ stuck = false } = {}) { return el(`<div class="center ready"><h1>${tr('Klikněte a převezměte velení')}</h1>${stuck ? `<p class="hint">${tr('Prohlížeč nechce zamknout myš. Zavřete tento panel a otevřete hru v novém.')}</p>` : ''}</div>`); }
}
