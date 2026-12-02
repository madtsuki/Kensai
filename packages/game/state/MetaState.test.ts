import { describe, expect, it } from "vitest";
import { EMPTY_EQUIPPED, MetaState, type KeyValueStorage, type LoadoutSync } from "./MetaState";
import type { ItemSlot } from "../shared/loot/catalog";
import type { HeroLoadouts } from "../shared/loot/loadouts";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

/** Records what MetaState sends; a seed resolves to `seedAnswer`. */
function fakeSync(seedAnswer: HeroLoadouts | null) {
  const slots: Array<{ heroId: string; slot: ItemSlot; itemId: string | null }> = [];
  const seeds: HeroLoadouts[] = [];
  const sync: LoadoutSync & { slots: typeof slots; seeds: typeof seeds } = {
    slots,
    seeds,
    saveLoadoutSlot: async (heroId, slot, itemId) => {
      slots.push({ heroId, slot, itemId });
      return null;
    },
    seedLoadouts: async (loadouts) => {
      seeds.push(loadouts);
      return seedAnswer;
    },
  };
  return sync;
}

describe("MetaState", () => {
  it("starts empty and persists changes", () => {
    const storage = memoryStorage();
    const meta = MetaState.useStorageForTests(storage);
    expect(meta.getSouls()).toBe(0);
    meta.addSouls(25);
    meta.selectHero("Cavegirl");

    const reloaded = MetaState.useStorageForTests(storage);
    expect(reloaded.getSouls()).toBe(25);
    expect(reloaded.getSelectedHeroId()).toBe("Cavegirl");
  });

  it("ignores corrupted storage", () => {
    const meta = MetaState.useStorageForTests(memoryStorage({ "kensai-meta": "{not json" }));
    expect(meta.getSouls()).toBe(0);
  });

  it("purchases unlocks once and only when affordable", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    expect(meta.purchaseUnlock("hero:cavegirl", 10)).toBe(false);
    meta.addSouls(15);
    expect(meta.purchaseUnlock("hero:cavegirl", 10)).toBe(true);
    expect(meta.purchaseUnlock("hero:cavegirl", 1)).toBe(false);
    expect(meta.getSouls()).toBe(5);
    expect(meta.isUnlocked("hero:cavegirl")).toBe(true);
  });

  it("records run results", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    meta.recordRunEnd(120, 4);
    meta.recordRunEnd(80, 2);
    const snapshot = meta.toSnapshot();
    expect(snapshot.runsPlayed).toBe(2);
    expect(snapshot.bestScore).toBe(120);
    expect(snapshot.souls).toBe(6);
  });

  it("works without storage", () => {
    const meta = MetaState.useStorageForTests(null);
    meta.addSouls(3);
    expect(meta.getSouls()).toBe(3);
  });
});

describe("MetaState loot", () => {
  const katana = { id: "w1", baseId: "katana", slot: "weapon", rarity: "rare", itemLevel: 120, quality: 0.4, extras: [] } as const;

  it("parses old saves without loot fields", () => {
    const old = JSON.stringify({ version: 1, souls: 3, unlocks: [], selectedHeroId: null, runsPlayed: 0, bestScore: 0 });
    const meta = MetaState.useStorageForTests(memoryStorage({ "kensai-meta": old }));
    expect(meta.getSouls()).toBe(3);
    expect(meta.getItems()).toEqual([]);
    expect(meta.getMaxTier()).toBe(1);
    expect(meta.getEquipped("NinjaDark")).toEqual(EMPTY_EQUIPPED);
  });

  it("equips owned items only and clears them when the server drops them", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }], maxTier: 3 });
    expect(meta.equip("NinjaDark", "weapon", "w1")).toBe(true);
    expect(meta.equip("NinjaDark", "relic", "w1")).toBe(false);
    expect(meta.getEquippedItem("NinjaDark", "weapon")?.id).toBe("w1");
    meta.selectTier(5);
    expect(meta.getSelectedTier()).toBe(3);

    meta.applyServerProfile({ souls: 0, unlocks: [], items: [], maxTier: 2 });
    expect(meta.getEquipped("NinjaDark").weapon).toBeNull();
    expect(meta.getSelectedTier()).toBe(2);
  });

  it("keeps a separate loadout per hero", () => {
    const storage = memoryStorage();
    const meta = MetaState.useStorageForTests(storage);
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }] });
    meta.equip("NinjaDark", "weapon", "w1");
    expect(meta.getEquippedLoadoutIds("NinjaDark").weapon).toBe("w1");
    expect(meta.getEquippedLoadoutIds("Hero").weapon).toBeNull();

    const reloaded = MetaState.useStorageForTests(storage);
    expect(reloaded.getEquipped("NinjaDark").weapon).toBe("w1");
    expect(reloaded.getEquipped("Hero")).toEqual(EMPTY_EQUIPPED);
  });

  it("lets two heroes wear the same item and clears it from both when it's gone", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }] });
    meta.equip("NinjaDark", "weapon", "w1");
    meta.equip("Hero", "weapon", "w1");
    expect(meta.heroesWearing("w1").sort()).toEqual(["Hero", "NinjaDark"]);

    meta.equip("Hero", "weapon", null);
    expect(meta.heroesWearing("w1")).toEqual(["NinjaDark"]);

    meta.equip("Hero", "weapon", "w1");
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [] });
    expect(meta.heroesWearing("w1")).toEqual([]);
  });

  it("sends each equip to the server", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    const sync = fakeSync(null);
    meta.setLoadoutSync(sync);
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }], loadouts: { Hero: { ...EMPTY_EQUIPPED } } });
    meta.equip("Hero", "weapon", "w1");
    expect(sync.slots).toEqual([{ heroId: "Hero", slot: "weapon", itemId: "w1" }]);
    expect(sync.seeds).toEqual([]);
  });

  it("takes the server's loadouts when it has some", () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    const sync = fakeSync(null);
    meta.setLoadoutSync(sync);
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }] });
    meta.equip("NinjaDark", "weapon", "w1");
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }], loadouts: { Hero: { ...EMPTY_EQUIPPED, weapon: "w1" } } });
    expect(meta.getEquipped("NinjaDark")).toEqual(EMPTY_EQUIPPED);
    expect(meta.getEquipped("Hero").weapon).toBe("w1");
    expect(sync.seeds).toEqual([]);
  });

  it("sends this device's loadouts up once when the server has none, then takes its answer", async () => {
    const meta = MetaState.useStorageForTests(memoryStorage());
    const sync = fakeSync({ Hero: { ...EMPTY_EQUIPPED, weapon: "w1" } });
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }] });
    meta.equip("NinjaDark", "weapon", "w1");
    meta.setLoadoutSync(sync);
    meta.applyServerProfile({ souls: 0, unlocks: [], items: [{ ...katana, extras: [] }], loadouts: {} });
    expect(sync.seeds).toEqual([{ NinjaDark: { ...EMPTY_EQUIPPED, weapon: "w1" } }]);
    await Promise.resolve();
    await Promise.resolve();
    expect(meta.getEquipped("Hero").weapon).toBe("w1");
    expect(meta.getEquipped("NinjaDark")).toEqual(EMPTY_EQUIPPED);
  });

  it("gives every hero the gear of a save from before per-hero loadouts", () => {
    const old = JSON.stringify({
      version: 1,
      souls: 0,
      unlocks: [],
      selectedHeroId: "Hero",
      runsPlayed: 0,
      bestScore: 0,
      items: [katana],
      equipped: { ...EMPTY_EQUIPPED, weapon: "w1" },
    });
    const meta = MetaState.useStorageForTests(memoryStorage({ "kensai-meta": old }));
    expect(meta.getEquippedItem("NinjaDark", "weapon")?.id).toBe("w1");
    expect(meta.getEquippedItem("Hero", "weapon")?.id).toBe("w1");
  });
});
