import { describe, expect, it } from "vitest";
import { ITEM_BASES, ITEM_SLOTS, WEAPON_BASES } from "@kensai/game/shared/loot/catalog";
import { adminItemEntries, tierDropTable } from "./adminItems";
import { likePattern, parsePage, parseUserFilter } from "./adminUsers";

describe("adminItemEntries", () => {
  it("lists every base once", () => {
    expect(adminItemEntries().map((entry) => entry.id).sort()).toEqual(ITEM_BASES.map((base) => base.id).sort());
  });

  it("lists every weapon, regular ones first, with their share of regular drops", () => {
    const weapons = adminItemEntries("weapon");
    expect(weapons.every((entry) => entry.slot === "weapon")).toBe(true);
    const regular = weapons.filter((entry) => entry.kind === "regular");
    expect(regular.map((entry) => entry.id)).toEqual(WEAPON_BASES.map((base) => base.id));
    expect(weapons.slice(0, regular.length)).toEqual(regular);
    for (const entry of regular) expect(entry.regularShare).toBeCloseTo(1 / ITEM_SLOTS.length / WEAPON_BASES.length);
    expect(weapons.filter((entry) => entry.kind !== "regular").every((entry) => entry.source !== null && entry.regularShare === null)).toBe(true);
  });

  it("describes each base's lines", () => {
    for (const entry of adminItemEntries()) expect(entry.lines.length).toBeGreaterThan(0);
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
