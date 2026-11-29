import { describe, expect, it } from "vitest";
import {
  draftChoiceCount,
  earnedExclusives,
  isPurchasable,
  requirementLabel,
  getUnlock,
  isAugmentAvailable,
  isHeroUnlocked,
  LOCKED_AUGMENT_IDS,
  soulsForRun,
  UNLOCKS,
} from "./meta";
import { getAugment } from "../content/augments";
import { HERO_PROFILES } from "../content/heroes";

describe("soulsForRun", () => {
  it("rewards progress and never goes negative", () => {
    const empty = { floorsCleared: 0, roomsCleared: 0, kills: 0, bossesKilled: 0, victory: false };
    expect(soulsForRun(empty)).toBe(0);
    const deeper = { floorsCleared: 2, roomsCleared: 14, kills: 60, bossesKilled: 2, victory: false };
    expect(soulsForRun(deeper)).toBeGreaterThan(soulsForRun({ ...deeper, floorsCleared: 1, bossesKilled: 1 }));
    expect(soulsForRun({ ...deeper, victory: true })).toBeGreaterThan(soulsForRun(deeper));
  });
});

describe("unlock catalog", () => {
  it("has unique ids, positive costs and valid references", () => {
    expect(new Set(UNLOCKS.map((unlock) => unlock.id)).size).toBe(UNLOCKS.length);
    for (const unlock of UNLOCKS) {
      if (isPurchasable(unlock)) expect(unlock.cost).toBeGreaterThan(0);
      else expect(unlock.requirement?.count).toBeGreaterThan(0);
      if (unlock.heroId !== undefined) expect(HERO_PROFILES[unlock.heroId]).toBeDefined();
      if (unlock.characterId !== undefined) expect(HERO_PROFILES[unlock.characterId]).toBeDefined();
      for (const augmentId of unlock.augments ?? []) expect(getAugment(augmentId)).toBeDefined();
    }
  });

  it("never sells exclusives and grants them by medal count", () => {
    const exclusives = UNLOCKS.filter((unlock) => !isPurchasable(unlock));
    expect(exclusives.length).toBeGreaterThan(0);
    expect(earnedExclusives({}).length).toBe(0);
    expect(earnedExclusives({ flawless_boss: 1 }).map((unlock) => unlock.id)).toEqual(["skin:NinjaMasked"]);
    const masked = getUnlock("skin:NinjaMasked");
    expect(masked !== undefined && requirementLabel(masked)).toBe("Flawless Boss ×1");
  });

  it("gates locked augments behind their pool", () => {
    expect(LOCKED_AUGMENT_IDS.has("chain_lightning")).toBe(true);
    expect(isAugmentAvailable("chain_lightning", [])).toBe(false);
    expect(isAugmentAvailable("chain_lightning", ["pool:arcane"])).toBe(true);
    expect(isAugmentAvailable("vitality", [])).toBe(true);
  });

  it("gates heroes and draft size", () => {
    expect(isHeroUnlocked("NinjaDark", [])).toBe(true);
    expect(isHeroUnlocked("Cavegirl", [])).toBe(false);
    expect(isHeroUnlocked("Cavegirl", ["hero:Cavegirl"])).toBe(true);
    expect(isHeroUnlocked("Hero", [])).toBe(false);
    expect(isHeroUnlocked("Hero", ["hero:Hero"])).toBe(true);
    expect(draftChoiceCount([])).toBe(3);
    expect(draftChoiceCount(["draft:extra_choice"])).toBe(4);
    expect(getUnlock("nope")).toBeUndefined();
  });
});
