import { describe, expect, it } from "vitest";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan } from "../dungeon/types";
import { countMedals, type MedalCounts, type MedalEvent, type MedalId } from "../medals";
import type { RoomLog, RunLog } from "../runLog";
import { NO_BEHAVIOR, walkOrder } from "./fixtures";
import { checkMedals } from "./medals";

const planFor = (floor: number): FloorPlan => generateFloor(`MEDALS-${floor}`, floor);
const fighting = walkOrder(planFor(1)).filter((room) => room.waves.length > 0 && room.type !== "boss");
const boss = planFor(1).rooms.find((room) => room.type === "boss");

function events(at: number, ...medals: MedalId[]): MedalEvent[] {
  return medals.map((medal, index) => ({ medal, atMs: at + index }));
}

/** An honest-looking floor-1 log: every room cleared with kills, some medals. */
function honestRooms(): RoomLog[] {
  return fighting.map((room, index) => ({
    ...NO_BEHAVIOR,
    floor: 1,
    roomId: room.id,
    enteredAtMs: index * 60_000,
    clearedAtMs: index * 60_000 + 30_000,
    kills: 6,
    eliteKills: 0,
    damageTaken: index === 0 ? 0 : 4,
    dodges: 2,
    medals:
      index === 0
        ? events(1000, "double_slash", "triple_slash", "rampage_5", "untouchable")
        : events(index * 60_000 + 1000, "shadow_strike"),
  }));
}

function logOf(rooms: RoomLog[]): RunLog {
  return {
    rooms,
    augments: [],
    bossesKilled: 0,
    floorReached: 1,
    floorsCleared: 0,
    victory: false,
    damageTaken: 0,
    revives: 0,
    level: 3,
    xp: 0,
    durationMs: rooms.length * 60_000,
    clientScore: 0,
  };
}

/** Checkpoint counts that match the log, unless overridden. */
function checkpointsFor(rooms: readonly RoomLog[], overrides: Record<string, MedalCounts> = {}) {
  return (_floor: number, roomId: string): MedalCounts => {
    const override = overrides[roomId];
    if (override !== undefined) return override;
    const entry = rooms.find((room) => room.roomId === roomId);
    return entry === undefined ? {} : countMedals(entry.medals);
  };
}

function withRoom(rooms: RoomLog[], index: number, patch: Partial<RoomLog>): RoomLog[] {
  return rooms.map((room, position) => (position === index ? { ...room, ...patch } : room));
}

describe("checkMedals", () => {
  it("accepts medals that fit their rooms and checkpoints", () => {
    const rooms = honestRooms();
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms), planFor)).toBeNull();
  });

  it("flags medals the clear checkpoint never reported", () => {
    const rooms = honestRooms();
    const first = rooms[0];
    if (first === undefined) throw new Error("no rooms");
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms, { [first.roomId]: { double_slash: 1 } }), planFor)).toMatch(/clear checkpoint/);
  });

  it("flags untouchable in a room that took damage", () => {
    const rooms = withRoom(honestRooms(), 0, { damageTaken: 3 });
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms), planFor)).toMatch(/despite damage/);
  });

  it("flags flawless boss outside a boss room", () => {
    const rooms = withRoom(honestRooms(), 0, { medals: events(1000, "flawless_boss") });
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms), planFor)).toMatch(/wrong room medal/);
  });

  it("accepts flawless boss in an undamaged boss room", () => {
    if (boss === undefined) throw new Error("no boss room");
    const rooms: RoomLog[] = [
      { ...NO_BEHAVIOR, floor: 1, roomId: boss.id, enteredAtMs: 0, clearedAtMs: 40_000, kills: 1, eliteKills: 0, medals: events(40_000, "flawless_boss") },
    ];
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms), planFor)).toBeNull();
  });

  it("flags a higher chain tier without the lower one, and more chains than kills", () => {
    const skipped = withRoom(honestRooms(), 1, { medals: events(61_000, "triple_slash") });
    expect(checkMedals(logOf(skipped), checkpointsFor(skipped), planFor)).toMatch(/lower chain medal/);
    const tooMany = withRoom(honestRooms(), 1, { kills: 3, medals: events(61_000, "double_slash", "double_slash") });
    expect(checkMedals(logOf(tooMany), checkpointsFor(tooMany), planFor)).toMatch(/more kill chains than kills/);
  });

  it("flags shadow strikes without dodges and last breath without damage", () => {
    const noDodges = withRoom(honestRooms(), 1, { dodges: 0 });
    expect(checkMedals(logOf(noDodges), checkpointsFor(noDodges), planFor)).toMatch(/shadow strikes/);
    const unhurt = withRoom(honestRooms(), 0, { medals: events(1000, "last_breath") });
    expect(checkMedals(logOf(unhurt), checkpointsFor(unhurt), planFor)).toMatch(/last breath without damage/);
  });

  it("flags medals outside the room's time", () => {
    const rooms = withRoom(honestRooms(), 1, { medals: events(1, "shadow_strike") });
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms), planFor)).toMatch(/outside the time/);
  });

  it("flags more rampages than the run's kills allow", () => {
    const rooms = withRoom(honestRooms(), 1, { medals: events(61_000, "rampage_5", "rampage_10", "rampage_20") });
    const fewKills = rooms.map((room) => ({ ...room, kills: 2 }));
    const log = logOf(fewKills);
    expect(checkMedals(log, checkpointsFor(fewKills), planFor)).not.toBeNull();
  });

  it("ignores checkpoints for a room the player died in", () => {
    const rooms = withRoom(honestRooms(), 1, { clearedAtMs: null });
    const last = rooms[1];
    if (last === undefined) throw new Error("no rooms");
    expect(checkMedals(logOf(rooms), checkpointsFor(rooms, { [last.roomId]: {} }), planFor)).toBeNull();
  });
});
