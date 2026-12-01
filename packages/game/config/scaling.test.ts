import { describe, expect, it } from "vitest";
import {
  attackAtFloor,
  attackTempo,
  effectDamageScale,
  endlessDamageMultiplier,
  enemyHpFloorMultiplier,
  getBossHp,
  getEnemyDamage,
  getEnemyHp,
  tierDamage,
} from "./scaling";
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
    expect(tierDamage(2, 5, 1)).toBe(4);
    expect(tierDamage(1, 1, 1)).toBe(1);
    expect(tierDamage(1, 99, 1)).toBe(tierDamage(1, 5, 1));
    expect(tierDamage(0, 5, 1)).toBe(0);
  });

  it("keeps growing HP on endless floors, slower than in the campaign, and grows damage", () => {
    const tough = makeEnemyProfile({ stats: { baseHp: 100, speed: 1, damage: 1, points: 1 } });
    const campaignStep = getEnemyHp(3, tough) - getEnemyHp(2, tough);
    const endlessStep = getEnemyHp(5, tough) - getEnemyHp(4, tough);
    expect(endlessStep).toBeGreaterThan(0);
    expect(endlessStep).toBeLessThan(campaignStep);
    expect(getEnemyHp(MAX_FLOOR, tough)).toBeGreaterThan(getEnemyHp(CAMPAIGN_FLOORS, tough) * 3);
    expect(getBossHp(6, 100)).toBeGreaterThan(getBossHp(3, 100));
    expect(tierDamage(getEnemyDamage(11, 1), 1, 11)).toBeGreaterThan(tierDamage(getEnemyDamage(3, 1), 1, 3));
  });

  it("keeps campaign damage and scales every hit on endless floors", () => {
    expect(getEnemyDamage(2, 1)).toBe(1);
    expect(getEnemyDamage(3, 1)).toBe(2);
    expect(getEnemyDamage(MAX_FLOOR, 1)).toBe(getEnemyDamage(CAMPAIGN_FLOORS, 1));
    expect(endlessDamageMultiplier(CAMPAIGN_FLOORS)).toBe(1);
    expect(endlessDamageMultiplier(CAMPAIGN_FLOORS + 10)).toBeCloseTo(1 + Math.sqrt(10) * BALANCE.endless.damageGrowth);
    expect(tierDamage(2, 1, CAMPAIGN_FLOORS)).toBe(2);
    expect(tierDamage(2, 1, CAMPAIGN_FLOORS + 10)).toBe(Math.round(2 * endlessDamageMultiplier(CAMPAIGN_FLOORS + 10)));
  });

  it("speeds up attacks on endless floors, up to a cap, and keeps wind-ups", () => {
    expect(attackTempo(1)).toBe(1);
    expect(attackTempo(CAMPAIGN_FLOORS)).toBe(1);
    expect(attackTempo(CAMPAIGN_FLOORS + 5)).toBeGreaterThan(1);
    expect(attackTempo(MAX_FLOOR)).toBeLessThanOrEqual(BALANCE.endless.maxAttackTempo);
    const attack = { range: 20, windupMs: 400, activeMs: 200, recoverMs: 300, cooldownMs: 1200 };
    expect(attackAtFloor(attack, CAMPAIGN_FLOORS)).toEqual(attack);
    const deep = attackAtFloor(attack, MAX_FLOOR);
    expect(deep.windupMs).toBe(attack.windupMs);
    expect(deep.cooldownMs).toBeLessThan(attack.cooldownMs);
    expect(deep.recoverMs).toBeLessThan(attack.recoverMs);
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
