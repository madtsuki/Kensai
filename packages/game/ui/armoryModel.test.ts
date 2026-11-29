import { describe, expect, it } from "vitest";
import type { ItemInstance } from "../shared/loot/items";
import { isPurchasable, UNLOCKS } from "../shared/meta";
import { inventoryView, paginate, shopEntries } from "./armoryModel";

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
});

describe("shopEntries", () => {
  it("lists only purchasable unlocks with their status", () => {
    const purchasable = UNLOCKS.filter(isPurchasable);
    const owned = purchasable[0];
    const expensive = purchasable.find((unlock) => unlock.cost > 10 && unlock.id !== owned?.id);
    if (owned === undefined || expensive === undefined) throw new Error("catalog needs purchasable unlocks");
    const entries = shopEntries({ souls: 10, unlocks: [owned.id] });
    expect(entries).toHaveLength(purchasable.length);
    expect(entries.find((entry) => entry.unlock.id === owned.id)?.status).toBe("owned");
    expect(entries.find((entry) => entry.unlock.id === expensive.id)?.status).toBe("tooExpensive");
  });
});
