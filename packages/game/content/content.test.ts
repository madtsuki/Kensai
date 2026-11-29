import { describe, expect, it } from "vitest";
import { formatTalentRanks, formatTalentValue, getTalentValue, isTalentUnlocked, TALENT_GRID_COLUMNS, TALENT_TREES, talentModifiers, xpForNextLevel } from "./talents";
import { AUGMENTS, augmentModifiers, augmentPrice, getAugment, RARITIES } from "./augments";
import { DEFAULT_HERO_PROFILE, HERO_PROFILES } from "./heroes";
import { ALL_ENEMY_PROFILES } from "./enemies";
import { STAT_IDS } from "../core/stats";

describe("talent trees", () => {
  for (const tree of Object.values(TALENT_TREES)) {
    it(`${tree.id}: nodes are valid and reachable`, () => {
      const ids = new Set(tree.nodes.map((node) => node.id));
      expect(ids.size).toBe(tree.nodes.length);
      for (const node of tree.nodes) {
        expect(node.values).toHaveLength(node.maxRanks);
        expect(STAT_IDS).toContain(node.stat);
        for (const requirement of node.requires) {
          expect(ids.has(requirement)).toBe(true);
          const required = tree.nodes.find((candidate) => candidate.id === requirement);
          expect(required?.tier ?? 99).toBeLessThan(node.tier);
        }
        if (node.tier === 1) expect(node.requires).toHaveLength(0);
      }
      expect(tree.nodes.length).toBeGreaterThanOrEqual(9);
    });

    it(`${tree.id}: lays out on the grid with arrows that never pass through another talent`, () => {
      const cells = new Set(tree.nodes.map((node) => `${node.tier}:${node.column}`));
      expect(cells.size).toBe(tree.nodes.length);
      for (const node of tree.nodes) {
        expect(node.column).toBeGreaterThanOrEqual(0);
        expect(node.column).toBeLessThan(TALENT_GRID_COLUMNS);
        expect(node.icon).toMatch(/^Ui\/Skill Icon\/.+\.png$/);
        for (const requirement of node.requires) {
          const required = tree.nodes.find((candidate) => candidate.id === requirement);
          if (required === undefined) throw new Error("missing node");
          // Arrows go straight down, or one column across between adjacent tiers.
          if (required.column === node.column) {
            for (let tier = required.tier + 1; tier < node.tier; tier += 1) expect(cells.has(`${tier}:${node.column}`)).toBe(false);
          } else {
            expect(node.tier - required.tier).toBe(1);
            expect(Math.abs(node.column - required.column)).toBe(1);
          }
        }
      }
    });
  }

  it("formats talent values for players", () => {
    const swift = TALENT_TREES["ninja"]?.nodes.find((node) => node.id === "swift");
    const health = TALENT_TREES["ninja"]?.nodes.find((node) => node.id === "extra_health");
    if (swift === undefined || health === undefined) throw new Error("missing node");
    expect(formatTalentValue(swift, 1)).toBe("+10%");
    expect(formatTalentRanks(swift)).toBe("+10% / +22% / +40%");
    expect(formatTalentValue(health, 2)).toBe("+2");
  });

  it("locks nodes until a prerequisite has a rank", () => {
    const tree = TALENT_TREES["ninja"];
    const bladeDance = tree?.nodes.find((node) => node.id === "blade_dance");
    if (bladeDance === undefined) throw new Error("missing node");
    expect(isTalentUnlocked(bladeDance, new Map())).toBe(false);
    expect(isTalentUnlocked(bladeDance, new Map([["swift", 1]]))).toBe(true);
  });

  it("rank 0 contributes nothing and ranks clamp at max", () => {
    const swift = TALENT_TREES["ninja"]?.nodes.find((node) => node.id === "swift");
    if (swift === undefined) throw new Error("missing node");
    expect(talentModifiers(swift, 0)).toEqual([]);
    expect(getTalentValue(swift, 99)).toBe(getTalentValue(swift, swift.maxRanks));
  });

  it("needs more XP for each level", () => {
    for (let level = 1; level < 20; level += 1) {
      expect(xpForNextLevel(level + 1)).toBeGreaterThan(xpForNextLevel(level));
    }
  });
});

describe("augments", () => {
  it("has about 25 unique, valid definitions", () => {
    expect(AUGMENTS.length).toBeGreaterThanOrEqual(25);
    expect(new Set(AUGMENTS.map((augment) => augment.id)).size).toBe(AUGMENTS.length);
    for (const augment of AUGMENTS) {
      expect(augment.maxStacks).toBeGreaterThan(0);
      expect(augment.tags.length).toBeGreaterThan(0);
      expect(augment.stats !== undefined || augment.hooks !== undefined).toBe(true);
      for (const bonus of augment.stats ?? []) expect(STAT_IDS).toContain(bonus.stat);
    }
  });

  it("covers every rarity", () => {
    for (const rarity of RARITIES) {
      expect(AUGMENTS.some((augment) => augment.rarity === rarity)).toBe(true);
    }
  });

  it("scales stat bonuses with stacks", () => {
    const vitality = getAugment("vitality");
    if (vitality === undefined) throw new Error("missing augment");
    expect(augmentModifiers(vitality, 3)).toEqual([{ stat: "maxHealth", kind: "flat", value: 3, source: "augment:vitality" }]);
    expect(augmentModifiers(vitality, 0)).toEqual([]);
  });

  it("prices rise with rarity and floor", () => {
    expect(augmentPrice("rare", 1)).toBeGreaterThan(augmentPrice("common", 1));
    expect(augmentPrice("common", 3)).toBeGreaterThan(augmentPrice("common", 1));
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
