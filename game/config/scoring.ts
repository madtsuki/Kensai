/**
 * Points awarded per enemy kill.
 * Must match the value in MainScene.hitEnemy().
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
 * Formula: POINTS_PER_KILL * (1000 / ENEMY_SPAWN_INTERVAL_MS)
 * = 10 * 0.5 = 5 points/second
 *
 * We apply a 2x leniency multiplier to account for burst scenarios
 * (e.g. multiple enemies on screen at once after a long session).
 */
export const MAX_POINTS_PER_SECOND = (POINTS_PER_KILL * (1000 / ENEMY_SPAWN_INTERVAL_MS)) * 2;

/**
 * Minimum session duration in milliseconds before a score submission
 * is considered valid. Prevents instant submissions.
 */
export const MIN_SESSION_DURATION_MS = 3000;
