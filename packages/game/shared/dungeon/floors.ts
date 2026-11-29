/** Clearing this floor's boss is a victory (tier unlock, victory bonus); the run then keeps going. */
export const CAMPAIGN_FLOORS = 3;
/** Endless runs stop here: the server regenerates every floor to validate a run, so it needs a bound. */
export const MAX_FLOOR = 30;

/** 0 for the campaign floors, then 1 per floor past it. Drives endless scaling. */
export function endlessDepth(floor: number): number {
  return Math.max(0, floor - CAMPAIGN_FLOORS);
}
