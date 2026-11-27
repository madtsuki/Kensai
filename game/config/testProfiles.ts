import type { EnemyProfile } from "./profiles/types";

/** Builds an EnemyProfile for unit tests. */
export function makeEnemyProfile(overrides: Partial<EnemyProfile> = {}): EnemyProfile {
  return {
    id: "test-enemy",
    displayName: "Test Enemy",
    textureKey: "test-enemy",
    assetPath: "test",
    stats: { baseHp: 1, speed: 50, damage: 1, points: 10 },
    behavior: "chase",
    ...overrides,
  };
}
