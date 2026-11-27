/**
 * Score rules shared by client (HUD) and server (the authoritative score).
 * The server recomputes the score from the validated run log; the client's
 * number is only for display.
 */
export const SCORE_RULES = {
  kill: 10,
  eliteKill: 25,
  bossKill: 500,
  roomClear: 25,
  floorClear: 250,
  victory: 1000,
} as const;

export interface ScoreInputs {
  readonly kills: number;
  readonly eliteKills: number;
  readonly bossesKilled: number;
  readonly roomsCleared: number;
  readonly floorsCleared: number;
  readonly victory: boolean;
}

export function computeScore(inputs: ScoreInputs): number {
  const regularKills = Math.max(0, inputs.kills - inputs.eliteKills - inputs.bossesKilled);
  return (
    regularKills * SCORE_RULES.kill +
    inputs.eliteKills * SCORE_RULES.eliteKill +
    inputs.bossesKilled * SCORE_RULES.bossKill +
    inputs.roomsCleared * SCORE_RULES.roomClear +
    inputs.floorsCleared * SCORE_RULES.floorClear +
    (inputs.victory ? SCORE_RULES.victory : 0)
  );
}

/** Runs shorter than this are rejected outright. */
export const MIN_SESSION_DURATION_MS = 3000;
