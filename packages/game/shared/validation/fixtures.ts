import { DIRECTION_OFFSETS, type FloorPlan, type RoomPlan } from "../dungeon/types";
import type { RoomLog } from "../runLog";

/** Test helper: rooms in breadth-first order from the start, so every room is adjacent to an earlier one. */
export function walkOrder(plan: FloorPlan): RoomPlan[] {
  const start = plan.rooms.find((room) => room.id === plan.startRoomId);
  const order: RoomPlan[] = [];
  const queue = start === undefined ? [] : [start];
  while (queue.length > 0) {
    const room = queue.shift();
    if (room === undefined || order.includes(room)) continue;
    order.push(room);
    for (const side of room.doors) {
      const offset = DIRECTION_OFFSETS[side];
      const next = plan.rooms.find((candidate) => candidate.gridX === room.gridX + offset.x && candidate.gridY === room.gridY + offset.y);
      if (next !== undefined) queue.push(next);
    }
  }
  return order;
}

/** Test helper: per-room behavior counters for a log entry that doesn't care about them. */
export const NO_BEHAVIOR: Pick<RoomLog, "damageTaken" | "attacks" | "hits" | "dodges" | "medals"> = {
  damageTaken: 0,
  attacks: 0,
  hits: 0,
  dodges: 0,
  medals: [],
};
