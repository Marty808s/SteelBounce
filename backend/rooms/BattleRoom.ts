import { Room, type Client } from "colyseus";
import { Vector3 } from "three";
import { Match, TICK, TICK_HZ } from "../../frontend/src/game/Match.js";
import { buildMapData } from "../../frontend/src/environment/MapData.js";
import { MAPS, getMap } from "../../frontend/src/environment/maps/index.js";
import { getTank } from "../../frontend/src/tank/TankRegistry.js";
import { makeCommand } from "../../frontend/src/tank/TankSim.js";
import { BattleState, ProjectileState, TankState } from "./BattleState.js";

const MAX_TEAM = 4;
const MIN_PLAYERS = 2;
/** Odpočet před bitvou, když je místnost plná nebo ji zakladatel spustí (sekundy) */
const START_WAIT = 5;
/** Jak dlouho má hráč po výpadku na návrat (sekundy) */
const RECONNECT_WAIT = 20;

type JoinOptions = { name?: string; tank?: string; size?: number };
type CommandMessage = {
  throttle?: number;
  steer?: number;
  brake?: boolean;
  fire?: boolean;
  repair?: boolean;
  shell?: number;
  aim?: { x: number; y: number; z: number } | null;
};

function cleanName(raw: unknown): string {
  return String(raw ?? "").trim().replace(/\s+/g, " ").slice(0, 16);
}

function cleanTank(raw: unknown): string {
  try {
    return getTank(String(raw || "vosa")).id;
  } catch {
    return "vosa";
  }
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function packValue(value: unknown): unknown {
  if (value == null || typeof value !== "object") return value;
  if (typeof (value as { toArray?: unknown }).toArray === "function") {
    return (value as { toArray: () => number[] }).toArray();
  }
  if ("x" in value && "y" in value && "z" in value) {
    const v = value as { x: number; y: number; z: number };
    return [v.x, v.y, v.z];
  }
  return value;
}

function packEvent(event: Record<string, unknown>): Record<string, unknown> {
  const packed: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(event)) packed[key] = packValue(value);
  return packed;
}

export class BattleRoom extends Room<{ state: BattleState }> {
  maxClients = 2;
  state = new BattleState();
  match: Match | null = null;
  commands = new Map<string, ReturnType<typeof makeCommand>>();
  countdownTimer: { clear: () => void } | null = null;

  messages = {
    /** Zakladatel nechce čekat na zbylé hráče */
    start: (client: Client) => {
      if (client.sessionId === this.state.host) this.#countdown();
    },
    cmd: (client: Client, message: CommandMessage) => {
      if (this.state.phase !== "running" || !this.match) return;
      const cmd = makeCommand();
      cmd.throttle = clamp(Number(message?.throttle) || 0, -1, 1);
      cmd.steer = clamp(Number(message?.steer) || 0, -1, 1);
      cmd.brake = !!message?.brake;
      cmd.fire = !!message?.fire;
      cmd.repair = !!message?.repair;
      cmd.shell = message?.shell ? 1 : 0;
      if (message?.aim) cmd.aim = new Vector3(Number(message.aim.x) || 0, Number(message.aim.y) || 0, Number(message.aim.z) || 0);
      this.commands.set(client.sessionId, cmd);
    },
  };

  onCreate(options: JoinOptions): void {
    this.state.size = clamp(Math.floor(Number(options?.size)) || 1, 1, MAX_TEAM);
    this.maxClients = this.state.size * 2;
    const map = MAPS[Math.floor(Math.random() * MAPS.length)] ?? MAPS[0];
    this.state.mapId = map.id;
    this.state.seed = (Math.random() * 1e9) | 0;
    this.state.phase = "lobby";
    this.setMetadata({ size: this.state.size, mapId: this.state.mapId, phase: "lobby" });
  }

  onAuth(_client: Client, options: JoinOptions): { name: string; tank: string } {
    const name = cleanName(options?.name);
    if (name.length < 2) throw new Error("Zadejte uživatelské jméno o délce 2 až 16 znaků.");
    return { name, tank: cleanTank(options?.tank) };
  }

  onJoin(client: Client): void {
    const auth = client.auth as { name: string; tank: string };
    const player = new TankState();
    player.id = client.sessionId;
    player.name = auth.name;
    player.tank = auth.tank;
    this.state.players.set(client.sessionId, player);
    this.commands.set(client.sessionId, makeCommand());
    if (this.state.phase === "lobby") this.#updateLobby();
  }

  /** Výpadek spojení: během bitvy tank zastaví a chvíli počká, jestli se hráč vrátí. */
  onDrop(client: Client): void {
    if (this.state.phase !== "running") {
      this.#remove(client.sessionId);
      return;
    }
    this.commands.set(client.sessionId, makeCommand());
    // Když se nevrátí včas, Colyseus zavolá onLeave.
    this.allowReconnection(client, RECONNECT_WAIT).catch(() => {});
  }

  onLeave(client: Client): void {
    this.#remove(client.sessionId);
  }

  #remove(id: string): void {
    this.commands.delete(id);
    const tank = this.match?.byId.get(id);
    if (tank?.alive) {
      tank.alive = false;
      tank.hp = 0;
    }
    if (this.state.phase === "lobby" && this.state.players.delete(id)) this.#updateLobby();
  }

  /** Rozdělí hráče střídavě do dvou týmů; plná místnost začne odpočítávat, po odchodu hráče se odpočet zruší. */
  #updateLobby(): void {
    let i = 0;
    for (const player of this.state.players.values()) player.team = i++ % 2;
    this.state.host = this.state.players.keys().next().value ?? "";
    if (this.state.players.size >= this.state.size * 2) this.#countdown();
    else {
      this.countdownTimer?.clear();
      this.countdownTimer = null;
      this.state.countdown = 0;
    }
  }

  #countdown(): void {
    if (this.state.phase !== "lobby" || this.countdownTimer || this.state.players.size < MIN_PLAYERS) return;
    this.state.countdown = START_WAIT;
    this.countdownTimer = this.clock.setInterval(() => {
      this.state.countdown = Math.max(0, this.state.countdown - 1);
      if (this.state.countdown === 0) this.#begin();
    }, 1000);
  }

  #begin(): void {
    if (this.state.phase !== "lobby" || this.match) return;
    this.countdownTimer?.clear();
    this.countdownTimer = null;
    this.lock();
    const humans = [...this.state.players.values()].map((player) => ({
      id: player.id,
      tank: player.tank,
      name: player.name,
      team: player.team,
    }));
    const data = buildMapData(getMap(this.state.mapId));
    this.match = new Match({
      map: data,
      humans,
      enemies: 0,
      allies: 0,
      mode: "pvp",
      seed: this.state.seed,
    });
    this.state.phase = "running";
    this.setMetadata({ size: this.state.size, mapId: this.state.mapId, phase: "running" });
    this.#sync();
    this.patchRate = 1000 / TICK_HZ;
    this.setTimestep(() => this.#tick(), 1000 / TICK_HZ);
  }

  #tick(): void {
    if (!this.match || this.state.phase !== "running") return;
    this.match.step(this.commands, TICK);
    const events = this.match.drain();
    if (events.length) this.broadcast("events", events.map((event) => packEvent(event as Record<string, unknown>)));
    this.#sync();
    if (this.match.state !== "running") this.state.phase = "ended";
  }

  #sync(): void {
    if (!this.match) return;
    this.state.time = this.match.time;
    this.state.matchState = this.match.state;
    this.state.reason = this.match.reason ?? "";
    this.state.winnerTeam = this.match.winnerTeam ?? -1;

    for (const tank of this.match.tanks) {
      const row = this.state.players.get(tank.id) ?? new TankState();
      row.id = tank.id;
      row.name = tank.name;
      row.tank = tank.config.id;
      row.team = tank.team;
      row.x = tank.pos.x;
      row.y = tank.pos.y;
      row.z = tank.pos.z;
      row.qx = tank.quat.x;
      row.qy = tank.quat.y;
      row.qz = tank.quat.z;
      row.qw = tank.quat.w;
      row.yaw = tank.yaw;
      row.speed = tank.speed;
      row.turretYaw = tank.turretYaw;
      row.gunPitch = tank.gunPitch;
      row.hp = tank.hp;
      row.maxHp = tank.maxHp;
      row.reload = tank.reload;
      row.shell = tank.shell;
      row.alive = tank.alive;
      row.track = tank.modules.track;
      row.engine = tank.modules.engine;
      row.gun = tank.modules.gun;
      this.state.players.set(tank.id, row);
    }

    const live = new Set(this.match.projectiles.map((shot) => String(shot.id)));
    for (const key of [...this.state.projectiles.keys()]) {
      if (!live.has(key)) this.state.projectiles.delete(key);
    }
    for (const shot of this.match.projectiles) {
      const key = String(shot.id);
      const row = this.state.projectiles.get(key) ?? new ProjectileState();
      row.id = shot.id;
      row.owner = shot.owner;
      row.x = shot.pos.x;
      row.y = shot.pos.y;
      row.z = shot.pos.z;
      row.vx = shot.vel.x;
      row.vy = shot.vel.y;
      row.vz = shot.vel.z;
      this.state.projectiles.set(key, row);
    }
  }
}
