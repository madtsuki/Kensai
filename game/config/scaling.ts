import type { EnemyProfile } from "../content/types";
import { BALANCE } from "../content/balance";

export type EncounterRank = "normal" | "elite" | "boss";

export const ELITE_SCALE = BALANCE.enemies.eliteScale;

/** HP for a regular or elite enemy on a floor. Never below 1. Bosses use bossHp. */
export function getEnemyHp(floor: number, profile: EnemyProfile, rank: EncounterRank = "normal"): number {
  const floorMultiplier = 1 + Math.max(0, floor - 1) * BALANCE.enemies.hpPerFloor;
  const rankMultiplier = rank === "elite" ? BALANCE.enemies.eliteHpMultiplier : 1;
  return Math.max(1, Math.round(profile.stats.baseHp * floorMultiplier * rankMultiplier));
}

/** Contact damage for an enemy on a floor. */
export function getEnemyDamage(floor: number, baseDamage: number): number {
  return baseDamage + Math.floor(Math.max(0, floor - 1) * BALANCE.enemies.damagePerFloor);
}

/** Boss HP on a floor (bosses appear on their own floor, but runs could reorder later). */
export function getBossHp(floor: number, baseHp: number): number {
  return Math.round(baseHp * (1 + Math.max(0, floor - 1) * BALANCE.bosses.hpPerFloor));
}

export const ROOM_CLEAR_POINTS = BALANCE.rewards.roomClearPoints;
export const FLOOR_CLEAR_POINTS = BALANCE.rewards.floorClearPoints;
