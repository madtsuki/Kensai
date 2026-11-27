import type { Rng } from "../../core/rng";
import { MONSTER_PROFILES } from "../../content/enemies/monsters";
import type { EncounterWave, FloorTheme, RoomType } from "./types";

/** Enemies that can appear on each floor theme. Bosses arrive in Phase 5. */
export const THEME_ENEMY_POOLS: Readonly<Record<FloorTheme, readonly string[]>> = {
  dungeon: ["skull_blue", "slime", "blue_bat", "spider_yellow"],
  cavern: ["slime", "bear", "mushroom", "cyclope", "blue_bat"],
  temple: ["cyclope", "bear", "spider_yellow", "mushroom", "skull_blue"],
};

/** Stand-in boss per theme until real bosses land (Phase 5): a scaled-up elite. */
export const THEME_BOSS_STAND_IN: Readonly<Record<FloorTheme, string>> = {
  dungeon: "bear",
  cavern: "cyclope",
  temple: "mushroom",
};

/** Budget points an enemy costs: its XP value, at least 1. */
export function enemyCost(enemyId: string): number {
  const profile = MONSTER_PROFILES[enemyId];
  if (profile === undefined) throw new Error(`Unknown enemy: ${enemyId}`);
  return Math.max(1, profile.xp);
}

const ROOM_TYPE_BUDGET_MULTIPLIER: Readonly<Record<RoomType, number>> = {
  start: 0,
  combat: 1,
  elite: 1.6,
  treasure: 0,
  shop: 0,
  boss: 1.2,
};

/** Base budget for a combat room on a floor; grows each floor. */
export function floorDifficulty(floor: number): number {
  return 6 + (floor - 1) * 4;
}

export function roomBudget(floor: number, type: RoomType): number {
  return Math.round(floorDifficulty(floor) * ROOM_TYPE_BUDGET_MULTIPLIER[type]);
}

export const MAX_ENEMIES_PER_WAVE = 6;

/**
 * Split a budget into waves of enemies from the theme pool. Deterministic for
 * a given rng state. Every enemy's cost fits the remaining budget.
 */
export function planWaves(budget: number, theme: FloorTheme, rng: Rng): EncounterWave[] {
  if (budget <= 0) return [];
  const pool = THEME_ENEMY_POOLS[theme];
  const waveCount = budget >= 14 ? 3 : budget >= 7 ? 2 : 1;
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
    if (wave.length >= MAX_ENEMIES_PER_WAVE) {
      if (waves.every((candidate) => candidate.length >= MAX_ENEMIES_PER_WAVE)) break;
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
