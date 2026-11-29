import { describe, expect, it } from "vitest";
import { accountLevel, runXp, totalXpForLevel, xpForAccountLevel } from "./lifetimeXp";
import { xpForNextLevel } from "../content/talents";

describe("lifetime XP", () => {
  it("sums the XP curve up to a level", () => {
    expect(totalXpForLevel(1)).toBe(0);
    expect(totalXpForLevel(3)).toBe(xpForNextLevel(1) + xpForNextLevel(2));
  });

  it("adds the progress into the final level, never a whole extra level", () => {
    expect(runXp(3, 4)).toBe(totalXpForLevel(3) + 4);
    expect(runXp(3, 9999)).toBe(totalXpForLevel(4) - 1);
    expect(runXp(1, -5)).toBe(0);
  });

  it("turns lifetime XP into an unlimited account level", () => {
    expect(accountLevel(0)).toEqual({ level: 1, progress: 0, needed: xpForAccountLevel(1) });
    expect(accountLevel(xpForAccountLevel(1))).toEqual({ level: 2, progress: 0, needed: xpForAccountLevel(2) });
    expect(accountLevel(10_000_000).level).toBeGreaterThan(500);
  });
});
