import { describe, expect, it } from "vitest";
import { pickWeighted, pickWeightedMonster } from "./spawn";
import { makeEnemyProfile } from "../../testProfiles";

describe("pickWeighted", () => {
  const common = makeEnemyProfile({ id: "common", spawnWeight: 3 });
  const rare = makeEnemyProfile({ id: "rare", spawnWeight: 1 });

  it("maps the unit roll onto cumulative weights", () => {
    expect(pickWeighted([common, rare], 0).id).toBe("common");
    expect(pickWeighted([common, rare], 0.74).id).toBe("common");
    expect(pickWeighted([common, rare], 0.76).id).toBe("rare");
    expect(pickWeighted([common, rare], 0.9999).id).toBe("rare");
  });

  it("throws on an empty list", () => {
    expect(() => pickWeighted([], 0.5)).toThrow();
  });

  it("always returns a registered monster", () => {
    for (const roll of [0, 0.25, 0.5, 0.75, 0.999]) {
      expect(pickWeightedMonster(roll).id).toBeTruthy();
    }
  });
});
