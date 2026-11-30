import type { EnemyProfile } from "../content/types";
import { BALANCE } from "../content/balance";
import { getTier } from "../shared/loot/tiers";
import { CAMPAIGN_FLOORS, endlessDepth } from "../shared/dungeon/floors";

/** Endless floors compound HP on top of the linear per-floor growth. */
function endlessHpMultiplier(floor: number): number {
  return (1 + BALANCE.endless.hpGrowth) ** endlessDepth(floor);
}

/** How much a floor multiplies enemy HP (rank and tier aside): 1 on floor 1. */
export function enemyHpFloorMultiplier(floor: number): number {
  return (1 + Math.max(0, floor - 1) * BALANCE.enemies.hpPerFloor) * endlessHpMultiplier(floor);
}

/** How much a floor multiplies boss HP (tier aside): 1 on floor 1. */
export function bossHpFloorMultiplier(floor: number): number {
  return (1 + Math.max(0, floor - 1) * BALANCE.bosses.hpPerFloor) * endlessHpMultiplier(floor);
}

/**
 * Multiplier for fixed-amount effect damage: augment and item procs (Thorns,
 * Volatile) and burn, poison and bleed ticks. 1 through the campaign; on
 * endless floors it follows enemy HP so those builds stay useful.
 */
export function effectDamageScale(floor: number): number {
  return Math.max(1, enemyHpFloorMultiplier(floor) / enemyHpFloorMultiplier(CAMPAIGN_FLOORS));
}

export type EncounterRank = "normal" | "elite" | "boss";

export const ELITE_SCALE = BALANCE.enemies.eliteScale;

/** HP for a regular or elite enemy on a floor and difficulty tier. Never below 1. Bosses use bossHp. */
export function getEnemyHp(floor: number, profile: EnemyProfile, rank: EncounterRank = "normal", tier = 1): number {
  const rankMultiplier = rank === "elite" ? BALANCE.enemies.eliteHpMultiplier : 1;
  const tierMultiplier = getTier(tier).enemyHpMultiplier;
  return Math.max(1, Math.round(profile.stats.baseHp * enemyHpFloorMultiplier(floor) * rankMultiplier * tierMultiplier));
}

/** Contact damage for an enemy on a floor: one rate through the campaign, a slower one on endless floors. */
export function getEnemyDamage(floor: number, baseDamage: number): number {
  const campaignSteps = Math.max(0, Math.min(floor, CAMPAIGN_FLOORS) - 1);
  return baseDamage + Math.floor(campaignSteps * BALANCE.enemies.damagePerFloor + endlessDepth(floor) * BALANCE.endless.damagePerFloor);
}

/** Any damage an enemy or boss deals the player, scaled by difficulty tier. Never turns a hit into 0. */
export function tierDamage(amount: number, tier: number): number {
  if (amount <= 0) return amount;
  return Math.max(1, Math.round(amount * getTier(tier).enemyDamageMultiplier));
}

/** Boss HP on a floor and difficulty tier (bosses appear on their own floor, but runs could reorder later). */
export function getBossHp(floor: number, baseHp: number, tier = 1): number {
  return Math.round(baseHp * bossHpFloorMultiplier(floor) * getTier(tier).bossHpMultiplier);
}

export const ROOM_CLEAR_POINTS = BALANCE.rewards.roomClearPoints;
export const FLOOR_CLEAR_POINTS = BALANCE.rewards.floorClearPoints;
