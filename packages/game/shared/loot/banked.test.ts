import { describe, expect, it } from "vitest";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan } from "../dungeon/types";
import { CheckpointTracker, type RecordedCheckpoint } from "../validation/checkpoints";
import { walkOrder } from "../validation/fixtures";
import { MIN_MS_PER_WAVE } from "../validation/validateRun";
import { bankedDrops, clearedFightingRooms } from "./banked";
import { rollFloorDrops } from "./rollDrops";

const planFor = (floor: number): FloorPlan => generateFloor(`SEED-${floor}`, floor);
const lootSeed = (floor: number): string => `LOOT-${floor}`;

/** Enter and clear rooms in walk order at a human pace; `skipBoss` leaves the boss uncleared. */
function playFloor(floor: number, startSeq: number, startMs: number, skipBoss = false): RecordedCheckpoint[] {
  const checkpoints: RecordedCheckpoint[] = [];
  let time = startMs;
  for (const room of walkOrder(planFor(floor)).slice(1)) {
    checkpoints.push({ seq: startSeq + checkpoints.length, kind: "enter", floor, roomId: room.id, atMs: time });
    time += Math.max(200, room.waves.length * MIN_MS_PER_WAVE * 2);
    if (skipBoss && room.type === "boss") continue;
    checkpoints.push({ seq: startSeq + checkpoints.length, kind: "clear", floor, roomId: room.id, atMs: time });
    time += 1500;
  }
  return checkpoints;
}

function replay(history: readonly RecordedCheckpoint[]): CheckpointTracker {
  const result = CheckpointTracker.replay(history, planFor);
  if (!result.ok) throw new Error(result.reason);
  return result.tracker;
}

describe("banked drops", () => {
  it("banks cleared floors and loses the floor in progress", () => {
    const floorOne = playFloor(1, 0, 0);
    const floorTwo = playFloor(2, floorOne.length, 600_000, true);
    const tracker = replay([...floorOne, ...floorTwo]);
    const banked = bankedDrops(tracker, planFor, 1, lootSeed);
    expect(banked.map((entry) => entry.floor)).toEqual([1]);
    expect(banked[0]?.drops.length).toBeGreaterThanOrEqual(1);
  });

  it("excludes the boss room and rolls the same drops as a direct roll", () => {
    const tracker = replay(playFloor(1, 0, 0));
    const rooms = clearedFightingRooms(tracker, planFor, 1);
    const plan = planFor(1);
    for (const roomId of rooms) expect(plan.rooms.find((room) => room.id === roomId)?.type).not.toBe("boss");
    const banked = bankedDrops(tracker, planFor, 3, lootSeed);
    expect(banked[0]?.drops).toEqual(rollFloorDrops({ lootSeed: lootSeed(1), tier: 3, clearedRoomIds: rooms }));
  });

  it("banks nothing before the first boss", () => {
    const tracker = replay(playFloor(1, 0, 0, true));
    expect(bankedDrops(tracker, planFor, 1, lootSeed)).toEqual([]);
  });
});
