import { describe, expect, it } from "vitest";
import type { ItemRoll } from "../shared/loot/items";
import { notPickedUp, RoomLoot } from "./RoomLoot";

const katana: ItemRoll = { baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 40, quality: 0.5, extras: [] };
const hood: ItemRoll = { baseId: "hood", slot: "helmet", rarity: "common", itemLevel: 12, quality: 0.2, extras: [] };

describe("RoomLoot", () => {
  it("drops an item where its carrier dies, once", () => {
    const loot = new RoomLoot();
    expect(loot.reveal(1, "r1_0", [{ wave: 0, slot: 2, item: katana }])).toEqual([]);
    expect(loot.onKill({ floor: 1, roomId: "r1_0", wave: 0, slot: 1 }, 5, 5)).toEqual([]);
    expect(loot.onKill({ floor: 1, roomId: "r1_0", wave: 0, slot: 2 }, 10, 20)).toEqual([{ item: katana, x: 10, y: 20 }]);
    expect(loot.onKill({ floor: 1, roomId: "r1_0", wave: 0, slot: 2 }, 10, 20)).toEqual([]);
  });

  it("drops at the death point when the reveal arrives after the kill", () => {
    const loot = new RoomLoot();
    expect(loot.onKill({ floor: 2, roomId: "r0_1", wave: 1, slot: 0 }, 30, 40)).toEqual([]);
    expect(loot.reveal(2, "r0_1", [{ wave: 1, slot: 0, item: hood }])).toEqual([{ item: hood, x: 30, y: 40 }]);
  });

  it("keeps floors apart and ignores a second reveal of a room", () => {
    const loot = new RoomLoot();
    loot.reveal(1, "r1_0", [{ wave: 0, slot: 0, item: katana }]);
    expect(loot.reveal(1, "r1_0", [{ wave: 0, slot: 1, item: hood }])).toEqual([]);
    expect(loot.onKill({ floor: 2, roomId: "r1_0", wave: 0, slot: 0 }, 0, 0)).toEqual([]);
    expect(loot.onKill({ floor: 1, roomId: "r1_0", wave: 0, slot: 1 }, 0, 0)).toEqual([]);
    expect(loot.onKill({ floor: 1, roomId: "r1_0", wave: 0, slot: 0 }, 0, 0)).toHaveLength(1);
  });
});

describe("notPickedUp", () => {
  it("removes each picked-up item once, matching by value", () => {
    expect(notPickedUp([katana, hood, { ...katana }], [{ ...katana }])).toEqual([hood, katana]);
    expect(notPickedUp([hood], [])).toEqual([hood]);
  });
});
