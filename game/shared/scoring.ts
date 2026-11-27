/**
 * Points awarded per enemy kill.
 * Enemy point values live in content/enemies; this is the baseline used for plausibility.
 */
export const POINTS_PER_KILL = 10;

/**
 * Enemies spawn every 2 seconds (one per interval).
 * A perfect player cannot kill more than one enemy per spawn interval,
 * so the theoretical maximum score per second is:
 *   POINTS_PER_KILL / (ENEMY_SPAWN_INTERVAL_MS / 1000)
 */
export const ENEMY_SPAWN_INTERVAL_MS = 2000;

/**
 * Maximum achievable score per second under ideal conditions.
 * Used by the server to reject implausible score submissions.
 *
 * Base: POINTS_PER_KILL * (1000 / ENEMY_SPAWN_INTERVAL_MS) = 5 points/second
 *
 * Round-based mode: enemies scale in HP and spawn count, so kills/sec grows.
 * We apply a 10x multiplier to allow for round scaling (e.g. round 5+ with
 * many enemies and multi-hit kills).
 */
export const MAX_POINTS_PER_SECOND = (POINTS_PER_KILL * (1000 / ENEMY_SPAWN_INTERVAL_MS)) * 10;

/**
 * Minimum session duration in milliseconds before a score submission
 * is considered valid. Prevents instant submissions.
 */
export const MIN_SESSION_DURATION_MS = 3000;
