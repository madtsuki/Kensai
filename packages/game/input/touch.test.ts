import { describe, expect, it } from "vitest";
import { EMPTY_ACTION_FRAME, mergeActionFrames } from "./actions";
import { joystickVector, pickAutoAim, TouchInputState } from "./touch";

describe("mergeActionFrames", () => {
  it("lets later sources override movement and aim, and ORs buttons", () => {
    const keyboard = { ...EMPTY_ACTION_FRAME, moveX: 1, attack: true };
    const pad = { ...EMPTY_ACTION_FRAME, moveY: -0.5, aimAngle: 1, dodgePressed: true };
    const merged = mergeActionFrames([keyboard, null, pad]);
    expect(merged).toMatchObject({ moveX: 0, moveY: -0.5, aimAngle: 1, attack: true, dodgePressed: true });
  });

  it("keeps earlier movement when later sources are idle", () => {
    const merged = mergeActionFrames([{ ...EMPTY_ACTION_FRAME, moveX: -1 }, EMPTY_ACTION_FRAME]);
    expect(merged.moveX).toBe(-1);
  });
});

describe("joystickVector", () => {
  it("ignores the deadzone and clamps to length 1", () => {
    expect(joystickVector({ x: 0, y: 0 }, { x: 5, y: 0 }, 50, 0.2)).toEqual({ x: 0, y: 0 });
    expect(joystickVector({ x: 0, y: 0 }, { x: 25, y: 0 }, 50, 0.2)).toEqual({ x: 0.5, y: 0 });
    const far = joystickVector({ x: 0, y: 0 }, { x: 300, y: 400 }, 50, 0.2);
    expect(Math.hypot(far.x, far.y)).toBeCloseTo(1);
    expect(far.x).toBeCloseTo(0.6);
  });
});

describe("TouchInputState", () => {
  it("reports nothing while inactive", () => {
    expect(new TouchInputState().frame()).toBeNull();
  });

  it("holds attack until released and fires taps once", () => {
    const touch = new TouchInputState();
    touch.active = true;
    touch.press("attack");
    touch.press("dodge");
    touch.release("dodge");
    expect(touch.frame()).toMatchObject({ attack: true, dodgePressed: true });
    expect(touch.frame()).toMatchObject({ attack: true, dodgePressed: false });
    touch.release("attack");
    expect(touch.frame()?.attack).toBe(false);
  });

  it("a quick attack tap still swings once", () => {
    const touch = new TouchInputState();
    touch.active = true;
    touch.press("attack");
    touch.release("attack");
    expect(touch.frame()?.attack).toBe(true);
    expect(touch.frame()?.attack).toBe(false);
  });
});

describe("pickAutoAim", () => {
  const options = { range: 100, coneRadians: Math.PI / 4 };

  it("prefers the nearest enemy in the movement direction", () => {
    const targets = [
      { x: -20, y: 0 },
      { x: 60, y: 5 },
    ];
    const angle = pickAutoAim({ x: 0, y: 0 }, { x: 1, y: 0 }, targets, options);
    expect(angle).toBeCloseTo(Math.atan2(5, 60));
  });

  it("falls back to the nearest enemy in range, else null", () => {
    expect(pickAutoAim({ x: 0, y: 0 }, { x: 1, y: 0 }, [{ x: 0, y: 50 }], options)).toBeCloseTo(Math.PI / 2);
    expect(pickAutoAim({ x: 0, y: 0 }, { x: 0, y: 0 }, [{ x: 500, y: 0 }], options)).toBeNull();
  });
});
