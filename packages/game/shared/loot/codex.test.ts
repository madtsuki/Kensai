import { describe, expect, it } from "vitest";
import { MYTHIC_BASES, UNIQUE_BASES } from "./catalog";
import { claimedText, codexEntries, codexResponseSchema, findText } from "./codex";
import { boardName } from "../../ui/armoryModel";

describe("codex", () => {
  it("lists every Mythic, then every unique, with lore and lines", () => {
    const entries = codexEntries();
    expect(entries.map((entry) => entry.id)).toEqual([...MYTHIC_BASES, ...UNIQUE_BASES].map((base) => base.id));
    for (const entry of entries) {
      expect(entry.flavor.length).toBeGreaterThan(0);
      expect(entry.source.startsWith("Drops from:")).toBe(true);
      expect(entry.lines.length).toBeGreaterThan(0);
      expect(entry.rarity === "mythic").toBe(entry.supply !== null);
    }
  });

  it("formats supply and finds", () => {
    expect(claimedText({ id: "muramasa", supply: 10, claimed: 3, holders: [] })).toBe("3 / 10 claimed");
    expect(claimedText({ id: "muramasa", supply: 10, claimed: 10, holders: [] })).toBe("All 10 claimed");
    expect(findText({ mythicId: "muramasa", serial: 4, supply: 10, name: "Kensai_42", at: "" })).toBe("Kensai_42 found Muramasa #4 / 10");
    expect(codexResponseSchema.parse({})).toEqual({ mythics: [], feed: [] });
  });

  it("marks Mythic holders and revives on boards", () => {
    expect(boardName({ username: "Ann", mythics: 0, revived: false })).toBe("Ann");
    expect(boardName({ username: "Ann", mythics: 2, revived: true })).toBe("Ann ◆◆ ♻");
    expect(boardName({ username: "Ann", mythics: 5, revived: false })).toBe("Ann ◆5");
  });
});
