import { describe, expect, it } from "vitest";
import { getTalentValue, TALENT_DEFINITIONS, TALENT_IDS, talentModifiers } from "./talents";
import { DEFAULT_HERO_PROFILE, HERO_PROFILES } from "./heroes";
import { ALL_ENEMY_PROFILES } from "./enemies";

describe("talent content", () => {
  it("defines a value for every rank, growing with rank", () => {
    for (const id of TALENT_IDS) {
      const definition = TALENT_DEFINITIONS[id];
      expect(definition.id).toBe(id);
      expect(definition.values).toHaveLength(definition.maxRanks);
      for (let index = 1; index < definition.values.length; index += 1) {
        expect(definition.values[index]).toBeGreaterThan(definition.values[index - 1] ?? 0);
      }
    }
  });

  it("rank 0 contributes nothing and ranks clamp at max", () => {
    expect(talentModifiers("swift", 0)).toEqual([]);
    expect(getTalentValue("swift", 99)).toBe(getTalentValue("swift", 3));
  });
});

describe("hero content", () => {
  it("keys match ids and stats are positive", () => {
    for (const [key, hero] of Object.entries(HERO_PROFILES)) {
      expect(hero.id).toBe(key);
      expect(hero.stats.maxHealth).toBeGreaterThan(0);
      expect(hero.stats.speed).toBeGreaterThan(0);
    }
    expect(HERO_PROFILES[DEFAULT_HERO_PROFILE.id]).toBe(DEFAULT_HERO_PROFILE);
  });
});

describe("enemy content", () => {
  it("keys match ids, texture keys are unique and weights are positive", () => {
    const textureKeys = new Set<string>();
    for (const [key, enemy] of Object.entries(ALL_ENEMY_PROFILES)) {
      expect(enemy.id).toBe(key);
      expect(textureKeys.has(enemy.textureKey)).toBe(false);
      textureKeys.add(enemy.textureKey);
      expect(enemy.spawnWeight ?? 1).toBeGreaterThan(0);
      expect(enemy.stats.baseHp).toBeGreaterThan(0);
    }
  });
});
