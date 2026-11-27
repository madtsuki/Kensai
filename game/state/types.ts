import type { TalentId } from "../content/talents";

/** Per-run counters reported with the score (not to be confused with StatId). */
export const RUN_COUNTER_KEYS = ["kills", "damageDealt", "pickupsCollected", "deaths"] as const;
export type RunCounterKey = (typeof RUN_COUNTER_KEYS)[number];

export function createInitialCounters(): Record<RunCounterKey, number> {
  return { kills: 0, damageDealt: 0, pickupsCollected: 0, deaths: 0 };
}

export function createInitialTalents(): Record<TalentId, number> {
  return { omnidirectional_burst: 0, triple_shot: 0, swift: 0, extra_health: 0 };
}
