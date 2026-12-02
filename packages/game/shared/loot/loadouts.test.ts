import { describe, expect, it } from "vitest";
import { EMPTY_EQUIPPED, loadoutSlotRequestSchema, sanitizeLoadouts, withSlot } from "./loadouts";

const katana = { id: "11111111-1111-4111-8111-111111111111", slot: "weapon" } as const;
const helm = { id: "22222222-2222-4222-8222-222222222222", slot: "helmet" } as const;

describe("sanitizeLoadouts", () => {
  it("keeps owned items in their own slot and empties the rest", () => {
    const loadouts = {
      NinjaDark: { ...EMPTY_EQUIPPED, weapon: katana.id, helmet: katana.id, boots: "gone" },
      Hero: { ...EMPTY_EQUIPPED, helmet: helm.id },
    };
    expect(sanitizeLoadouts(loadouts, [katana, helm])).toEqual({
      NinjaDark: { ...EMPTY_EQUIPPED, weapon: katana.id },
      Hero: { ...EMPTY_EQUIPPED, helmet: helm.id },
    });
  });

  it("drops heroes that aren't playable and keeps emptied loadouts", () => {
    const loadouts = { Monk: { ...EMPTY_EQUIPPED, weapon: katana.id }, Hero: { ...EMPTY_EQUIPPED } };
    expect(sanitizeLoadouts(loadouts, [katana])).toEqual({ Hero: { ...EMPTY_EQUIPPED } });
  });
});

describe("withSlot", () => {
  it("changes one slot of one hero, starting from an empty loadout", () => {
    const loadouts = withSlot({}, "Hero", "weapon", katana.id);
    expect(loadouts).toEqual({ Hero: { ...EMPTY_EQUIPPED, weapon: katana.id } });
    expect(withSlot(loadouts, "Hero", "helmet", helm.id).Hero).toEqual({ ...EMPTY_EQUIPPED, weapon: katana.id, helmet: helm.id });
  });
});

describe("loadoutSlotRequestSchema", () => {
  it("accepts a playable hero, a slot and an item id or null", () => {
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "Hero", slot: "weapon", itemId: katana.id }).success).toBe(true);
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "NinjaDark", slot: "relic", itemId: null }).success).toBe(true);
  });

  it("refuses unknown heroes, slots and ids", () => {
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "Monk", slot: "weapon", itemId: null }).success).toBe(false);
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "Hero", slot: "ring", itemId: null }).success).toBe(false);
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "Hero", slot: "weapon", itemId: "not-a-uuid" }).success).toBe(false);
    expect(loadoutSlotRequestSchema.safeParse({ heroId: "{Hero}", slot: "weapon", itemId: null }).success).toBe(false);
  });
});
