import { describe, expect, it } from "vitest";
import { GamepadReader, PAD_BUTTONS, type GamepadSource } from "./gamepad";

interface FakePad {
  connected: boolean;
  buttons: Array<{ pressed: boolean }>;
  axes: Array<{ getValue: () => number }>;
}

function fakePlugin(pad: FakePad): GamepadSource {
  return { pad1: pad };
}

function makePad(): FakePad {
  return {
    connected: true,
    buttons: Array.from({ length: 16 }, () => ({ pressed: false })),
    axes: [0, 0, 0, 0].map((value) => ({ getValue: () => value })),
  };
}

describe("GamepadReader", () => {
  it("returns null without a connected pad", () => {
    expect(new GamepadReader().read(null)).toBeNull();
    expect(new GamepadReader().read(fakePlugin({ ...makePad(), connected: false }))).toBeNull();
  });

  it("maps sticks with a deadzone and aims with the right stick", () => {
    const pad = makePad();
    pad.axes = [0.1, -0.8, 1, 0].map((value) => ({ getValue: () => value }));
    const frame = new GamepadReader().read(fakePlugin(pad));
    expect(frame?.moveX).toBe(0);
    expect(frame?.moveY).toBeCloseTo(-0.8);
    expect(frame?.aimAngle).toBeCloseTo(0);
  });

  it("reports one-shot presses only on the first frame", () => {
    const reader = new GamepadReader();
    const pad = makePad();
    const dodge = pad.buttons[PAD_BUTTONS.b];
    if (dodge === undefined) throw new Error("missing button");
    dodge.pressed = true;
    expect(reader.read(fakePlugin(pad))?.dodgePressed).toBe(true);
    expect(reader.read(fakePlugin(pad))?.dodgePressed).toBe(false);
    const attack = pad.buttons[PAD_BUTTONS.a];
    if (attack === undefined) throw new Error("missing button");
    attack.pressed = true;
    expect(reader.read(fakePlugin(pad))?.attack).toBe(true);
  });
});
