import { describe, expect, it } from "vitest";
import { EMPTY_LOADOUT, type ItemInstance } from "./items";
import { bankedItemId, bankedRunItems, isBankedItemId, runEquipRequest, runEquipRequestSchema, withSlot } from "./runGear";

const katana: Omit<ItemInstance, "id"> = { baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 50, quality: 0.5, extras: [] };
const ownedId = "6f1c1a52-8f3e-4c55-9d0e-2b8a4f6f1e01";

describe("run gear", () => {
  it("gives each banked drop a run id by floor and index", () => {
    const items = bankedRunItems([
      { floor: 1, drops: [katana, { ...katana, itemLevel: 60 }] },
      { floor: 2, drops: [katana] },
    ]);
    expect(items.map((item) => item.id)).toEqual(["run:1:0", "run:1:1", "run:2:0"]);
    expect(items[1]?.itemLevel).toBe(60);
    expect(isBankedItemId(bankedItemId(3, 4))).toBe(true);
    expect(isBankedItemId(ownedId)).toBe(false);
  });

  it("builds requests the server schema accepts", () => {
    const banked = runEquipRequest("weapon", { ...katana, id: bankedItemId(2, 5) });
    expect(banked).toEqual({ slot: "weapon", item: { kind: "banked", floor: 2, index: 5 } });
    const owned = runEquipRequest("weapon", { ...katana, id: ownedId });
    expect(owned).toEqual({ slot: "weapon", item: { kind: "owned", id: ownedId } });
    const off = runEquipRequest("relic", null);
    for (const request of [banked, owned, off]) expect(runEquipRequestSchema.safeParse(request).success).toBe(true);
    expect(runEquipRequestSchema.safeParse({ slot: "weapon", item: { kind: "owned", id: "not-a-uuid" } }).success).toBe(false);
    expect(runEquipRequestSchema.safeParse({ slot: "weapon", item: { kind: "banked", floor: 0, index: 0 } }).success).toBe(false);
  });

  it("changes only the named slot", () => {
    const item = { ...katana, id: "run:1:0" };
    const loadout = withSlot(EMPTY_LOADOUT, "weapon", item);
    expect(loadout).toEqual({ ...EMPTY_LOADOUT, weapon: item });
    expect(withSlot(loadout, "weapon", null)).toEqual(EMPTY_LOADOUT);
  });
});
