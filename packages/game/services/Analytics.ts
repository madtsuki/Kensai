import { getPlatform } from "../platform";
import type { AnalyticsEventName } from "../shared/analytics";
import { consentAllows } from "@kensai/settings/consent";

type Props = Readonly<Record<string, string | number | boolean>>;

const FLUSH_INTERVAL_MS = 15_000;
const MAX_BATCH = 50;

/**
 * Buffers gameplay events and sends them in batches through the platform.
 * Fire-and-forget: analytics must never affect the game. Nothing is queued or
 * sent unless the player consented to analytics.
 */
class AnalyticsQueue {
  private queue: Array<{ readonly name: AnalyticsEventName; readonly props: Props }> = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  track(name: AnalyticsEventName, props: Props = {}): void {
    if (!consentAllows("analytics")) return;
    this.queue.push({ name, props });
    if (this.queue.length >= MAX_BATCH) {
      this.flush();
      return;
    }
    if (this.timer === null) this.timer = setTimeout(() => this.flush(), FLUSH_INTERVAL_MS);
  }

  flush(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    const batch = this.queue.splice(0, MAX_BATCH);
    // Consent may have been withdrawn since these were queued.
    if (batch.length === 0 || !consentAllows("analytics")) return;
    getPlatform()
      .track(batch)
      .catch(() => undefined);
  }
}

export const Analytics = new AnalyticsQueue();
