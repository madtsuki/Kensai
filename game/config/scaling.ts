import type { EnemyProfile } from "../content/types";

/** Extra enemy HP per floor beyond the first, as a fraction of base HP. */
export const ENEMY_HP_PER_FLOOR = 0.6;

/** HP multipliers for special encounters. */
export const ELITE_HP_MULTIPLIER = 2.5;
export const BOSS_STAND_IN_HP_MULTIPLIER = 10;

/** Display scale for special encounters. */
export const ELITE_SCALE = 1.3;
export const BOSS_STAND_IN_SCALE = 2;

export type EncounterRank = "normal" | "elite" | "boss";

/** HP for an enemy on a floor. Never below 1. */
export function getEnemyHp(floor: number, profile: EnemyProfile, rank: EncounterRank = "normal"): number {
  const floorMultiplier = 1 + Math.max(0, floor - 1) * ENEMY_HP_PER_FLOOR;
  const rankMultiplier = rank === "elite" ? ELITE_HP_MULTIPLIER : rank === "boss" ? BOSS_STAND_IN_HP_MULTIPLIER : 1;
  return Math.max(1, Math.round(profile.stats.baseHp * floorMultiplier * rankMultiplier));
}

/** Score for clearing a room and a floor. */
export const ROOM_CLEAR_POINTS = 25;
export const FLOOR_CLEAR_POINTS = 250;
