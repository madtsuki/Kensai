import { describe, expect, it } from "vitest";
import { floorSeedFor, rngSeedFor } from "./runSeeds";

describe("run seeds", () => {
  it("are stable for the same run seed and secret", () => {
    expect(floorSeedFor("RUN", 2, "secret")).toBe(floorSeedFor("RUN", 2, "secret"));
    expect(rngSeedFor("RUN", "secret")).toBe(rngSeedFor("RUN", "secret"));
  });

  it("differ per floor, from the rng seed and from the run seed", () => {
    const seeds = new Set([rngSeedFor("RUN", "secret"), floorSeedFor("RUN", 1, "secret"), floorSeedFor("RUN", 2, "secret"), "RUN"]);
    expect(seeds.size).toBe(4);
  });

  it("depend on the secret", () => {
    expect(floorSeedFor("RUN", 1, "secret")).not.toBe(floorSeedFor("RUN", 1, "other"));
  });
});
