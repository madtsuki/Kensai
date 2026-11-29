import { describe, expect, it } from "vitest";
import { BOSSES } from "../../content/bosses";
import { generateFloor } from "../dungeon/generateFloor";
import { MAX_FLOOR } from "../dungeon/floors";
import { ITEM_SLOTS, UNIQUE_BASES, getItemBase, itemEffectOf, regularBasesFor } from "./catalog";
import { itemLevelRange, itemLore, signatureUniques, uniqueDropsAt, uniquesAt } from "./dropTable";
import { describeItem, isUniqueItem, itemName, type ItemRoll } from "./items";
import { resolveDrop, rollRoomDrops } from "./rollDrops";
import { TIER_COUNT, getTier } from "./tiers";

describe("named uniques", () => {
  it("each can drop somewhere and names real bosses", () => {
    const bossIds = new Set(BOSSES.map((boss) => boss.id));
    for (const base of UNIQUE_BASES) {
      const rules = base.unique;
      if (rules === undefined) throw new Error(`${base.id} is not unique`);
      expect(rules.sources.length).toBeGreaterThan(0);
      expect(rules.weight).toBeGreaterThan(0);
      for (const source of rules.sources) {
        if (source.startsWith("boss:")) expect(bossIds.has(source.slice(5))).toBe(true);
      }
      const reachable = rules.sources.some((source) => uniqueDropsAt(base, { tier: TIER_COUNT, floor: MAX_FLOOR, source }));
      expect(reachable).toBe(true);
    }
  });

  it("gives every boss a signature unique", () => {
    for (const boss of BOSSES) {
      expect(signatureUniques({ tier: 1, floor: 3, source: `boss:${boss.id}` }).length).toBeGreaterThan(0);
    }
  });

  it("respects floor and tier gates, and elites can drop enemy uniques", () => {
    const storm = getItemBase("stormcaller");
    const claws = getItemBase("dragon_claws");
    if (storm === undefined || claws === undefined) throw new Error("missing uniques");
    expect(uniqueDropsAt(storm, { tier: 1, floor: 1, source: "enemy" })).toBe(false);
    expect(uniqueDropsAt(storm, { tier: 1, floor: 4, source: "elite" })).toBe(true);
    expect(uniqueDropsAt(claws, { tier: 1, floor: 9, source: "enemy" })).toBe(false);
    expect(uniqueDropsAt(claws, { tier: 2, floor: 1, source: "enemy" })).toBe(true);
    expect(uniquesAt({ tier: 1, floor: 1, source: "boss:giant_slime" }).map((base) => base.id)).toEqual(["slime_core"]);
  });

  it("keeps uniques out of regular rolls and reads as their own name with an effect and lore", () => {
    for (const slot of ITEM_SLOTS) expect(regularBasesFor(slot).every((base) => base.unique === undefined)).toBe(true);
    const item: ItemRoll = { baseId: "kagemaru", slot: "weapon", rarity: "legendary", itemLevel: 100, quality: 0.5, extras: [] };
    expect(isUniqueItem(item)).toBe(true);
    expect(itemName(item)).toBe("Kagemaru");
    expect(describeItem(item)[0]).toContain("bleed");
    expect(itemLore(item)).toEqual([expect.stringContaining("shadow blade"), "Drops from: Red Samurai"]);
    const kagemaru = getItemBase("kagemaru");
    expect(kagemaru === undefined ? undefined : itemEffectOf(kagemaru)).toBeDefined();
  });
});

describe("drop table", () => {
  it("raises item levels on deeper floors, inside the tier's range", () => {
    for (let tier = 1; tier <= TIER_COUNT; tier += 1) {
      const definition = getTier(tier);
      const shallow = itemLevelRange(tier, 1);
      const deep = itemLevelRange(tier, MAX_FLOOR);
      expect(shallow.min).toBe(definition.itemLevelMin);
      expect(deep.max).toBe(definition.itemLevelMax);
      expect(deep.min).toBeGreaterThan(shallow.min);
      expect(shallow.max).toBeLessThan(deep.max);
    }
  });

  it("makes bosses drop their signature unique now and then", () => {
    const plan = generateFloor("SIGNATURE", 1);
    const bossRoom = plan.rooms.find((room) => room.type === "boss");
    if (bossRoom === undefined) throw new Error("no boss room");
    const bossId = bossRoom.waves[0]?.[0] ?? "";
    const signatures = new Set(signatureUniques({ tier: 1, floor: 1, source: `boss:${bossId}` }).map((base) => base.id));
    let hits = 0;
    const runs = 400;
    for (let seed = 0; seed < runs; seed += 1) {
      const drops = rollRoomDrops({ lootSeed: `sig${seed}`, tier: 1, floor: 1, room: bossRoom });
      if (drops.some((drop) => signatures.has(drop.item.baseId))) hits += 1;
    }
    expect(hits / runs).toBeGreaterThan(0.08);
    expect(hits / runs).toBeLessThan(0.3);
  });

  it("rolls a rare Mythic candidate with a legendary fallback, never as a plain drop", () => {
    const plan = generateFloor("MYTHIC", 1);
    const bossRoom = plan.rooms.find((room) => room.type === "boss");
    if (bossRoom === undefined) throw new Error("no boss room");
    let candidates = 0;
    for (let seed = 0; seed < 3000; seed += 1) {
      for (const drop of rollRoomDrops({ lootSeed: `m${seed}`, tier: 1, floor: 1, room: bossRoom })) {
        if (drop.item.rarity === "mythic") {
          candidates += 1;
          expect(drop.fallback?.rarity).toBe("legendary");
          expect(getItemBase(drop.item.baseId)?.unique?.supply).toBeGreaterThan(0);
          expect(resolveDrop(drop, null)).toEqual(drop.fallback);
          expect(resolveDrop(drop, { serial: 2, supply: 10 }).mythic).toEqual({ serial: 2, supply: 10 });
        } else {
          expect(drop.fallback).toBeUndefined();
        }
      }
    }
    expect(candidates).toBeGreaterThan(20);
    expect(candidates).toBeLessThan(120);
  });
});
