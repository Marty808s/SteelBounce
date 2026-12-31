// Řídicí třída: stavy hry, vykreslovací smyčka a propojení simulace s grafikou, zvukem a UI.
import * as THREE from 'three';
import { Match, TICK } from './Match.js';
import { LocalSession, OnlineSession } from '../multiplayer/Session.js';
import { SERVER_URL, cleanCode, cleanUsername, codeFromLink, loadUsername, roomLink, saveUsername } from '../multiplayer/online.js';
import { makeCommand } from '../tank/TankSim.js';
import { Post, Sharp } from '../utils/Post.js';
import { Life } from '../environment/Life.js';
import { Beacon } from '../environment/Beacon.js';
import { applyCondition, pickCondition, airOf, CONDITIONS } from '../environment/conditions.js';
import { KillCam } from '../camera/KillCam.js';
import { getMissionDef, matchOptions, evalStars } from './campaign.js';
import { getTank } from '../tank/TankRegistry.js';
import { Training, TRAINING, TRAINING_CREDITS } from './Training.js';
import { BaseView } from '../environment/BaseView.js';
import { buildMapData } from '../environment/MapData.js';
import { getMap } from '../environment/maps/index.js';
import { MapView } from '../environment/MapView.js';
import { Effects } from '../environment/Effects.js';
import { TankView, setTankDetail, getBlueprint } from '../tank/TankView.js';
import { ThirdPersonCamera } from '../camera/ThirdPersonCamera.js';
import { AudioSystem } from '../audio/AudioSystem.js';
import { Input } from './Input.js';
import { TouchControls } from './TouchControls.js';
import { SHELLS } from '../tank/TankSim.js';
import { device, watchDevice } from '../utils/device.js';
import { Showroom } from './Showroom.js';
import { Hud } from '../ui/Hud.js';
import { Menu } from '../ui/Menu.js';
import { drawTopoMap } from '../ui/mapCanvas.js';
import { forMobile, loadSettings, saveSettings } from './Settings.js';
import { QUALITY, qualityOf, adaptScale } from '../utils/quality.js';
import { autoTurn } from '../tank/autoTurn.js';
import { HitXray } from './HitXray.js';
import { getCamo } from '../progress/camos.js';
import { PlayerProfile, makeApi } from '../progress/Account.js';
import { LOGIN, secretLogin } from '../version.js';
import { allowStorage, storage } from '../utils/storage.js';
import { updateNow, watchUpdates } from '../utils/update.js';
import { startPresence } from '../multiplayer/Presence.js';
import { TankThumbs } from './TankThumbs.js';
import { clamp } from '../utils/math.js';
import { hitChance } from './hitChance.js';
import { smoked } from './smoke.js';
import { setLang, tr, inline } from '../i18n.js';

const frame = () => new Promise((r) => setTimeout(r, 30));

const NO_KEYS = new Set();
export class Game {
  constructor({ canvas, hud, menu, load }) {
    this.canvas = canvas; this.loadEl = load; this.hudEl = hud; this.checkDevice = watchDevice(() => this.settings?.controls, (on) => this.setTouch(on)); if (device.mobile) forMobile(); this.settings = loadSettings(); this.checkDevice(); setLang(this.settings.lang); load.querySelector('span').textContent = tr('Načítám');
    if (this.settings.informed) allowStorage(); // jinak se do potvrzení nic nezapisuje
    this.profile = new PlayerProfile(storage, makeApi(SERVER_URL)); if (!this.profile.owns(this.settings.tank)) this.settings.tank = 'vosa'; this.username = loadUsername(); this.online = false; this.lobbyRoom = null;
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.95;
    this.camera = new THREE.PerspectiveCamera(55, 1, 0.2, 2200); this.rig = new ThirdPersonCamera(this.camera); this.audio = new AudioSystem(); this.audio.volume = this.settings.volume; this.audio.musicVolume = this.settings.music; this.audio.wantMusic = true; this.input = new Input(canvas); this.hud = new Hud(hud); this.touch = new TouchControls(hud, this.input, () => { if (this.state === 'play') { this.audio.click('ok'); this.pause(); } }); this.setTouch(device.touch); this.topo = new Map(); this.cmd = makeCommand(); this.aim = new THREE.Vector3(); this.state = 'menu';
    this.menu = new Menu(menu, {
      settings: this.settings, sound: (k) => { this.audio.unlock(); this.audio.click(k); }, change: (k, v) => this.change(k, v), allowStorage, mapCanvas: (id) => this.mapCanvas(id), onScreen: (n) => { this.showroom?.setScreen(n); if (n !== 'tanks') this.showTank(this.settings.tank); },
      profile: this.profile, account: () => this.profile, preview: (id) => { this.showTank(id); this.showroom.narrow = this.profile.owns(id); }, thumb: (id) => this.thumbs.get(id), thumbCut: (id) => this.thumbs.cut(id),
      backup: () => this.profile.backup(), restore: (t) => { if (!this.profile.restore(t)) return false; if (!this.profile.owns(this.settings.tank)) this.change('tank', 'vosa'); this.showTank(this.settings.tank); return true; },
      tryCamo: (id, c) => this.showTank(id, getCamo(c)),
      setCamo: (id, c) => { const ok = this.profile.setCamo(id, c); if (ok) this.showTank(id); return ok; },
      resetProgress: () => { this.profile.reset(); this.change('tank', 'vosa'); },
      start: () => this.startMatch(), train: () => this.startMatch(true), mission: (id) => this.startMatch(false, getMissionDef(id)), toCampaign: () => { this.toMenu(); this.menu.open('campaign'); }, isOnline: () => !!this.online, resume: () => this.resume(), restart: () => this.online ? this.rematch() : this.startMatch(!!this.training, this.mission), quit: () => this.toMenu(), toBattle: () => { this.toMenu(); this.menu.open('battle'); }, garage: () => { this.toMenu(); this.menu.open('tanks'); },
      username: () => this.username, setUsername: (n) => (this.username = saveUsername(n)), online: (how) => this.startOnline(how), cancelOnline: () => this.cancelOnline(), lobby: (type, data) => this.lobbyRoom?.send(type, data), rematch: () => this.rematch(), roomLink,
      /** Volby zakladatele se pamatují pro příští místnost */
      roomConfig: (c) => { for (const [k, v] of Object.entries(c)) this.change({ size: 'roomSize', map: 'roomMap', coop: 'roomCoop', bots: 'roomBots', difficulty: 'roomDifficulty' }[k], v); this.lobbyRoom?.send('config', c); },
    });
    this.profile.onChange = () => { if (!this.profile.owns(this.settings.tank)) this.change('tank', 'vosa'); if (this.state === 'menu') this.menu.refresh(); };
    this.profile.onSignedOut = () => { this.profile.onChange(); if (this.state === 'menu') this.menu.open('account', { lost: true }); };
    this.input.full = this.settings.full; this.input.onUnlock = () => { if (this.state === 'play') this.pause(); }; this.input.onLock = () => { if (this.state === 'wait' && this.input.enabled) this.#run(); }; /* zámek dorazil až po výzvě ke kliknutí */ addEventListener('blur', () => setTimeout(() => { if (this.state === 'play' && !document.hasFocus()) this.pause(); }, 400));
    addEventListener('keydown', (e) => { if (e.code !== 'Escape' || e.repeat) return; 
      // Esc pauzu otevře a dalším Esc zavře. Krátká prodleva: prohlížeč umí za jedno Esc poslat puštění myši i klávesu.
      if (this.state === 'play' || this.state === 'wait') this.pause(); else if (this.state === 'pause' && this.menu.current === 'pause' && performance.now() - this.pausedAt > 350) this.resume(); });
    addEventListener('resize', () => this.resize()); /* iPhone po otočení ohlásí nový rozměr až po chvíli */ addEventListener('orientationchange', () => { for (const t of [60, 200, 450, 900]) setTimeout(() => { if (this.size !== `${innerWidth}×${innerHeight}`) this.resize(); }, t); }); document.addEventListener('visibilitychange', () => { if (document.hidden && this.state === 'play') this.pause(); });
    // myš patří v bitvě hře: když ji prohlížeč nezamkl (víc monitorů, start online bitvy bez kliknutí), zamkne ji první klik nebo klávesa
    const grab = (e) => { if (this.state === 'play' && !this.input.locked && !this.input.busy && e.code !== 'Escape') this.input.lock(e.type === 'mousedown' ? 'click' : true); }; addEventListener('mousedown', grab, true); addEventListener('keydown', grab, true);
    menu.addEventListener('pointerdown', (e) => { if (this.state === 'menu' && !e.target.closest('button,section,.maps')) { this.showroom.drag = { x: e.clientX }; } });
    addEventListener('pointermove', (e) => { const d = this.showroom?.drag; if (d) { this.showroom.yaw -= (e.clientX - d.x) * 0.006; d.x = e.clientX; } }); addEventListener('pointerup', () => { if (this.showroom) this.showroom.drag = null; });
    // na displeji se bitva zastaví, když hráč opustí celou obrazovku (gesto zpět) nebo otočí telefon na výšku
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && this.input.touch && this.state === 'play') this.pause(); });
    this.tall = matchMedia('(orientation: portrait) and (max-width: 700px)'); this.tall.addEventListener?.('change', () => { if (this.tall.matches && this.input.touch && this.state === 'play') this.pause(); });
    this.turnEl = document.createElement('div'); this.turnEl.className = 'turn'; this.turnEl.addEventListener('click', () => this.input.fill()); document.body.append(this.turnEl); this.turnText();
    this.resize();
  }
  /** Přepnutí mezi myší a dotykem, i uprostřed hry */
  setTouch(on) { if (!this.input) return; this.input.touch = on; this.input.clear(); if (this.state === 'menu' && this.menu?.current === 'settings') this.menu.redraw(); }
  turnText() { if (this.turnEl) this.turnEl.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true"><rect x="15" y="6" width="18" height="32" rx="3"/><path d="M6 30a20 20 0 0 0 12 14M18 44l-6 0M18 44l0-6"/></svg><b>${tr('Otočte telefon na šířku')}</b><span>${tr('Když se obraz neotočí, vypněte v telefonu zámek otáčení.')}</span>`; }
  async init() {
    await Promise.race([Promise.all([document.fonts.load('800 40px "Sofia Sans Extra Condensed Variable"', 'Ažř'), document.fonts.load('500 16px "Sofia Sans Variable"', 'Ažř')]), new Promise((r) => setTimeout(r, 1500))]).catch(() => {});
    await frame(); this.showroom = new Showroom(this.renderer, this.camera, QUALITY[this.settings.quality]); this.showTank(this.settings.tank); this.thumbs = new TankThumbs(this.renderer); { const code = codeFromLink(), go = () => { this.menu.root_('main'); if (code) this.menu.open('online', { code }); else if (secretLogin()) this.menu.open('account'); else if (location.hash === '#online') { history.replaceState(history.state, '', location.pathname); this.menu.open('online'); } }; if (code) this.menu.roomCode = code; if (this.settings.informed) go(); else this.menu.root_('welcome', go); } this.loadEl.hidden = true; this.profile.refresh(); startPresence(this.profile.api, (l) => this.menu.setLive(l), () => this.state === 'menu'); watchUpdates({ ready: () => this.state === 'menu' && this.menu.current === 'main' && this.settings.informed, before: () => this.profile.flush(), show: () => this.menu.updating() }); if (device.mobile) setTimeout(() => this.audio.preload(), 5000); /* telefon by se na zvucích zasekl zrovna při otáčení na šířku */ else this.audio.preload(); this.last = performance.now(); this.renderer.setAnimationLoop((t) => this.tick(t));
  }
  showTank(id, camo = this.profile.camo(id)) { this.showroom?.setTank(id, camo); }
  mapCanvas(id) { if (!this.topo.has(id)) this.topo.set(id, drawTopoMap(buildMapData(getMap(id)))); return this.topo.get(id); }
  change(k, v) { this.settings[k] = v; saveSettings(this.settings); if (k === 'volume') this.audio.setVolume(v); if (k === 'music') this.audio.setMusic(v); if (k === 'tank') this.showTank(v); if (k === 'fov') this.rig.baseFov = v; if (k === 'quality') this.resize(); if (k === 'lang') { setLang(v); this.turnText(); } if (k === 'controls') this.checkDevice(); if (k === 'full') { this.input.full = v; this.input.refused = 0; } if ((k === 'view' || k === 'near') && this.match) { clearTimeout(this.reachT); this.reachT = setTimeout(() => { if (!this.match) return; this.mapView.setReach(qualityOf(this.settings)); this.redraw = true; }, 250); } }
  resize() {
    this.size = `${innerWidth}×${innerHeight}`;
    const q = QUALITY[this.settings.quality], k = q.sharp || q.post ? 1 : this.adapt?.scale || 1; setTankDetail(q.detail); this.showroom?.refresh(q); if (this.showroom && this.showroom.rich !== !!q.detail) { this.showroom.rich = !!q.detail; this.showroom.key = null; this.showTank(this.settings.tank); }
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q.pixel) * k); this.renderer.setSize(innerWidth, innerHeight, false); this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix(); this.hud?.resize(); this.xray?.hide(); this.hud?.xray(null); this.redraw = true;
  }

  /** Vykreslí scénu; na vysoké kvalitě se září a stíny v koutech */
  draw(scene) {
    const q = QUALITY[this.settings.quality], full = !!q.post && this.settings.glow, kind = full ? (q.ultra ? 'ultra' : 'full') : q.sharp || q.post ? 'sharp' : null;
    if (this.postKind !== kind) { this.post?.dispose(); this.post = !kind ? null : kind === 'sharp' ? new Sharp(this.renderer) : new Post(this.renderer, kind === 'ultra'); this.postKind = kind; this.adapt = null; }
    if (this.post) { this.post.render(scene, this.camera, kind === 'ultra' ? this.airContext(scene) : null); this.drawn = this.post.info; } else { this.renderer.render(scene, this.camera); this.drawn = this.renderer.info.render; }
  }
  /** Co potřebují efekty kvality Ultra o scéně vědět */
  airContext(scene) {
    const now = performance.now() / 1000, dt = Math.min(0.1, now - (this.airT || now)); this.airT = now; const x = { time: now % 5000, dt, fog: scene.fog };
    if (scene === this.showroom.scene) { const r = this.showroom.r; return { ...x, sky: this.showroom.sky, air: this.showroom.air, dof: { f: r, range: 6, k: 0.0035 } }; }
    const k = this.killcam, c = this.camera; return { ...x, sky: this.mapView.sky, air: this.air, sharp: [this.match.player, ...this.match.tanks.filter((t) => t !== this.match.player && t.pos.distanceTo(c.position) < 90).sort((a, b) => a.pos.distanceToSquared(c.position) - b.pos.distanceToSquared(c.position)).slice(0, 5)], blur: this.settings.motion && this.state === 'play' && !this.rig.sniper && !k, rings: this.fx.rings, dof: k ? { f: c.position.distanceTo(k.b), range: 3.5, k: 0.014 * clamp((k.t - 1.4) / 1.4, 0, 1) + 1e-6 } : null };
  }
  // ---------- zápas ----------
  /** training = výcvik s pevnou mapou, tankem a jasným počasím */
  async startMatch(training = false, mission = null) {
    const T = training ? TRAINING : null, M = this.mission = training ? null : mission, set = this.settings, s = T ? { ...set, map: T.map, tank: T.tank, enemies: 0, allies: 0, mode: 'training', weather: 'clear' } : M ? { ...set, map: M.map, weather: M.weather, difficulty: M.difficulty, mode: M.mode } : set, def = applyCondition(getMap(s.map), pickCondition(s.weather)); this.audio.unlock(); this.input.enabled = false; this.state = 'load'; this.menu.hide(); this.hudEl.hidden = true; this.loadEl.querySelector('b').textContent = T ? tr('Výcvik') : M ? tr(M.name) : def.condition === 'clear' ? tr(def.name) : `${tr(def.name)}: ${inline(tr(CONDITIONS[def.condition].name))}`; this.loadEl.querySelector('span').textContent = M ? tr(M.task) : tr('Připravuji bojiště'); this.audio.music(false); this.loadEl.hidden = false;
    const locking = this.input.wantsFull ? this.input.fill().then((f) => !f && this.input.lock()) : this.input.lock(); await frame(); this.disposeMatch(); const q = qualityOf(s), topo = this.mapCanvas(s.map); await frame();
    const data = buildMapData(def); this.session = new LocalSession({ map: data, humans: [{ id: 'player', tank: s.tank, upgrades: T ? {} : this.profile.data.tanks[s.tank]?.up }], base: T ? T.base : undefined, enemies: s.enemies, allies: s.allies, mode: s.mode, difficulty: this.played = s.difficulty, seed: (Math.random() * 1e9) | 0, ...(M ? matchOptions(M) : {}) }); const m = this.match = this.session.match; this.training = null; if (!T) this.profile.startBattle({ tank: s.tank, difficulty: s.difficulty, mission: M?.id ?? null }); if (T) { m.player.spawn(...T.start, m.world); this.training = new Training(m); this.trainYaw = null; }
    this.scene = new THREE.Scene(); this.renderer.toneMappingExposure = def.look.exposure; this.mapView = new MapView(this.scene, this.renderer, data, q); await frame(); this.fx = new Effects(this.scene, data, q, this.mapView.trace, this.mapView.terrain); this.air = airOf(def, data.field); this.life = new Life(this.scene, data, this.fx, q); this.mapView.buildings.onShatter = (o, d) => { if (!this.fx) return; for (const t of [6, 13, 20]) this.fx.collapse({ x: o.x + d[0] * t, y: o.y - 1, z: o.z + d[1] * t }); this.audio.collapse(o); this.rig.shake = 0.7; }; this.baseView = m.base && new BaseView(this.scene, m.base, data.field); const spot = this.training?.goal || (m.rules?.goal?.place && m.rules.goal); this.beacon = spot ? new Beacon(this.scene, data.field) : null; this.beacon?.set(spot); this.bolt = def.look.fall === 'rain' ? 6 : 0; this.envI = this.scene.environmentIntensity; this.cmd.shell = 0; this.views = new Map();
    this.def = def; this.data = data; this.number = 101; for (const t of m.tanks) this.addView(t); if (m.rules) for (const c of m.kinds()) { getBlueprint(c); await frame(); } // tanky, které dorazí později, se vyrobí už teď
    this.camera.clearViewOffset(); this.camera.fov = s.fov; this.camera.updateProjectionMatrix(); this.rig.baseFov = s.fov; this.rig.reset(m.player.yaw); this.rig.update(0.016, m.player, this.views.get(m.playerId), m.world); this.mapView.update(0.016, this.camera, this.rig.focus); await this.renderer.compileAsync(this.scene, this.camera).catch(() => {}); this.draw(this.scene);
    await Promise.race([this.audio.ready, new Promise((r) => setTimeout(r, 4000))]); // zvuky se dekódují při prvním kliknutí
    this.hud.start(m, topo, this.training, { mission: M, crew: this.settings.crew }); this.hud.resize(); for (const t of m.tanks) this.audio.engine(t.id, t.config.sound); this.audio.ambient(def.id, def.condition, def.look.fall); this.audio.pause(false); this.gun = { point: new THREE.Vector3(), dist: 100, chance: null }; this.endT = 0; this.wasReload = 0; await locking; this.input.clear(); this.input.enabled = true; this.loadEl.hidden = true; this.hudEl.hidden = false; this.state = 'play'; this.last = performance.now();
    if (!this.input.active) this.waitClick();
  }
  /** Podoba tanku; volá se i pro ty, kteří přijedou během bitvy */
  addView(t) {
    const k = t.config.scale || 1, n = String(t.team ? 200 + (this.number += 7) % 700 : (this.number += 3)), v = new TankView(k > 1 ? getTank(t.config.id) : t.config, { number: k > 1 ? '' : n, enemy: t.team !== this.match.player.team, camo: t.id === this.match.playerId ? this.profile.camo(t.config.id) : null }); v.k = k; v.group.scale.setScalar(k);
    v.setGround(this.data); if (this.def.look.night) v.headlights(t.id === this.match.playerId); this.scene.add(v.group); this.views.set(t.id, v); v.sync(t, 1, 0); return v;
  }
  /** how: {} = rychlá hra, { invite: true } = nová místnost, { code } = do místnosti kamaráda */
  async startOnline(how = {}) {
    const name = this.profile.name || cleanUsername(this.username), S = this.settings, code = cleanCode(how.code);
    if (name.length < 2) { this.menu.open('online'); return; }
    this.disposeMatch(); this.audio.unlock(); this.input.enabled = false; this.state = 'load'; this.menu.hide(); this.hudEl.hidden = true; this.loadEl.querySelector('b').textContent = tr('Online hra'); this.loadEl.querySelector('span').textContent = tr('Připojuji se k serveru'); this.loadEl.hidden = false;
    let room;
    try {
      this.cancelOnline(false); if (this.settings.informed && !code && await updateNow()) return; // se starou verzí by server nepustil
      await this.profile.flush(); room = await OnlineSession.connect({ name, token: this.profile.token, tz: this.profile.tz, tank: S.tank, size: S.teamSize, code, invite: how.invite ? { size: S.roomSize, map: S.roomMap, coop: S.roomCoop, bots: S.roomBots, difficulty: S.roomDifficulty } : null });
    } catch (e) {
      const gone = code && (e.code === 522 || e.code === 525 || /not found|locked|expired/i.test(e.message || ''));
      if (/vypršelo/.test(e.message || '')) { this.profile.refresh(); this.#onlineError('Přihlášení vypršelo. Přihlaste se znovu.'); return; }
      if (/patří hráči/.test(e.message || '')) { this.#onlineError(LOGIN ? 'Tohle jméno patří hráči s účtem. Zvolte jiné, nebo se přihlaste.' : 'Tohle jméno už někdo má. Zkuste jiné.'); return; }
      if (/v garáži nemáte/.test(e.message || '')) { this.profile.refresh(); this.#onlineError('Tenhle tank v garáži nemáte.'); return; }
      this.#onlineError(gone ? 'Místnost s tímhle kódem není, je plná, nebo se v ní právě hraje.' : /novější verzi/.test(e.message || '') ? 'Server má novější verzi hry. Obnovte stránku klávesami Ctrl+F5.' : e.message || 'Server není dostupný'); return;
    }
    await this.#wait(room);
  }
  #onlineError(error) { this.cancelOnline(false); this.state = 'menu'; this.loadEl.hidden = true; this.audio.music(true); this.menu.root_('online', { error }); }
  /** Čekárna: ukazuje se, dokud server nespustí bitvu. Po bitvě se sem hráči vracejí na odvetu. */
  async #wait(room) {
    this.lobbyRoom = room; this.state = 'menu'; this.loadEl.hidden = true; this.lobbyKey = null; room.send('ready');
    try {
      await new Promise((resolve, reject) => {
        const off = () => { room.onStateChange.remove(change); room.onLeave.remove(lost); room.onDrop.remove(lost); };
        const change = () => { if (this.lobbyRoom !== room) { off(); return; } if (room.state.phase === 'running') { off(); resolve(); } else this.#showLobby(room); }, lost = () => { off(); if (this.lobbyRoom === room) reject(new Error('Spojení se serverem skončilo.')); };
        room.onStateChange(change); room.onLeave(lost); room.onDrop(lost); change();
      });
      await this.#bootOnline(room);
    } catch (e) { console.warn(e); this.#onlineError(e.message); }
  }
  /** Zpět do stejné místnosti po bitvě */
  rematch() { const room = this.session?.room; if (!this.online || !room || this.state !== 'result') return; this.disposeMatch(true); this.online = false; this.audio.music(true); this.renderer.toneMappingExposure = 0.95; this.#wait(room); }
  #showLobby(room) {
    const s = room.state, players = [...(s.players?.values?.() || [])].filter((p) => !p.bot).map((p) => ({ name: p.name, team: p.team, tank: p.tank, me: p.id === room.sessionId, host: p.id === s.host, ready: p.ready }));
    const d = { mapId: s.mapId, players, wait: s.countdown, fill: s.wait, size: s.size, invite: s.invite, code: s.code, coop: s.coop, bots: s.bots, difficulty: s.difficulty, mapChoice: s.mapChoice, host: s.host === room.sessionId, ended: s.phase === 'ended' }, key = JSON.stringify({ ...d, wait: d.wait > 0, fill: 0 });
    if (this.menu.current !== 'lobby' || this.lobbyKey !== key) { this.lobbyKey = key; this.menu.root_('lobby', d); } else this.menu.lobbyWait(d);
  }
  async #bootOnline(room) {
    const info = OnlineSession.createMatch(room), set = this.settings, def = getMap(info.mapId); this.online = true; this.mission = null; this.played = null; this.audio.music(false); this.input.enabled = false; this.state = 'load'; this.menu.hide(); this.hudEl.hidden = true; this.loadEl.querySelector('b').textContent = tr(def.name); this.loadEl.querySelector('span').textContent = tr('Připravuji bojiště'); this.loadEl.hidden = false;
    const locking = this.input.wantsFull ? this.input.fill().then((f) => !f && this.input.lock()) : this.input.lock(); await frame(); this.disposeMatch(); const q = qualityOf(set), topo = this.mapCanvas(info.mapId); await frame();
    const data = buildMapData(def); const match = new Match({ map: data, humans: info.humans, enemies: 0, allies: 0, mode: 'pvp', seed: info.seed }); this.session = new OnlineSession(room, match); this.session.onLost = () => { this.toMenu(); this.menu.root_('online', { error: tr('Spojení se serverem skončilo.') }); }; this.lobbyRoom = null; const m = this.match = this.session.match; this.training = null;
    this.scene = new THREE.Scene(); this.renderer.toneMappingExposure = def.look.exposure; this.mapView = new MapView(this.scene, this.renderer, data, q); await frame(); this.fx = new Effects(this.scene, data, q, this.mapView.trace, this.mapView.terrain); this.air = airOf(def, data.field); this.life = new Life(this.scene, data, this.fx, q); this.mapView.buildings.onShatter = (o, d) => { if (!this.fx) return; for (const t of [6, 13, 20]) this.fx.collapse({ x: o.x + d[0] * t, y: o.y - 1, z: o.z + d[1] * t }); this.audio.collapse(o); this.rig.shake = 0.7; }; this.baseView = null; this.beacon = null; this.bolt = 0; this.envI = this.scene.environmentIntensity; this.cmd.shell = 0; this.views = new Map();
    this.def = def; this.data = data; this.number = 101; for (const t of m.tanks) this.addView(t);
    this.camera.clearViewOffset(); this.camera.fov = set.fov; this.camera.updateProjectionMatrix(); this.rig.baseFov = set.fov; this.rig.reset(m.player.yaw); this.rig.update(0.016, m.player, this.views.get(m.playerId), m.world); this.mapView.update(0.016, this.camera, this.rig.focus); await this.renderer.compileAsync(this.scene, this.camera).catch(() => {}); this.draw(this.scene);
    await Promise.race([this.audio.ready, new Promise((r) => setTimeout(r, 4000))]);
    this.hud.start(m, topo, this.training, { crew: this.settings.crew, online: true }); this.hud.resize(); for (const t of m.tanks) this.audio.engine(t.id, t.config.sound); this.audio.ambient(def.id, def.condition, def.look.fall); this.audio.pause(false); this.gun = { point: new THREE.Vector3(), dist: 100, chance: null }; this.endT = 0; this.wasReload = 0; await locking; this.input.clear(); this.input.enabled = true; this.loadEl.hidden = true; this.hudEl.hidden = false; this.state = 'play'; this.last = performance.now();
    if (!this.input.active) this.waitClick();
  }
  cancelOnline(toMenu = true) { if (this.lobbyRoom) { this.lobbyRoom.leave(); this.lobbyRoom = null; } if (toMenu) { this.state = 'menu'; this.menu.root_('main'); } }
  /** Prohlížeč vyžaduje pro uzamčení myši kliknutí */
  waitClick() { this.state = 'wait'; this.redraw = true; this.menu.root_('ready', { stuck: this.input.tries >= 2 }); this.menu.root.onclick = async () => { this.menu.root.onclick = null; if (this.state === 'wait') this.#go(); }; }
  /** Hra se rozběhne hned a na schování kurzoru nečeká: po Esc ho prohlížeč vteřinu odmítá a občas neodpoví vůbec. Kdyby to nevyšlo, zkusí to každý další klik nebo klávesa. */
  #go() {
    if (!this.input.wantsFull) return this.#run(); this.menu.root.onclick = null;
    this.input.fill().then((f) => { if (this.state !== 'wait' && this.state !== 'pause') return; if (f && !this.input.touch) this.waitClick(); else this.#run(); });
  }
  #run() { this.menu.root.onclick = null; this.menu.hide(); this.input.clear(); this.audio.pause(false); this.state = 'play'; this.last = performance.now(); this.input.lock('click'); }
  /** Online se svět zastavit nedá: menu se otevře přes hru, která běží dál, jen tank stojí bez povelů */
  pause() { this.state = 'pause'; this.pausedAt = performance.now(); this.menu.root.onclick = null; this.session.halt?.(); this.input.release(); if (!this.online) this.audio.pause(true); this.menu.root_('pause'); }
  resume() { if (this.state === 'pause') this.#go(); }
  async finish() {
    if (this.training) { this.state = 'result'; this.input.enabled = false; this.input.release(); this.hudEl.hidden = true; this.audio.stopAll(); this.audio.result(true); this.menu.root_('trained', this.profile.finishTraining(TRAINING_CREDITS)); this.audio.music(true); return; }
    this.endKillCam(); this.state = 'result'; this.input.enabled = false; this.input.release(); const m = this.match; this.hudEl.hidden = true; this.audio.stopAll(); this.audio.result(m.state === 'won'); const M = this.mission, P = this.profile, S = this.session, stars = M ? evalStars(M, m) : 0; setTimeout(() => { if (this.state === 'result') this.audio.music(true); }, 3500);
    const paid = this.online && P.token ? await Promise.race([S.paid, new Promise((r) => setTimeout(r, 4000))]) : null; if (this.state !== 'result' || this.match !== m) { P.refresh(); return; }
    const { reward, mission } = paid ? { reward: P.adoptOnline(paid), mission: null } : P.finishBattle(m.player.config.id, { stats: m.player.stats, state: m.state, reason: m.reason, hp: m.player.alive ? m.player.hp / m.player.maxHp : 0, difficulty: this.played }, M, stars); if (this.online && P.token && !paid) P.refresh();
    this.menu.root_('result', { mission: M && { def: M, ...mission }, mode: m.mode, wave: m.rules?.wave, online: this.online, reward, tank: m.player.config, state: m.state, reason: m.reason, stats: m.player.stats, time: m.time, kills: m.player.stats.kills, foes: this.online ? m.tanks.filter((t) => t.team !== m.player.team).length : m.foesTotal }); }
  startKillCam() {
    const p = this.match.player, d = p.death; if (!d || d.splash || d.arc || d.from.distanceTo(d.pos) < 6) return false;
    d.dir = d.pos.clone().sub(d.from).normalize(); this.fx.clearSmoke(); this.killcam = new KillCam(this.scene, this.match.world, { ...d, pen: d.shell === 'ap' }, p, this.views.get(p.id), this.profile.camo(p.config.id)); return true;
  }
  endKillCam() { this.killcam?.dispose(); this.killcam = null; this.hud.kill(null); }
  toMenu() { if (this.online) this.profile.refresh(); this.cancelOnline(false); this.disposeMatch(); this.online = false; this.input.enabled = false; this.input.release(); this.hudEl.hidden = true; this.renderer.toneMappingExposure = 0.95; this.state = 'menu'; this.audio.music(true); this.menu.root_('main'); }
  disposeMatch(keepRoom = false) {
    if (!this.match) return; this.xray?.hide(); this.session?.dispose(keepRoom); this.audio.stopAll(); this.views.forEach((v) => v.dispose()); this.mapView.dispose(); this.baseView?.dispose(); this.baseView = null; this.beacon?.dispose(); this.beacon = null; this.endKillCam(); this.fx.dispose(); this.life.dispose(); const keep = new Set();
    this.scene.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.geometry && !keep.has(o.geometry)) { keep.add(o.geometry); o.geometry.dispose(); } }); this.renderer.renderLists.dispose(); this.scene = this.match = this.session = null;
  }

  // ---------- smyčka ----------
  tick(now) {
    const dt = clamp((now - this.last) / 1000, 0, 0.1); this.last = now; this.fpsN = (this.fpsN || 0) + 1; this.fpsT = (this.fpsT || 0) + dt; if (this.fpsT > 0.5) { this.fps = Math.round(this.fpsN / this.fpsT); this.fpsN = this.fpsT = 0; if (this.post && this.state === 'play') this.post.scale = adaptScale(this.adapt ||= { scale: 1 }, this.fps, this.post.ultra ? this.post.maxScale : 1); else if (this.state === 'play') { const was = (this.adapt ||= { scale: 1 }).scale; if (adaptScale(this.adapt, this.fps) !== was) this.resize(); } }
    if (this.state === 'menu') { this.showroom.update(dt, innerWidth / innerHeight); this.draw(this.showroom.scene); } else if (this.scene && this.state !== 'load') { if (this.state === 'play' && this.input.loose(dt)) { this.session.halt?.(); if (!this.online) this.audio.pause(true); this.waitClick(); } /* myš není zamčená: radši výzva než kurzor na druhém monitoru */ if (this.state === 'play') this.play(dt); else if (this.online && this.session && (this.state === 'pause' || this.state === 'wait')) this.play(dt, true); else if (this.state === 'result') this.render(dt * 0.4, true); else if (this.redraw) { this.redraw = false; this.draw(this.scene); } } // v pauze stačí poslední snímek
  }
  /** idle = hráč je v menu online bitvy, klávesy a myš nepatří tanku */
  play(dt, idle = false) {
    const I = this.input, K = idle ? NO_KEYS : I.keys, m = this.match, p = m.player, c = this.cmd; I.edge(dt); const i = idle ? (I.take(), { dx: 0, dy: 0, wheel: 0, clicked: false, pressed: NO_KEYS }) : I.take(); this.rig.look(i.dx, i.dy, this.settings.sensitivity, this.settings.invertY); if (i.wheel) this.rig.wheel(Math.sign(i.wheel)); if ((i.pressed.has('ShiftLeft') || i.pressed.has('Mouse2')) && p.alive) this.rig.toggleSniper(); if (i.pressed.has('TouchZoom')) this.rig.cycleZoom();
    const ax = (a, b) => (K.has(a) || K.has(b) ? 1 : 0); c.throttle = ax('KeyW', 'ArrowUp') - ax('KeyS', 'ArrowDown') || (idle ? 0 : I.stick.throttle); c.steer = ax('KeyA', 'ArrowLeft') - ax('KeyD', 'ArrowRight') || (idle ? 0 : I.stick.steer); c.brake = K.has('Space'); c.fire = !idle && (I.fire || !!i.clicked || (I.touch && K.has('Enter'))); c.repair = i.pressed.has('KeyR'); c.smoke = i.pressed.has('KeyF'); if (this.online && i.pressed.has('KeyT')) { this.hud.radio(!this.hud.radioOn); this.audio.click('ok'); } this.hud.board(K.has('Tab'), dt);
    if (this.hud.radioOn) { const k = [1, 2, 3, 4, 5, 6].find((q) => i.pressed.has(`Digit${q}`) || i.pressed.has(`Numpad${q}`)); if (k) { this.session.room.send('say', k - 1); this.hud.radio(false); } } // otevřený seznam zpráv si čísla bere pro sebe
    else { if (i.pressed.has('Digit1') || i.pressed.has('Numpad1')) c.shell = 0; if (i.pressed.has('Digit2') || i.pressed.has('Numpad2')) c.shell = 1; } for (const [key, o] of [['KeyQ', 'follow'], ['KeyE', 'attack'], ['KeyC', 'hold']]) if (i.pressed.has(key) && p.alive && m.state === 'running') this.command(o); c.aim = this.aim; c.flat = !!p.config.gun.arc && !this.rig.sky; /* dělostřelectvo: shora obloukem, z běžného pohledu rovně */ if (!idle && this.settings.follow && !this.hud.radioOn) c.steer = autoTurn(p, c, this.follow ||= {}); this.session.sendCommand(c); this.session.update(dt); this.render(dt, false);
    if (this.wasReload > 0 && p.reload <= 0 && p.alive) this.audio.reloaded(); this.wasReload = p.reload; if (m.state !== 'running') {
      const was = this.endT; this.endT += dt; if (this.rig.sniper) this.rig.toggleSniper();
      // porážka: po chvíli záběr na střelce a vysvětlení, co se stalo
      if (m.reason === 'dead' && was < 1.3 && this.endT >= 1.3) { this.startKillCam(); if (p.death) this.hud.kill(p.death, m); this.deathT = this.killcam || p.death ? 1.3 + (this.killcam ? 6.5 : 5) : 3.2; }
      const skip = this.endT > 2.2 && (i.clicked || i.tapped || i.pressed.has('Space') || i.pressed.has('Enter')); if (skip || this.endT > (m.reason === 'dead' ? this.deathT || 3.2 : this.training ? 1.6 : 3.2)) this.finish();
    }
  }
  /** Povel spojencům. Stejná klávesa podruhé ho zruší. */
  command(o) {
    const m = this.match, on = m.orderType === o && m.time < m.orderUntil; if (on) { m.order('free'); return; }
    let target = null; if (o === 'attack') { const d = new THREE.Vector3(), f = this.rig.dir; let best = 0.985; for (const t of m.tanks) { if (!t.alive || t.team === 0 || !(this.hud.isSpotted(t) || t.marked)) continue; d.copy(t.pos).sub(this.camera.position).normalize(); const k = d.dot(f); if (k > best) { best = k; target = t; } } }
    const at = o === 'hold' ? m.player.pos : target ? target.pos : this.aim; m.order(o, { x: at.x, z: at.z, target });
  }
  /** Vyřazený hráč online sleduje spoluhráče, dokud jeho tým bojuje */
  watched(dt) {
    const m = this.match, p = m.player; if (!m.pvp || p.alive || m.state !== 'running') { this.watchT = 0; return p; }
    this.watchT = (this.watchT || 0) + dt; return (this.watchT > 2.5 && m.tanks.find((t) => t.alive && t.team === p.team)) || p;
  }
  render(dt, quiet) {
    const m = this.match, p = m.player, cam = this.camera, a = this.session.alpha; for (const t of m.tanks) if (!this.views.has(t.id)) { this.addView(t); this.audio.engine(t.id, t.config.sound); } if (quiet) { for (const t of m.tanks) { t.speed = 0; } }
    for (const t of m.tanks) this.views.get(t.id).sync(t, a, dt); const pv = this.views.get(p.id), w = this.watched(dt); this.rig.update(dt, w, this.views.get(w.id), m.world); this.killcam?.update(dt, cam); if (!this.killcam) pv.setVisible(!this.rig.sniper || this.rig.sky); if (!quiet) for (const t of m.tanks) if (t.team !== p.team) this.views.get(t.id).setVisible(!this.rig.sky || !t.alive || t.marked || this.hud.isSpotted(t)); if (!quiet) { this.rig.aimPoint(m, p, this.aim, (t) => this.hud.isSpotted(t), (t) => t.alive && smoked(m.clouds, m.time, p.pos, t.pos)); this.traceGun(p); }
    this.lis ||= { r: new THREE.Vector3() }; this.lis.r.set(1, 0, 0).applyQuaternion(cam.quaternion); if (!quiet) this.audio.listener(cam.position, this.lis.r); this.events();
    this.detailK = (QUALITY[this.settings.quality].detail || 1) / (this.settings.view || 1); for (const t of m.tanks) { const d = t.pos.distanceTo(cam.position); this.views.get(t.id).lod(d * cam.fov / 55 * (this.post?.scale < 1 ? 1.7 : 1) * this.detailK); /* když FPS klesají, ubírají se detaily dřív */ if (!quiet) { this.fx.tankTrail(t, dt, d); if (d < 320) { const v = this.views.get(t.id), g = v.bp.gear; this.fx.trackMarks(t, v.k > 1 ? (v.wide ||= { trackX: g.trackX * v.k, trackWidth: g.trackWidth * v.k }) : g); } this.audio.updateEngine(t.id, t, t.pos, t === p, t === p ? Math.abs(this.cmd.throttle) : Math.min(1, Math.abs(t.speed) / 4)); if (d < 160) this.fx.damaged(t, dt); } }
    for (const v of this.views.values()) if (v.dead) { // odhozená věž kouří, dokud nedopadne
      const w = this.lis.r; if (v.fly?.far) { v.turret.getWorldPosition(w); this.fx.smoke(w.x, w.y, w.z, 1, { tone: 0.12, s0: 0.8, s1: 2.6, life: 1.6, a: 0.6, spread: 0.2, up: 0.4 }); this.fx.flames(w.x, w.y, w.z, 0.4, 0.7); } else if (v.landed && !v.landed.done) { v.landed.done = true; const q = v.landed.pos; this.fx.dirt(q.x, q.y - 0.5, q.z, 14, { up: 2.2, v: 3.4, s1: 3, a: 0.6 }); this.fx.sparks(q.x, q.y - 0.4, q.z, 10, { x: 0, y: 1, z: 0 }, 6); } }
    this.baseView?.update(dt);
    if (this.bolt) { this.bolt -= dt; if (this.bolt < 0.16) this.scene.environmentIntensity = this.envI * (this.bolt > 0.1 || (this.bolt < 0.06 && this.bolt > 0) ? 4.5 : 1); if (this.bolt <= 0) { this.scene.environmentIntensity = this.envI; this.bolt = 9 + Math.random() * 16; if (!quiet) this.audio.thunder(); } } // blesk a hrom
    this.mapView.vegetation.flatten(m.tanks.filter((t) => t.alive && t.modules.track > 0).sort((x, y) => x.pos.distanceToSquared(cam.position) - y.pos.distanceToSquared(cam.position)).slice(0, 4).map((t) => { const l = t.config.dims.length * 0.42 + 2, w = t.brokenSide * t.config.dims.width * 0.4, s = Math.sin(t.yaw), c = Math.cos(t.yaw); return { x: t.pos.x - s * l + c * w, z: t.pos.z - c * l - s * w, r: 2.9 }; }));
    if (p.alive) this.audio.flyby(m.projectiles, dt, p.pos, p.id); this.life.update(dt, cam.position); if (!quiet) this.fx.veil(m.clouds, m.time, dt); this.fx.update(dt, cam.position, m.projectiles, a); this.focus ||= new THREE.Vector3(); this.focus.copy(this.rig.focus).addScaledVector(this.rig.dir, this.rig.sniper ? Math.min(this.rig.aimDist || 60, 140) : 28); this.focus.y = this.rig.focus.y; if (this.killcam) this.focus.copy(this.killcam.b); if (this.rig.sky) this.focus.copy(this.rig.target); this.mapView.update(dt, cam, this.focus); this.mapView.vegetation.setGrassVisible(!this.rig.sniper || this.rig.zoom < 2, !this.rig.sky);
    if (!quiet) this.hud.notice(this.session.offline ? tr('Spojení vypadlo, připojuji zpět') : this.watchT > 2.5 ? tr('Jste vyřazeni, váš tým ještě bojuje') : !this.input.active && !this.input.busy && this.state === 'play' ? tr('Klikněte, ať myš neuteče z okna') : '');
    this.beacon?.update(dt, p.pos); if (!quiet) this.touch.sync(p, this.rig, SHELLS); if (!quiet) this.hud.update(dt, { cam, rig: this.rig, aim: { dist: this.rig.aimDist }, gun: this.gun, fps: this.settings.fps ? `${this.fps || 0} fps` : '' }); this.draw(this.scene);
    if (this.xray?.on) { if (this.killcam) { this.xray.hide(); this.hud.xray(null); } else if (this.xray.update(dt)) this.xray.render(this.xrayBox); else this.hud.xray(null); } // rentgen zásahu přes hotový obraz
  }
  train(events) {
    const T = this.training, y = this.rig.yaw; if (this.trainYaw != null) T.look(Math.atan2(Math.sin(y - this.trainYaw), Math.cos(y - this.trainYaw))); this.trainYaw = y;
    if (T.update(TICK, events)) { this.audio.click('start'); this.beacon.set(T.goal); } this.hud.task(T);
  }
  /** Kam skutečně míří hlaveň: balistická dráha + odhad průstřelu */
  traceGun(p) {
    const m = this.match, o = p.gunPivot(new THREE.Vector3()), v = p.gunDirection(new THREE.Vector3()).multiplyScalar(p.shellSpeed), d = new THREE.Vector3(), g = this.gun, start = o.clone(), dt = 0.12, arc = p.lobs; let sky = null, pass = null, hitAny = false; const side = arc ? 0 : start.distanceTo(this.aim), way = v.clone().normalize(); g.block = null; g.chance = null; g.under = null;
    for (let i = 0; i < (arc ? 110 : 22); i++) {
      v.y -= p.shellGravity * dt * (i ? 1 : 0.5); const l = v.length() * dt; d.copy(v).normalize(); const h = m.world.collision.raycast(o, d, l, { trees: 'ignore', thin: 'ignore', step: 2 }); let t = h.type ? h.t : Infinity, hit = null; for (const k of m.tanks) { if (k === p || k.pos.distanceToSquared(o) > (l + 9) ** 2) continue; const q = k.intersect(o, d, Math.min(l, t)); if (q && q.t < t) { t = q.t; hit = { k, q }; } }
      if (side && !pass) { const far = start.distanceTo(o), to = far + Math.min(l, t); if (this.rig.near && to >= side && !(hit && to < side + 8)) pass = o.clone().addScaledVector(d, side - far); }
      if (t < Infinity) { hitAny = true; o.addScaledVector(d, t); const got = start.distanceTo(o); if (!arc && !hit && !pass && got < side * 0.85 - 2) { g.block = o.clone(); pass = this.#along(start, way, p, side); } if (hit && hit.k.alive && hit.k.team !== p.team && !smoked(m.clouds, m.time, p.pos, hit.k.pos)) { /* barva kruhu neprozradí tank za kouřem */ g.chance = hitChance(p, hit.k, hit.q, o, d, start.distanceTo(o)); } break; }
      const far = start.distanceTo(o); if (!sky && far + l >= 400) sky = o.clone().addScaledVector(d, 400 - far); // proti obloze se kruh kreslí ve 400 m, stejně jako míří dělo
      o.addScaledVector(d, l);
    } if (!hitAny && !arc && sky) o.copy(sky); if (pass) o.copy(pass); /* kříž je těsně vedle soupeře: kruh ukazuje, kudy střela proletí kolem něj, ne místo daleko za ním; stojí-li v cestě zeď nebo hřeben, kruh zůstane u kříže a místo dopadu ukáže křížek */ g.point.copy(o); g.dist = start.distanceTo(o);
  }
  /** Bod na dráze střely ve vzdálenosti `s`, jako by jí nic nestálo v cestě */
  #along(from, dir, p, s) { const T = s / p.shellSpeed; return from.clone().addScaledVector(dir, s).add({ x: 0, y: -p.shellGravity * T * T / 2, z: 0 }); }
  events() {
    const m = this.match, me = m.playerId, fx = this.fx, au = this.audio, list = m.drain();
    if (this.training && this.state === 'play') this.train(list);
    for (const e of list) {
      if (e.type === 'say') { this.hud.onSay(e); au.radio(); continue; }
      if (e.type === 'despawn') { const v = this.views.get(e.id); if (v) { if (m.byId.get(e.id)?.hp > 0) fx.smoke(v.group.position.x, v.group.position.y + 1, v.group.position.z, 6, { s1: 5 }); v.dispose(); this.views.delete(e.id); } au.stopEngine(e.id); this.hud.forget(e.id); continue; }
      if (['wave', 'escaped', 'order'].includes(e.type)) { this.hud.onRules(e); if (e.type !== 'order') au.click('start'); else au.click('ok'); continue; }
      if (e.type === 'spawn' || ((e.target || e.type === 'destroyed' || e.type === 'shot') && !this.views.has(e.target || e.id))) continue;
      if (e.type === 'smoke') { au.smoke(e.pos); continue; }
      if (e.type === 'shot') { const v = this.views.get(e.id), t = m.byId.get(e.id), own = e.id === me; t.firedAt = m.time; v.shotImpulse(t.turretYaw); if (!own || !this.rig.sniper || this.rig.sky) fx.shot(e.pos, e.dir, clamp(t.config.gun.damage / 260, 0.55, 1.35)); else fx.smoke(e.pos.x + e.dir.x * 2, e.pos.y - 0.4, e.pos.z + e.dir.z * 2, 5, { vx: e.dir.x * 9, vz: e.dir.z * 9, tone: 0.7, a: 0.25, life: 0.8, s1: 2.5 }); au.shot(e.pos, t.config.sound.shot, own); const d = e.pos.distanceTo(this.camera.position); this.rig.shake = Math.max(this.rig.shake, own ? 0.75 : clamp(0.8 - d / 50, 0, 0.6)); }
      else if (e.type === 'blast') { fx.blast(e.pos, e.radius); au.explosion(e.pos); this.rig.shake = Math.max(this.rig.shake, clamp(0.9 - e.pos.distanceTo(this.camera.position) / 70, 0, 0.8)); }
      else if (e.type === 'impact' && e.result === 'splash') { this.hud.onImpact(e); this.views.get(e.target).hit(1.4); if (e.target === me) { this.rig.shake = 1; au.impact({ kind: 'tank', result: 'ricochet' }, true); } }
      else if (e.type === 'impact' && e.result === 'ram') { this.hud.onImpact(e); this.views.get(e.target).hit(1.3); }
      else if (e.type === 'bump') { const own = e.id === me || e.other === me, k = Math.min(1, e.v / 12); this.views.get(e.id)?.hit(k); if (e.other) { this.views.get(e.other)?.hit(k); fx.sparks(e.pos.x, e.pos.y, e.pos.z, Math.round(10 + k * 26), { x: 0, y: 0.7, z: 0 }, 9); } fx.smoke(e.pos.x, e.pos.y - 0.4, e.pos.z, 5, { tone: 0.55, s1: 2.6, life: 1.1, a: 0.4 }); au.ram(e.pos, e.v, own); if (own) this.rig.shake = Math.max(this.rig.shake, 0.35 + k * 0.6); }
      else if (e.type === 'fall') { fx.smoke(e.pos.x, e.pos.y + 0.3, e.pos.z, 10, { tone: 0.55, v: 3, s1: 3.5, life: 1.4, a: 0.5 }); au.ram(e.pos, 9, e.id === me); this.views.get(e.id)?.hit(1.6); if (e.id === me) { this.rig.shake = 1; this.hud.onFall(e); } }
      else if (e.type === 'impact') { if (e.shooter === me && e.target && e.result !== 'wreck' && this.settings.xray && !this.training) { const t = m.byId.get(e.target); if (t.team !== m.player.team) { e.dead = !t.alive || list.some((q) => q.type === 'destroyed' && q.id === e.target); this.xray ||= new HitXray(this.renderer); this.xray.show(e, t); this.xrayBox = this.hud.xray(e, t); e.shown = true; } } fx.impact(e); au.impact(e, e.target === me, e.shooter === me); this.hud.onImpact(e); if (e.target) this.views.get(e.target).mark(e); if (e.target) this.views.get(e.target).hit(e.result === 'pen' ? 1.1 : 0.7); if (e.target === me) this.rig.shake = 1; }
      else if (e.type === 'destroyed' && e.drown) { const t = m.byId.get(e.id); this.views.get(e.id).destroy(true); fx.bubbles(t.pos.x, t.pos.z, 26); au.gulp(t.pos); this.hud.onDestroyed(e); if (e.id === me && this.rig.sniper) this.rig.toggleSniper(); }
      else if (e.type === 'destroyed') { const t = m.byId.get(e.id); this.views.get(e.id).destroy(); fx.explode(t.pos.x, t.pos.y, t.pos.z); if (t.boss) for (const [x, z] of [[4, 2], [-3, 3], [1, -4]]) fx.explode(t.pos.x + x, t.pos.y + 1, t.pos.z + z); au.explosion(t.pos); this.hud.onDestroyed(e); this.rig.shake = Math.max(this.rig.shake, clamp(1.2 - t.pos.distanceTo(this.camera.position) / 60, 0, 1)); if (e.id === me && this.rig.sniper) this.rig.toggleSniper(); }
      else if (e.type === 'break') { if (e.what === 'tree') { this.mapView.vegetation.fell(e.ref, e.dx, e.dz); fx.broken('tree', e); au.crash(e, true); } else { const t = this.mapView.buildings.remove(e.ref, e.part, e.stub, e.dx, e.dz); if (t) { fx.broken(t, e); au.crash(e, false); const near = Math.hypot(e.x - m.player.pos.x, e.z - m.player.pos.z), k = { shed: 0.6, ruin: 0.55, barricade: 0.55, stonewall: 0.4, logs: 0.4, sandbags: 0.35, tower: 0.5 }[t] ?? 0.18; if (near < 14) this.rig.shake = Math.max(this.rig.shake, k * (1 - near / 20)); } } }
      else if (e.type === 'collapse') { this.mapView.buildings.collapse(e.ref); fx.collapse(e.pos); au.collapse(e.pos); this.rig.shake = Math.max(this.rig.shake, clamp(1 - Math.hypot(e.pos.x - this.camera.position.x, e.pos.z - this.camera.position.z) / 70, 0, 0.8)); }
      else if (e.type === 'burst') { fx.flash(e.pos.x, e.pos.y, e.pos.z, 2.4, 0.09, 50); fx.fireball(e.pos.x, e.pos.y, e.pos.z, 7, 0.9); fx.smoke(e.pos.x, e.pos.y, e.pos.z, 8, { tone: 0.2, s1: 3.4, life: 1.6 }); au.burst(e.pos); }
      else if (e.type === 'module') { this.hud.onModule(e); if (e.on && e.id === me) au.broken(); }
      else if (e.type === 'base') { this.hud.onBase(e); if (e.what === 'open' || e.team === 1) au.click('start'); }
      else if (e.type === 'repair' && e.id === me) au.repair();
    }
  }
}
