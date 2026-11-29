import { EMPTY_ACTION_FRAME, type ActionFrame } from "./actions";

/** Phaser-free touch input: joystick math, button state and auto-aim. */

export interface Point {
  readonly x: number;
  readonly y: number;
}

export const TOUCH_JOYSTICK = {
  /** Thumb travel in game units at full tilt. */
  radius: 56,
  /** Fraction of the radius ignored around the centre. */
  deadzone: 0.18,
} as const;

/** Joystick vector from where the thumb went down to where it is now, length 0..1. */
export function joystickVector(origin: Point, current: Point, radius: number = TOUCH_JOYSTICK.radius, deadzone: number = TOUCH_JOYSTICK.deadzone): Point {
  const deltaX = current.x - origin.x;
  const deltaY = current.y - origin.y;
  const length = Math.hypot(deltaX, deltaY);
  if (length === 0 || length < radius * deadzone) return { x: 0, y: 0 };
  const scale = Math.min(length, radius) / radius / length;
  return { x: deltaX * scale, y: deltaY * scale };
}

export const TOUCH_BUTTONS = ["attack", "secondary", "dodge", "interact", "talents", "pause"] as const;
export type TouchButton = (typeof TOUCH_BUTTONS)[number];

/**
 * Shared between the on-screen controls (UIScene) and the gameplay scene.
 * Held buttons stay down until released; one-shot buttons fire once per tap.
 */
export class TouchInputState {
  /** True while touch controls are on screen (enables auto-aim). */
  active = false;
  private move: Point = { x: 0, y: 0 };
  private readonly held = new Set<TouchButton>();
  private readonly tapped = new Set<TouchButton>();

  setMove(vector: Point): void {
    this.move = vector;
  }

  press(button: TouchButton): void {
    this.held.add(button);
    this.tapped.add(button);
  }

  release(button: TouchButton): void {
    this.held.delete(button);
  }

  reset(): void {
    this.move = { x: 0, y: 0 };
    this.held.clear();
    this.tapped.clear();
  }

  /** Read this frame's actions; taps are consumed. */
  frame(): ActionFrame | null {
    if (!this.active) return null;
    const tapped = (button: TouchButton) => this.tapped.has(button);
    const frame: ActionFrame = {
      ...EMPTY_ACTION_FRAME,
      moveX: this.move.x,
      moveY: this.move.y,
      // A quick tap still swings once even if released before the next frame.
      attack: this.held.has("attack") || tapped("attack"),
      secondary: this.held.has("secondary") || tapped("secondary"),
      dodgePressed: tapped("dodge"),
      interactPressed: tapped("interact"),
      talentsPressed: tapped("talents"),
      pausePressed: tapped("pause"),
    };
    this.tapped.clear();
    return frame;
  }
}

export const touchInput = new TouchInputState();

export const AUTO_AIM = {
  /** Enemies farther than this are ignored. */
  range: 260,
  /** Half-angle of the cone around the movement direction that is preferred. */
  coneRadians: Math.PI / 3,
} as const;

/**
 * Aim assist for touch: the nearest enemy inside the cone around the movement
 * direction, else the nearest enemy in range, else null (use facing).
 */
export function pickAutoAim(from: Point, move: Point, targets: readonly Point[], options: { readonly range: number; readonly coneRadians: number } = AUTO_AIM): number | null {
  const moving = move.x !== 0 || move.y !== 0;
  const moveAngle = Math.atan2(move.y, move.x);
  let bestInCone: { readonly angle: number; readonly distance: number } | null = null;
  let bestAny: { readonly angle: number; readonly distance: number } | null = null;
  for (const target of targets) {
    const distance = Math.hypot(target.x - from.x, target.y - from.y);
    if (distance > options.range) continue;
    const angle = Math.atan2(target.y - from.y, target.x - from.x);
    if (bestAny === null || distance < bestAny.distance) bestAny = { angle, distance };
    if (moving) {
      const difference = Math.abs(Math.atan2(Math.sin(angle - moveAngle), Math.cos(angle - moveAngle)));
      if (difference <= options.coneRadians && (bestInCone === null || distance < bestInCone.distance)) {
        bestInCone = { angle, distance };
      }
    }
  }
  return (bestInCone ?? bestAny)?.angle ?? null;
}

/** Touch-first device: a coarse pointer and touch points (phones, tablets). */
export function isTouchDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const coarse = typeof window.matchMedia === "function" && window.matchMedia("(pointer: coarse)").matches;
  return coarse && navigator.maxTouchPoints > 0;
}

const PHONE_SHORT_SIDE_CSS = 600;

/**
 * Phone layout: a touch device whose screen's short side is under 600 CSS
 * pixels. Tablets show the canvas near full size and keep the desktop layout.
 */
export function isPhoneLayout(): boolean {
  if (!isTouchDevice() || typeof screen === "undefined") return false;
  return Math.min(screen.width, screen.height) < PHONE_SHORT_SIDE_CSS;
}
