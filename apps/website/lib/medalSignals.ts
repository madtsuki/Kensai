import { medalCount, type MedalCounts, type MedalId } from "@kensai/game/shared/medals";

/**
 * Player-level medal signal: lifetime medals per fighting room cleared. One
 * run can be lucky; fifty runs at a rate no one else reaches point at a
 * careful cheater who stays under the per-run flags. Review only, never an
 * automatic ban. Rates are first guesses: tune them from real players.
 */
export const MEDAL_OUTLIER_RULES = {
  /** Runs needed before a player's rates mean anything. */
  minRuns: 20,
  /** Highest believable lifetime rate per fighting room, per medal. */
  maxRatePerRoom: {
    untouchable: 0.6,
    flawless_boss: 0.1,
    quad_slash: 1,
    rampage_20: 0.3,
    last_breath: 0.3,
  } satisfies Partial<Record<MedalId, number>>,
} as const;

export interface MedalOutlier {
  readonly medal: MedalId;
  readonly rate: number;
  readonly limit: number;
}

function isWatchedMedal(medal: string): medal is keyof typeof MEDAL_OUTLIER_RULES.maxRatePerRoom {
  return medal in MEDAL_OUTLIER_RULES.maxRatePerRoom;
}

export function medalOutliers(input: { readonly runs: number; readonly fightingRoomsCleared: number; readonly medals: MedalCounts }): MedalOutlier[] {
  if (input.runs < MEDAL_OUTLIER_RULES.minRuns || input.fightingRoomsCleared <= 0) return [];
  return Object.keys(MEDAL_OUTLIER_RULES.maxRatePerRoom).flatMap((medal) => {
    if (!isWatchedMedal(medal)) return [];
    const limit = MEDAL_OUTLIER_RULES.maxRatePerRoom[medal];
    const rate = medalCount(input.medals, medal) / input.fightingRoomsCleared;
    return rate > limit ? [{ medal, rate: Math.round(rate * 1000) / 1000, limit }] : [];
  });
}
