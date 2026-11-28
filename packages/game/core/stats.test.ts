import { describe, expect, it } from "vitest";
import { computeStats, makeBaseStats, withoutSource, type StatModifier } from "./stats";

const base = makeBaseStats({ moveSpeed: 200, maxHealth: 3, rangedDamage: 2 });

describe("computeStats", () => {
  it("returns the base with no modifiers", () => {
    expect(computeStats(base, [])).toEqual(base);
  });

  it("applies flat before percent", () => {
    const modifiers: StatModifier[] = [
      { stat: "rangedDamage", kind: "flat", value: 2, source: "a" },
      { stat: "rangedDamage", kind: "percent", value: 0.5, source: "b" },
    ];
    // (2 + 2) * 1.5
    expect(computeStats(base, modifiers).rangedDamage).toBe(6);
  });

  it("adds percent modifiers together instead of compounding", () => {
    const modifiers: StatModifier[] = [
      { stat: "moveSpeed", kind: "percent", value: 0.1, source: "a" },
      { stat: "moveSpeed", kind: "percent", value: 0.1, source: "b" },
    ];
    expect(computeStats(base, modifiers).moveSpeed).toBeCloseTo(240);
  });

  it("clamps to caps", () => {
    const modifiers: StatModifier[] = [
      { stat: "critChance", kind: "flat", value: 5, source: "a" },
      { stat: "maxHealth", kind: "flat", value: -10, source: "b" },
    ];
    const result = computeStats(base, modifiers);
    expect(result.critChance).toBe(1);
    expect(result.maxHealth).toBe(1);
  });

  it("does not mutate its inputs", () => {
    const modifiers: StatModifier[] = [{ stat: "armor", kind: "flat", value: 0.2, source: "a" }];
    computeStats(base, modifiers);
    expect(base.armor).toBe(0);
  });
});

describe("withoutSource", () => {
  it("removes only that source", () => {
    const keep: StatModifier = { stat: "armor", kind: "flat", value: 0.1, source: "keep" };
    const drop: StatModifier = { stat: "armor", kind: "flat", value: 0.1, source: "drop" };
    expect(withoutSource([keep, drop], "drop")).toEqual([keep]);
  });
});
