import type { FloorPlan } from "../dungeon/types";
import type { RunLog } from "../runLog";
import { computeScore } from "../scoring";
import type { RoomClearTiming } from "./checkpoints";
import { maxKillsForRoom, MIN_MS_PER_WAVE } from "./validateRun";

/**
 * Behavior signals for runs that passed validation. Each flag on its own can
 * happen in a real run; together they point at a forged or scripted one.
 * Thresholds are first guesses: tune them from real runs (admin analytics).
 */
export const SUSPICION_THRESHOLDS = {
  /** Fewer timed rooms than this and the pace flags stay off. */
  minTimedRooms: 5,
  /** A clear within this multiple of the room's minimum time counts as "at the minimum". */
  nearMinimumClearRatio: 1.15,
  /** Share of timed rooms cleared near the minimum. */
  fastClearShare: 0.5,
  /** Coefficient of variation of clear time over minimum time; humans vary far more. */
  minPaceVariation: 0.08,
  /** Fighting rooms cleared without taking any damage at all. */
  flawlessRooms: 8,
  /** Rooms whose kills reach the summon allowance cap. */
  maxKillRooms: 2,
  /** Direct hits per attack, once there are enough attacks to tell. */
  maxAccuracy: 1.5,
  minAttacksForAccuracy: 50,
  /** Kills with no attacks at all, beyond this many. */
  killsWithoutAttacks: 5,
  /** Score as a share of the most the reached floors allow. */
  nearMaxScoreShare: 0.9,
  /** Suspicion score at which a run counts as flagged. */
  flagScore: 3,
} as const;

export const SUSPICION_FLAGS = [
  "fast_clears",
  "uniform_pace",
  "no_damage",
  "max_kills",
  "superhuman_accuracy",
  "kills_without_attacks",
  "near_max_score",
] as const;
export type SuspicionFlag = (typeof SUSPICION_FLAGS)[number];

/** How much each flag adds to the suspicion score. */
const FLAG_WEIGHTS: Readonly<Record<SuspicionFlag, number>> = {
  fast_clears: 1,
  uniform_pace: 2,
  no_damage: 1,
  max_kills: 1,
  superhuman_accuracy: 1,
  kills_without_attacks: 3,
  near_max_score: 1,
};

export interface SuspicionFeatures {
  readonly timedRooms: number;
  /** Share of timed rooms cleared near the minimum time. */
  readonly fastClearShare: number;
  /** Coefficient of variation of clear time / minimum time (null with too few rooms). */
  readonly paceVariation: number | null;
  readonly fightingRoomsCleared: number;
  readonly damageTaken: number;
  readonly maxKillRooms: number;
  readonly attacks: number;
  readonly hits: number;
  readonly dodges: number;
  readonly kills: number;
  /** Score / most the reached floors allow. */
  readonly scoreShare: number;
}

export interface SuspicionReport {
  /** Sum of flag weights; `SUSPICION_THRESHOLDS.flagScore` or more is suspicious. */
  readonly score: number;
  readonly flags: readonly SuspicionFlag[];
  readonly features: SuspicionFeatures;
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/** Highest score possible on the floors this run reached: every room cleared at the kill cap. */
export function maxScoreForRun(log: RunLog, planFor: (floor: number) => FloorPlan): number {
  let kills = 0;
  let eliteKills = 0;
  let roomsCleared = 0;
  for (let floor = 1; floor <= log.floorReached; floor += 1) {
    for (const room of planFor(floor).rooms) {
      if (room.waves.length === 0) continue;
      const roomMax = maxKillsForRoom(room);
      kills += roomMax;
      if (room.type === "elite") eliteKills += roomMax;
      roomsCleared += 1;
    }
  }
  return computeScore({
    kills,
    eliteKills,
    bossesKilled: log.floorsCleared,
    roomsCleared,
    floorsCleared: log.floorsCleared,
    victory: log.victory,
  });
}

function paceFeatures(timings: readonly RoomClearTiming[]): { fastClearShare: number; paceVariation: number | null } {
  if (timings.length === 0) return { fastClearShare: 0, paceVariation: null };
  const ratios = timings.map((timing) => timing.clearMs / Math.max(1, timing.waves * MIN_MS_PER_WAVE));
  const fast = ratios.filter((ratio) => ratio <= SUSPICION_THRESHOLDS.nearMinimumClearRatio).length;
  const mean = ratios.reduce((sum, ratio) => sum + ratio, 0) / ratios.length;
  const variance = ratios.reduce((sum, ratio) => sum + (ratio - mean) ** 2, 0) / ratios.length;
  return {
    fastClearShare: fast / ratios.length,
    paceVariation: ratios.length >= SUSPICION_THRESHOLDS.minTimedRooms && mean > 0 ? Math.sqrt(variance) / mean : null,
  };
}

/**
 * Score how unlike a human this run looks. `timings` are the server-measured
 * clear times from the checkpoints; `score` is the validated score.
 */
export function assessRun(log: RunLog, timings: readonly RoomClearTiming[], score: number, planFor: (floor: number) => FloorPlan): SuspicionReport {
  const pace = paceFeatures(timings);
  let fightingRoomsCleared = 0;
  let flawlessRooms = 0;
  let maxKillRooms = 0;
  let attacks = 0;
  let hits = 0;
  let dodges = 0;
  let kills = 0;
  let damageTaken = 0;
  for (const entry of log.rooms) {
    attacks += entry.attacks;
    hits += entry.hits;
    dodges += entry.dodges;
    kills += entry.kills;
    damageTaken += entry.damageTaken;
    const room = planFor(entry.floor).rooms.find((candidate) => candidate.id === entry.roomId);
    if (room === undefined || room.waves.length === 0 || entry.clearedAtMs === null) continue;
    fightingRoomsCleared += 1;
    if (entry.damageTaken === 0) flawlessRooms += 1;
    const planned = room.waves.reduce((sum, wave) => sum + wave.length, 0);
    const cap = maxKillsForRoom(room);
    if (cap > planned && entry.kills >= cap) maxKillRooms += 1;
  }
  const maxScore = maxScoreForRun(log, planFor);
  const features: SuspicionFeatures = {
    timedRooms: timings.length,
    fastClearShare: round(pace.fastClearShare),
    paceVariation: pace.paceVariation === null ? null : round(pace.paceVariation),
    fightingRoomsCleared,
    damageTaken: round(damageTaken),
    maxKillRooms,
    attacks,
    hits,
    dodges,
    kills,
    scoreShare: maxScore > 0 ? round(score / maxScore) : 0,
  };

  const limits = SUSPICION_THRESHOLDS;
  const flags: SuspicionFlag[] = [];
  if (timings.length >= limits.minTimedRooms && pace.fastClearShare >= limits.fastClearShare) flags.push("fast_clears");
  if (pace.paceVariation !== null && pace.paceVariation < limits.minPaceVariation) flags.push("uniform_pace");
  if (flawlessRooms >= limits.flawlessRooms && flawlessRooms === fightingRoomsCleared) flags.push("no_damage");
  if (maxKillRooms >= limits.maxKillRooms) flags.push("max_kills");
  if (attacks >= limits.minAttacksForAccuracy && hits / attacks > limits.maxAccuracy) flags.push("superhuman_accuracy");
  if (attacks === 0 && kills > limits.killsWithoutAttacks) flags.push("kills_without_attacks");
  if (features.scoreShare >= limits.nearMaxScoreShare) flags.push("near_max_score");

  return { score: flags.reduce((sum, flag) => sum + FLAG_WEIGHTS[flag], 0), flags, features };
}

/** A run this suspicious is hidden from everyone else's leaderboards. */
export function isSuspicious(report: SuspicionReport): boolean {
  return report.score >= SUSPICION_THRESHOLDS.flagScore;
}
