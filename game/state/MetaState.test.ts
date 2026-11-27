import { describe, expect, it } from "vitest";
import { MetaState, type KeyValueStorage } from "./MetaState";

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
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
