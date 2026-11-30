import { describe, expect, it } from "vitest";
import { AUGMENTS } from "@kensai/game/content/augments";
import { rollDraft } from "@kensai/game/builds/draft";
import { createRng } from "@kensai/game/core/rng";
import { adminAugmentEntries, offerChances } from "./adminAugments";

describe("offerChances", () => {
  it("adds up to the number of choices", () => {
    const chances = offerChances(AUGMENTS, 3, "common");
    const total = [...chances.values()].reduce((sum, chance) => sum + chance, 0);
    expect(total).toBeCloseTo(3, 9);
  });

  it("matches rollDraft", () => {
    const pool = AUGMENTS.filter((augment) => augment.rarity !== "common");
    const chances = offerChances(pool, 3, "rare");
    const rng = createRng("augment-odds");
    const samples = 20000;
    const counts = new Map<string, number>();
    for (let index = 0; index < samples; index += 1) {
      for (const augment of rollDraft(rng, new Map(), { count: 3, minRarity: "rare", pool })) {
        counts.set(augment.id, (counts.get(augment.id) ?? 0) + 1);
      }
    }
    for (const [id, chance] of chances) {
      const spread = 4.5 * Math.sqrt(samples * chance * (1 - chance)) + 2;
      expect(Math.abs((counts.get(id) ?? 0) - samples * chance), id).toBeLessThan(spread);
    }
  });
});

describe("adminAugmentEntries", () => {
  it("lists every augment once, each offered by at least one draft", () => {
    const entries = adminAugmentEntries();
    expect(entries.map((entry) => entry.id).sort()).toEqual(AUGMENTS.map((augment) => augment.id).sort());
    for (const entry of entries) {
      const best = Math.max(...entry.offerChances.map((chance) => chance.allUnlocked ?? 0));
      expect(best, entry.id).toBeGreaterThan(0);
    }
  });

  it("keeps pool-locked augments out of the base pool", () => {
    for (const entry of adminAugmentEntries().filter((candidate) => candidate.unlockName !== null)) {
      expect(entry.offerChances.every((chance) => chance.base === null), entry.id).toBe(true);
    }
  });
});
