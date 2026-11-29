import type { FloorPlan } from "../dungeon/types";
import type { CheckpointTracker } from "../validation/checkpoints";
import { rollFloorDrops, type RolledFloorDrop } from "./rollDrops";
import type { ItemRoll } from "./items";

/**
 * Which drops a run has banked. A floor's drops bank once its boss clear is
 * checkpointed; dying loses only the floor in progress. Built from the server's
 * CheckpointTracker, never from the client's log, like medals and room timings.
 */
export interface FloorDrops {
  readonly floor: number;
  readonly drops: readonly ItemRoll[];
}

/** A floor's drops as rolled, before the server resolves Mythic candidates (rollDrops.ts `resolveDrop`). */
export interface RolledFloor {
  readonly floor: number;
  readonly drops: readonly RolledFloorDrop[];
}

/** Rooms the checkpoints show cleared on a floor (the boss room included). */
export function clearedRooms(tracker: CheckpointTracker, floor: number): string[] {
  return tracker
    .timings()
    .filter((timing) => timing.floor === floor)
    .map((timing) => timing.roomId);
}

/** Drops of one floor, if its boss was cleared. */
export function floorDropsFor(
  tracker: CheckpointTracker,
  planFor: (floor: number) => FloorPlan,
  floor: number,
  tier: number,
  lootSeed: (floor: number) => string
): RolledFloor | null {
  if (!tracker.isBossCleared(floor)) return null;
  const drops = rollFloorDrops({
    lootSeed: lootSeed(floor),
    tier,
    plan: planFor(floor),
    clearedRoomIds: clearedRooms(tracker, floor),
  });
  return { floor, drops };
}

/** Drops of every floor whose boss was cleared, floor by floor. */
export function bankedDrops(
  tracker: CheckpointTracker,
  planFor: (floor: number) => FloorPlan,
  tier: number,
  lootSeed: (floor: number) => string
): RolledFloor[] {
  const floors: RolledFloor[] = [];
  for (let floor = 1; floor <= tracker.currentFloor; floor += 1) {
    const banked = floorDropsFor(tracker, planFor, floor, tier, lootSeed);
    if (banked !== null) floors.push(banked);
  }
  return floors;
}
