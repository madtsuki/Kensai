import { xpForNextLevel } from "../content/talents";

/**
 * Lifetime XP: every XP point a player has ever picked up, summed over runs.
 * It never resets and has no cap. An account level on top of it gives the
 * number a shape for bragging. Phaser-free: shared with the API.
 */

/** XP needed to go from level 1 to the start of `level` in one run. */
export function totalXpForLevel(level: number): number {
  let total = 0;
  for (let current = 1; current < Math.max(1, Math.floor(level)); current += 1) total += xpForNextLevel(current);
  return total;
}

/** XP a run earned: its final level plus the progress into that level (clamped so it can't claim another level). */
export function runXp(level: number, xpIntoLevel: number): number {
  const progress = Math.min(Math.max(0, Math.floor(xpIntoLevel)), xpForNextLevel(level) - 1);
  return totalXpForLevel(level) + progress;
}

export const ACCOUNT_LEVEL_RULES = {
  /** XP for account level 1 → 2. */
  baseXp: 250,
  /** Each account level costs this much more than the one before. */
  stepXp: 50,
} as const;

export interface AccountLevel {
  readonly level: number;
  /** XP into the current account level. */
  readonly progress: number;
  /** XP the current account level needs in total. */
  readonly needed: number;
}

export function xpForAccountLevel(level: number): number {
  return ACCOUNT_LEVEL_RULES.baseXp + (Math.max(1, level) - 1) * ACCOUNT_LEVEL_RULES.stepXp;
}

/** Account level for a lifetime XP total; unlimited. */
export function accountLevel(lifetimeXp: number): AccountLevel {
  let level = 1;
  let remaining = Math.max(0, Math.floor(lifetimeXp));
  while (remaining >= xpForAccountLevel(level)) {
    remaining -= xpForAccountLevel(level);
    level += 1;
  }
  return { level, progress: remaining, needed: xpForAccountLevel(level) };
}
