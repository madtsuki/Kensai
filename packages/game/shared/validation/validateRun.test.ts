import { describe, expect, it } from "vitest";
import { maxKillsForRoom, MIN_MS_PER_WAVE, validateRun } from "./validateRun";
import { generateFloor } from "../dungeon/generateFloor";
import { DIRECTION_OFFSETS, type FloorPlan, type RoomPlan } from "../dungeon/types";
import type { RoomLog, RunLog } from "../runLog";
import { computeScore } from "../scoring";

const SEED = "VALIDSEED";

/** Rooms in breadth-first order from the start, so every room is adjacent to an earlier one. */
function walkOrder(plan: FloorPlan): RoomPlan[] {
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

/** An honest log: clear every room on floor 1 at a believable pace, then die on floor 2. */
function honestLog(): RunLog {
  const plan = generateFloor(SEED, 1);
  let time = 0;
  const rooms: RoomLog[] = walkOrder(plan).map((room) => {
    const enteredAtMs = time;
    const clearTime = Math.max(500, room.waves.length * MIN_MS_PER_WAVE * 2);
    time += clearTime + 2000;
    const kills = room.waves.reduce((sum, wave) => sum + wave.length, 0);
    return {
      floor: 1,
      roomId: room.id,
      enteredAtMs,
      clearedAtMs: enteredAtMs + clearTime,
      kills,
      eliteKills: room.type === "elite" ? kills : 0,
    };
  });
  return {
    rooms,
    augments: [{ augmentId: "vitality", floor: 1, roomId: rooms[1]?.roomId ?? "r0_0" }],
    bossesKilled: 1,
    floorReached: 2,
    floorsCleared: 1,
    victory: false,
    damageTaken: 5,
    revives: 0,
    level: 5,
    durationMs: time + 5000,
    clientScore: 0,
  };
}

describe("validateRun", () => {
  it("accepts an honest run and computes the score server side", () => {
    const log = honestLog();
    const result = validateRun(SEED, log);
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const kills = log.rooms.reduce((sum, room) => sum + room.kills, 0);
    const eliteKills = log.rooms.reduce((sum, room) => sum + room.eliteKills, 0);
    const fightingRooms = generateFloor(SEED, 1).rooms.filter((room) => room.waves.length > 0).length;
    expect(result.score).toBe(
      computeScore({ kills, eliteKills, bossesKilled: 1, roomsCleared: fightingRooms, floorsCleared: 1, victory: false })
    );
  });

  it("ignores the client score", () => {
    const honest = validateRun(SEED, honestLog());
    const inflated = validateRun(SEED, { ...honestLog(), clientScore: 9_999_999 });
    expect(inflated).toEqual(honest);
  });

  it("rejects rooms that do not exist for the seed", () => {
    const log = honestLog();
    const result = validateRun(SEED, { ...log, rooms: [...log.rooms, { floor: 1, roomId: "r99_99", enteredAtMs: 999_999, clearedAtMs: null, kills: 0, eliteKills: 0 }] });
    expect(result).toMatchObject({ ok: false });
  });

  it("rejects the same log under a different seed", () => {
    expect(validateRun("OTHERSEED", honestLog()).ok).toBe(false);
  });

  it("rejects too many kills in a room", () => {
    const log = honestLog();
    const plan = generateFloor(SEED, 1);
    const index = log.rooms.findIndex((room) => (findPlanned(plan, room.roomId)?.waves.length ?? 0) > 0);
    const room = log.rooms[index];
    const planned = findPlanned(plan, room?.roomId ?? "");
    if (room === undefined || planned === undefined) throw new Error("no fighting room");
    const rooms = [...log.rooms];
    rooms[index] = { ...room, kills: maxKillsForRoom(planned) + 1 };
    expect(validateRun(SEED, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects impossibly fast clears", () => {
    const log = honestLog();
    const rooms = log.rooms.map((room) => ({ ...room, clearedAtMs: room.clearedAtMs === null ? null : room.enteredAtMs + 1 }));
    expect(validateRun(SEED, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects inconsistent floor and boss counts", () => {
    expect(validateRun(SEED, { ...honestLog(), floorsCleared: 2 }).ok).toBe(false);
    expect(validateRun(SEED, { ...honestLog(), bossesKilled: 3 }).ok).toBe(false);
    expect(validateRun(SEED, { ...honestLog(), victory: true }).ok).toBe(false);
  });

  it("rejects unknown or locked augments", () => {
    expect(validateRun(SEED, { ...honestLog(), augments: [{ augmentId: "god_mode", floor: 1, roomId: "r0_0" }] }).ok).toBe(false);
    expect(validateRun(SEED, { ...honestLog(), augments: [{ augmentId: "chain_lightning", floor: 1, roomId: "r0_0" }] }).ok).toBe(false);
    expect(validateRun(SEED, { ...honestLog(), augments: [{ augmentId: "chain_lightning", floor: 1, roomId: "r0_0" }] }, ["pool:arcane"]).ok).toBe(true);
  });
});

function findPlanned(plan: FloorPlan, roomId: string): RoomPlan | undefined {
  return plan.rooms.find((room) => room.id === roomId);
}
