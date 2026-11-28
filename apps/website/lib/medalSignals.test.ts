import { describe, expect, it } from "vitest";
import { MEDAL_OUTLIER_RULES, medalOutliers } from "./medalSignals";

describe("medalOutliers", () => {
  it("needs enough runs before judging", () => {
    expect(medalOutliers({ runs: MEDAL_OUTLIER_RULES.minRuns - 1, fightingRoomsCleared: 100, medals: { untouchable: 100 } })).toEqual([]);
  });

  it("reports medals above their believable rate", () => {
    const outliers = medalOutliers({ runs: 30, fightingRoomsCleared: 200, medals: { untouchable: 180, flawless_boss: 10, quad_slash: 40 } });
    expect(outliers.map((outlier) => outlier.medal)).toEqual(["untouchable"]);
    expect(outliers[0]?.rate).toBe(0.9);
  });

  it("leaves a strong but human player alone", () => {
    expect(medalOutliers({ runs: 50, fightingRoomsCleared: 400, medals: { untouchable: 120, flawless_boss: 12, last_breath: 20 } })).toEqual([]);
  });
});
