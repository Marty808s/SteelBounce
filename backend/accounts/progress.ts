// Postup hráče na serveru. Počítá ho stejný kód jako ve hře, takže prohlížeč jen řekne, co chce udělat, a výsledek určí server.
import { Profile } from "../../frontend/src/progress/Profile.js";
import { CAMPAIGN } from "../../frontend/src/game/campaign.js";
import { TRAINING_CREDITS } from "../../frontend/src/game/Training.js";
import { TANKS, getTank } from "../../frontend/src/tank/TankRegistry.js";
import { UPGRADES } from "../../frontend/src/progress/upgrades.js";
import { DIFF_BONUS } from "../../frontend/src/progress/Profile.js";

export type Action = { id: string; type: string; [key: string]: unknown };
export type Battle = { id: string; tank: string; difficulty: string; mission: string | null; at: number };
export type Outcome = { ok: boolean; result?: unknown };

const IMPORT_CREDITS = 500_000;
const isTank = (id: unknown): id is string => typeof id === "string" && TANKS.some((t) => t.id === id);

/** Hodiny hráče: denní úkoly se mění o jeho půlnoci, ne o půlnoci serveru. tz = posun jeho pásma v minutách jako v getTimezoneOffset() */
export function playerClock(now: number, tz: unknown): () => Date {
  const off = Number(tz);
  const mine = Number.isFinite(off) ? Math.max(-840, Math.min(720, off)) : 0;
  return () => new Date(now + (new Date(now).getTimezoneOffset() - mine) * 60_000);
}
export function loadProfile(json: string | null, clock: () => Date): { profile: Profile; text: () => string } {
  let data = json;
  const profile = new Profile({ getItem: () => data, setItem: (_key: string, value: string) => void (data = value) } as unknown as Storage, clock);
  return { profile, text: () => JSON.stringify(profile.data) };
}

/** Postup z prohlížeče při registraci. Prohlížeč si každý může přepsat, proto se chrom a prémiové tanky nepřenášejí a zbytek má strop. */
export function importProfile(raw: unknown, clock: () => Date): string {
  let json: string | null = null;
  try {
    json = raw && typeof raw === "object" ? JSON.stringify(raw) : null;
  } catch {
    json = null;
  }
  const { profile, text } = loadProfile(json, clock);
  const d = profile.data as { gold: number; credits: number; tanks: Record<string, { xp: number; camo?: string }> };
  d.gold = 0;
  d.credits = Math.min(IMPORT_CREDITS, Math.floor(d.credits));
  for (const t of TANKS) {
    const own = d.tanks[t.id];
    if (!own) continue;
    if (t.premium) delete d.tanks[t.id];
    else own.xp = Math.min(own.xp, profile.xpFor(t.id, 5) * 2);
  }
  return text();
}

const whole = (value: unknown, max: number): number => Math.max(0, Math.min(max, Math.floor(Number(value)) || 0));
/** Bitvu s počítačem počítá prohlížeč, server ji nevidí. Aspoň nepustí čísla, která by se za tu dobu stihnout nedala. */
export function plausible(raw: Record<string, unknown>, seconds: number): Record<string, number> {
  const s = raw ?? {};
  const kills = whole(s.kills, Math.min(40, 2 + seconds / 5));
  const shots = whole(s.shots, 3 + seconds);
  return {
    kills,
    shots,
    damage: whole(s.damage, 1500 + seconds * 60),
    hits: whole(s.hits, shots),
    pens: whole(s.pens, shots),
    bigger: whole(s.bigger, kills),
    far: whole(s.far, shots),
    score: whole(s.score, 100_000),
    taken: whole(s.taken, 100_000),
    blocked: whole(s.blocked, 100_000),
    bounced: whole(s.bounced, 60),
    modules: whole(s.modules, 40),
    capture: whole(s.capture, 200),
    houses: whole(s.houses, 10 + seconds),
    trees: whole(s.trees, 10 + seconds * 2),
  };
}

/** Provede jednu akci hráče nad jeho postupem */
export function perform(profile: Profile, action: Action, battle: Battle | null, now: number): Outcome & { battle?: Battle | null } {
  const tank = action.tank;
  switch (action.type) {
    case "buyTank":
      return { ok: isTank(tank) && profile.buyTank(tank) };
    case "buyUpgrade":
      return { ok: isTank(tank) && Object.hasOwn(UPGRADES, String(action.part)) && profile.buyUpgrade(tank, action.part) };
    case "setCamo":
      return { ok: isTank(tank) && (action.camo === null || typeof action.camo === "string") && profile.setCamo(tank, action.camo) };
    case "setGoal":
      if (!isTank(tank)) return { ok: false };
      profile.setGoal(tank);
      return { ok: true };
    case "training":
      return { ok: true, result: profile.finishTraining(TRAINING_CREDITS) };
    case "reset":
      profile.reset();
      return { ok: true, battle: null };
    case "start": {
      const mission = CAMPAIGN.find((m) => m.id === action.mission) ?? null;
      if (!isTank(tank) || !profile.owns(tank) || (mission && !profile.missionOpen(mission.id))) return { ok: false };
      const difficulty = mission ? mission.difficulty : String(action.difficulty);
      return { ok: true, battle: { id: action.id, tank, difficulty: Object.hasOwn(DIFF_BONUS, difficulty) ? difficulty : "recruit", mission: mission?.id ?? null, at: now } };
    }
    case "reward": {
      const seconds = battle ? (now - battle.at) / 1000 : 0;
      if (!battle || battle.id !== action.battle || seconds < 8) return { ok: false };
      const state = action.state === "won" ? "won" : action.state === "draw" ? "draw" : "lost";
      const stats = plausible(action.stats as Record<string, unknown>, seconds);
      const result = profile.reward(battle.tank, { stats, state, reason: action.reason === "capture" ? "capture" : null, hp: Math.max(0, Math.min(1, Number(action.hp) || 0)), difficulty: battle.difficulty } as never);
      const mission = CAMPAIGN.find((m) => m.id === battle.mission);
      const stars = whole(action.stars, 7);
      return { ok: true, battle: null, result: { reward: result, mission: mission ? profile.finishMission(mission, state === "won" && stars & 1 ? stars : 0) : null } };
    }
    default:
      return { ok: false };
  }
}
export const ownsTank = (profile: Profile, id: string): boolean => !!getTank(id) && profile.owns(id);
