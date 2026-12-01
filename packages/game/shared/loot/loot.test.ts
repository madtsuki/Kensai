import { describe, expect, it } from "vitest";
import { BALANCE } from "../../content/balance";
import { computeStats, DEFAULT_BASE_STATS } from "../../core/stats";
import { ARMOR_BASES, ARMOR_SLOTS, EXTRA_LINES, ITEM_BASES, ITEM_SLOTS, RELIC_BASES, WEAPON_BASES, getItemBase, itemBasesFor } from "./catalog";
import {
  EMPTY_LOADOUT,
  compareItems,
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
import { generateFloor } from "../dungeon/generateFloor";
import { rollFloorDrops, rollRoomDrops } from "./rollDrops";
import { TIER_COUNT, clampTier, gearPower, getTier, nextMaxTier } from "./tiers";

const PLAN = generateFloor("LOOT-PLAN", 1);
const ROOMS = PLAN.rooms.map((room) => room.id);
const ENEMY_COUNT = PLAN.rooms.reduce((sum, room) => sum + room.waves.flat().length, 0);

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
    // Every weapon carries damage for one attack style: melee for brawlers, ranged for throwers.
    for (const weapon of WEAPON_BASES) expect(weapon.lines.some((line) => line.stat === "meleeDamage" || line.stat === "rangedDamage")).toBe(true);
    expect(WEAPON_BASES.some((weapon) => weapon.lines.some((line) => line.stat === "rangedDamage"))).toBe(true);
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
  const input = { lootSeed: "seed-1", tier: 1, plan: PLAN, clearedRoomIds: ROOMS };

  it("is deterministic and ignores room order", () => {
    expect(rollFloorDrops(input)).toEqual(rollFloorDrops(input));
    expect(rollFloorDrops({ ...input, clearedRoomIds: [...ROOMS].reverse() })).toEqual(rollFloorDrops(input));
    expect(rollFloorDrops({ ...input, lootSeed: "seed-2" })).not.toEqual(rollFloorDrops(input));
  });

  it("always drops a non-common boss item and only valid rolls", () => {
    for (let seed = 0; seed < 200; seed += 1) {
      const tier = (seed % TIER_COUNT) + 1;
      const drops = rollFloorDrops({ lootSeed: `s${seed}`, tier, plan: PLAN, clearedRoomIds: ROOMS });
      expect(drops.length).toBeGreaterThanOrEqual(BALANCE.loot.bossDrops);
      expect(drops.length).toBeLessThanOrEqual(ENEMY_COUNT + BALANCE.loot.bossDrops);
      const definition = getTier(tier);
      for (const { item: drop } of drops) {
        expect(itemRollSchema.safeParse(drop).success).toBe(true);
        expect(drop.itemLevel).toBeGreaterThanOrEqual(definition.itemLevelMin);
        expect(drop.itemLevel).toBeLessThanOrEqual(definition.itemLevelMax);
        const unique = getItemBase(drop.baseId)?.unique !== undefined;
        expect(drop.extras.length).toBe(unique ? 0 : BALANCE.loot.extraLines[drop.rarity]);
        expect(new Set(drop.extras.map((extra) => extra.line)).size).toBe(drop.extras.length);
      }
    }
  });

  it("drops every slot about as often, however many bases it has", () => {
    const counts = new Map<string, number>();
    let total = 0;
    for (let seed = 0; seed < 600; seed += 1) {
      for (const { item: drop } of rollFloorDrops({ lootSeed: `slot${seed}`, tier: 1, plan: PLAN, clearedRoomIds: ROOMS })) {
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
        for (const { item: drop } of rollFloorDrops({ lootSeed: `t${seed}`, tier, plan: PLAN, clearedRoomIds: ROOMS })) {
          total += 1;
          if (drop.rarity === "legendary") legendary += 1;
        }
      }
      return legendary / total;
    };
    expect(legendaryShare(TIER_COUNT)).toBeGreaterThan(legendaryShare(1));
  });
});

describe("rollRoomDrops", () => {
  const bossRoom = PLAN.rooms.find((room) => room.type === "boss");
  const combatRooms = PLAN.rooms.filter((room) => room.type === "combat" || room.type === "elite");

  it("gives the boss a non-common drop and names its carrier", () => {
    if (bossRoom === undefined) throw new Error("no boss room");
    for (let seed = 0; seed < 50; seed += 1) {
      const drops = rollRoomDrops({ lootSeed: `b${seed}`, tier: 1, floor: 1, room: bossRoom });
      const bossDrops = drops.filter((drop) => drop.wave === 0 && bossRoom.waves[0]?.[drop.slot] !== undefined);
      expect(bossDrops.length).toBeGreaterThanOrEqual(BALANCE.loot.bossDrops);
      expect(drops[0]?.item.rarity).not.toBe("common");
    }
  });

  it("points every drop at a planned enemy and drops from regular enemies now and then", () => {
    let drops = 0;
    let enemies = 0;
    for (let seed = 0; seed < 400; seed += 1) {
      for (const room of combatRooms) {
        enemies += room.waves.flat().length;
        for (const drop of rollRoomDrops({ lootSeed: `e${seed}`, tier: 1, floor: 1, room })) {
          expect(room.waves[drop.wave]?.[drop.slot]).toBeDefined();
          drops += 1;
        }
      }
    }
    expect(drops).toBeGreaterThan(0);
    expect(drops / enemies).toBeLessThan(BALANCE.loot.eliteDropChance * 1.5);
  });

  it("puts a treasure or shop room's chest item one wave past its enemies, about as often as chestDropChance", () => {
    const chestRoom = PLAN.rooms.find((room) => room.type === "treasure" || room.type === "shop");
    if (chestRoom === undefined) throw new Error("no chest room");
    expect(chestRoom.waves.length).toBeGreaterThan(0);
    let chestDrops = 0;
    const seeds = 400;
    for (let seed = 0; seed < seeds; seed += 1) {
      for (const drop of rollRoomDrops({ lootSeed: `c${seed}`, tier: 1, floor: 1, room: chestRoom })) {
        if (drop.wave === chestRoom.waves.length) {
          expect(drop.slot).toBe(0);
          chestDrops += 1;
        } else {
          expect(chestRoom.waves[drop.wave]?.[drop.slot]).toBeDefined();
        }
      }
    }
    expect(chestDrops / seeds).toBeGreaterThan(BALANCE.loot.chestDropChance * 0.7);
    expect(chestDrops / seeds).toBeLessThan(BALANCE.loot.chestDropChance * 1.3);
  });

  it("is independent of the order rooms are rolled in", () => {
    const room = combatRooms[0];
    if (room === undefined) throw new Error("no combat room");
    expect(rollRoomDrops({ lootSeed: "x", tier: 2, floor: 1, room })).toEqual(rollRoomDrops({ lootSeed: "x", tier: 2, floor: 1, room }));
    const floor = rollFloorDrops({ lootSeed: "seed-1", tier: 1, plan: PLAN, clearedRoomIds: [room.id] });
    expect(floor.map((drop) => drop.item)).toEqual(rollRoomDrops({ lootSeed: "seed-1", tier: 1, floor: 1, room }).map((drop) => drop.item));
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

describe("compareItems", () => {
  it("lists every stat of an item going into an empty slot as a gain", () => {
    const changes = compareItems(katana(), null);
    expect(changes.length).toBe(describeItem(katana()).length);
    expect(changes.every((change) => change.better && change.line.startsWith("+"))).toBe(true);
  });

  it("shows the difference to the equipped item, worse stats as losses", () => {
    const changes = compareItems(katana(), katana({ itemLevel: 500, rarity: "legendary" }));
    expect(changes.length).toBeGreaterThan(0);
    expect(changes.every((change) => !change.better && change.line.startsWith("-"))).toBe(true);
    expect(compareItems(katana(), katana())).toEqual([]);
  });

  it("counts a lower dodge cooldown as better", () => {
    const sandals: ItemRoll = { baseId: "sandals", slot: "boots", rarity: "common", itemLevel: 100, quality: 0.5, extras: [] };
    const dodge = compareItems(sandals, null).find((change) => change.line.includes("dodge cooldown"));
    expect(dodge).toMatchObject({ better: true });
    expect(dodge?.line.startsWith("-")).toBe(true);
  });
});
