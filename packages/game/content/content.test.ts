import { describe, expect, it } from "vitest";
import {
  describeTalent,
  formatTalentRanks,
  formatTalentValue,
  getTalentValue,
  pathAbility,
  TALENT_POINT_CAP,
  TALENT_TREES,
  talentIconPaths,
  talentModifiers,
  TIER_GATES,
  treeNodes,
  xpForNextLevel,
  type StatTalentNode,
} from "./talents";
import { ABILITY_IDS } from "./abilities";
import { DEFAULT_HERO_PROFILE, HERO_PROFILES } from "./heroes";
import { ALL_ENEMY_PROFILES } from "./enemies";
import { STAT_IDS } from "../core/stats";

function statNode(treeId: string, nodeId: string): StatTalentNode {
  const node = treeNodes(TALENT_TREES[treeId] ?? { id: "", name: "", paths: [{ id: "", name: "", description: "", nodes: [] }, { id: "", name: "", description: "", nodes: [] }] }).find((candidate) => candidate.id === nodeId);
  if (node?.kind !== "stat") throw new Error(`missing stat node ${nodeId}`);
  return node;
}

describe("talent trees", () => {
  for (const tree of Object.values(TALENT_TREES)) {
    it(`${tree.id}: has two paths of 16 points, each ending in its own ability`, () => {
      const ids = treeNodes(tree).map((node) => node.id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(tree.paths).toHaveLength(2);
      const abilities = tree.paths.map((path) => pathAbility(path));
      expect(new Set(abilities).size).toBe(2);
      for (const path of tree.paths) {
        expect(path.nodes.reduce((sum, node) => sum + node.maxRanks, 0)).toBe(16);
        // Each tier is reachable with the points the tiers above it hold.
        for (const node of path.nodes) {
          const above = path.nodes.filter((candidate) => candidate.tier < node.tier).reduce((sum, candidate) => sum + candidate.maxRanks, 0);
          expect(above).toBeGreaterThanOrEqual(TIER_GATES[node.tier]);
        }
        expect(path.nodes.filter((node) => node.kind === "ability").map((node) => node.tier)).toEqual([5]);
        expect(path.nodes.filter((node) => node.kind === "choice").map((node) => node.tier)).toEqual([3]);
      }
      // A full path plus a dip, never everything.
      expect(TALENT_POINT_CAP).toBeLessThan(treeNodes(tree).reduce((sum, node) => sum + node.maxRanks, 0));
    });

    it(`${tree.id}: nodes are valid and lay out on the two-column grid`, () => {
      for (const path of tree.paths) {
        const cells = new Set(path.nodes.map((node) => `${node.tier}:${node.column}`));
        expect(cells.size).toBe(path.nodes.length);
        for (const node of path.nodes) {
          expect(node.icon).toMatch(/^Ui\/Skill Icon\/.+\.png$/);
          expect(describeTalent(node, 1).length).toBeGreaterThan(0);
          switch (node.kind) {
            case "stat":
              expect(node.values).toHaveLength(node.maxRanks);
              expect(STAT_IDS).toContain(node.stat);
              break;
            case "effect":
              expect(node.rankDescriptions).toHaveLength(node.maxRanks);
              break;
            case "choice":
            case "ability":
              expect(node.maxRanks).toBe(1);
              expect(node.column).toBe(0.5);
              break;
            default: {
              const exhaustiveCheck: never = node;
              throw new Error(`Unhandled talent node: ${JSON.stringify(exhaustiveCheck)}`);
            }
          }
        }
      }
    });
  }

  it("uses every ability once", () => {
    const used = Object.values(TALENT_TREES).flatMap((tree) => tree.paths.map((path) => pathAbility(path)));
    expect([...used].sort()).toEqual([...ABILITY_IDS].sort());
  });

  it("loads every icon (nodes, choice sides, abilities)", () => {
    expect(talentIconPaths()).toContain("Ui/Skill Icon/Spell/Necromancy.png");
    expect(talentIconPaths()).toContain("Ui/Skill Icon/Spell/BookPlant.png");
  });

  it("formats talent values for players", () => {
    const fleet = statNode("ninja", "fleet");
    const hardy = statNode("ninja", "hardy");
    expect(formatTalentValue(fleet, 1)).toBe("+8%");
    expect(formatTalentRanks(fleet)).toBe("+8% / +16% / +25%");
    expect(formatTalentValue(hardy, 2)).toBe("+2");
  });

  it("rank 0 contributes nothing and ranks clamp at max", () => {
    const fleet = statNode("ninja", "fleet");
    expect(talentModifiers(fleet, 0)).toEqual([]);
    expect(getTalentValue(fleet, 99)).toBe(getTalentValue(fleet, fleet.maxRanks));
  });

  it("needs more XP for each level", () => {
    for (let level = 1; level < 20; level += 1) {
      expect(xpForNextLevel(level + 1)).toBeGreaterThan(xpForNextLevel(level));
    }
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
