import { describe, expect, it } from "vitest";
import { maxKillsForRoom, minClearMs, validateRun } from "./validateRun";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan, RoomPlan } from "../dungeon/types";
import { NO_BEHAVIOR, walkOrder } from "./fixtures";
import type { RoomLog, RunLog } from "../runLog";
import { computeScore } from "../scoring";

const SEED = "VALIDSEED";
const SEEDS = (): string => SEED;
/** The hero and spec the runs below were started with. */
const NINJA = { heroId: "NinjaDark", spec: "shadow" } as const;

function check(seeds: (floor: number) => string, log: RunLog): ReturnType<typeof validateRun> {
  return validateRun(seeds, log, NINJA);
}

/** An honest log: clear every room on floor 1 at a believable pace, then die on floor 2. */
function honestLog(): RunLog {
  const plan = generateFloor(SEED, 1);
  let time = 0;
  const rooms: RoomLog[] = walkOrder(plan).map((room) => {
    const enteredAtMs = time;
    const clearTime = Math.max(500, minClearMs(room) * 2);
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
    talents: [
      { nodeId: "keen_edge", level: 2 },
      { nodeId: "keen_edge", level: 3 },
      { nodeId: "fleet", level: 4 },
    ],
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
    const result = check(SEEDS, log);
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
    const honest = check(SEEDS, honestLog());
    const inflated = check(SEEDS, { ...honestLog(), clientScore: 9_999_999 });
    expect(inflated).toEqual(honest);
  });

  it("rejects rooms that do not exist for the seed", () => {
    const log = honestLog();
    const result = check(SEEDS, { ...log, rooms: [...log.rooms, { floor: 1, roomId: "r99_99", enteredAtMs: 999_999, clearedAtMs: null, kills: 0, eliteKills: 0, ...NO_BEHAVIOR }] });
    expect(result).toMatchObject({ ok: false });
  });

  it("rejects the same log under a different seed", () => {
    expect(check(() => "OTHERSEED", honestLog()).ok).toBe(false);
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
    expect(check(SEEDS, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects a room logged twice, which would count its kills again", () => {
    const log = honestLog();
    const plan = generateFloor(SEED, 1);
    const fighting = log.rooms.find((room) => (findPlanned(plan, room.roomId)?.waves.length ?? 0) > 0);
    if (fighting === undefined) throw new Error("no fighting room");
    const last = log.rooms[log.rooms.length - 1];
    const repeat = { ...fighting, enteredAtMs: last?.enteredAtMs ?? 0, clearedAtMs: null };
    expect(check(SEEDS, { ...log, rooms: [...log.rooms, repeat, repeat] })).toEqual({
      ok: false,
      reason: `room ${fighting.roomId} logged twice`,
    });
  });

  it("rejects impossibly fast clears", () => {
    const log = honestLog();
    const rooms = log.rooms.map((room) => ({ ...room, clearedAtMs: room.clearedAtMs === null ? null : room.enteredAtMs + 1 }));
    expect(check(SEEDS, { ...log, rooms }).ok).toBe(false);
  });

  it("rejects inconsistent floor and boss counts", () => {
    expect(check(SEEDS, { ...honestLog(), floorsCleared: 2 }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), bossesKilled: 3 }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), victory: true }).ok).toBe(false);
  });

  it("checks victory against the campaign and allows endless depth after it", () => {
    // A boss killed on the current floor, portal not taken.
    expect(check(SEEDS, { ...honestLog(), bossesKilled: 2 }).ok).toBe(true);
    // Deeper than the campaign needs the victory, and victory needs the campaign bosses.
    expect(check(SEEDS, { ...honestLog(), floorReached: 5, floorsCleared: 4, bossesKilled: 4, victory: false }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), floorReached: 3, floorsCleared: 2, bossesKilled: 2, victory: true }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), floorReached: 31, floorsCleared: 30, bossesKilled: 30, victory: true }).ok).toBe(false);
  });

  it("rejects talent spends the rules refuse", () => {
    // Unknown talent, a point the level had not earned, a closed tier, and the other path's capstone.
    expect(check(SEEDS, { ...honestLog(), talents: [{ nodeId: "god_mode", level: 2 }] }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), talents: [{ nodeId: "keen_edge", level: 1 }] }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), talents: [{ nodeId: "lethal", level: 2 }] }).ok).toBe(false);
    expect(check(SEEDS, { ...honestLog(), talents: [{ nodeId: "fan_of_blades", level: 2 }] }).ok).toBe(false);
    // A choice needs one of its sides.
    expect(check(SEEDS, { ...honestLog(), talents: [{ nodeId: "keen_edge", level: 2 }, { nodeId: "shadow_footwork", choiceId: "nope", level: 3 }] }).ok).toBe(false);
  });

  it("replays the spends in the run's spec, not another", () => {
    const stormDip = { ...honestLog(), talents: [{ nodeId: "quick_draw", level: 2 }] };
    expect(check(SEEDS, stormDip).ok).toBe(true);
    const deep = { ...honestLog(), level: 10, talents: ["quick_draw", "quick_draw", "quick_draw", "split_shot", "split_shot", "heavy_stars", "storm_fury"].map((nodeId, index) => (nodeId === "storm_fury" ? { nodeId, choiceId: "volatile", level: index + 2 } : { nodeId, level: index + 2 })) };
    expect(check(SEEDS, deep).ok).toBe(false);
    expect(validateRun(SEEDS, deep, { heroId: "NinjaDark", spec: "storm" }).ok).toBe(true);
  });

  it("accepts logs from before talent trees v2 (no spec, no spends)", () => {
    const legacy = { ...honestLog(), talents: [] };
    expect(validateRun(SEEDS, legacy, { heroId: "NinjaDark", spec: null }).ok).toBe(true);
  });
});

function findPlanned(plan: FloorPlan, roomId: string): RoomPlan | undefined {
  return plan.rooms.find((room) => room.id === roomId);
}
