import { describe, expect, it } from "vitest";
import { BALANCE } from "../../content/balance";
import { computeStats, DEFAULT_BASE_STATS } from "../../core/stats";
import { ARMOR_BASES, ARMOR_SLOTS, EXTRA_LINES, ITEM_BASES, ITEM_SLOTS, RELIC_BASES, WEAPON_BASES, itemBasesFor } from "./catalog";
import {
  EMPTY_LOADOUT,
  describeItem,
  itemModifiers,
  itemName,
  itemRollSchema,
  loadoutDamageFactor,
  loadoutSchema,
  relicPower,
  salvageValue,
  type ItemRoll,
} from "./items";
import { rollFloorDrops } from "./rollDrops";
import { TIER_COUNT, clampTier, gearPower, getTier, nextMaxTier } from "./tiers";

const ROOMS = ["r1", "r2", "r3", "r4", "r5", "r6"];

function katana(overrides: Partial<ItemRoll> = {}): ItemRoll {
  return { baseId: "katana", slot: "weapon", rarity: "common", itemLevel: 100, quality: 0.5, extras: [], ...overrides };
}

describe("tiers", () => {
  it("covers contiguous item level ranges and gets harder", () => {
    expect(TIER_COUNT).toBe(5);
    for (let tier = 1; tier <= TIER_COUNT; tier += 1) {
      const definition = getTier(tier);
      expect(definition.itemLevelMax - definition.itemLevelMin + 1).toBe(BALANCE.loot.levelsPerTier);
      if (tier > 1) {
        const previous = getTier(tier - 1);
        expect(definition.itemLevelMin).toBe(previous.itemLevelMax + 1);
        expect(definition.enemyHpMultiplier).toBeGreaterThan(previous.enemyHpMultiplier);
        expect(definition.rarityWeights.legendary).toBeGreaterThan(previous.rarityWeights.legendary);
      }
    }
    expect(getTier(1).enemyHpMultiplier).toBe(1);
  });

  it("clamps out-of-range tiers", () => {
    expect(clampTier(0)).toBe(1);
    expect(clampTier(99)).toBe(TIER_COUNT);
    expect(clampTier(Number.NaN)).toBe(1);
    expect(clampTier(2.7)).toBe(2);
  });

  it("unlocks the next tier only on a victory at the current max", () => {
    expect(nextMaxTier(1, 1, true)).toBe(2);
    expect(nextMaxTier(1, 1, false)).toBe(1);
    expect(nextMaxTier(3, 2, true)).toBe(3);
    expect(nextMaxTier(TIER_COUNT, TIER_COUNT, true)).toBe(TIER_COUNT);
  });
});

describe("catalog", () => {
  it("has unique ids and bases for every slot", () => {
    expect(new Set(ITEM_BASES.map((base) => base.id)).size).toBe(ITEM_BASES.length);
    expect(WEAPON_BASES.length).toBeGreaterThan(0);
    expect(RELIC_BASES.length).toBeGreaterThan(0);
    for (const slot of ITEM_SLOTS) expect(itemBasesFor(slot).length).toBeGreaterThan(0);
    for (const armor of ARMOR_BASES) {
      expect(ARMOR_SLOTS).toContain(armor.slot);
      expect(armor.lines.some((line) => line.stat === "armor")).toBe(true);
    }
    for (const weapon of WEAPON_BASES) expect(weapon.lines.some((line) => line.stat === "meleeDamage")).toBe(true);
  });

  it("describes every relic at low and high power", () => {
    for (const relic of RELIC_BASES) {
      expect(relic.describe(1).length).toBeGreaterThan(0);
      expect(relic.describe(7).length).toBeGreaterThan(0);
    }
  });
});

describe("items", () => {
  it("scales damage lines with item level and rarity but not fixed lines", () => {
    const low = itemModifiers(katana());
    const high = itemModifiers(katana({ itemLevel: 500, rarity: "legendary" }));
    const damage = (mods: typeof low) => mods.find((mod) => mod.stat === "meleeDamage")?.value ?? 0;
    const crit = (mods: typeof low) => mods.find((mod) => mod.stat === "critChance")?.value ?? 0;
    expect(damage(low)).toBeCloseTo(0.6, 2);
    expect(damage(high)).toBeCloseTo(0.6 * 5 * BALANCE.loot.rarityPower.legendary, 2);
    expect(crit(high) / crit(low)).toBeCloseTo(BALANCE.loot.rarityPower.legendary, 2);
    for (const modifier of high) expect(modifier.source).toBe("item:weapon");
  });

  it("applies quality within the configured range", () => {
    const worst = itemModifiers(katana({ quality: 0 }))[0]?.value ?? 0;
    const best = itemModifiers(katana({ quality: 1 }))[0]?.value ?? 0;
    expect(best / worst).toBeCloseTo(BALANCE.loot.qualityRange.max / BALANCE.loot.qualityRange.min, 2);
  });

  it("adds extra lines and ignores unknown bases", () => {
    const withExtra = itemModifiers(katana({ rarity: "rare", extras: [{ line: "moveSpeed", quality: 0.5 }] }));
    expect(withExtra.some((mod) => mod.stat === EXTRA_LINES.moveSpeed.stat)).toBe(true);
    expect(itemModifiers(katana({ baseId: "nope" }))).toEqual([]);
    expect(itemModifiers(katana({ baseId: "hourglass" }))).toEqual([]);
  });

  it("names, describes and salvages", () => {
    expect(itemName(katana({ rarity: "epic" }))).toBe("Epic Katana");
    expect(describeItem(katana())).toContain("+0.6 melee damage");
    const relic: ItemRoll = { baseId: "hourglass", slot: "relic", rarity: "common", itemLevel: 100, quality: 0.5, extras: [] };
    expect(relicPower(relic)).toBe(1);
    expect(describeItem(relic)[0]).toBe("Gain 1 shield on entering a room");
    expect(salvageValue(katana({ rarity: "legendary" }))).toBeGreaterThan(salvageValue(katana()));
  });

  it("measures a loadout's melee damage factor", () => {
    expect(loadoutDamageFactor(EMPTY_LOADOUT)).toBe(1);
    const geared = { ...EMPTY_LOADOUT, weapon: { ...katana(), id: "a" }, relic: null };
    expect(loadoutDamageFactor(geared)).toBeCloseTo(1.6, 2);
    expect(loadoutSchema.parse({})).toEqual(EMPTY_LOADOUT);
    const stats = computeStats(DEFAULT_BASE_STATS, itemModifiers(katana()));
    expect(stats.meleeDamage).toBeCloseTo(1.6, 2);
  });
});

describe("rollFloorDrops", () => {
  const input = { lootSeed: "seed-1", tier: 1, clearedRoomIds: ROOMS };

  it("is deterministic and ignores room order", () => {
    expect(rollFloorDrops(input)).toEqual(rollFloorDrops(input));
    expect(rollFloorDrops({ ...input, clearedRoomIds: [...ROOMS].reverse() })).toEqual(rollFloorDrops(input));
    expect(rollFloorDrops({ ...input, lootSeed: "seed-2" })).not.toEqual(rollFloorDrops(input));
  });

  it("always drops a non-common boss item and only valid rolls", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const tier = (seed % TIER_COUNT) + 1;
      const drops = rollFloorDrops({ lootSeed: `s${seed}`, tier, clearedRoomIds: ROOMS });
      expect(drops.length).toBeGreaterThanOrEqual(BALANCE.loot.bossDrops);
      expect(drops.length).toBeLessThanOrEqual(ROOMS.length + BALANCE.loot.bossDrops);
      expect(drops.at(-1)?.rarity).not.toBe("common");
      const definition = getTier(tier);
      for (const drop of drops) {
        expect(itemRollSchema.safeParse(drop).success).toBe(true);
        expect(drop.itemLevel).toBeGreaterThanOrEqual(definition.itemLevelMin);
        expect(drop.itemLevel).toBeLessThanOrEqual(definition.itemLevelMax);
        expect(drop.extras.length).toBe(BALANCE.loot.extraLines[drop.rarity]);
        expect(new Set(drop.extras.map((extra) => extra.line)).size).toBe(drop.extras.length);
      }
    }
  });

  it("drops every slot about as often, however many bases it has", () => {
    const counts = new Map<string, number>();
    let total = 0;
    for (let seed = 0; seed < 600; seed += 1) {
      for (const drop of rollFloorDrops({ lootSeed: `slot${seed}`, tier: 1, clearedRoomIds: ROOMS })) {
        counts.set(drop.slot, (counts.get(drop.slot) ?? 0) + 1);
        total += 1;
      }
    }
    for (const slot of ITEM_SLOTS) {
      const share = (counts.get(slot) ?? 0) / total;
      expect(share).toBeGreaterThan(0.1);
      expect(share).toBeLessThan(0.24);
    }
  });

  it("drops rarer items on higher tiers", () => {
    const legendaryShare = (tier: number): number => {
      let legendary = 0;
      let total = 0;
      for (let seed = 0; seed < 600; seed += 1) {
        for (const drop of rollFloorDrops({ lootSeed: `t${seed}`, tier, clearedRoomIds: ROOMS })) {
          total += 1;
          if (drop.rarity === "legendary") legendary += 1;
        }
      }
      return legendary / total;
    };
    expect(legendaryShare(TIER_COUNT)).toBeGreaterThan(legendaryShare(1));
  });
});

describe("gearPower", () => {
  it("is 1 without gear and drops as the tier rises", () => {
    expect(gearPower(EMPTY_LOADOUT, 1)).toBe(1);
    const strong = { ...EMPTY_LOADOUT, weapon: { ...katana({ itemLevel: 500, rarity: "legendary" }), id: "w" }, relic: null };
    expect(gearPower(strong, 1)).toBeGreaterThan(gearPower(strong, 5));
    expect(gearPower(strong, 5)).toBeGreaterThanOrEqual(1);
  });
});
