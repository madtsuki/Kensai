import { MONSTER_PROFILES } from "./monsters";
import type { EnemyProfile } from "../types";

export function pickWeighted(
  profiles: readonly EnemyProfile[],
  unitRoll: number
): EnemyProfile {
  const first = profiles[0];
  if (first === undefined) {
    throw new Error("pickWeighted: no profiles to pick from");
  }
  const totalWeight = profiles.reduce((sum, profile) => sum + (profile.spawnWeight ?? 1), 0);
  let remaining = unitRoll * totalWeight;
  for (const profile of profiles) {
    const weight = profile.spawnWeight ?? 1;
    if (remaining < weight) return profile;
    remaining -= weight;
  }
  return first;
}

/**
 * Picks a monster profile based on spawn weights.
 * @param unitRoll a number in [0, 1); defaults to Math.random()
 */
export function pickWeightedMonster(unitRoll: number = Math.random()): EnemyProfile {
  return pickWeighted(Object.values(MONSTER_PROFILES), unitRoll);
}
