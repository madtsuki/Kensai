import { describe, expect, it } from "vitest";
import { createRng, createRunRng, generateSeed, RNG_STREAMS } from "./rng";

function sample(seed: string, count: number): number[] {
  const rng = createRng(seed);
  return Array.from({ length: count }, () => rng.next());
}

describe("createRng", () => {
  it("is deterministic per seed", () => {
    expect(sample("kensai", 50)).toEqual(sample("kensai", 50));
  });

  it("differs across seeds", () => {
    expect(sample("seed-a", 10)).not.toEqual(sample("seed-b", 10));
  });

  it("stays in [0, 1) and is roughly uniform", () => {
    const values = sample("uniform", 20_000);
    expect(Math.min(...values)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...values)).toBeLessThan(1);
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    expect(mean).toBeGreaterThan(0.48);
    expect(mean).toBeLessThan(0.52);
  });

  it("int is inclusive and in range", () => {
    const rng = createRng("ints");
    const seen = new Set<number>();
    for (let draw = 0; draw < 2000; draw += 1) {
      const value = rng.int(1, 6);
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(6);
      seen.add(value);
    }
    expect(seen.size).toBe(6);
  });

  it("chance respects 0 and 1", () => {
    const rng = createRng("chance");
    expect(rng.chance(0)).toBe(false);
    expect(rng.chance(1)).toBe(true);
  });

  it("weighted never picks zero-weight items", () => {
    const rng = createRng("weights");
    for (let draw = 0; draw < 500; draw += 1) {
      expect(rng.weighted(["never", "always"], (item) => (item === "never" ? 0 : 1))).toBe("always");
    }
    expect(() => rng.weighted(["a"], () => 0)).toThrow();
  });

  it("shuffle keeps the same elements", () => {
    const rng = createRng("shuffle");
    const input = [1, 2, 3, 4, 5, 6, 7, 8];
    expect([...rng.shuffle(input)].sort((left, right) => left - right)).toEqual(input);
  });

  it("pick throws on empty", () => {
    expect(() => createRng("empty").pick([])).toThrow();
  });
});

describe("createRunRng", () => {
  it("keeps streams independent", () => {
    const first = createRunRng("RUNSEED");
    const second = createRunRng("RUNSEED");
    // Extra draws on "combat" in one run must not change "layout" in either.
    for (let draw = 0; draw < 25; draw += 1) first.stream("combat").next();
    const layoutA = Array.from({ length: 10 }, () => first.stream("layout").next());
    const layoutB = Array.from({ length: 10 }, () => second.stream("layout").next());
    expect(layoutA).toEqual(layoutB);
  });

  it("gives each stream its own sequence", () => {
    const run = createRunRng("RUNSEED");
    const firsts = RNG_STREAMS.map((name) => run.stream(name).next());
    expect(new Set(firsts).size).toBe(RNG_STREAMS.length);
  });
});

describe("generateSeed", () => {
  it("returns readable seeds of the requested length", () => {
    expect(generateSeed(12)).toMatch(/^[A-Z2-9]{12}$/);
  });
});
