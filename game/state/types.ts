import type { TalentId } from "../config/talents";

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

const INITIAL_TALENTS: Record<TalentId, number> = {
  omnidirectional_burst: 0,
  triple_shot: 0,
  swift: 0,
  extra_health: 0,
};

export function createInitialTalents(): Record<TalentId, number> {
  return { ...INITIAL_TALENTS };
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
