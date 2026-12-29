import { schema, t, type SchemaType } from "@colyseus/schema";

export const TankState = schema({
  id: t.string().default(""),
  name: t.string().default(""),
  tank: t.string().default("vosa"),
  team: t.number().default(0),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  qx: t.number().default(0),
  qy: t.number().default(0),
  qz: t.number().default(0),
  qw: t.number().default(1),
  yaw: t.number().default(0),
  speed: t.number().default(0),
  turretYaw: t.number().default(0),
  gunPitch: t.number().default(0),
  hp: t.number().default(0),
  maxHp: t.number().default(0),
  reload: t.number().default(0),
  shell: t.number().default(0),
  alive: t.boolean().default(true),
  track: t.number().default(0),
  engine: t.number().default(0),
  gun: t.number().default(0),
}, "TankState");
export type TankState = SchemaType<typeof TankState>;

export const ProjectileState = schema({
  id: t.number().default(0),
  owner: t.string().default(""),
  x: t.number().default(0),
  y: t.number().default(0),
  z: t.number().default(0),
  vx: t.number().default(0),
  vy: t.number().default(0),
  vz: t.number().default(0),
}, "ProjectileState");
export type ProjectileState = SchemaType<typeof ProjectileState>;

export const BattleState = schema({
  phase: t.string().default("lobby"),
  /** Kolik sekund zbývá do začátku; 0 = čeká se na dalšího hráče */
  countdown: t.number().default(0),
  /** Hráčů v jednom týmu: 1 až 4 */
  size: t.number().default(1),
  /** Kdo smí spustit bitvu dřív, než se místnost naplní */
  host: t.string().default(""),
  mapId: t.string().default("udoli"),
  seed: t.number().default(1),
  time: t.number().default(0),
  matchState: t.string().default("running"),
  reason: t.string().default(""),
  winnerTeam: t.number().default(-1),
  players: t.map(TankState),
  projectiles: t.map(ProjectileState),
}, "BattleState");
export type BattleState = SchemaType<typeof BattleState>;
