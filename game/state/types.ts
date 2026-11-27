
/** Per-run counters reported with the score (not to be confused with StatId). */
export const RUN_COUNTER_KEYS = ["kills", "damageDealt", "pickupsCollected", "deaths"] as const;
export type RunCounterKey = (typeof RUN_COUNTER_KEYS)[number];

export function createInitialCounters(): Record<RunCounterKey, number> {
  return { kills: 0, damageDealt: 0, pickupsCollected: 0, deaths: 0 };
}
