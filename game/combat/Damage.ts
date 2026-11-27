import type { Rng } from "../core/rng";

export interface DamageRoll {
  readonly amount: number;
  readonly isCrit: boolean;
}

export interface CritStats {
  readonly critChance: number;
  readonly critMultiplier: number;
}

/** Roll a hit: base damage, crit from the combat stream. Damage is never below 1. */
export function rollDamage(base: number, stats: CritStats, rng: Rng): DamageRoll {
  const isCrit = rng.chance(stats.critChance);
  const raw = isCrit ? base * stats.critMultiplier : base;
  return { amount: Math.max(1, Math.round(raw)), isCrit };
}

/** Armor is a fraction (0..0.8) of damage removed. Always deals at least 0.5. */
export function applyArmor(amount: number, armor: number): number {
  const clamped = Math.min(0.8, Math.max(0, armor));
  return Math.max(0.5, amount * (1 - clamped));
}
