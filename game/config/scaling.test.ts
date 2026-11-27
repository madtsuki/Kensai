import { describe, expect, it } from "vitest";
import { getBossHp, getEnemyDamage, getEnemyHp } from "./scaling";
import { MAX_POINTS_PER_SECOND, POINTS_PER_KILL } from "../shared/scoring";
import { makeEnemyProfile } from "../content/testProfiles";

describe("enemy scaling", () => {
  const profile = makeEnemyProfile({ stats: { baseHp: 2, speed: 1, damage: 1, points: 1 } });

  it("uses base HP on floor 1", () => {
    expect(getEnemyHp(1, profile)).toBe(2);
  });

  it("grows each floor", () => {
    expect(getEnemyHp(2, profile)).toBeGreaterThan(getEnemyHp(1, profile));
    expect(getEnemyHp(3, profile)).toBeGreaterThan(getEnemyHp(2, profile));
  });

  it("elites are tougher", () => {
    expect(getEnemyHp(1, profile, "elite")).toBeGreaterThan(getEnemyHp(1, profile));
  });

  it("bosses and enemy damage scale per floor", () => {
    expect(getBossHp(3, 100)).toBeGreaterThan(getBossHp(1, 100));
    expect(getEnemyDamage(1, 1)).toBe(1);
    expect(getEnemyDamage(3, 1)).toBe(2);
  });

  it("never gives an enemy less than 1 HP", () => {
    const fragile = makeEnemyProfile({ stats: { baseHp: 0.01, speed: 1, damage: 1, points: 1 } });
    expect(getEnemyHp(1, fragile)).toBe(1);
  });
});

describe("scoring limits", () => {
  it("allows at least one kill per second", () => {
    expect(MAX_POINTS_PER_SECOND).toBeGreaterThanOrEqual(POINTS_PER_KILL);
  });
});
