import type { EnemyProfile } from "./types";

/** Builds an EnemyProfile for unit tests. */
export function makeEnemyProfile(overrides: Partial<EnemyProfile> = {}): EnemyProfile {
  return {
    id: "test-enemy",
    displayName: "Test Enemy",
    textureKey: "test-enemy",
    assetPath: "test",
    stats: { baseHp: 1, speed: 50, damage: 1, points: 10 },
    archetype: "chaser",
    attack: { range: 20, windupMs: 200, activeMs: 100, recoverMs: 300, cooldownMs: 500 },
    noticeRange: 300,
    knockbackResistance: 0,
    xp: 1,
    goldDrop: { min: 0, max: 1 },
    souls: 0,
    ...overrides,
  };
}
