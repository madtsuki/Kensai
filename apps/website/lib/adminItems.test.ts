import { describe, expect, it } from "vitest";
import { RARITIES } from "@kensai/game/shared/loot/rarity";
import { ITEM_BASES, WEAPON_BASES } from "@kensai/game/shared/loot/catalog";
import { TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { adminItemEntries, formatChance, oneInText, tierDropTable } from "./adminItems";
import { likePattern, parsePage, parseUserFilter } from "./adminUsers";

describe("adminItemEntries", () => {
  it("lists every rarity of a regular base and every named item once", () => {
    const entries = adminItemEntries();
    const expected = ITEM_BASES.flatMap((base) =>
      base.unique === undefined ? RARITIES.map((rarity) => `${base.id}:${rarity}`) : [`${base.id}:${base.unique.supply === undefined ? "legendary" : "mythic"}`]
    );
    expect(entries.map((entry) => entry.key).sort()).toEqual(expected.sort());
  });

  it("lists each weapon's versions, regular ones first", () => {
    const weapons = adminItemEntries("weapon");
    expect(weapons.every((entry) => entry.slot === "weapon")).toBe(true);
    const regular = weapons.filter((entry) => entry.kind === "regular");
    expect(regular).toHaveLength(WEAPON_BASES.length * RARITIES.length);
    expect(weapons.slice(0, regular.length)).toEqual(regular);
    expect(regular.map((entry) => entry.name)).toContain("Rare Katana");
    expect(weapons.filter((entry) => entry.kind !== "regular").every((entry) => entry.source !== null)).toBe(true);
  });

  it("gives every version lines and a drop rate on at least one tier", () => {
    for (const entry of adminItemEntries()) {
      expect(entry.lines.length, entry.key).toBeGreaterThan(0);
      expect(entry.dropRates.length, entry.key).toBeGreaterThan(0);
      for (const rate of entry.dropRates) expect(rate.perTier).toHaveLength(TIER_COUNT);
      const chances = entry.dropRates.flatMap((rate) => rate.perTier.map((range) => range?.max ?? 0));
      expect(Math.max(...chances), entry.key).toBeGreaterThan(0);
    }
  });

  it("rolls bonus lines only on regular rare or better", () => {
    for (const entry of adminItemEntries()) {
      const rolls = entry.kind === "regular" && entry.rarity !== "common";
      expect(entry.extraLines !== null, entry.key).toBe(rolls);
    }
  });
});

describe("tierDropTable", () => {
  it("has rarity chances adding up to 1 and item levels rising with depth", () => {
    for (const row of tierDropTable()) {
      const total = Object.values(row.rarityChances).reduce((sum, chance) => sum + chance, 0);
      expect(total).toBeCloseTo(1);
      expect(row.lastFloorLevels.min).toBeGreaterThan(row.firstFloorLevels.min);
    }
  });
});

describe("admin user list parsing", () => {
  it("falls back to safe defaults", () => {
    expect(parseUserFilter("shadowbanned")).toBe("shadowbanned");
    expect(parseUserFilter("drop table")).toBe("all");
    expect(parsePage("3")).toBe(3);
    expect(parsePage("-1")).toBe(1);
    expect(parsePage(undefined)).toBe(1);
  });

  it("escapes LIKE wildcards", () => {
    expect(likePattern("50%_off")).toBe("%50\\%\\_off%");
  });
});

describe("formatChance", () => {
  it("keeps small chances readable", () => {
    expect(formatChance(0)).toBe("0%");
    expect(formatChance(0.125)).toBe("12.5%");
    expect(formatChance(0.0042)).toBe("0.42%");
    expect(formatChance(0.000031)).toBe("0.0031%");
    expect(oneInText(0.004)).toBe("1 in 250");
  });
});
