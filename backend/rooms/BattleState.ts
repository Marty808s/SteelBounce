import { schema, t, type SchemaType } from "@colyseus/schema";

export const TankState = schema({
  id: t.string().default(""),
  name: t.string().default(""),
  tank: t.string().default("vosa"),
  /** Řízený počítačem */
  bot: t.boolean().default(false),
  /** Čeká v místnosti, neprohlíží si výsledky minulé bitvy */
  ready: t.boolean().default(true),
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
  /** Strana přetrženého pásu a čekání na další okamžitou opravu */
  side: t.number().default(1),
  cooldown: t.number().default(0),
  /** Tabulka hráčů: zničené tanky, způsobené poškození a odezva v milisekundách (0 = zatím nezměřená) */
  kills: t.number().default(0),
  damage: t.number().default(0),
  ping: t.number().default(0),
  /** Poslední přijatý povel hráče a jak dlouho už podle něj server počítá */
  ack: t.number().default(0),
  ackAge: t.number().default(0),
}, "TankState");
export type TankState = SchemaType<typeof TankState>;

export const BattleState = schema({
  phase: t.string().default("lobby"),
  /** Kolik sekund zbývá do začátku; 0 = čeká se na dalšího hráče */
  countdown: t.number().default(0),
  /** Kód, kterým se do místnosti připojí kamarádi */
  code: t.string().default(""),
  /** Místnost pro pozvané; jinak rychlá hra s kýmkoli */
  invite: t.boolean().default(false),
  /** Všichni hráči v jednom týmu proti počítači */
  coop: t.boolean().default(false),
  /** Volná místa doplní počítač */
  bots: t.boolean().default(true),
  difficulty: t.string().default("veteran"),
  /** Zvolená mapa, nebo "random" */
  mapChoice: t.string().default("random"),
  /** Rychlá hra: za kolik sekund se volná místa doplní počítačem */
  wait: t.number().default(0),
  /** Kolikátá bitva v téhle místnosti */
  round: t.number().default(0),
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
}, "BattleState");
export type BattleState = SchemaType<typeof BattleState>;
