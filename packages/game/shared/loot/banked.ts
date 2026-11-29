import type { FloorPlan } from "../dungeon/types";
import type { CheckpointTracker } from "../validation/checkpoints";
import { rollFloorDrops } from "./rollDrops";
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

/** Fighting rooms (not the boss room) the checkpoints show cleared on a floor. */
export function clearedFightingRooms(tracker: CheckpointTracker, planFor: (floor: number) => FloorPlan, floor: number): string[] {
  const plan = planFor(floor);
  return tracker
    .timings()
    .filter((timing) => timing.floor === floor)
    .filter((timing) => plan.rooms.find((room) => room.id === timing.roomId)?.type !== "boss")
    .map((timing) => timing.roomId);
}

/** Drops of one floor, if its boss was cleared. */
export function floorDropsFor(
  tracker: CheckpointTracker,
  planFor: (floor: number) => FloorPlan,
  floor: number,
  tier: number,
  lootSeed: (floor: number) => string
): FloorDrops | null {
  if (!tracker.isBossCleared(floor)) return null;
  const drops = rollFloorDrops({ lootSeed: lootSeed(floor), tier, clearedRoomIds: clearedFightingRooms(tracker, planFor, floor) });
  return { floor, drops };
}

/** Drops of every floor whose boss was cleared, floor by floor. */
export function bankedDrops(
  tracker: CheckpointTracker,
  planFor: (floor: number) => FloorPlan,
  tier: number,
  lootSeed: (floor: number) => string
): FloorDrops[] {
  const floors: FloorDrops[] = [];
  for (let floor = 1; floor <= tracker.currentFloor; floor += 1) {
    const banked = floorDropsFor(tracker, planFor, floor, tier, lootSeed);
    if (banked !== null) floors.push(banked);
  }
  return floors;
}
