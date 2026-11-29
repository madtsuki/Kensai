import { describe, expect, it } from "vitest";
import { maxKillsForRoom, MIN_MS_PER_WAVE, validateRun } from "./validateRun";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan, RoomPlan } from "../dungeon/types";
import { NO_BEHAVIOR, walkOrder } from "./fixtures";
import type { RoomLog, RunLog } from "../runLog";
import { computeScore } from "../scoring";

const SEED = "VALIDSEED";
const SEEDS = (): string => SEED;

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
      ...NO_BEHAVIOR,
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
    xp: 0,
    durationMs: time + 5000,
    clientScore: 0,
  };
}

describe("validateRun", () => {
  it("accepts an honest run and computes the score server side", () => {
    const log = honestLog();
    const result = validateRun(SEEDS, log);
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
    const honest = validateRun(SEEDS, honestLog());
    const inflated = validateRun(SEEDS, { ...honestLog(), clientScore: 9_999_999 });
    expect(inflated).toEqual(honest);
  });

  it("rejects rooms that do not exist for the seed", () => {
    const log = honestLog();
    const result = validateRun(SEEDS, { ...log, rooms: [...log.rooms, { floor: 1, roomId: "r99_99", enteredAtMs: 999_999, clearedAtMs: null, kills: 0, eliteKills: 0, ...NO_BEHAVIOR }] });
    expect(result).toMatchObject({ ok: false });
  });

  it("rejects the same log under a different seed", () => {
    expect(validateRun(() => "OTHERSEED", honestLog()).ok).toBe(false);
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
    expect(validateRun(SEEDS, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects impossibly fast clears", () => {
    const log = honestLog();
    const rooms = log.rooms.map((room) => ({ ...room, clearedAtMs: room.clearedAtMs === null ? null : room.enteredAtMs + 1 }));
    expect(validateRun(SEEDS, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects inconsistent floor and boss counts", () => {
    expect(validateRun(SEEDS, { ...honestLog(), floorsCleared: 2 }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), bossesKilled: 3 }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), victory: true }).ok).toBe(false);
  });

  it("checks victory against the campaign and allows endless depth after it", () => {
    // A boss killed on the current floor, portal not taken.
    expect(validateRun(SEEDS, { ...honestLog(), bossesKilled: 2 }).ok).toBe(true);
    // Deeper than the campaign needs the victory, and victory needs the campaign bosses.
    expect(validateRun(SEEDS, { ...honestLog(), floorReached: 5, floorsCleared: 4, bossesKilled: 4, victory: false }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), floorReached: 3, floorsCleared: 2, bossesKilled: 2, victory: true }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), floorReached: 31, floorsCleared: 30, bossesKilled: 30, victory: true }).ok).toBe(false);
  });

  it("rejects unknown or locked augments", () => {
    expect(validateRun(SEEDS, { ...honestLog(), augments: [{ augmentId: "god_mode", floor: 1, roomId: "r0_0" }] }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), augments: [{ augmentId: "chain_lightning", floor: 1, roomId: "r0_0" }] }).ok).toBe(false);
    expect(validateRun(SEEDS, { ...honestLog(), augments: [{ augmentId: "chain_lightning", floor: 1, roomId: "r0_0" }] }, ["pool:arcane"]).ok).toBe(true);
  });
});

function findPlanned(plan: FloorPlan, roomId: string): RoomPlan | undefined {
  return plan.rooms.find((room) => room.id === roomId);
}
