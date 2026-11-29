/**
 * Guards a pick-one overlay (augment drafts) against clicks meant for combat.
 * A choice counts only when the press starts after the grace period and is
 * released on the same choice, so a held attack button or a click already in
 * flight when the overlay opens never picks anything. Phaser-free.
 */
export class PickGate {
  private armedAt: number;
  private pressed: string | null = null;

  constructor(
    openedAt: number,
    private readonly graceMs: number
  ) {
    this.armedAt = openedAt + graceMs;
  }

  /** Start over, e.g. when the overlay is shown again with new choices. */
  reset(openedAt: number): void {
    this.armedAt = openedAt + this.graceMs;
    this.pressed = null;
  }

  isArmed(now: number): boolean {
    return now >= this.armedAt;
  }

  press(choice: string, now: number): void {
    this.pressed = this.isArmed(now) ? choice : null;
  }

  /** True when this release completes a valid pick of `choice`. */
  release(choice: string, now: number): boolean {
    const picked = this.isArmed(now) && this.pressed === choice;
    this.pressed = null;
    return picked;
  }

  /** The pointer left a choice while held: that press no longer picks it. */
  cancel(choice: string): void {
    if (this.pressed === choice) this.pressed = null;
  }
}
