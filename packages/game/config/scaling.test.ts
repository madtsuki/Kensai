import { describe, expect, it } from "vitest";
import { effectDamageScale, enemyHpFloorMultiplier, getBossHp, getEnemyDamage, getEnemyHp, tierDamage } from "./scaling";
import { BALANCE } from "../content/balance";
import { CAMPAIGN_FLOORS, MAX_FLOOR } from "../shared/dungeon/floors";
import { computeScore, SCORE_RULES } from "../shared/scoring";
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

  it("scales HP, boss HP and damage by difficulty tier", () => {
    expect(getEnemyHp(1, profile, "normal", 1)).toBe(getEnemyHp(1, profile));
    expect(getEnemyHp(1, profile, "normal", 5)).toBeGreaterThan(getEnemyHp(1, profile, "normal", 2));
    expect(getBossHp(1, 100, 3)).toBeGreaterThan(getBossHp(1, 100));
    expect(tierDamage(2, 5)).toBe(4);
    expect(tierDamage(1, 1)).toBe(1);
    expect(tierDamage(1, 99)).toBe(tierDamage(1, 5));
    expect(tierDamage(0, 5)).toBe(0);
  });

  it("compounds HP and grows damage on endless floors past the campaign", () => {
    const tough = makeEnemyProfile({ stats: { baseHp: 10, speed: 1, damage: 1, points: 1 } });
    const linearStep = getEnemyHp(3, tough) - getEnemyHp(2, tough);
    expect(getEnemyHp(5, tough) - getEnemyHp(4, tough)).toBeGreaterThan(linearStep);
    expect(getBossHp(6, 100)).toBeGreaterThan(getBossHp(3, 100) * 1.5);
    expect(getEnemyDamage(11, 1)).toBeGreaterThan(getEnemyDamage(3, 1));
  });

  it("keeps campaign contact damage and grows it more slowly on endless floors", () => {
    expect(getEnemyDamage(2, 1)).toBe(1);
    expect(getEnemyDamage(3, 1)).toBe(2);
    const endlessStep = (getEnemyDamage(MAX_FLOOR, 1) - getEnemyDamage(CAMPAIGN_FLOORS, 1)) / (MAX_FLOOR - CAMPAIGN_FLOORS);
    expect(endlessStep).toBeCloseTo(BALANCE.endless.damagePerFloor, 1);
  });

  it("scales effect damage only on endless floors, with enemy HP", () => {
    expect(effectDamageScale(1)).toBe(1);
    expect(effectDamageScale(CAMPAIGN_FLOORS)).toBe(1);
    expect(effectDamageScale(MAX_FLOOR)).toBeCloseTo(enemyHpFloorMultiplier(MAX_FLOOR) / enemyHpFloorMultiplier(CAMPAIGN_FLOORS));
  });

  it("never gives an enemy less than 1 HP", () => {
    const fragile = makeEnemyProfile({ stats: { baseHp: 0.01, speed: 1, damage: 1, points: 1 } });
    expect(getEnemyHp(1, fragile)).toBe(1);
  });
});

describe("computeScore", () => {
  it("adds kills, clears, bosses and victory", () => {
    const base = { kills: 0, eliteKills: 0, bossesKilled: 0, roomsCleared: 0, floorsCleared: 0, victory: false };
    expect(computeScore(base)).toBe(0);
    expect(computeScore({ ...base, kills: 3, eliteKills: 1 })).toBe(2 * SCORE_RULES.kill + SCORE_RULES.eliteKill);
    expect(computeScore({ ...base, kills: 1, bossesKilled: 1, floorsCleared: 1 })).toBe(SCORE_RULES.bossKill + SCORE_RULES.floorClear);
    expect(computeScore({ ...base, victory: true })).toBe(SCORE_RULES.victory);
  });
});
