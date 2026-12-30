// Stav serveru pro správce. Vidí ho jen majitel hry, proto je jen česky.
import { getMap } from '../environment/maps/index.js';

const EVERY = 5000, safe = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`), num = (n) => Math.round(n).toLocaleString('cs'), gb = (b) => (b / 2 ** 30).toLocaleString('cs', { maximumFractionDigits: 1 });
const clock = (t, s) => new Date(t).toLocaleTimeString('cs', { hour: '2-digit', minute: '2-digit', ...(s ? { second: '2-digit' } : {}) });
export const span = (s) => { const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60; return d ? `${d} d ${h} h` : h ? `${h} h ${m} min` : `${m} min`; };
const day = (d) => { const [, m, n] = d.split('-').map(Number); return `${n}. ${m}.`; };
const PHASE = { lobby: 'čekárna', running: 'bitva', ended: 'konec' };

/** Shrnutí jednou větou podle poslední čtvrthodiny */
export function verdict(d) {
  const last = d.history.slice(-15), n = last.reduce((s, m) => s + m.stalls, 0), worst = Math.max(0, ...last.map((m) => m.worst)), own = d.stalls.filter((s) => s.t > d.now - 9e5), mine = own.filter((s) => s.own).length > own.length / 2;
  if (d.game >= 80) return ['bad', 'Hra vytěžuje svoje jádro skoro na maximum. Víc hráčů už server neutáhne.'];
  if (!last.length) return ['', 'Měření se rozbíhá, první minuta se ještě sbírá.'];
  if (worst >= 150 || n > last.length * 10) return ['bad', mine ? 'Server se zasekává a způsobuje to hra sama.' : 'Server se zasekává, i když hra zrovna nic nepočítá. Příčina je nejspíš u poskytovatele.'];
  if (n) return ['mid', 'Server se občas krátce zasekne. Hra to většinou vyhladí.'];
  return ['ok', 'Server běží plynule.'];
}
/** Sloupce po minutách; výška podle hodnoty, popisek při najetí myší */
function chart(title, rows, key, { unit = '', floor = 1, warn = Infinity } = {}) {
  const W = 540, H = 90, N = 180, top = Math.max(floor, ...rows.map((r) => r[key])), w = W / N;
  const bars = rows.map((r, i) => { const h = r[key] / top * H; return `<rect x="${((N - rows.length + i) * w).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(w - 0.6).toFixed(1)}" height="${h.toFixed(1)}" class="${r[key] >= warn ? 'hot' : ''}"/><rect x="${((N - rows.length + i) * w).toFixed(1)}" width="${w.toFixed(1)}" height="${H}" class="hit"><title>${clock(r.t)}: ${num(r[key])}${unit}</title></rect>`; }).join('');
  return `<figure><figcaption><b>${title}</b><span>maximum ${num(rows.length ? Math.max(...rows.map((r) => r[key])) : 0)}${unit}</span></figcaption><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${title}">${bars}</svg><div class="ax"><span>před 3 h</span><span>teď</span></div></figure>`;
}
export function serverBody(d) {
  const [kind, text] = verdict(d), h = d.history, tile = (label, value, note = '') => `<div><span>${label}</span><b>${value}</b><small>${note}</small></div>`;
  return `<p class="say ${kind}">${text}</p>
    <div class="tiles">${tile('Hráčů online', num(d.online), d.waiting ? `${num(d.waiting)} čeká na bitvu` : '')}${tile('Běží bitev', num(d.battles))}${tile('Odehráno online', num(d.totals.battles), 'bitev celkem')}${tile('Proti počítači', num(d.totals.solo), 'jen hráči s účtem')}${tile('Účtů', num(d.accounts))}
    ${tile('Procesor', `${num(d.cpu)} %`, `celý server, počet jader ${d.cores}`)}${tile('Hra', `${num(d.game)} %`, 'jednoho jádra')}${tile('Paměť', `${gb(d.memory.used)} GB`, `z ${gb(d.memory.all)} GB, hra ${gb(d.memory.game)} GB`)}${tile('Hra běží', span(d.up.game), 'od posledního spuštění')}${tile('Server běží', span(d.up.machine), 'od restartu')}</div>
    <div class="charts">${chart('Hráčů online', h, 'online', { floor: 4 })}${chart('Vytížení jádra hrou', h, 'game', { unit: ' %', floor: 100, warn: 80 })}${chart('Nejdelší zaseknutí v minutě', h, 'worst', { unit: ' ms', floor: 200, warn: 150 })}${chart('Zaseknutí za minutu', h, 'stalls', { unit: '×', floor: 10 })}</div>
    <div class="lists"><div><h3>Bitvy a čekárny</h3>${d.rooms.length ? `<table>${d.rooms.map((r) => `<tr><td>${r.phase === 'running' ? `${PHASE.running} ${Math.floor(r.time / 60)}:${String(r.time % 60).padStart(2, '0')}` : PHASE[r.phase] || ''}</td><td>${safe(getMap(r.map)?.name || r.map)}, ${r.coop ? `společně, ${r.size}` : `${r.size} v ${r.size}`}</td><td>${r.humans.map(safe).join(', ') || 'nikdo'}${r.bots ? `, boti: ${r.bots}` : ''}</td></tr>`).join('')}</table>` : '<p>Teď nikdo online nehraje.</p>'}
      <h3>Poslední zaseknutí</h3>${d.stalls.length ? `<table>${d.stalls.map((s) => `<tr><td>${clock(s.t, true)}</td><td>${num(s.ms)} ms</td><td>${s.own ? 'počítala hra' : 'hra stála, zvenku'}</td></tr>`).join('')}</table>` : '<p>Od spuštění žádné.</p>'}</div>
    <div><h3>Po dnech</h3>${d.days.length ? `<table><tr><th>Den</th><th>Online bitev</th><th>S počítačem</th><th>Nejvíc naráz</th></tr>${d.days.map((x) => `<tr><td>${day(x.day)}</td><td>${num(x.battles)}</td><td>${num(x.solo)}</td><td>${num(x.peak)}</td></tr>`).join('')}</table>` : '<p>Zatím se nic nezapsalo.</p>'}</div></div>`;
}
export function serverView(account) {
  const t = document.createElement('template');
  t.innerHTML = '<div class="pick backup server"><header><button class="back" data-back>Zpět</button><h1>Stav serveru</h1></header><section class="sheet"><p>Načítám…</p></section></div>';
  const n = t.content.firstElementChild, box = n.querySelector('.sheet'); let good = false;
  const load = async () => {
    try { const d = await account.api('prehled', {}, account.token); box.innerHTML = serverBody(d); good = true; } catch (e) {
      const text = e.code === 'forbidden' || e.code === 'session' ? 'Tenhle účet nemá právo vidět stav serveru.' : 'Server teď neodpovídá. Zkouším to znovu.';
      if (good) { let w = box.querySelector('.say'); w.className = 'say bad'; w.textContent = text; } else box.innerHTML = `<p class="say bad">${text}</p>`;
    }
  };
  load(); const timer = setInterval(() => { if (!n.isConnected) clearInterval(timer); else if (!document.hidden) load(); }, EVERY);
  return n;
}
