import { describe, expect, it } from "vitest";
import { Cooldown } from "./time";

describe("Cooldown", () => {
  it("triggers once per duration", () => {
    const cooldown = new Cooldown(100);
    expect(cooldown.trigger(0)).toBe(true);
    expect(cooldown.trigger(50)).toBe(false);
    expect(cooldown.remainingFraction(50)).toBeCloseTo(0.5);
    expect(cooldown.trigger(100)).toBe(true);
  });

  it("resets", () => {
    const cooldown = new Cooldown(1000);
    cooldown.trigger(0);
    cooldown.reset();
    expect(cooldown.isReady(1)).toBe(true);
  });
});
