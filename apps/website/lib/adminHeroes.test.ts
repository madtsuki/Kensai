import { describe, expect, it } from "vitest";
import { V1_HERO_IDS } from "@kensai/game/content/heroes";
import { heroBaseStats } from "@kensai/game/state/RunState";
import { treeNodes } from "@kensai/game/content/talents";
import { adminHeroEntries, formatStat, heroStatBlock } from "./adminHeroes";

describe("adminHeroEntries", () => {
  it("lists every playable hero in pick order", () => {
    expect(adminHeroEntries().map((entry) => entry.hero.id)).toEqual([...V1_HERO_IDS]);
  });

  it("starts from the same stats as a run and grows with each maxed spec", () => {
    for (const entry of adminHeroEntries()) {
      expect(heroStatBlock(entry.hero)).toEqual(heroBaseStats(entry.hero));
      expect(entry.talents).toHaveLength(treeNodes(entry.tree).length);
      entry.tree.paths.forEach((path, index) => {
        expect(entry.stats.some((row) => row.specMaxed[index] !== row.base), `${entry.hero.id} ${path.id}`).toBe(true);
      });
      expect(entry.pathPoints).toEqual([16, 16]);
    }
  });
});

describe("formatStat", () => {
  it("reads like the game", () => {
    expect(formatStat("critChance", 0.05)).toBe("5%");
    expect(formatStat("meleeDamage", 1.4)).toBe("×1.4");
    expect(formatStat("dodgeCooldown", 700)).toBe("0.7s");
    expect(formatStat("moveSpeed", 220)).toBe("220");
  });
});
