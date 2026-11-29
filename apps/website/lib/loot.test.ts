import { describe, expect, it } from "vitest";
import { EMPTY_LOADOUT, type ItemInstance, type ItemRoll } from "@kensai/game/shared/loot/items";
import { loadoutRequestSchema, planGrant, resolveLoadout } from "./loot";

const WEAPON_ID = "11111111-1111-4111-8111-111111111111";
const RELIC_ID = "22222222-2222-4222-8222-222222222222";
const OTHER_ID = "33333333-3333-4333-8333-333333333333";

function roll(overrides: Partial<ItemRoll> = {}): ItemRoll {
  return { baseId: "katana", slot: "weapon", rarity: "common", itemLevel: 50, quality: 0.5, extras: [], ...overrides };
}

const owned: ItemInstance[] = [
  { ...roll(), id: WEAPON_ID },
  { ...roll({ baseId: "hourglass", slot: "relic" }), id: RELIC_ID },
];

describe("resolveLoadout", () => {
  it("equips owned items in their slots", () => {
    const result = resolveLoadout({ weapon: WEAPON_ID, relic: RELIC_ID }, owned);
    expect(result).toEqual({ ok: true, loadout: { ...EMPTY_LOADOUT, weapon: owned[0], relic: owned[1] } });
    expect(resolveLoadout({}, owned)).toEqual({ ok: true, loadout: EMPTY_LOADOUT });
  });

  it("equips armor pieces in their own slots only", () => {
    const helmet: ItemInstance = { ...roll({ baseId: "kabuto", slot: "helmet" }), id: OTHER_ID };
    expect(resolveLoadout({ helmet: OTHER_ID }, [...owned, helmet])).toEqual({ ok: true, loadout: { ...EMPTY_LOADOUT, helmet } });
    expect(resolveLoadout({ boots: OTHER_ID }, [...owned, helmet]).ok).toBe(false);
  });

  it("refuses items the player doesn't own or in the wrong slot", () => {
    expect(resolveLoadout({ weapon: OTHER_ID }, owned).ok).toBe(false);
    expect(resolveLoadout({ weapon: RELIC_ID }, owned).ok).toBe(false);
  });

  it("parses a missing loadout as empty and refuses non-uuid ids", () => {
    expect(loadoutRequestSchema.parse(undefined)).toEqual({});
    expect(loadoutRequestSchema.safeParse({ weapon: "nope" }).success).toBe(false);
  });
});

describe("planGrant", () => {
  const banked = [
    { floor: 1, drops: [roll(), roll({ rarity: "rare" })] },
    { floor: 2, drops: [roll({ rarity: "legendary" })] },
  ];

  it("keeps everything under the cap with per-floor drop indexes", () => {
    const plan = planGrant(banked, 0, 10);
    expect(plan.keep.map((drop) => [drop.floor, drop.dropIndex])).toEqual([[1, 0], [1, 1], [2, 0]]);
    expect(plan.salvaged).toEqual([]);
    expect(plan.salvageSouls).toBe(0);
  });

  it("salvages drops beyond the cap", () => {
    const plan = planGrant(banked, 9, 10);
    expect(plan.keep).toHaveLength(1);
    expect(plan.salvaged).toHaveLength(2);
    expect(plan.salvageSouls).toBeGreaterThan(0);
    expect(planGrant(banked, 12, 10).keep).toEqual([]);
  });
});
