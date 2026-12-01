import type { EnemyAttackConfig, EnemyProfile } from "../content/types";
import type { BossPhase } from "../combat/BossBrain";
import { BALANCE } from "../content/balance";
import { getTier } from "../shared/loot/tiers";
import { CAMPAIGN_FLOORS, endlessDepth } from "../shared/dungeon/floors";

/** Endless floors compound HP on top of the linear per-floor growth. */
function endlessHpMultiplier(floor: number): number {
  return (1 + BALANCE.endless.hpGrowth) ** endlessDepth(floor);
}

/** Linear HP growth: the full rate per campaign floor, `endless.hpPerFloorShare` of it per endless floor. */
function linearHpGrowth(floor: number, perFloor: number): number {
  const campaignSteps = Math.max(0, Math.min(floor, CAMPAIGN_FLOORS) - 1);
  return 1 + campaignSteps * perFloor + endlessDepth(floor) * perFloor * BALANCE.endless.hpPerFloorShare;
}

/** How much a floor multiplies enemy HP (rank and tier aside): 1 on floor 1. */
export function enemyHpFloorMultiplier(floor: number): number {
  return linearHpGrowth(floor, BALANCE.enemies.hpPerFloor) * endlessHpMultiplier(floor);
}

/** How much a floor multiplies boss HP (tier aside): 1 on floor 1. */
export function bossHpFloorMultiplier(floor: number): number {
  return linearHpGrowth(floor, BALANCE.bosses.hpPerFloor) * endlessHpMultiplier(floor);
}

/**
 * Multiplier for fixed-amount effect damage: talent and item procs (Thorns,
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

/** Contact damage for an enemy on a floor: grows through the campaign; endless floors scale it in `tierDamage`. */
export function getEnemyDamage(floor: number, baseDamage: number): number {
  const campaignSteps = Math.max(0, Math.min(floor, CAMPAIGN_FLOORS) - 1);
  return baseDamage + Math.floor(campaignSteps * BALANCE.enemies.damagePerFloor);
}

/** How much endless depth multiplies every hit an enemy or boss lands: 1 through the campaign. */
export function endlessDamageMultiplier(floor: number): number {
  return 1 + Math.sqrt(endlessDepth(floor)) * BALANCE.endless.damageGrowth;
}

/**
 * Any damage an enemy or boss deals the player (contact, projectiles, boss
 * patterns, explosions), scaled by difficulty tier and endless depth. Never
 * turns a hit into 0.
 */
export function tierDamage(amount: number, tier: number, floor: number): number {
  if (amount <= 0) return amount;
  return Math.max(1, Math.round(amount * getTier(tier).enemyDamageMultiplier * endlessDamageMultiplier(floor)));
}

/**
 * How much more often enemies and bosses attack on a floor: 1 through the
 * campaign, then faster per endless floor up to `endless.maxAttackTempo`.
 */
export function attackTempo(floor: number): number {
  return Math.min(BALANCE.endless.maxAttackTempo, 1 + endlessDepth(floor) * BALANCE.endless.attackTempoGrowth);
}

/** Shorten the downtime between attacks (cooldown, recovery, rest) by the floor's tempo. Wind-ups are left alone so telegraphs stay readable. */
export function scaleDowntime(milliseconds: number, floor: number): number {
  return Math.round(milliseconds / attackTempo(floor));
}

/** A monster's attack timings on a floor: shorter cooldown and recovery on endless floors. */
export function attackAtFloor(attack: EnemyAttackConfig, floor: number): EnemyAttackConfig {
  return { ...attack, cooldownMs: scaleDowntime(attack.cooldownMs, floor), recoverMs: scaleDowntime(attack.recoverMs, floor) };
}

/** A boss's phases on a floor: shorter rests between patterns and recoveries after them on endless floors. */
export function bossPhasesAtFloor(phases: readonly BossPhase[], floor: number): BossPhase[] {
  return phases.map((phase) => ({
    ...phase,
    restMs: scaleDowntime(phase.restMs, floor),
    patterns: phase.patterns.map((pattern) => ({ ...pattern, recoverMs: scaleDowntime(pattern.recoverMs, floor) })),
  }));
}

/** Boss HP on a floor and difficulty tier (bosses appear on their own floor, but runs could reorder later). */
export function getBossHp(floor: number, baseHp: number, tier = 1): number {
  return Math.round(baseHp * bossHpFloorMultiplier(floor) * getTier(tier).bossHpMultiplier);
}

export const ROOM_CLEAR_POINTS = BALANCE.rewards.roomClearPoints;
export const FLOOR_CLEAR_POINTS = BALANCE.rewards.floorClearPoints;
