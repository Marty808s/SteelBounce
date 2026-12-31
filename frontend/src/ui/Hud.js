// Bojový HUD: stav tanku, zaměřovač, minimapa, hlášení, značky nad tanky.
import { smoked } from '../game/smoke.js';
import { sees, coverOf, spotRange, veiled } from '../game/spotting.js';
import * as THREE from 'three';
import { device } from '../utils/device.js';
import { tr, inline } from '../i18n.js';
import { DROWN, SHELLS } from '../tank/TankSim.js';
import { LINES, SPEAKER } from './crew.js';
const $ = (s, r = document) => r.querySelector(s);
const _v = new THREE.Vector3();
const FACE = { front: 'čelo', side: 'bok', rear: 'záď', top: 'strop' }, ZONE = { turret: 'věž', hull: 'korba' };
const TIP = {
  art: 'Dělostřelectvo vás vidí přes spojence. Po každém výstřelu se přesuňte a nestůjte na otevřeném místě.',
  he: 'Tříštivá střela ubližuje i přes pancíř. S málem životů zůstaňte v krytu.',
  rear: 'Záď je nejslabší místo tanku. Nenechte se objet a hlídejte si mapu.',
  side: 'Bok má slabý pancíř. Natáčejte k soupeři čelo a za rohem vykukujte jen kousek.',
  ram: 'Těžký tank vás dokáže rozmáčknout. Uhněte mu z cesty, nebo mu nastavte čelo, nikdy bok.',
  water: 'Když voda sahá až k věži, máte osm vteřin. Hned couvejte ke břehu.',
  front: 'Soupeř prorazil i čelo. Postavte korbu šikmo, schovejte ji za překážku a ukazujte jen věž.',
};
const RESULT = { pen: 'Průstřel', bounce: 'Pancíř neprostřelen', ricochet: 'Střela se odrazila', splash: 'Tlaková vlna', he: 'Tříštivý zásah', ram: 'Náraz' };
const BROKEN = { track: ['Přetržený pás', 'Pás'], engine: ['Poškozený motor', 'Motor'], gun: ['Poškozené dělo', 'Dělo'] };

/** Hotové zprávy online: první tři jen týmu, zbylé všem. Pořadí musí sedět se serverem. */
export const SAY = ['Pomoc, ke mně!', 'Útočíme!', 'Držíme místo!', 'Dobrá práce!', 'Díky!', 'Promiň!'];
export class Hud {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <canvas class="reticle"></canvas><div class="markers"></div>
      <div class="compass" aria-hidden="true"><i class="needle"></i>${Array.from({ length: 24 }, (_, i) => `<span data-a="${i * 15}" class="${i % 3 ? '' : i % 6 ? 'mid' : 'pole'}"></span>`).join('')}<div class="blips"></div></div>
      <div class="hud-top"><div class="tally ally"><b></b><span data-tr="Vlastní"></span></div><div class="clock"></div><div class="tally foe"><b></b><span data-tr="Protivník"></span></div></div>
      <div class="zone"><span></span><i><b></b></i></div>
      <div class="hud-score"><b>0</b><span data-tr="skóre"></span></div>
      <div class="task" hidden><b></b><p></p><small></small></div><div class="kill" hidden></div>
      <div class="feed" aria-live="polite"></div><div class="callout"></div><div class="hitdir"></div><div class="vignette"></div>
      <div class="status"><canvas class="sil" width="220" height="220"></canvas>
        <div class="status-main"><div class="mods"></div><div class="st-name"></div><div class="hpbar"><i></i><em></em></div><div class="hpnum"></div>
          <div class="st-row"><span class="speed"><b>0</b> km/h</span><span class="eye"><svg viewBox="0 0 24 14" aria-hidden="true"><path d="M1 7Q12-5 23 7Q12 19 1 7Z"/><circle cx="12" cy="7" r="3.4"/></svg><b>0</b> m</span><span class="repair"><kbd>R</kbd> <span data-tr="Oprava"></span> <b></b></span></div>
          <div class="shells">${SHELLS.map((s, i) => `<span><kbd>${i + 1}</kbd> <em data-tr="${s.name}"></em></span>`).join('')}<span class="smk"><kbd>F</kbd> <em data-tr="Kouř"></em> <b></b></span></div></div></div>
      <div class="crew" hidden><b></b><p></p></div><div class="orders"><span data-o="follow"><kbd>Q</kbd> <em data-tr="Ke mně"></em></span><span data-o="attack"><kbd>E</kbd> <em data-tr="Útok"></em></span><span data-o="hold"><kbd>C</kbd> <em data-tr="Držte místo"></em></span></div>
      <div class="radio" hidden></div><div class="board" hidden></div>
      <div class="mini"><canvas width="440" height="440"></canvas></div><div class="xray" hidden><header><b></b><span></span></header><i></i><footer></footer></div><div class="fps"></div><div class="warn"></div>`;
    this.ret = $('.reticle', root); this.rg = this.ret.getContext('2d'); this.mini = $('.mini canvas', root); this.mg = this.mini.getContext('2d'); this.sil = $('.sil', root).getContext('2d'); this.markers = $('.markers', root); this.el = Object.fromEntries(['ally b', 'foe b', 'clock', 'hud-score b', 'feed', 'callout', 'hitdir', 'st-name', 'hpnum', 'speed b', 'eye', 'eye b', 'repair', 'repair b', 'fps', 'warn', 'vignette', 'hpbar i', 'hpbar em', 'zone', 'zone span', 'zone b', 'mods', 'shells', 'smk', 'smk b', 'xray', 'task', 'kill', 'crew', 'orders', 'radio', 'board'].map((k) => [k, $(`.${k}`, root)])); this.mk = new Map(); this.ticks = [...root.querySelectorAll('.compass span')].map((e) => [+e.dataset.a, e]); this.blips = $('.compass .blips', root); this.compassEl = $('.compass', root);
  }
  start(match, topo, training = null, { mission = null, crew = true, online = false } = {}) { this.seenAt = -99; this.smokeN = null; this.xray(null); this.online = online; this.calls = new Map(); this.radio(false); this.board(false); this.training = training; this.mission = mission; this.talk = crew; this.talkT = 0; this.talkP = 0; this.said = {}; this.low = false; this.el.crew.hidden = true; this.el.orders.hidden = true; this.kill(null); this.el.task.hidden = !training; if (training) this.task(training); else this.brief(mission); this.root.querySelectorAll('[data-tr]').forEach((e) => { e.textContent = tr(e.dataset.tr); }); { const D = [tr('S'), tr('SV'), tr('V'), tr('JV'), tr('J'), tr('JZ'), tr('Z'), tr('SZ')]; for (const [a, e] of this.ticks) e.textContent = a % 45 ? a : D[a / 45]; } this.headAt = null; this.match = match; this.topo = topo; this.mk.forEach((m) => m.el.remove()); this.mk.clear(); this.el.feed.innerHTML = ''; this.el.callout.className = 'callout'; this.el['st-name'].textContent = match.player.config.name; this.spotted = new Map(); this.spotT = 0; this.lagHp = match.player.hp; this.miniT = 0; this.el.hitdir.style.opacity = 0; this.rules = match.rules; this.briefT = mission ? 16 : 0; this.el.zone.hidden = (!match.base && !match.rules) || !!training; this.el.zone.dataset.st = ''; this.el.shells.classList.toggle('arc', !!match.player.config.gun.arc); this.baseMark?.remove(); this.baseMark = null; if (match.base || training || match.rules) { const b = this.baseMark = document.createElement('div'); b.className = 'mark point'; b.innerHTML = `<span>${training || !match.base ? tr('Cíl') : tr('Základna')}</span><small></small>`; this.markers.append(b); } this.resize(); }
  resize() { this.compassW = 0; this.headAt = null; const d = Math.min(devicePixelRatio, 2); this.w = innerWidth; this.h = innerHeight; this.ret.width = this.w * d; this.ret.height = this.h * d; this.rg.setTransform(d, 0, 0, d, 0, 0); }
  #text(k, v) { if (this.el[k].textContent !== v) this.el[k].textContent = v; }

  feed(text, cls = '') { const d = document.createElement('div'); d.className = `msg ${cls}`; d.textContent = text; this.el.feed.prepend(d); while (this.el.feed.children.length > 5) this.el.feed.lastChild.remove(); setTimeout(() => d.classList.add('out'), 4500); setTimeout(() => d.remove(), 5200); }
  callout(text, cls) { const c = this.el.callout; c.textContent = text; c.className = 'callout'; void c.offsetWidth; c.className = `callout show ${cls}`; }
  /** Pád z výšky */
  onFall(e) { this.feed(tr('Tvrdý dopad: −{n}', { n: e.damage }), 'bad'); this.#flash(); }
  #flash() { this.el.vignette.classList.remove('hit'); void this.el.vignette.offsetWidth; this.el.vignette.classList.add('hit'); }
  onImpact(e) {
    const me = this.match.playerId, t = e.target && this.match.byId.get(e.target); if (!t || e.result === 'wreck') return;
    if (e.shooter === me && !e.shown) this.callout(e.damage ? `${tr(RESULT[e.result])}  −${e.damage}` : tr(RESULT[e.result]), e.result);
    if (e.target === me) { this.hitAt = { dir: this.online && e.dir ? Math.atan2(-e.dir.x, -e.dir.z) : t.lastHitDir, t: 2.2 }; const s = this.match.byId.get(e.shooter); this.feed(e.result === 'ram' ? tr('Srážka ({t}): −{n}', { t: tr(s.name), n: e.damage }) : e.damage ? tr('{t} vás zasáhl: −{n}', { t: tr(s.name), n: e.damage }) : tr('Pancíř odolal střele ({t})', { t: tr(s.name) }), e.damage ? 'bad' : 'good'); if (e.damage) this.#flash(); }
  }
  /** Popisky k rentgenu zásahu; vrátí výřez, do kterého se kreslí tank */
  xray(e, t) {
    const X = this.el.xray; if (!e) { X.hidden = true; return null; } X.hidden = false; X.dataset.r = e.dead ? 'dead' : e.damage ? 'pen' : 'no'; const [h, , f] = X.children; h.children[0].textContent = t.config.name; h.children[1].textContent = `${tr(RESULT[e.result])}${e.damage ? `  −${e.damage}` : ''}`;
    f.textContent = [...(e.dead ? [tr('Tank je zničený')] : []), ...(e.parts || []).map((k) => tr(BROKEN[k][0]))].join(', ') || (e.damage ? '' : tr('Bez poškození')); return X.children[1].getBoundingClientRect();
  }
  /** Hláška posádky. Důležitější přeruší méně důležitou, stejná se neopakuje pořád dokola. */
  say(key, name = null) {
    if (!this.talk || !this.match || (this.training && LINES[key].p < 3)) return; const L = LINES[key], t = this.match.time; if (this.talkT > 0 && L.p <= this.talkP) return; if (key === 'spot' ? this.said.spot !== undefined : t - (this.said[key] ?? -99) < (L.p > 3 ? 4 : 9)) return; // první nepřítel stačí jednou
    this.said[key] = t; this.talkT = 3; this.talkP = L.p; let i = Math.floor(Math.random() * L.text.length); if (L.text.length > 1 && i === L.last) i = (i + 1) % L.text.length; L.last = i;
    const c = this.el.crew; c.children[0].textContent = tr(name || SPEAKER[L.who]); c.children[1].textContent = tr(L.text[i]); c.hidden = false; c.classList.remove('in'); void c.offsetWidth; c.classList.add('in');
  }
  /** Zadání mise na začátku bitvy */
  brief(M) {
    const E = this.el.task; if (!M) return; E.hidden = false; E.classList.remove('ok'); E.dataset.step = ''; E.children[0].textContent = tr(M.name); E.children[1].textContent = tr(M.task); E.children[2].textContent = M.bonus.map((b) => `★ ${tr(b.text, b.values)}`).join('\n');
  }
  /** Seznam rychlých zpráv; zavřený ukazuje jen klávesu */
  radio(on) {
    this.radioOn = on && this.online; this.radioT = 6; const E = this.el.radio; E.hidden = !this.online; E.classList.toggle('open', this.radioOn);
    E.innerHTML = this.radioOn ? SAY.map((t, i) => `<span class="${i < 3 ? 'team' : ''}"><kbd>${i + 1}</kbd> ${tr(t)}</span>`).join('') : `<span><kbd>Tab</kbd> ${tr('Hráči')}</span><span><kbd>T</kbd> ${tr('Zprávy')}</span>`;
  }
  /** Tabulka hráčů, dokud hráč drží Tab. Online čísla posílá server, proti počítači se berou z bitvy. */
  board(on, dt = 0) {
    const E = this.el.board; if (!on || this.training) { if (!E.hidden) { E.hidden = true; this.boardT = 0; } return; } if (!E.hidden && (this.boardT -= dt) > 0) return; this.boardT = 0.3;
    const m = this.match, me = m.player, safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), of = (t) => t.net || t.stats, on2 = this.online;
    const side = (team) => { const all = m.tanks.filter((t) => t.team === team).sort((a, b) => of(b).kills - of(a).kills || of(b).damage - of(a).damage), L = [...all.filter((t) => t.alive), ...all.filter((t) => !t.alive)].slice(0, 8).sort((a, b) => all.indexOf(a) - all.indexOf(b)), mine = team === me.team;
      return `<table class="${mine ? 'ally' : 'foe'}"><tr><th>${mine ? tr('Vlastní') : tr('Protivník')}</th><th>${tr('Tank')}</th><th>${tr('Zničeno')}</th><th>${tr('Poškození')}</th>${on2 ? '<th>Ping</th>' : ''}</tr>${L.map((t) => { const s = of(t), p = s.ping; return `<tr class="${t === me ? 'me ' : ''}${t.alive ? '' : 'out'}"><td>${safe(t.net && t.net.ping !== null ? t.name : tr(t.name))}</td><td>${safe(t.config.name.split(' ').pop())}</td><td>${s.kills}</td><td>${Math.round(s.damage)}</td>${on2 ? `<td class="${p > 150 ? 'bad' : p > 80 ? 'mid' : ''}">${p == null ? tr('počítač') : p ? `${p} ms` : '…'}</td>` : ''}</tr>`; }).join('')}</table>`; };
    const h = side(me.team) + side(1 - me.team); if (h !== this.boardHtml) E.innerHTML = this.boardHtml = h; E.hidden = false;
  }
  onSay(e) {
    const t = this.match.byId.get(e.id); if (!t || !SAY[e.k]) return; this.feed(`${tr(t.name)}: ${tr(SAY[e.k])}`, t.team === this.match.player.team ? 'say' : 'say foe');
    this.calls.set(e.id, { t: 3.5, k: e.k, text: tr(SAY[e.k]) });
  }
  forget(id) { this.mk.get(id)?.el.remove(); this.mk.delete(id); }
  /** Události režimů a povelů */
  onRules(e) {
    if (e.type === 'order') { this.said = {}; this.say(e.order, this.match.byId.get(e.by)?.name); return; }
    if (e.type === 'escaped') { this.feed(tr('Dělo z kolony ujelo'), 'bad'); this.say('escaped'); return; }
    if (e.what === 'start') { this.callout(tr('Vlna {n}', { n: e.n }), 'pen'); this.say('wave'); } else if (e.what === 'clear') { this.feed(tr('Vlna {n} odražena, tank je opravený', { n: e.n }), 'good'); this.say('clear'); } else { this.feed(tr('Soupeř dostal posily'), 'bad'); this.say('reinforce'); }
  }
  /** Úkol výcviku */
  task(T) {
    const E = this.el.task; if (E.dataset.step === String(T.step) && E.classList.contains('ok') === !!T.wait) return; E.dataset.step = T.step; E.classList.toggle('ok', !!T.wait);
    E.children[0].textContent = T.wait ? tr('Výborně!') : `${Math.min(T.step + 1, T.total)} / ${T.total}`; E.children[1].textContent = tr(T.text); E.children[2].textContent = T.hint ? tr(T.hint) : ''; this.el.zone.hidden = T.step < T.total - 1;
  }
  /** Co hráče zničilo a jak se tomu příště vyhnout */
  kill(d, m) {
    const K = this.el.kill; K.hidden = !d; this.root.classList.toggle('cine', !!d); if (!d) return; const s = m.byId.get(d.by), far = Math.round((d.from || s.pos).distanceTo(m.player.pos));
    const art = d.arc || d.splash, tip = TIP[d.drown ? 'water' : d.ram ? 'ram' : art ? 'art' : d.shell === 'he' ? 'he' : d.face] || TIP.side;
    K.innerHTML = '<h2></h2><h3></h3><p class="facts"></p><p class="tip"></p><small></small>'; const [h, g, a, t, k] = K.children;
    h.textContent = d.drown ? tr('Tank se utopil') : tr('Zničil vás {t}', { t: tr(s.name) }); g.textContent = d.drown ? m.player.config.name : d.ram ? s.config.name : tr('{t}, {n} m', { t: s.config.name, n: far }); a.textContent = d.drown ? tr('Voda zalila motor.') : d.ram ? tr('Smrtelný náraz') : art ? tr('Zásah dělostřelectva') : tr('Zásah: {z}, {f}. Pancíř {a} mm, pod úhlem {e} mm, průbojnost střely {p} mm.', { z: tr(ZONE[d.zone]), f: tr(FACE[d.face]), a: d.armor, e: d.effective, p: d.pen }); t.textContent = tr(tip); k.textContent = device.touch ? tr('Klepnutím přeskočíte') : tr('Mezerník nebo kliknutí přeskočí');
  }
  onModule(e) {
    const me = this.match.playerId, [text, name] = BROKEN[e.module];
    if (e.id === me) { if (e.on) this.say(e.module); this.feed(e.on ? device.touch ? tr('{x}, opravíte tlačítkem s klíčem', { x: tr(text) }) : tr('{x}, opravíte klávesou R', { x: tr(text) }) : `${tr(name)}: ${tr('opraveno')}`, e.on ? 'bad' : 'good'); }
    else if (e.on && e.by === me) this.feed(`${tr(this.match.byId.get(e.id).name)}: ${inline(tr(text))}`, 'good');
  }
  /** Trvalé upozornění uprostřed nahoře; prázdný text ho schová */
  notice(text) {
    if (this.noted === text) return; this.noted = text;
    if (!this.noteEl) { this.noteEl = document.createElement('div'); this.noteEl.className = 'notice'; this.root.append(this.noteEl); }
    this.noteEl.textContent = text; this.noteEl.hidden = !text;
  }
  onBase(e) { if (e.what === 'open') this.feed(tr('Základna je otevřená'), 'good'); else this.feed(tr(e.team === 0 ? 'Obsazujeme základnu' : 'Protivník obsazuje základnu'), e.team === 0 ? 'good' : 'bad'); }
  #zone(m, p, cam) {
    const goal = this.training?.goal; if (this.training) this.#point(goal, m, p, cam, 6); const b = m.base; if (this.rules) this.#point(this.rules.goal, m, p, cam, this.rules.goal?.r || 10); if (!b) { this.#status(m.rules?.status()); return; } const z = this.el.zone, st = !b.open ? 'shut' : b.contested ? 'mix' : b.owner === 0 ? 'ally' : b.owner === 1 ? 'foe' : 'free'; if (z.dataset.st !== st) z.dataset.st = st; z.dataset.own = b.owner;
    this.#text('zone span', !b.open ? tr('Základna se otevře za {n} s', { n: Math.ceil(b.openAt - m.time) }) : tr( b.contested ? 'O základnu se bojuje' : b.owner === 0 ? (b.inside(p) ? 'Obsazujete základnu' : 'Vaši obsazují základnu') : b.owner === 1 ? 'Protivník obsazuje základnu' : 'Základna je volná')); this.el['zone b'].style.transform = `scaleX(${b.points / 100})`;
    if (!this.training) this.#point(b, m, p, cam, b.r);
  }
  #status(s) { const z = this.el.zone; z.hidden = !s; if (!s) return; if (z.dataset.st !== s.tone) z.dataset.st = s.tone; z.dataset.own = s.tone === 'boss' || s.tone === 'foe' ? 1 : 0; z.classList.toggle('bare', !!s.bare); this.#text('zone span', tr(s.text, s.values)); this.el['zone b'].style.transform = `scaleX(${s.k})`; }
  /** Značka místa v terénu se vzdáleností */
  #point(b, m, p, cam, r) {
    const k = this.baseMark; if (!b) { k.style.display = 'none'; return; }
    _v.set(b.x, m.world.field.heightAt(b.x, b.z) + 11, b.z); const d = Math.hypot(b.x - p.pos.x, b.z - p.pos.z); _v.project(cam); const vis = d > r && _v.z < 1 && Math.abs(_v.x) < 1.02 && Math.abs(_v.y) < 1.05; k.style.display = vis ? '' : 'none'; if (vis) { k.style.transform = `translate(${((_v.x + 1) / 2 * this.w).toFixed(1)}px,${((1 - _v.y) / 2 * this.h).toFixed(1)}px) translate(-50%,-100%)`; const s = `${Math.round(d)} m`; if (k.lastChild.textContent !== s) k.lastChild.textContent = s; }
  }
  onDestroyed(e) { const a = this.match.byId.get(e.by), b = this.match.byId.get(e.id); const q = { a: tr(a.name), b: tr(b.name), t: b.config.name }; this.feed(e.drown ? tr('Utopil se: {b} ({t})', q) : tr('{a} zničil: {b} ({t})', q), b.team === this.match.player.team ? 'bad' : 'good'); if (e.by === this.match.playerId && b.team !== this.match.player.team) this.say('kill'); else if (b.team === this.match.player.team && e.id !== this.match.playerId) this.say('ally'); }

  update(dt, { cam, rig, aim, gun, fps }) {
    const m = this.match, p = m.player;
    this.#text('ally b', String(m.alive(p.team))); this.#text('foe b', String(m.alive(1 - p.team))); const left = m.mode === 'survival' ? m.time : Math.max(0, m.timeLimit - m.time); this.#text('clock', `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`); this.#text('hud-score b', String(p.stats.score)); this.#text('hpnum', `${Math.ceil(p.hp)} / ${p.maxHp}`); this.#text('speed b', String(Math.round(Math.abs(p.speed) * 3.6)));
    this.lagHp += (p.hp - this.lagHp) * Math.min(1, dt * 2.5); const f = p.hp / p.maxHp; this.el['hpbar i'].style.transform = `scaleX(${f})`; this.el['hpbar em'].style.transform = `scaleX(${this.lagHp / p.maxHp})`; this.el['hpbar i'].dataset.low = f < 0.35 ? 1 : 0;
    if (this.talkT > 0 && (this.talkT -= dt) <= 0) { this.el.crew.hidden = true; this.talkP = 0; } if (this.briefT > 0 && (this.briefT -= dt) <= 0) this.el.task.hidden = true;
    if (p.alive && f < 0.25 && !this.low) { this.low = true; this.say('low'); } else if (f > 0.4) this.low = false;
    const pals = !this.training && !m.pvp && m.tanks.some((t) => t.team === 0 && t !== p && t.alive), ord = pals && m.time < (m.orderUntil || 0) ? m.orderType || '' : ''; if (this.el.orders.hidden === pals) this.el.orders.hidden = !pals; if (this.ordOn !== ord) { this.ordOn = ord; for (const c of this.el.orders.children) c.classList.toggle('on', c.dataset.o === ord); }
    const bad = p.alive ? Object.keys(p.modules).filter((k) => p.modules[k] > 0) : [];
    this.#text('repair b', p.repairCooldown > 0 ? `${Math.ceil(p.repairCooldown)} s` : ''); this.el.repair.classList.toggle('off', p.repairCooldown > 0 || !bad.length); this.el.repair.classList.toggle('need', bad.length > 0 && p.repairCooldown <= 0);
    const mods = bad.map((k) => `<span>${tr(BROKEN[k][1])} ${Math.ceil(p.modules[k])} s</span>`).join(''); if (mods !== this.modsHtml) this.el.mods.innerHTML = this.modsHtml = mods;
    if (this.smokeN !== p.smokes) { this.smokeN = p.smokes; this.el['smk b'].textContent = p.smokes; this.el.smk.classList.toggle('off', !p.smokes); }
    if (this.shellOn !== p.shell) { this.shellOn = p.shell; [...this.el.shells.children].slice(0, SHELLS.length).forEach((c, i) => c.classList.toggle('on', i === p.shell)); } this.#zone(m, p, cam); this.#text('fps', fps || '');
    const lim = m.world.field.playHalf; this.#text('warn', p.alive && p.sunk ? tr('Voda zaplavuje motor, vyjeďte! {n} s', { n: Math.max(1, Math.ceil(DROWN - p.drown)) }) : tr(Math.max(Math.abs(p.pos.x), Math.abs(p.pos.z)) > lim - 6 ? 'Hranice bojiště' : p.inWater > 0.9 ? 'Hluboká voda' : ''));
    this.#spot(dt, p); this.#reticle(cam, rig, aim, gun, p); this.#marks(cam, p); this.#silhouette(p, rig.yaw); this.#compass(p, rig.yaw, m); this.miniT -= dt; if (this.miniT <= 0) { this.miniT = 0.05; this.#minimap(p, rig.yaw); }
    if (this.radioOn && (this.radioT -= dt) <= 0) this.radio(false); for (const [id, c] of this.calls) if ((c.t -= dt) <= 0) this.calls.delete(id);
    if (this.hitAt) { this.hitAt.t -= dt; const s = this.el.hitdir.style; s.opacity = Math.max(0, Math.min(1, this.hitAt.t)); s.transform = `translate(-50%,-50%) rotate(${rig.yaw - this.hitAt.dir}rad)`; if (this.hitAt.t <= 0) this.hitAt = null; }
  }
  /** Páska kompasu: nahoře je směr kamery, sever = +Z jako na mapě. Ukazuje i základnu a spatřené protivníky. */
  #compass(p, yaw, m) {
    const W = this.compassW ||= this.compassEl.offsetWidth || 420, k = W / 132, turn = (a) => ((a % 360) + 540) % 360 - 180, head = -yaw * 57.29578;
    if (this.headAt == null || Math.abs(turn(head - this.headAt)) > 0.12) { this.headAt = head; for (const [a, e] of this.ticks) { const d = turn(a - head), on = Math.abs(d) < 64; e.style.visibility = on ? '' : 'hidden'; if (on) { e.style.transform = `translateX(${(W / 2 + d * k).toFixed(1)}px) translateX(-50%)`; e.style.opacity = Math.min(1, (64 - Math.abs(d)) / 14).toFixed(2); } } }
    const L = []; const add = (x, z, c) => { const d = turn(-Math.atan2(x - p.pos.x, z - p.pos.z) * 57.29578 - head); L.push(`<b class="${c}${Math.abs(d) > 62 ? ' edge' : ''}" style="left:${(W / 2 + Math.max(-63, Math.min(63, d)) * k).toFixed(0)}px"></b>`); };
    if (m.base) add(m.base.x, m.base.z, 'base'); for (const t of m.tanks) if (t.alive && t.team !== p.team && this.isSpotted(t)) add(t.pos.x, t.pos.z, 'foe'); const h = L.join(''); if (h !== this.blipHtml) this.blips.innerHTML = this.blipHtml = h;
  }
  /** Protivníka vidíme na mapě jen při přímé viditelnosti (+5 s paměť) */
  #spot(dt, me) {
    this.spotT -= dt; if (this.spotT > 0) return; this.spotT = 0.25; 
    // hlásí i spojenci, stačí jeden pozorovatel
    const M = this.match; for (const t of M.tanks) { if (t.team === me.team || !t.alive) continue; for (const p of M.tanks) if (p.alive && p.team === me.team && (p === me || t.pos.distanceTo(p.pos) <= 200) && sees(p, t, M)) { if (!this.spotted.has(t.id)) this.say(t.boss ? 'giant' : 'spot'); this.spotted.set(t.id, M.time); break; } }
    // a naopak: kdo vidí mě, a z jaké dálky jsem vidět ze strany, kam mířím
    if (!me.alive) return; if (M.tanks.some((t) => t.alive && t.team !== me.team && (M.botOf(t) ? M.botOf(t).canSee(me) : sees(t, me, M)))) { if (M.time - this.seenAt > 5) this.el.eye.dataset.new = this.seenN = (this.seenN || 0) ^ 1; this.seenAt = M.time; }
    const a = me.yaw + me.turretYaw, ux = Math.sin(a), uz = Math.cos(a), E = this.el.eye, st = M.time - this.seenAt < 5 ? 'seen' : coverOf(me, M.world, ux, uz) > 0.7 || veiled(me, M, ux, uz) ? 'hid' : ''; this.#text('eye b', veiled(me, M, ux, uz) ? 15 : Math.round(spotRange(me, M, ux, uz) / 5) * 5); if (E.dataset.st !== st) E.dataset.st = st;
  }
  /** Odhalený soupeř zůstane označený 5 vteřin, ale za kouřem značka zmizí skoro hned */
  isSpotted(t) { const M = this.match, age = M.time - (this.spotted.get(t.id) ?? -99); return age < 5 && (age < 0.9 || !M.clouds?.length || !M.player || !smoked(M.clouds, M.time, M.player.pos, t.pos)); }

  #reticle(cam, rig, aim, gun, p) {
    const g = this.rg, cx = this.w / 2, cy = this.h / 2; g.clearRect(0, 0, this.w, this.h); if (!p.alive) return;
    const line = (a, b, c, d, w = 1.5, s = '#f2eedd') => { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.lineWidth = w + 2; g.strokeStyle = 'rgba(12,14,10,.55)'; g.stroke(); g.lineWidth = w; g.strokeStyle = s; g.stroke(); };
    if (rig.sniper && !rig.sky) { // optika: stupnice a tubus
      const r = Math.min(this.w, this.h) * 0.49, gr = g.createRadialGradient(cx, cy, r * 0.93, cx, cy, r * 1.04); gr.addColorStop(0, 'rgba(6,8,6,0)'); gr.addColorStop(1, 'rgba(6,8,6,.93)'); g.fillStyle = gr; g.fillRect(0, 0, this.w, this.h);
      if (!this.el.xray.hidden) { const b = this.el.xray.getBoundingClientRect(); g.clearRect(b.left, b.top, b.width, b.height); } // rentgen se kreslí pod touhle vrstvou, tubus ho nesmí zatmavit
      line(cx - r * 0.8, cy, cx - 34, cy, 1, '#dfe3cf'); line(cx + 34, cy, cx + r * 0.8, cy, 1, '#dfe3cf'); line(cx, cy + 34, cx, cy + r * 0.8, 1, '#dfe3cf'); for (let i = 1; i < 8; i++) { const k = 34 + i * r * 0.095; line(cx - k, cy - 5, cx - k, cy + 5, 1, '#dfe3cf'); line(cx + k, cy - 5, cx + k, cy + 5, 1, '#dfe3cf'); line(cx - (i % 2 ? 6 : 12), cy + k, cx + (i % 2 ? 6 : 12), cy + k, 1, '#dfe3cf'); }
      g.font = '600 17px "Sofia Sans Extra Condensed Variable"'; g.fillStyle = '#dfe3cf'; g.fillText(rig.zoomLabel, cx + r * 0.72, cy - 12);
    }
    line(cx - 9, cy, cx - 3, cy); line(cx + 3, cy, cx + 9, cy); line(cx, cy - 9, cx, cy - 3); line(cx, cy + 3, cx, cy + 9);
    // kruh rozptylu tam, kam opravdu míří hlaveň
    _v.copy(gun.point).project(cam); if (_v.z > 1) return; const gx = (_v.x + 1) * cx, gy = (1 - _v.y) * cy, pxRad = this.h / 2 / Math.tan(cam.fov * Math.PI / 360), rr = Math.max(7, p.dispersion * pxRad * gun.dist / Math.max(1, cam.position.distanceTo(gun.point)));
    const col = gun.chance == null ? '#f2eedd' : gun.chance > 0.8 ? '#8fce5a' : gun.chance > 0.2 ? '#f0c040' : '#e5533b';
    for (const [w, s] of [[4.5, 'rgba(12,14,10,.5)'], [2, col]]) { g.lineWidth = w; g.strokeStyle = s; for (let i = 0; i < 4; i++) { g.beginPath(); g.arc(gx, gy, rr, i * Math.PI / 2 + 0.22, (i + 1) * Math.PI / 2 - 0.22); g.stroke(); } } g.fillStyle = col; g.beginPath(); g.arc(gx, gy, 2, 0, 7); g.fill();
    // zeď nebo hřeben v cestě: křížek ukazuje, kam střela opravdu dopadne
    if (gun.block) { _v.copy(gun.block).project(cam); const bx = (_v.x + 1) * cx, by = (1 - _v.y) * cy; if (_v.z < 1 && Math.hypot(bx - gx, by - gy) > 10) { line(bx - 7, by - 7, bx + 7, by + 7, 3, '#e5533b'); line(bx - 7, by + 7, bx + 7, by - 7, 3, '#e5533b'); } }
    // nabíjení
    const rl = p.reload / p.config.gun.reload, R = Math.max(rr + 9, 26); if (rl > 0) { g.lineWidth = 5; g.strokeStyle = 'rgba(12,14,10,.5)'; g.beginPath(); g.arc(gx, gy, R, 0, 7); g.stroke(); g.lineWidth = 3; g.strokeStyle = '#f0c040'; g.beginPath(); g.arc(gx, gy, R, -Math.PI / 2, -Math.PI / 2 + (1 - rl) * Math.PI * 2); g.stroke(); }
    const text = (s, x, y, c, al) => { g.textAlign = al; g.font = '650 19px "Sofia Sans Extra Condensed Variable"'; g.lineWidth = 3.5; g.strokeStyle = 'rgba(12,14,10,.65)'; g.strokeText(s, x, y); g.fillStyle = c; g.fillText(s, x, y); };
    text(rl > 0 ? `${p.reload.toFixed(1)} s` : tr('Nabito'), cx + 54, cy + 40, rl > 0 ? '#f0c040' : '#b8d98f', 'left'); text(p.lobs ? tr('{d} m, let {n} s', { d: Math.round(p.pos.distanceTo(gun.point)), n: (p.flight || 0).toFixed(1) }) : `${Math.round(aim.dist)} m`, cx - 54, cy + 40, '#f2eedd', 'right');
  }
  #marks(cam, p) {
    for (const t of this.match.tanks) {
      if (t === p) continue; let m = this.mk.get(t.id); if (!m) { const el = document.createElement('div'); el.className = `mark ${t.team === p.team ? 'ally' : 'foe'}`; el.innerHTML = '<span></span><i><b></b></i><small></small>'; el.children[0].textContent = tr(t.name); this.markers.append(el); this.mk.set(t.id, (m = { el, bar: $('b', el), d: $('small', el) })); }
      _v.copy(t.pos); _v.y += t.config.dims.height + 1.7; const d = _v.distanceTo(cam.position); _v.project(cam); const vis = t.alive && _v.z < 1 && Math.abs(_v.x) < 1.05 && Math.abs(_v.y) < 1.05 && (t.team === p.team || t.marked || this.isSpotted(t)); if (vis !== m.vis) { m.el.style.display = vis ? '' : 'none'; m.vis = vis; } if (!vis) continue;
      m.el.style.transform = `translate(${Math.round((_v.x + 1) / 2 * this.w - (m.ww ||= m.el.offsetWidth) / 2)}px,${Math.round((1 - _v.y) / 2 * this.h - (m.hh ||= m.el.offsetHeight))}px)`; m.bar.style.transform = `scaleX(${t.hp / t.maxHp})`; const s = `${t.config.name.split(' ').pop()}, ${Math.round(d)} m`, call = this.calls.get(t.id)?.text || ''; if (m.call !== call) { m.call = call; if (call) m.el.dataset.call = call; else delete m.el.dataset.call; } if (m.s !== s) { m.d.textContent = s; m.s = s; m.ww = 0; }
    }
  }
  /** Půdorys tanku: korba vůči pohledu, věž vůči korbě, barva podle stavu */
  #silhouette(p, camYaw) {
    const g = this.sil, d = p.config.dims, s = 15.5; g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, 220, 220); g.translate(110, 116); g.rotate(camYaw - p.yaw); const f = p.hp / p.maxHp, c = !p.alive ? '#55504a' : f < 0.35 ? '#d9583e' : f < 0.65 ? '#dfae3c' : '#b9c49a'; const w = d.width * s, l = d.length * s;
    g.lineWidth = 2; g.strokeStyle = c; g.fillStyle = 'rgba(20,24,18,.6)'; const M = p.modules, red = '#e5533b'; for (const e of [-1, 1]) { const torn = M.track > 0 && e === -p.brokenSide; g.fillStyle = torn ? red : c; g.globalAlpha = torn ? 0.95 : 0.45; g.fillRect(e * w * 0.41 - w * 0.09, -l / 2, w * 0.18, l); g.globalAlpha = 1; } g.fillStyle = 'rgba(20,24,18,.55)'; g.beginPath(); g.moveTo(-w * 0.32, l / 2); g.lineTo(-w * 0.32, -l * 0.38); g.lineTo(-w * 0.18, -l / 2); g.lineTo(w * 0.18, -l / 2); g.lineTo(w * 0.32, -l * 0.38); g.lineTo(w * 0.32, l / 2); g.closePath(); g.fill(); g.stroke(); if (M.engine > 0) { g.fillStyle = red; g.fillRect(-w * 0.24, l * 0.24, w * 0.48, l * 0.2); }
    const t = p.config.turret, h = p.config.hitbox.turret; g.translate(0, -t.pivot[2] * s); g.rotate(-p.turretYaw); g.fillStyle = c; g.globalAlpha = 0.85; g.beginPath(); g.ellipse(0, -(h.z || 0) * s, h.w * s * 0.46, h.l * s * 0.46, 0, 0, 7); g.fill(); g.globalAlpha = 1; if (M.gun > 0) g.fillStyle = red; g.fillRect(-2.5, -(p.config.gun.pivot[2] + p.config.gun.length) * s * 0.9, 5, p.config.gun.length * s * 0.9);
  }
  #minimap(p, camYaw) {
    const g = this.mg, S = 440, f = this.match.world.field, X = (x) => (f.half - x) / f.size * S; g.drawImage(this.topo, 0, 0, S, S); g.strokeStyle = 'rgba(120,40,28,.8)'; g.setLineDash([7, 5]); g.lineWidth = 2; const e = X(f.playHalf); g.strokeRect(e, e, S - 2 * e, S - 2 * e); g.setLineDash([]);
    const B = this.match.base; if (B) { const c = !B.open ? '#6b675a' : B.owner === 0 ? '#3f7a4a' : B.owner === 1 ? '#c93a24' : '#fdf8e6', r = B.r / f.size * S; g.beginPath(); g.arc(X(B.x), X(B.z), r, 0, 7); g.globalAlpha = 0.35; g.fillStyle = c; g.fill(); g.globalAlpha = 1; g.lineWidth = 3; g.strokeStyle = c; g.stroke(); if (B.points) { g.beginPath(); g.arc(X(B.x), X(B.z), r + 4, -Math.PI / 2, -Math.PI / 2 + B.points / 100 * Math.PI * 2); g.lineWidth = 5; g.stroke(); } }
    const x = X(p.pos.x), y = X(p.pos.z); g.save(); g.translate(x, y); g.rotate(-camYaw); g.fillStyle = 'rgba(40,46,34,.2)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 105, -Math.PI / 2 - 0.62, -Math.PI / 2 + 0.62); g.fill(); g.restore();
    const arrow = (t, c, r) => { g.save(); g.translate(X(t.pos.x), X(t.pos.z)); g.rotate(-t.yaw); g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.72, r * 0.8); g.lineTo(0, r * 0.4); g.lineTo(-r * 0.72, r * 0.8); g.closePath(); g.fillStyle = c; g.strokeStyle = '#1c1a14'; g.lineWidth = 2; g.fill(); g.stroke(); g.restore(); };
    for (const t of this.match.tanks) { if (t === p) continue; if (!t.alive) { g.strokeStyle = '#3a342a'; g.lineWidth = 3; const a = X(t.pos.x), b = X(t.pos.z); g.beginPath(); g.moveTo(a - 5, b - 5); g.lineTo(a + 5, b + 5); g.moveTo(a + 5, b - 5); g.lineTo(a - 5, b + 5); g.stroke(); } else if (t.team === p.team) arrow(t, '#3f7a4a', 10); else if (this.isSpotted(t) || t.marked) arrow(t, t.marked ? '#d98a12' : '#c93a24', t.boss ? 18 : 11); } const Z = this.rules?.goal; if (Z?.place) { g.beginPath(); g.arc(X(Z.x), X(Z.z), Z.r / f.size * S, 0, 7); g.fillStyle = 'rgba(217,138,18,.45)'; g.fill(); g.lineWidth = 3; g.strokeStyle = '#d98a12'; g.stroke(); } arrow(p, '#fdf8e6', 13);
    for (const [id, c] of this.calls) { const t = this.match.byId.get(id); if (!t || t.team !== p.team || c.k > 2) continue; const q = (3.5 - c.t) * 1.4 % 1; g.beginPath(); g.arc(X(t.pos.x), X(t.pos.z), 10 + q * 26, 0, 7); g.lineWidth = 4; g.globalAlpha = 1 - q; g.strokeStyle = '#d98a12'; g.stroke(); g.globalAlpha = 1; }
  }
}
