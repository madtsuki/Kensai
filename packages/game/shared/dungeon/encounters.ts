import type { Rng } from "../../core/rng";
import { MONSTER_PROFILES } from "../../content/enemies/monsters";
import type { EncounterWave, FloorTheme, RoomType } from "./types";
import { BALANCE } from "../../content/balance";
import { endlessDepth } from "./floors";

/** Enemies that can appear on each floor theme. Bosses live in content/bosses.ts. */
export const THEME_ENEMY_POOLS: Readonly<Record<FloorTheme, readonly string[]>> = {
  dungeon: ["skull_blue", "slime", "blue_bat", "spider_yellow", "snake"],
  cavern: ["slime", "bear", "mushroom", "cyclope", "blue_bat", "mole", "owl"],
  temple: ["cyclope", "bear", "spider_yellow", "mushroom", "skull_blue", "owl", "spirit"],
};


/** Budget points an enemy costs: its XP value, at least 1. */
export function enemyCost(enemyId: string): number {
  const profile = MONSTER_PROFILES[enemyId];
  if (profile === undefined) throw new Error(`Unknown enemy: ${enemyId}`);
  return Math.max(1, profile.xp);
}

/** Base budget for a combat room on a floor; grows each floor, and compounds on endless floors. */
export function floorDifficulty(floor: number): number {
  const linear = BALANCE.encounters.baseBudget + (floor - 1) * BALANCE.encounters.budgetPerFloor;
  return linear * (1 + BALANCE.endless.budgetGrowth) ** endlessDepth(floor);
}

export function roomBudget(floor: number, type: RoomType): number {
  return Math.round(floorDifficulty(floor) * BALANCE.encounters.roomTypeMultiplier[type]);
}

export const MAX_ENEMIES_PER_WAVE = BALANCE.encounters.maxEnemiesPerWave;

/** Wave size cap on a floor: endless floors allow one more enemy each, up to a ceiling. */
export function maxEnemiesPerWave(floor: number): number {
  return Math.min(BALANCE.endless.maxEnemiesPerWave, MAX_ENEMIES_PER_WAVE + endlessDepth(floor));
}

/**
 * Split a budget into waves of enemies from the theme pool. Deterministic for
 * a given rng state. Every enemy's cost fits the remaining budget.
 */
export function planWaves(budget: number, theme: FloorTheme, rng: Rng, maxPerWave: number = MAX_ENEMIES_PER_WAVE): EncounterWave[] {
  if (budget <= 0) return [];
  const pool = THEME_ENEMY_POOLS[theme];
  const waveCount = budget >= 30 ? 4 : budget >= 14 ? 3 : budget >= 7 ? 2 : 1;
  const waves: string[][] = Array.from({ length: waveCount }, () => []);
  let remaining = budget;
  let waveIndex = 0;
  let guard = 0;
  while (remaining > 0 && guard < 200) {
    guard += 1;
    const affordable = pool.filter((enemyId) => enemyCost(enemyId) <= remaining);
    if (affordable.length === 0) break;
    const wave = waves[waveIndex];
    if (wave === undefined) break;
    if (wave.length >= maxPerWave) {
      if (waves.every((candidate) => candidate.length >= maxPerWave)) break;
      waveIndex = (waveIndex + 1) % waveCount;
      continue;
    }
    const enemyId = rng.pick(affordable);
    wave.push(enemyId);
    remaining -= enemyCost(enemyId);
    waveIndex = (waveIndex + 1) % waveCount;
  }
  return waves.filter((wave) => wave.length > 0);
}

/** Total budget points actually used by waves. */
export function wavesCost(waves: readonly EncounterWave[]): number {
  return waves.reduce((sum, wave) => sum + wave.reduce((waveSum, enemyId) => waveSum + enemyCost(enemyId), 0), 0);
}
