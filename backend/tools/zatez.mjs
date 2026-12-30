// Zátěžový test: pustí vlastní zkušební server na jiném portu a připojí k němu čím dál víc umělých hráčů.
// Skutečnou hru ani hráče nijak nepoužívá, jen si s nimi po dobu testu dělí výkon počítače.
// Použití: node backend/tools/zatez.mjs [počty hráčů, třeba 8,16,32] [lidí v jedné bitvě 1 až 8, zbytek doplní boti]
import { spawn, execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus, tmpdir, totalmem } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@colyseus/sdk';

const backend = join(dirname(fileURLToPath(import.meta.url)), '..'), PORT = 5199, SIZE = 8, WARM = 14, MEASURE = 15;
const PER = Math.min(SIZE, Math.max(1, +(process.argv[2] === 'hraci' ? process.argv[4] : process.argv[3]) || SIZE));
if (process.argv[2] === 'hraci') await players(+process.argv[3]);
else await main((process.argv[2] || '8,16,24,32,48').split(',').map(Number).filter((n) => n > 0));

/** Pomocný proces: n hráčů v bitvách 4 na 4, všichni jezdí, míří a střílí */
async function players(n) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms)), tanks = ['boure', 'volk', 'bison', 'dogge', 'lancer', 'vichr'], all = [];
  for (let i = 0; i < n; i += PER) {
    const me = (k) => ({ name: `Test ${i + k}`, tank: tanks[(i + k) % tanks.length] }), host = await new Client(`http://127.0.0.1:${PORT}`).create('battle', { ...me(0), size: SIZE / 2, bots: true, difficulty: 'veteran', invite: true }), group = [host];
    for (let k = 1; k < PER && i + k < n; k++) group.push(await new Client(`http://127.0.0.1:${PORT}`).joinById(host.roomId, me(k)));
    for (const room of group) { const p = { room, last: 0, gaps: [], a: Math.random() * 6.28, seq: 0 }; all.push(p); room.onMessage('*', () => {}); room.onMessage('ping', () => room.send('pong')); room.onStateChange((s) => { const now = performance.now(); if (p.last && p.measure) p.gaps.push(now - p.last); p.last = now; p.phase = s.phase; }); }
    await wait(150); host.send('start');
  }
  setInterval(() => { for (const p of all) { const me = p.room.state?.players?.get(p.room.sessionId); if (!me || !p.room.connection?.isOpen) continue; p.seq++; const t = p.seq / 30; p.a += 0.008; try { p.room.send('cmd', { seq: p.seq, throttle: Math.sin(t * 0.4 + p.a) > -0.6 ? 1 : -1, steer: Math.sin(t * 0.7 + p.a * 3) * 0.6, brake: false, fire: true, repair: false, smoke: p.seq % 750 === 0, shell: 0, aim: { x: (me.x || 0) + Math.sin(p.a) * 80, y: (me.y || 0) + 2, z: (me.z || 0) + Math.cos(p.a) * 80 } }); } catch { /* odpojený */ } } }, 1000 / 30);
  await wait(WARM * 1000); const at = (p) => { const t = p.room.state?.players?.get(p.room.sessionId); return { x: t?.x || 0, z: t?.z || 0, alive: !!t?.alive, shots: t?.reload > 0 ? 1 : 0 }; }; for (const p of all) { p.measure = true; p.from = at(p); } console.log('MERIM'); await wait(MEASURE * 500);
  // uprostřed měření začne další bitva: nesmí zaseknout ty, které už běží
  const extra = await new Client(`http://127.0.0.1:${PORT}`).create('battle', { name: 'Test nový', tank: 'boure', size: 1, bots: true, difficulty: 'veteran', invite: true, map: 'hvozd' }); extra.onMessage('*', () => {}); extra.onStateChange(() => {}); extra.send('start'); await wait(MEASURE * 500);
  const g = all.flatMap((p) => p.gaps).sort((a, b) => a - b), q = (k) => g[Math.floor(g.length * k)] ?? 0;
  console.log('VYSLEDEK' + JSON.stringify({ moved: all.filter((p) => { const a = at(p); return Math.hypot(a.x - p.from.x, a.z - p.from.z) > 4; }).length, loading: all.filter((p) => at(p).shots).length, alive: all.filter((p) => at(p).alive).length, hz: g.length / all.length / MEASURE, p50: q(0.5), p99: q(0.99), max: g.at(-1) ?? 0, open: all.filter((p) => p.room.connection?.isOpen).length, phases: [...new Set(all.map((p) => p.phase))], ping: Math.round(all.reduce((s, p) => s + (p.room.state.players.get(p.room.sessionId)?.ping || 0), 0) / all.length) })); process.exit(0);
}

async function main(counts) {
  const tsx = join(backend, '..', 'node_modules', 'tsx', 'dist', 'cli.mjs'), hz = +execFileSync('getconf', ['CLK_TCK']), sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  console.log(`Počítač: ${cpus().length} jader (${cpus()[0].model.trim()}), ${(totalmem() / 2 ** 30).toFixed(1)} GB paměti`);
  let last = performance.now(), lag = 0; for (const end = last + 6000; last < end;) { await sleep(10); const t = performance.now(); lag = Math.max(lag, t - last - 10); last = t; }
  console.log(`Zaseknutí samotného počítače, když se nic neděje: nejdéle ${lag.toFixed(0)} ms (dobré je pod 20 ms)`);
  console.log('Hráčů | bitev | vytížení serveru | stavů/s (má být 30) | 99 % mezer do | nejdelší mezera | paměť | verdikt');
  console.log(PER === SIZE ? 'Bitvy 4 na 4, samí lidé' : `Bitvy 4 na 4, lidí v každé: ${PER}, zbytek boti`);
  let best = 0;
  for (const n of counts) {
    const srv = spawn(process.execPath, [tsx, 'server.ts'], { cwd: backend, env: { ...process.env, PORT: String(PORT), HOST: '127.0.0.1', NODE_ENV: 'production', DATA_DIR: join(tmpdir(), `steel-bounce-zatez-${process.pid}`) }, stdio: ['ignore', 'ignore', 'inherit'], detached: true });
    try {
      if (await fetch(`http://127.0.0.1:${PORT}/health`).then(() => true, () => false)) throw new Error('jeden test už běží, počkejte, až skončí');
      for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${PORT}/health`)).ok) break; } catch { /* ještě startuje */ } if (i > 60) throw new Error('zkušební server se nerozběhl'); await sleep(250); }
      // tsx si pustí vlastní podproces: počítá se vytížení celé skupiny
      const pids = () => execFileSync('ps', ['-o', 'pid=', '-g', String(srv.pid)]).toString().trim().split(/\s+/), cpu = () => pids().reduce((s, p) => { try { const f = readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' '); return s + (+f[11] + +f[12]) / hz; } catch { return s; } }, 0), sys = () => pids().reduce((s, p) => { try { return s + +readFileSync(`/proc/${p}/stat`, 'utf8').split(') ')[1].split(' ')[12] / hz; } catch { return s; } }, 0), mem = () => pids().reduce((s, p) => { try { return s + +readFileSync(`/proc/${p}/status`, 'utf8').match(/VmRSS:\s+(\d+)/)[1]; } catch { return s; } }, 0) / 1024;
      const res = await new Promise((done, fail) => {
        const w = spawn(process.execPath, [fileURLToPath(import.meta.url), 'hraci', String(n), String(PER)], { stdio: ['ignore', 'pipe', 'inherit'] }); let c0 = 0, s0 = 0, t0 = 0, buf = '';
        w.stdout.on('data', (d) => { buf += d; if (!t0 && buf.includes('MERIM')) { c0 = cpu(); s0 = sys(); t0 = performance.now(); } const m = buf.match(/VYSLEDEK(.*)\n/); if (m) done({ ...JSON.parse(m[1]), sys: (sys() - s0) / ((performance.now() - t0) / 1000) * 100, load: (cpu() - c0) / ((performance.now() - t0) / 1000) * 100, mem: mem() }); });
        w.on('exit', (code) => fail(new Error(`umělí hráči skončili (${code})`)));
      });
      const ok = res.open === n && res.load < 70 && res.hz > 27 && res.p99 < 80, edge = res.open === n && res.load < 90 && res.hz > 22; if (ok) best = n;
      console.log([String(n).padStart(5), Math.ceil(n / PER), `${res.load.toFixed(0)} % jednoho jádra`, res.hz.toFixed(1), `${res.p99.toFixed(0)} ms`, `${res.max.toFixed(0)} ms`, `${res.mem.toFixed(0)} MB`, ok ? 'v pohodě' : edge ? 'na hraně' : 'nestíhá'].join(' | ') + (res.phases.join() === 'running' && res.moved > n * 0.5 ? '' : ` (POZOR, bitvy neběží správně: ${res.phases.join()}, jede ${res.moved})`) + (process.env.VYPIS ? ` systém ${res.sys.toFixed(0)} %, jede ${res.moved}, nabíjí ${res.loading}, žije ${res.alive}` : ''));
      if (!edge) break;
    } catch (e) { console.log(`${n} | test se nepovedl: ${e.message}`); break; } finally { try { process.kill(-srv.pid, 'SIGTERM'); } catch { /* už skončil */ } await sleep(1200); }
  }
  console.log(best ? `\nPlynule zvládne zhruba ${best} hráčů najednou.` : '\nPlynule nezvládl ani nejmenší počet.'); process.exit(0);
}
