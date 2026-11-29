import { describe, expect, it } from "vitest";
import { PickGate } from "./pickGate";

describe("PickGate", () => {
  it("ignores presses during the grace period", () => {
    const gate = new PickGate(1000, 500);
    gate.press("card", 1200);
    expect(gate.release("card", 1600)).toBe(false);
  });

  it("ignores a release without a press (attack click held when the overlay opened)", () => {
    const gate = new PickGate(1000, 500);
    expect(gate.release("card", 2000)).toBe(false);
  });

  it("picks on press and release of the same choice after the grace period", () => {
    const gate = new PickGate(1000, 500);
    gate.press("card", 1600);
    expect(gate.release("card", 1700)).toBe(true);
  });

  it("does not pick when the release lands on another choice or after leaving", () => {
    const gate = new PickGate(0, 100);
    gate.press("first", 200);
    expect(gate.release("second", 250)).toBe(false);
    gate.press("first", 300);
    gate.cancel("first");
    expect(gate.release("first", 350)).toBe(false);
  });

  it("re-arms on reset", () => {
    const gate = new PickGate(0, 100);
    gate.reset(1000);
    expect(gate.isArmed(500)).toBe(false);
    expect(gate.isArmed(1100)).toBe(true);
  });
});
