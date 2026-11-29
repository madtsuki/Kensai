import { z } from "zod";
import { BALANCE } from "../../content/balance";
import type { Rarity } from "../../content/augments";
import { loadoutDamageFactor, type Loadout } from "./items";

/**
 * Difficulty tiers. Tier 1 is the base game; each tier above scales enemies up
 * and drops higher item levels. Standard runs pick a tier at hero select (up to
 * the player's unlocked maximum); daily runs are always tier 1. Phaser-free:
 * shared with the API, which stores a run's tier and checks it at start.
 */
export const TIER_COUNT = BALANCE.tiers.length;
export const MIN_TIER = 1;

export const tierSchema = z.number().int().min(MIN_TIER).max(TIER_COUNT);

export interface TierDefinition {
  readonly tier: number;
  readonly enemyHpMultiplier: number;
  readonly enemyDamageMultiplier: number;
  readonly bossHpMultiplier: number;
  readonly itemLevelMin: number;
  readonly itemLevelMax: number;
  readonly rarityWeights: Readonly<Record<Rarity, number>>;
}

/** Clamp any number to a valid tier. */
export function clampTier(tier: number): number {
  if (!Number.isFinite(tier)) return MIN_TIER;
  return Math.min(TIER_COUNT, Math.max(MIN_TIER, Math.floor(tier)));
}

export function getTier(tier: number): TierDefinition {
  const clamped = clampTier(tier);
  const row = BALANCE.tiers[clamped - 1] ?? BALANCE.tiers[0];
  const levels = BALANCE.loot.levelsPerTier;
  return {
    tier: clamped,
    enemyHpMultiplier: row.enemyHp,
    enemyDamageMultiplier: row.enemyDamage,
    bossHpMultiplier: row.bossHp,
    itemLevelMin: (clamped - 1) * levels + 1,
    itemLevelMax: clamped * levels,
    rarityWeights: row.rarityWeights,
  };
}

/** The highest tier a player may pick after finishing a run. A victory unlocks the next tier. */
export function nextMaxTier(currentMax: number, playedTier: number, victory: boolean): number {
  const current = clampTier(currentMax);
  if (!victory || clampTier(playedTier) < current) return current;
  return clampTier(current + 1);
}

/**
 * How overgeared a run is: the loadout's melee damage factor over the tier's
 * enemy HP multiplier, never below 1. The server loosens pace signals by it.
 */
export function gearPower(loadout: Loadout, tier: number): number {
  return Math.max(1, loadoutDamageFactor(loadout) / getTier(tier).enemyHpMultiplier);
}
