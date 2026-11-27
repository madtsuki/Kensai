/**
 * Cooldown measured against a caller-supplied clock (scene time in ms), so it
 * pauses with the game and stays deterministic in tests.
 */
export class Cooldown {
  private readyAt = 0;

  constructor(private durationMs: number) {}

  isReady(now: number): boolean {
    return now >= this.readyAt;
  }

  /** Start the cooldown if ready. Returns true when it was triggered. */
  trigger(now: number): boolean {
    if (!this.isReady(now)) return false;
    this.readyAt = now + this.durationMs;
    return true;
  }

  /** 0 when ready, 1 right after triggering. */
  remainingFraction(now: number): number {
    if (this.durationMs <= 0) return 0;
    return Math.max(0, Math.min(1, (this.readyAt - now) / this.durationMs));
  }

  setDuration(durationMs: number): void {
    this.durationMs = durationMs;
  }

  reset(): void {
    this.readyAt = 0;
  }
}
