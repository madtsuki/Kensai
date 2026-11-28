import { findRoom } from "../dungeon/generateFloor";
import type { FloorPlan } from "../dungeon/types";
import { CHAIN_MEDALS, countMedals, MEDAL_RULES, medalCount, RAMPAGE_MEDALS, sameMedalCounts, type MedalCounts } from "../medals";
import type { RunLog } from "../runLog";

/** A clock tick of slack between a medal and its room's enter or clear time. */
const TIME_SLACK_MS = 1;

/**
 * Check every medal in a log against the stats of the room it was earned in
 * and against the medal counts the room's clear checkpoint carried. Returns the
 * first inconsistency, or null. The caller flags the run instead of rejecting
 * it, so a forger learns nothing from the reply. `checkpointMedals` gives the
 * counts a room's clear checkpoint reported (CheckpointTracker.medalsFor).
 */
export function checkMedals(
  log: RunLog,
  checkpointMedals: (floor: number, roomId: string) => MedalCounts,
  planFor: (floor: number) => FloorPlan
): string | null {
  let damageSoFar = 0;
  for (const entry of log.rooms) {
    damageSoFar += entry.damageTaken;
    const where = `room ${entry.roomId} on floor ${entry.floor}`;
    const counts = countMedals(entry.medals);
    if (entry.clearedAtMs !== null && !sameMedalCounts(counts, checkpointMedals(entry.floor, entry.roomId))) {
      return `medals in ${where} differ from its clear checkpoint`;
    }
    if (entry.medals.length === 0) continue;
    const room = findRoom(planFor(entry.floor), entry.roomId);
    if (room === undefined) return `medals in unknown ${where}`;

    const end = entry.clearedAtMs ?? log.durationMs;
    for (const event of entry.medals) {
      if (event.atMs < entry.enteredAtMs - TIME_SLACK_MS || event.atMs > end + TIME_SLACK_MS) {
        return `${event.medal} outside the time of ${where}`;
      }
    }

    const roomMedals = medalCount(counts, "untouchable") + medalCount(counts, "flawless_boss");
    if (roomMedals > 0) {
      if (roomMedals > 1) return `more than one room medal in ${where}`;
      if (entry.clearedAtMs === null || room.waves.length === 0) return `room medal for an uncleared or peaceful ${where}`;
      if (entry.damageTaken > 0) return `room medal despite damage in ${where}`;
      const expected = room.type === "boss" ? "flawless_boss" : "untouchable";
      if (medalCount(counts, expected) !== 1) return `wrong room medal for ${where}`;
    }

    // Chains are per room: each chain that reaches a tier also reached the ones below it.
    let previousTier = Number.POSITIVE_INFINITY;
    for (const tier of CHAIN_MEDALS) {
      const count = medalCount(counts, tier.medal);
      if (count > previousTier) return `${tier.medal} without the lower chain medal in ${where}`;
      previousTier = count;
    }
    const firstTier = CHAIN_MEDALS[0];
    if (medalCount(counts, firstTier.medal) * firstTier.kills > entry.kills) return `more kill chains than kills in ${where}`;

    if (medalCount(counts, "shadow_strike") > Math.min(entry.dodges, entry.kills)) return `more shadow strikes than dodges in ${where}`;
    if (medalCount(counts, "last_breath") > entry.kills) return `more last-breath kills than kills in ${where}`;
    if (medalCount(counts, "last_breath") > 0 && damageSoFar <= 0) return `last breath without damage in ${where}`;
  }

  // Rampage streaks cross rooms: check them over the whole run.
  const runCounts = countMedals(log.rooms.flatMap((entry) => entry.medals));
  const totalKills = log.rooms.reduce((sum, entry) => sum + entry.kills, 0);
  let previousRampage = Number.POSITIVE_INFINITY;
  for (const medal of RAMPAGE_MEDALS) {
    const count = medalCount(runCounts, medal);
    if (count > previousRampage) return `${medal} without the lower rampage medal`;
    if (count > Math.floor(totalKills / MEDAL_RULES.rampageKills[medal])) return `more ${medal} than kills allow`;
    previousRampage = count;
  }
  return null;
}
