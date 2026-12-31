// Zvuk: nahrávky z src/assets/audio (vyrábí je tools/make-sounds.py), prostor, vzdálenost a motory.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const LOOPS = { 'idle-a': 6, 'mid-a': 6, 'high-a': 6, 'idle-b': 6, 'mid-b': 6, 'high-b': 6, 'tracks-slow': 5, 'tracks-fast': 5, squeal: 5, turret: 2, wind: 9, 'wind-cold': 9, rain: 7, sea: 9, night: 8, 'menu-music': 48 };
const RUN = 0.58; // hlasitost motorů a větru proti ranám
const RPM = { a: [760, 1500, 2350], b: [620, 1250, 2000] }; // otáčky, při kterých jsou smyčky motorů nahrané
const GUNS = [[1.4, 's', 1.7], [0.95, 'm', 1.1], [0.68, 'l', 0.82], [0, 'h', 0.55]]; // podle tónu děla v konfiguraci
const METAL = ['lamp', 'hedgehog', 'container', 'wreck', 'tram', 'stack', 'crane', 'ship', 'cistern'], SOFT = ['haybale', 'sandbags'], STONE = ['stonewall', 'ruin', 'barrier', 'chimney', 'barricade'];

export class AudioSystem {
  constructor() { this.ctx = null; this.volume = 0.7; this.engines = new Map(); this.buf = {}; this.last = {}; this.files = null; this.musicVolume = 0.5; this.wantMusic = false; }
  /** Stáhne nahrávky na pozadí, dokud je hráč v menu */
  preload() { return this.files ||= import('./sounds.js').then((m) => m.default).catch((e) => { console.warn('Zvuky se nenačetly', e); return {}; }); }
  /** Prohlížeč povolí zvuk až po akci uživatele */
  unlock() {
    if (this.ctx) { this.ctx.resume(); return; }
    const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    const c = this.ctx = new C();
    const k = c.createDynamicsCompressor(); k.threshold.value = -13; k.ratio.value = 5; k.attack.value = 0.002; k.release.value = 0.22; k.knee.value = 8;
    this.master = c.createGain(); this.master.gain.value = this.volume; this.master.connect(k).connect(c.destination);
    this.world = c.createGain(); this.world.connect(this.master);
    this.loops = c.createGain(); this.loops.gain.value = RUN; this.loops.connect(this.world); // motory a vítr: vlastní výstřel je na okamžik přehluší
    this.room = c.createConvolver(); this.space('udoli'); const wet = c.createGain(); wet.gain.value = 0.5; this.room.connect(wet).connect(this.world);
    this.ready = this.preload().then((f) => Promise.all(Object.entries(f).map(async ([n, d], i) => {
      await new Promise((r) => setTimeout(r, i * 15)); // po jednom, ať se obraz na telefonu nezasekne
      const s = atob(d.slice(d.indexOf(',') + 1)), b = new Uint8Array(s.length); for (let i = 0; i < b.length; i++) b[i] = s.charCodeAt(i);
      try { this.buf[n] = await c.decodeAudioData(b.buffer); } catch (e) { console.warn(`Zvuk ${n} nejde přehrát`, e); }
    }))); this.ready.then(() => this.music(this.wantMusic));
  }
  /** Dozvuk krajiny společný pro všechny rány; ve městě krátký a hustý odraz od domů, sníh zvuk pohltí */
  space(kind) {
    if (!this.ctx) return; const c = this.ctx, [dec, echo, dark] = { mesto: [0.5, 26, 0.45], zima: [0.55, 7, 0.82], pevnost: [0.95, 16, 0.6], pristav: [0.75, 20, 0.55], hvozd: [0.7, 34, 0.76] }[kind] || [0.8, 11, 0.7], n = c.sampleRate * dec * 3 | 0, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch), hits = Array.from({ length: echo }, () => [(0.015 + Math.random() ** 1.7 * dec * 1.6) * c.sampleRate, 90 + Math.random() * 500]); let y = 0;
      for (let i = 0; i < n; i++) { const t = i / n; y += ((Math.random() * 2 - 1) - y) * (1 - dark) * (1 - t * 0.85); d[i] = y * Math.exp(-t * 6) * 0.25; } // čím později, tím temnější
      for (const [at, w] of hits) { let z = 0; const g = Math.exp(-at / c.sampleRate / dec) * (0.6 + Math.random()); for (let i = 0; i < w && at + i < n; i++) { z += ((Math.random() * 2 - 1) - z) * (1 - dark); d[at + i | 0] += z * g * Math.sin(Math.PI * i / w); } }
    }
    this.room.buffer = b;
  }
  /** Hudba v nabídkách; v bitvě se ztiší do ticha */
  music(on) {
    this.wantMusic = on; if (!this.ctx) return; const t = this.ctx.currentTime, g = on ? this.musicVolume * 0.55 : 0;
    if (!this.song) { if (!on || !this.buf['menu-music']) return; this.song = this.#loop('menu-music', this.master, 0); }
    this.song.g.gain.cancelScheduledValues(t); this.song.g.gain.setTargetAtTime(g, t, on ? 0.9 : 0.45);
  }
  setMusic(v) { this.musicVolume = v; this.music(this.wantMusic); }
  setVolume(v) { this.volume = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
  pause(p) { if (this.world) this.world.gain.setTargetAtTime(p ? 0 : 1, this.ctx.currentTime, 0.06); }
  listener(pos, right) { this.lp = pos; this.lr = right; }

  #where(pos, ref) { // útlum vzdáleností, směr podle kamery
    if (!pos || !this.lp) return { g: 1, pan: 0, d: 0 };
    const dx = pos.x - this.lp.x, dz = pos.z - this.lp.z, d = Math.hypot(dx, dz, pos.y - this.lp.y);
    return { g: Math.min(1, ref / (ref + Math.max(0, d - 12))), pan: clamp((dx * this.lr.x + dz * this.lr.z) / (d + 8), -0.85, 0.85), d };
  }
  /** Přehraje jednu z variant `name1`, `name2`… nebo přímo `name`; dvakrát po sobě nezazní stejná. */
  #play(name, { pos = null, ref = 26, g = 1, rate = 1, t = 0, vary = 0.05, wet = 0.5, dest = this.world } = {}) {
    if (!this.ctx) return; const c = this.ctx, w = this.#where(pos, ref);
    let v = this.buf[name]; if (!v) { let n = 0; while (this.buf[name + (n + 1)]) n++; if (!n) return; let i = Math.random() * n | 0; if (n > 1 && i === this.last[name]) i = (i + 1) % n; this.last[name] = i; v = this.buf[name + (i + 1)]; }
    if (w.g * g < 0.004) return;
    const s = c.createBufferSource(), a = c.createGain(); s.buffer = v; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); a.gain.value = g * w.g; let q = s;
    if (w.d > 25) { const f = c.createBiquadFilter(); f.type = 'lowpass'; f.Q.value = 0.3; f.frequency.value = clamp(420000 / w.d, 900, 18000); q = q.connect(f); } // vzduch pohlcuje výšky
    q = q.connect(a); if (w.pan) { const p = c.createStereoPanner(); p.pan.value = w.pan; q = q.connect(p); }
    q.connect(dest); if (wet && dest === this.world) { const r = c.createGain(); r.gain.value = wet * (1 + Math.min(1.5, w.d / 60)); q.connect(r).connect(this.room); } // zdálky je víc slyšet odraz
    s.start(c.currentTime + t + w.d / 340); // zvuk letí 340 m/s
  }

  shot(pos, tone = 1, own = false) {
    const [, k, base] = GUNS.find((q) => tone >= q[0]), rate = (tone / base) ** 0.4;
    if (own) { const g = this.loops?.gain, t = this.ctx?.currentTime; this.#play(`shot-${k}`, { g: 1.15, rate, vary: 0.025, wet: 0.15 }); if (g) { g.cancelScheduledValues(t); g.setTargetAtTime(RUN * 0.3, t, 0.008); g.setTargetAtTime(RUN, t + 0.28, 0.35); } return; }
    const far = clamp((this.#where(pos, 1).d - 70) / 110, 0, 1); // z dálky zbude dunění bez prásknutí
    if (far < 1) this.#play(`shot-${k}`, { pos, ref: 48, g: 0.85 * Math.sqrt(1 - far), rate, wet: 0.25 }); if (far > 0) this.#play('shot-far', { pos, ref: 90, g: 1.1 * Math.sqrt(far), rate: rate * (k === 's' ? 1.15 : 1), wet: 0 });
  }
  reloaded() { this.#play('reload', { g: 0.5, vary: 0.03, wet: 0 }); }
  /** own = zásah vlastního tanku (slyšíme ho zevnitř), mine = trefili jsme my, ať je dopad i na dálku čitelný */
  impact(e, own, mine = false) {
    const pos = own ? null : e.pos;
    if (own && e.kind === 'tank') { this.#play('hull', { g: e.result === 'pen' ? 1.05 : 0.7, rate: e.result === 'ricochet' ? 1.2 : 1, wet: 0 }); this.#duck(e.result === 'pen' ? 0.12 : 0.45, e.result === 'pen' ? 0.55 : 0.2, e.result === 'pen' ? 0.8 : 0.3); }
    if (e.kind === 'tank') this.#play(e.result === 'pen' ? 'pen' : e.result === 'ricochet' ? 'rico' : 'clang', { pos, ref: mine ? 60 : 34, g: own ? 0.6 : 0.8 });
    else this.#play(e.kind === 'ground' || e.kind === 'terrain' || e.kind === 'tree' ? 'dirt' : 'wall', { pos, ref: 26, g: 0.75 });
  }
  /** Po ráně motory a vítr na okamžik utichnou, jako když zalehnou uši */
  #duck(k, hold, back) { const g = this.loops?.gain, t = this.ctx?.currentTime; if (!g) return; g.cancelScheduledValues(t); g.setTargetAtTime(RUN * k, t, 0.01); g.setTargetAtTime(RUN, t + hold, back); }
  /** Cizí střela, která prolétla těsně kolem, hvízdne. `ear` = vlastní tank */
  flyby(list, dt, ear, me) {
    if (!this.ctx) return; const seen = this.near ||= new Set(); if (seen.size > 60) seen.clear();
    for (const p of list) {
      if (p.owner === me || seen.has(p.id)) continue; const v = p.vel, l2 = v.x * v.x + v.y * v.y + v.z * v.z || 1, dx = ear.x - p.pos.x, dy = ear.y + 1.5 - p.pos.y, dz = ear.z - p.pos.z, t = (dx * v.x + dy * v.y + dz * v.z) / l2; // čas do nejbližšího místa dráhy
      if (t > 0 || t < -dt * 2.5) continue; const x = p.pos.x + v.x * t, y = p.pos.y + v.y * t, z = p.pos.z + v.z * t, d = Math.hypot(ear.x - x, ear.y + 1.5 - y, ear.z - z);
      seen.add(p.id); if (d < 16) this.#play('zip', { g: 0.75 * (1 - d / 20), rate: 1.12 - d * 0.02, vary: 0.08, wet: 0.2 });
    }
  }
  explosion(pos) { this.#play('boom', { pos, ref: 75, g: 1, wet: 0.2 }); }
  collapse(pos) { this.#play('collapse', { pos, ref: 50, g: 1 }); }
  crash(pos, tree) {
    const k = pos.kind, o = { pos, ref: 22, g: 0.85, vary: 0.08 };
    if (k === 'shed') { this.#play('wood', { ...o, g: 1, rate: 0.8 }); this.#play('collapse', { pos, ref: 30, g: 0.35, rate: 1.35 }); return; }
    if (k === 'ruin') this.#play('collapse', { pos, ref: 26, g: 0.25, rate: 1.5 });
    if (tree) this.#play('tree', { ...o, vary: 0.05 }); else if (SOFT.includes(k)) this.#play('dirt', { ...o, g: 0.4, rate: 0.85 }); else if (STONE.includes(k)) this.#play('wall', o);
    else { this.#play(METAL.includes(k) ? 'metal' : 'wood', o); if (k === 'lamp' || k === 'tram') this.#play('glass', { ...o, t: k === 'lamp' ? 0.35 : 0.05, g: 0.5 }); }
  }
  /** Zpráva ve vysílačce: dvě krátká klapnutí */
  radio() { this.#play('click', { g: 0.35, rate: 1.7, wet: 0 }); this.#play('click', { g: 0.22, rate: 1.25, t: 0.09, wet: 0 }); }
  /** Tříštivá střela: malý výbuch na povrchu */
  /** Kouřové granáty: pár dutých bouchnutí a syčení */
  smoke(pos) { for (let i = 0; i < 4; i++) this.#play('boom', { pos, ref: 26, g: 0.2, rate: 2.3 + i * 0.15, t: i * 0.09 }); }
  burst(pos) { this.#play('boom', { pos, ref: 40, g: 0.55, rate: 1.45 }); }
  /** Tank se zalil vodou */
  gulp(pos) { for (const [t, rate] of [[0, 0.5], [0.25, 0.42], [0.6, 0.36]]) this.#play('dirt', { pos, ref: 40, g: 0.8, rate, t }); }
  /** Náraz tanku do tanku nebo do zdi; v = rychlost v m/s */
  ram(pos, v, own) { const g = Math.min(1, 0.35 + v / 18), o = { pos: own ? null : pos, ref: 30, vary: 0.1 }; this.#play('metal', { ...o, g, rate: 0.72 }); this.#play('hull', { ...o, g: g * 0.8, rate: 0.85 }); if (own && v > 7) this.#duck(0.4, 0.2, 0.3); }
  /** Vyřazená část vlastního tanku */
  broken() { this.#play('metal', { g: 0.6, rate: 0.8, wet: 0 }); }
  repair() { this.#play('repair', { g: 0.45, wet: 0 }); }
  click(kind = 'ok') { this.#play(kind === 'start' ? 'start' : 'click', { g: kind === 'hover' ? 0.05 : kind === 'start' ? 0.5 : 0.28, rate: kind === 'hover' ? 1.5 : 1, dest: this.master }); }
  result(won) { this.#play(won ? 'won' : 'lost', { g: 0.45, vary: 0, dest: this.master }); }

  // ---------- trvalé smyčky: motor (volnoběh a zátěž), pásy, vrzání, otáčení věže ----------
  #loop(name, dest, at = Math.random()) {
    const c = this.ctx, b = this.buf[name]; if (!b) return null; const s = c.createBufferSource(), g = c.createGain(), len = LOOPS[name], from = 0.13;
    s.buffer = b; s.loop = true; if (b.duration >= len + from) { s.loopStart = from; s.loopEnd = from + len; } g.gain.value = 0; s.connect(g).connect(dest); s.start(0, from + at * Math.min(len, b.duration - from) * 0.95); return { s, g };
  }
  engine(id, cfg) {
    if (!this.ctx || this.engines.has(id)) return; const c = this.ctx, pan = c.createStereoPanner(), lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000; lp.Q.value = 0.3; lp.connect(pan).connect(this.loops);
    const k = cfg.engine >= 50 ? 'a' : 'b'; // rychloběžný šestiválec, nebo velký dvanáctiválec
    this.engines.set(id, { cfg, pan, lp, rpm: 0, k, pitch: (cfg.engine / (k === 'a' ? 66 : 39)) ** 0.5, layers: ['idle', 'mid', 'high'].map((n) => this.#loop(`${n}-${k}`, lp)), slow: this.#loop('tracks-slow', lp), fast: this.#loop('tracks-fast', lp), squeal: this.#loop('squeal', lp), turret: null });
  }
  stopEngine(id) { const e = this.engines.get(id); if (!e) return; for (const q of [...e.layers, e.slow, e.fast, e.squeal, e.turret]) q?.s.stop(); e.pan.disconnect(); this.engines.delete(id); }
  updateEngine(id, sim, pos, own, load) {
    const e = this.engines.get(id); if (!e || !this.lp) return; const t = this.ctx.currentTime, st = sim.config.stats, v = Math.abs(sim.speed), turn = Math.min(1, Math.abs(sim.yawRate) / st.turnRate), k = Math.min(1, v / st.speed * 0.8 + turn * 0.25);
    const w = this.#where(own ? null : pos, 20), vol = sim.alive && w.d < 190 ? w.g : 0, set = (q, g, r) => { if (!q) return; q.g.gain.setTargetAtTime(g * vol, t, 0.07); if (r) q.s.playbackRate.setTargetAtTime(r, t, 0.06); };
    // řazení: otáčky v rámci převodu rostou a po přeřazení spadnou
    const gear = v / st.speed * 3.2, rev = v < 0.6 ? load * 0.35 + turn * 0.35 : 0.42 + (gear % 1) * 0.4 + load * 0.16; e.rpm += (clamp(rev, 0, 1) - e.rpm) * (rev > e.rpm ? 0.05 : 0.08);
    // tři nahrávky (volnoběh, střední a vysoké otáčky) se prolínají, takže žádnou není třeba moc zrychlovat
    const R = RPM[e.k], n = R[0] + (R[2] * 1.04 - R[0]) * e.rpm, x = n < R[1] ? (n - R[0]) / (R[1] - R[0]) : 1 + Math.min(1, (n - R[1]) / (R[2] - R[1])), rough = 0.85 + e.cfg.rough * 0.2, power = (0.3 + load * 0.2 + e.rpm * 0.08) * rough;
    e.layers.forEach((q, i) => set(q, Math.cos(Math.min(1, Math.abs(x - i)) * Math.PI / 2) * power, e.pitch * n / R[i]));
    const f = clamp((v - 3) / 3.5, 0, 1), roll = clamp(v / 1.2, 0, 1), spin = v + turn * 1.6; // i při otáčení na místě se pásy hýbou
    set(e.slow, Math.sqrt(1 - f) * Math.max(roll, turn * 0.7) * 0.5, clamp(spin / 2.6, 0.35, 1.9)); set(e.fast, Math.sqrt(f) * (0.2 + clamp(v / 12, 0, 1) * 0.14), clamp(v / 8.5, 0.5, 1.6)); set(e.squeal, clamp(v / 4 + turn * 0.6, 0, 1) * (0.012 + turn * 0.075), 0.9 + k * 0.2);
    if (own) { e.turret ||= this.#loop('turret', e.lp); const dt = t - (e.t0 ?? t), a = dt > 0 ? Math.abs(Math.atan2(Math.sin(sim.turretYaw - e.ty), Math.cos(sim.turretYaw - e.ty))) / dt : 0; e.tv = (e.tv || 0) * 0.85 + (Number.isFinite(a) ? Math.min(a, 1.2) : 0) * 0.15; e.t0 = t; e.ty = sim.turretYaw; set(e.turret, clamp((e.tv - 0.03) * 0.35, 0, 0.11), 0.7 + clamp(e.tv, 0, 0.9) * 0.6); }
    else { e.pan.pan.setTargetAtTime(w.pan, t, 0.1); e.lp.frequency.setTargetAtTime(clamp(160000 / (w.d + 10), 700, 9000), t, 0.15); }
    if (own) e.lp.frequency.setTargetAtTime(3800 + load * 5000 + k * 2500, t, 0.12); // pod plynem se motor otevře
  }
  /** Vítr, déšť, cvrčci a ptáci podle mapy a počasí */
  ambient(map, cond = 'clear', fall = null) {
    if (!this.ctx) return; this.stopAmbient(); this.space(map); const t = this.ctx.currentTime, cold = map === 'zima';
    const add = (name, g) => { const q = this.#loop(name, this.loops); if (q) { q.g.gain.setTargetAtTime(g / RUN, t, 0.8); this.amb.push(q); } }; this.amb = [];
    add(cold || cond === 'storm' ? 'wind-cold' : 'wind', cond === 'storm' ? (fall === 'rain' ? 0.16 : 0.42) : map === 'udoli' ? 0.07 : 0.1); if (fall === 'rain') add('rain', 0.3); if (cond === 'night' && !cold) add('night', map === 'pevnost' ? 0.035 : 0.06); if (map === 'pristav') add('sea', cond === 'storm' ? 0.3 : 0.17);
    const call = { udoli: 'bird', hvozd: 'bird', pristav: 'gull' }[map]; if (call && (cond === 'clear' || cond === 'dusk')) this.birds = setInterval(() => { if (this.ctx.state !== 'running' || Math.random() < 0.6 || !this.lp) return; const a = Math.random() * 6.28, r = 22 + Math.random() * 45; this.#play(call, { pos: { x: this.lp.x + Math.sin(a) * r, y: this.lp.y, z: this.lp.z + Math.cos(a) * r }, ref: 20, g: 0.13, vary: 0.12 }); }, 2600);
  }
  thunder() { this.#play('shot-far', { g: 0.75, rate: 0.42, vary: 0.15, t: 0.6 + Math.random() * 2, wet: 0.8 }); }
  stopAmbient() { for (const q of this.amb || []) q.s.stop(); this.amb = null; clearInterval(this.birds); }
  stopAll() { for (const e of this.engines.values()) { for (const q of [...e.layers, e.slow, e.fast, e.squeal, e.turret]) q?.s.stop(); e.pan.disconnect(); } this.engines.clear(); this.stopAmbient(); }
}
