import { MONSTER_PROFILES } from "./monsters";
import type { EnemyProfile } from "../types";

function getTotalSpawnWeight(profiles: Record<string, EnemyProfile>): number {
  let total = 0;
  for (const profile of Object.values(profiles)) {
    total += profile.spawnWeight ?? 1;
  }
  return total;
}

const MONSTER_TOTAL_WEIGHT = getTotalSpawnWeight(MONSTER_PROFILES);

/**
 * Picks a monster profile based on spawn weights.
 */
export function pickWeightedMonster(_round?: number): EnemyProfile {
  let roll = Math.random() * MONSTER_TOTAL_WEIGHT;
  for (const profile of Object.values(MONSTER_PROFILES)) {
    const weight = profile.spawnWeight ?? 1;
    if (roll < weight) return profile;
    roll -= weight;
  }
  return Object.values(MONSTER_PROFILES)[0]!;
}
