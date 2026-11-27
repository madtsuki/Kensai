import type { EnemyProfile } from "../content/types";

/** Kills required in a round to advance to the next round. */
export const KILLS_TO_ADVANCE_ROUND = 10;

/** Base enemy HP at round 1. */
export const BASE_ENEMY_HP = 1;

/** Additional HP per round (round N: BASE_ENEMY_HP + (N-1) * ENEMY_HP_PER_ROUND). */
export const ENEMY_HP_PER_ROUND = 2;

/** Enemies spawned per interval at round 1. */
export const BASE_SPAWN_MULTIPLIER = 1;

/** Additional spawns per round (round N: BASE_SPAWN_MULTIPLIER + (N-1) * SPAWN_MULTIPLIER_PER_ROUND). */
export const SPAWN_MULTIPLIER_PER_ROUND = 2;

/** Damage dealt per projectile hit. */
export const PROJECTILE_DAMAGE = 1;

/**
 * Returns HP for an enemy in the given round.
 * When profile is provided, uses profile.stats.baseHp as multiplier.
 */
export function getEnemyHpForRound(
  round: number,
  profile?: EnemyProfile
): number {
  const baseFormula = BASE_ENEMY_HP + (round - 1) * ENEMY_HP_PER_ROUND;
  if (profile === undefined) return baseFormula;
  const profileMultiplier = profile.stats.baseHp / BASE_ENEMY_HP;
  return Math.max(1, Math.floor(baseFormula * profileMultiplier));
}

export function getSpawnCountForRound(round: number): number {
  return BASE_SPAWN_MULTIPLIER + (round - 1) * SPAWN_MULTIPLIER_PER_ROUND;
}
