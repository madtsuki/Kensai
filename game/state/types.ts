import type { TalentId } from "../config/talents";
import { TALENT_IDS } from "../config/talents";

export type StatKey =
  | "kills"
  | "damageDealt"
  | "pickupsCollected"
  | "deaths";

export const STAT_KEYS: StatKey[] = [
  "kills",
  "damageDealt",
  "pickupsCollected",
  "deaths",
];

export function createInitialStats(): Record<StatKey, number> {
  return {
    kills: 0,
    damageDealt: 0,
    pickupsCollected: 0,
    deaths: 0,
  };
}

export function createInitialTalents(): Record<TalentId, number> {
  const talents: Record<TalentId, number> = {} as Record<TalentId, number>;
  for (const id of TALENT_IDS) {
    talents[id] = 0;
  }
  return talents;
}

export interface GameStateShape {
  sessionId: string | null;
  score: number;
  startedAt: number | null;
  stats: Record<StatKey, number>;
  inventory: string[];
  health: number;
  round: number;
  roundKills: number;
  roundStartedAt: number | null;
  talents: Record<TalentId, number>;
  talentPoints: number;
}
