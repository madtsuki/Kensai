import { describe, expect, it } from "vitest";
import { getEnemyHpForRound, getSpawnCountForRound } from "./rounds";
import { MAX_POINTS_PER_SECOND, POINTS_PER_KILL } from "../shared/scoring";
import { makeEnemyProfile } from "../content/testProfiles";

describe("round scaling", () => {
  it("starts at 1 HP and 1 spawn in round 1", () => {
    expect(getEnemyHpForRound(1)).toBe(1);
    expect(getSpawnCountForRound(1)).toBe(1);
  });

  it("grows monotonically", () => {
    for (let round = 1; round < 20; round += 1) {
      expect(getEnemyHpForRound(round + 1)).toBeGreaterThan(getEnemyHpForRound(round));
      expect(getSpawnCountForRound(round + 1)).toBeGreaterThan(getSpawnCountForRound(round));
    }
  });

  it("never gives an enemy less than 1 HP", () => {
    const fragile = makeEnemyProfile({ stats: { baseHp: 0.01, speed: 1, damage: 1, points: 1 } });
    expect(getEnemyHpForRound(1, fragile)).toBe(1);
  });

  it("scales HP by the profile's base HP", () => {
    const tank = makeEnemyProfile({ stats: { baseHp: 3, speed: 1, damage: 1, points: 1 } });
    expect(getEnemyHpForRound(2, tank)).toBe(getEnemyHpForRound(2) * 3);
  });
});

describe("scoring limits", () => {
  it("allows at least one kill per second", () => {
    expect(MAX_POINTS_PER_SECOND).toBeGreaterThanOrEqual(POINTS_PER_KILL);
  });
});
