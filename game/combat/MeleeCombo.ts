/** One step of the 3-hit melee combo. */
export interface ComboStep {
  readonly index: number;
  readonly damageMultiplier: number;
  /** Arc width in radians. */
  readonly arc: number;
  readonly radius: number;
  /** FX spritesheet key (see BootScene). */
  readonly fxKey: string;
  readonly knockback: number;
  /** Base time before the next swing, before attack speed scaling. */
  readonly recoveryMs: number;
}

export const COMBO_STEPS: readonly ComboStep[] = [
  { index: 0, damageMultiplier: 1, arc: Math.PI * 0.6, radius: 38, fxKey: "fx-slash", knockback: 120, recoveryMs: 260 },
  { index: 1, damageMultiplier: 1, arc: Math.PI * 0.6, radius: 38, fxKey: "fx-slash-curved", knockback: 120, recoveryMs: 260 },
  { index: 2, damageMultiplier: 1.75, arc: Math.PI * 0.9, radius: 46, fxKey: "fx-slash-double", knockback: 260, recoveryMs: 420 },
];

/** Time after a swing during which the next press continues the combo. */
export const COMBO_WINDOW_MS = 550;

/**
 * Tracks the melee combo. Pure: the caller passes scene time.
 * attackSpeed scales recovery: 2 means swings come twice as fast.
 */
export class MeleeCombo {
  private nextStep = 0;
  private lastSwingAt = Number.NEGATIVE_INFINITY;
  private readyAt = 0;

  /** Returns the step to perform, or null while recovering. */
  trySwing(now: number, attackSpeed: number): ComboStep | null {
    if (now < this.readyAt) return null;
    if (now - this.lastSwingAt > COMBO_WINDOW_MS) this.nextStep = 0;
    const step = COMBO_STEPS[this.nextStep] ?? COMBO_STEPS[0];
    if (step === undefined) return null;
    this.lastSwingAt = now;
    this.readyAt = now + step.recoveryMs / Math.max(0.25, attackSpeed);
    this.nextStep = (this.nextStep + 1) % COMBO_STEPS.length;
    return step;
  }

  reset(): void {
    this.nextStep = 0;
    this.lastSwingAt = Number.NEGATIVE_INFINITY;
    this.readyAt = 0;
  }
}
