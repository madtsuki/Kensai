/**
 * Device-independent player actions for one frame. Keyboard/mouse, gamepad
 * and touch each produce an ActionFrame; scenes merge them and never read
 * raw keys or buttons for gameplay.
 */
export interface ActionFrame {
  /** -1..1 each; diagonal input may exceed 1 in length (the player normalizes). */
  readonly moveX: number;
  readonly moveY: number;
  /** Explicit aim in radians, or null (auto-aim or facing). */
  readonly aimAngle: number | null;
  /** Held this frame. */
  readonly attack: boolean;
  readonly secondary: boolean;
  /** Pressed this frame (one-shot). */
  readonly dodgePressed: boolean;
  readonly interactPressed: boolean;
  readonly talentsPressed: boolean;
  readonly pausePressed: boolean;
}

export const EMPTY_ACTION_FRAME: ActionFrame = {
  moveX: 0,
  moveY: 0,
  aimAngle: null,
  attack: false,
  secondary: false,
  dodgePressed: false,
  interactPressed: false,
  talentsPressed: false,
  pausePressed: false,
};

/**
 * Combine sources in increasing priority: for movement and aim the last source
 * with input wins (so a stick overrides keys), buttons are OR-ed.
 */
export function mergeActionFrames(frames: ReadonlyArray<ActionFrame | null>): ActionFrame {
  let merged: ActionFrame = EMPTY_ACTION_FRAME;
  for (const frame of frames) {
    if (frame === null) continue;
    const moving = frame.moveX !== 0 || frame.moveY !== 0;
    merged = {
      moveX: moving ? frame.moveX : merged.moveX,
      moveY: moving ? frame.moveY : merged.moveY,
      aimAngle: frame.aimAngle ?? merged.aimAngle,
      attack: merged.attack || frame.attack,
      secondary: merged.secondary || frame.secondary,
      dodgePressed: merged.dodgePressed || frame.dodgePressed,
      interactPressed: merged.interactPressed || frame.interactPressed,
      talentsPressed: merged.talentsPressed || frame.talentsPressed,
      pausePressed: merged.pausePressed || frame.pausePressed,
    };
  }
  return merged;
}
