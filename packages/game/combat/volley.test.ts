import { describe, expect, it } from "vitest";
import { volleyOffsets } from "./Volley";

describe("volleyOffsets", () => {
  it("fires a single shot straight at the aim", () => {
    expect(volleyOffsets(1, Math.PI / 3)).toEqual([0]);
  });

  it("spreads a fan evenly from edge to edge", () => {
    const offsets = volleyOffsets(3, Math.PI / 2);
    expect(offsets[0]).toBeCloseTo(-Math.PI / 4);
    expect(offsets[1]).toBeCloseTo(0);
    expect(offsets[2]).toBeCloseTo(Math.PI / 4);
  });

  it("spaces a full ring with no doubled shot", () => {
    const offsets = volleyOffsets(8, Math.PI * 2);
    expect(offsets).toHaveLength(8);
    const directions = new Set(offsets.map((offset) => Math.round(Math.cos(offset) * 1000) + ":" + Math.round(Math.sin(offset) * 1000)));
    expect(directions.size).toBe(8);
  });

  it("rotates rings", () => {
    expect(volleyOffsets(4, Math.PI * 2, 0.3)[0]).toBeCloseTo(0.3);
  });
});
