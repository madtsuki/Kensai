import { describe, expect, it } from "vitest";
import type { ItemInstance } from "../shared/loot/items";
import { isPurchasable, isUnlockOffered, UNLOCKS } from "../shared/meta";
import { EMPTY_EQUIPPED } from "../state/MetaState";
import { describeLoadout } from "../shared/loot/items";
import { equippedItems, filterCounts, fitsSlot, inventoryView, paginate, paperDoll, shopEntries } from "./armoryModel";

function item(overrides: Partial<ItemInstance>): ItemInstance {
  return { id: "item", baseId: "katana", slot: "weapon", rarity: "common", itemLevel: 100, quality: 0.5, extras: [], ...overrides };
}

describe("paginate", () => {
  it("slices pages and clamps out-of-range pages", () => {
    const list = [1, 2, 3, 4, 5];
    expect(paginate(list, 0, 2)).toEqual({ items: [1, 2], page: 0, pageCount: 3 });
    expect(paginate(list, 9, 2)).toEqual({ items: [5], page: 2, pageCount: 3 });
    expect(paginate(list, -1, 2).page).toBe(0);
  });

  it("treats an empty list as one empty page", () => {
    expect(paginate([], 3, 8)).toEqual({ items: [], page: 0, pageCount: 1 });
  });
});

describe("inventoryView", () => {
  const items = [
    item({ id: "relic-low", slot: "relic", itemLevel: 50 }),
    item({ id: "weapon-low", itemLevel: 20 }),
    item({ id: "weapon-high", itemLevel: 300 }),
  ];

  it("puts weapons first, then highest item level", () => {
    expect(inventoryView(items, "all").map((entry) => entry.id)).toEqual(["weapon-high", "weapon-low", "relic-low"]);
  });

  it("filters by slot", () => {
    expect(inventoryView(items, "relic").map((entry) => entry.id)).toEqual(["relic-low"]);
  });

  it("sorts by item level or rarity across slots", () => {
    const mixed = [...items, item({ id: "boots-legendary", baseId: "tabi", slot: "boots", rarity: "legendary", itemLevel: 10 })];
    expect(inventoryView(mixed, "all", "level").map((entry) => entry.id)).toEqual(["weapon-high", "relic-low", "weapon-low", "boots-legendary"]);
    expect(inventoryView(mixed, "all", "rarity")[0]?.id).toBe("boots-legendary");
  });

  it("counts items per filter", () => {
    expect(filterCounts(items)).toMatchObject({ all: 3, weapon: 2, relic: 1, helmet: 0 });
  });
});

describe("paper doll", () => {
  const helmet = item({ id: "helm", baseId: "kabuto", slot: "helmet" });
  const katana = item({ id: "katana" });
  const owned = [helmet, katana];

  it("lists every slot in order with the equipped item or nothing", () => {
    const doll = paperDoll(owned, { ...EMPTY_EQUIPPED, helmet: "helm" });
    expect(doll.map((entry) => entry.slot)).toEqual(["weapon", "helmet", "chest", "gloves", "boots", "relic"]);
    expect(doll.find((entry) => entry.slot === "helmet")?.item).toEqual(helmet);
    expect(doll.find((entry) => entry.slot === "weapon")?.item).toBeNull();
  });

  it("ignores ids that are not owned or sit in the wrong slot", () => {
    expect(equippedItems(owned, { ...EMPTY_EQUIPPED, boots: "helm", chest: "missing" })).toEqual([]);
  });

  it("only lets an item into its own slot", () => {
    expect(fitsSlot(helmet, "helmet")).toBe(true);
    expect(fitsSlot(helmet, "boots")).toBe(false);
  });

  it("adds up the equipped stats", () => {
    const lines = describeLoadout([helmet, item({ id: "plate", baseId: "plate", slot: "chest" })]);
    expect(lines.filter((line) => line.endsWith("damage reduction"))).toHaveLength(1);
    expect(lines.some((line) => line.endsWith("move speed"))).toBe(true);
  });
});

describe("shopEntries", () => {
  it("lists only purchasable unlocks on offer, with their status", () => {
    const purchasable = UNLOCKS.filter((unlock) => isPurchasable(unlock) && isUnlockOffered(unlock));
    const owned = purchasable[0];
    const expensive = purchasable.find((unlock) => unlock.cost > 10 && unlock.id !== owned?.id);
    if (owned === undefined || expensive === undefined) throw new Error("catalog needs purchasable unlocks");
    const entries = shopEntries({ souls: 10, unlocks: [owned.id] });
    expect(entries).toHaveLength(purchasable.length);
    expect(entries.find((entry) => entry.unlock.id === owned.id)?.status).toBe("owned");
    expect(entries.find((entry) => entry.unlock.id === expensive.id)?.status).toBe("tooExpensive");
  });
});
