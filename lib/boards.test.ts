import { describe, expect, it } from "vitest";
import { dailySeed, isValidDay, utcDate, weekRange } from "./boards";

describe("boards", () => {
  it("formats UTC dates", () => {
    expect(utcDate(new Date("2026-11-27T23:30:00Z"))).toBe("2026-11-27");
  });

  it("finds the Monday-Sunday week", () => {
    expect(weekRange("2026-11-27")).toEqual({ start: "2026-11-23", end: "2026-11-29" });
    expect(weekRange("2026-11-23")).toEqual({ start: "2026-11-23", end: "2026-11-29" });
    expect(weekRange("2026-11-29")).toEqual({ start: "2026-11-23", end: "2026-11-29" });
  });

  it("gives everyone the same daily seed, different per day and secret", () => {
    expect(dailySeed("2026-11-27", "s")).toBe(dailySeed("2026-11-27", "s"));
    expect(dailySeed("2026-11-27", "s")).not.toBe(dailySeed("2026-11-28", "s"));
    expect(dailySeed("2026-11-27", "s")).not.toBe(dailySeed("2026-11-27", "t"));
    expect(dailySeed("2026-11-27", "s")).toMatch(/^D[A-Z2-9]{9}$/);
  });

  it("validates day strings", () => {
    expect(isValidDay("2026-11-27")).toBe(true);
    expect(isValidDay("2026-13-45")).toBe(false);
    expect(isValidDay("yesterday")).toBe(false);
  });
});
