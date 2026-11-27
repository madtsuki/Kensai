/** Standard-mapping gamepad buttons (Xbox labels). */
export const PAD_BUTTONS = { a: 0, b: 1, x: 2, y: 3, rb: 5, back: 8, start: 9 } as const;
const STICK_DEADZONE = 0.25;

export interface GamepadFrame {
  readonly moveX: number;
  readonly moveY: number;
  /** Right-stick aim, or null when centred. */
  readonly aimAngle: number | null;
  readonly attack: boolean;
  readonly secondary: boolean;
  readonly dodgePressed: boolean;
  readonly interactPressed: boolean;
  readonly talentsPressed: boolean;
  readonly pausePressed: boolean;
}

/** The parts of Phaser's gamepad plugin we read (structural, so tests can pass a plain object). */
export interface GamepadSource {
  readonly pad1?: {
    readonly connected: boolean;
    readonly buttons: ReadonlyArray<{ readonly pressed: boolean }>;
    readonly axes: ReadonlyArray<{ getValue(): number }>;
  } | null;
}

function axis(value: number | undefined): number {
  const raw = value ?? 0;
  return Math.abs(raw) < STICK_DEADZONE ? 0 : raw;
}

/**
 * Reads the first connected gamepad each frame, turning held buttons into
 * "pressed this frame" edges for one-shot actions.
 */
export class GamepadReader {
  private previous = new Set<number>();

  read(plugin: GamepadSource | null | undefined): GamepadFrame | null {
    const pad = plugin?.pad1;
    if (pad === undefined || pad === null || !pad.connected) return null;
    const held = new Set<number>();
    pad.buttons.forEach((button, index) => {
      if (button.pressed) held.add(index);
    });
    const pressed = (index: number) => held.has(index) && !this.previous.has(index);
    const aimX = axis(pad.axes[2]?.getValue());
    const aimY = axis(pad.axes[3]?.getValue());
    const frame: GamepadFrame = {
      moveX: axis(pad.axes[0]?.getValue()),
      moveY: axis(pad.axes[1]?.getValue()),
      aimAngle: aimX === 0 && aimY === 0 ? null : Math.atan2(aimY, aimX),
      attack: held.has(PAD_BUTTONS.a),
      secondary: held.has(PAD_BUTTONS.x),
      dodgePressed: pressed(PAD_BUTTONS.b) || pressed(PAD_BUTTONS.rb),
      interactPressed: pressed(PAD_BUTTONS.y),
      talentsPressed: pressed(PAD_BUTTONS.back),
      pausePressed: pressed(PAD_BUTTONS.start),
    };
    this.previous = held;
    return frame;
  }
}
