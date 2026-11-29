import { describe, expect, it } from "vitest";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan } from "../dungeon/types";
import type { RunLog } from "../runLog";
import { CHECKPOINT_CLOCK_SLACK_MS, checkLogAgainstCheckpoints, CheckpointTracker, type RecordedCheckpoint } from "./checkpoints";
import { NO_BEHAVIOR, walkOrder } from "./fixtures";
import { MIN_MS_PER_WAVE } from "./validateRun";

const planFor = (floor: number): FloorPlan => generateFloor(`SEED-${floor}`, floor);

/** Enter and clear every room on a floor at a human pace, starting at `startMs`. */
function playFloor(floor: number, startSeq: number, startMs: number): RecordedCheckpoint[] {
  const plan = planFor(floor);
  const checkpoints: RecordedCheckpoint[] = [];
  let time = startMs;
  for (const room of walkOrder(plan).slice(1)) {
    checkpoints.push({ seq: startSeq + checkpoints.length, kind: "enter", floor, roomId: room.id, atMs: time });
    time += Math.max(200, room.waves.length * MIN_MS_PER_WAVE * 2);
    checkpoints.push({ seq: startSeq + checkpoints.length, kind: "clear", floor, roomId: room.id, atMs: time });
    time += 1500;
  }
  return checkpoints;
}

function replay(history: readonly RecordedCheckpoint[]) {
  return CheckpointTracker.replay(history, planFor);
}

describe("CheckpointTracker", () => {
  it("accepts an honest floor and reports the boss clear", () => {
    const history = playFloor(1, 0, 1000);
    const tracker = new CheckpointTracker(planFor);
    const results = history.map((checkpoint) => tracker.apply(checkpoint));
    expect(results.every((result) => result.ok)).toBe(true);
    expect(results.filter((result) => result.ok && result.bossCleared)).toHaveLength(1);
    expect(tracker.bossesCleared).toBe(1);
    expect(tracker.timings().length).toBeGreaterThan(0);
  });

  it("keeps the medal counts of clear checkpoints and refuses medals on an enter", () => {
    const history = playFloor(1, 0, 1000);
    const clear = history.find((checkpoint) => checkpoint.kind === "clear");
    if (clear === undefined) throw new Error("no clear");
    const withMedals = history.map((checkpoint) => (checkpoint === clear ? { ...checkpoint, medals: { untouchable: 1 } } : checkpoint));
    const replayed = replay(withMedals);
    expect(replayed.ok).toBe(true);
    expect(replayed.tracker.medalsFor(1, clear.roomId)).toEqual({ untouchable: 1 });

    const enter = history[0];
    if (enter === undefined) throw new Error("no enter");
    const tracker = new CheckpointTracker(planFor);
    expect(tracker.apply({ ...enter, medals: { double_slash: 1 } })).toEqual({ ok: false, reason: "medals on a room enter" });
  });

  it("moves to the next floor only after the boss", () => {
    const floorOne = playFloor(1, 0, 0);
    const floorTwo = playFloor(2, floorOne.length, 600_000);
    expect(replay([...floorOne, ...floorTwo]).ok).toBe(true);

    const withoutBoss = floorOne.filter((checkpoint) => planFor(1).rooms.find((room) => room.id === checkpoint.roomId)?.type !== "boss");
    const renumbered = withoutBoss.map((checkpoint, index) => ({ ...checkpoint, seq: index }));
    const early = playFloor(2, renumbered.length, 600_000);
    expect(replay([...renumbered, ...early])).toMatchObject({ ok: false, reason: "next floor before the boss" });
  });

  it("rejects out-of-order sequence numbers", () => {
    const history = playFloor(1, 0, 0);
    const [first, second] = history;
    if (first === undefined || second === undefined) throw new Error("floor too small");
    expect(replay([first, { ...second, seq: 5 }])).toMatchObject({ ok: false, reason: "checkpoint out of order" });
  });

  it("rejects rooms that are not adjacent to a visited room", () => {
    const order = walkOrder(planFor(1));
    const far = order[order.length - 1];
    if (far === undefined) throw new Error("floor too small");
    const result = replay([{ seq: 0, kind: "enter", floor: 1, roomId: far.id, atMs: 0 }]);
    expect(result.ok).toBe(false);
  });

  it("rejects clears faster than the room's waves allow, with slack for the network", () => {
    const room = walkOrder(planFor(1)).slice(1).find((candidate) => candidate.waves.length > 0);
    if (room === undefined) throw new Error("no fighting room next to the start");
    const minimum = room.waves.length * MIN_MS_PER_WAVE;
    const enter: RecordedCheckpoint = { seq: 0, kind: "enter", floor: 1, roomId: room.id, atMs: 10_000 };
    const tooFast = { seq: 1, kind: "clear" as const, floor: 1, roomId: room.id, atMs: 10_000 + minimum - CHECKPOINT_CLOCK_SLACK_MS - 1 };
    const justEnough = { ...tooFast, atMs: 10_000 + minimum - CHECKPOINT_CLOCK_SLACK_MS };
    expect(replay([enter, tooFast]).ok).toBe(false);
    expect(replay([enter, justEnough]).ok).toBe(true);
  });

  it("rejects a clear without an enter, and a second clear", () => {
    const [enter, clear] = playFloor(1, 0, 0);
    if (enter === undefined || clear === undefined) throw new Error("floor too small");
    expect(replay([{ ...clear, seq: 0 }]).ok).toBe(false);
    expect(replay([enter, clear, { ...clear, seq: 2, atMs: clear.atMs + 10_000 }]).ok).toBe(false);
  });
});

describe("checkLogAgainstCheckpoints", () => {
  const history = playFloor(1, 0, 0);
  const tracker = replay(history).tracker;
  const rooms = walkOrder(planFor(1)).map((room) => ({
    floor: 1,
    roomId: room.id,
    enteredAtMs: 0,
    clearedAtMs: 1,
    kills: 0,
    eliteKills: 0,
    ...NO_BEHAVIOR,
  }));
  const log: RunLog = {
    rooms,
    augments: [],
    bossesKilled: 1,
    floorReached: 2,
    floorsCleared: 1,
    victory: false,
    damageTaken: 0,
    revives: 0,
    level: 1,
    xp: 0,
    durationMs: 0,
    clientScore: 0,
  };

  it("accepts a log that matches the checkpoints", () => {
    expect(checkLogAgainstCheckpoints(log, tracker, planFor)).toBeNull();
  });

  it("accepts dying in the next floor's start room before any checkpoint there", () => {
    const nextStart = { floor: 2, roomId: planFor(2).startRoomId, enteredAtMs: 2, clearedAtMs: 2, kills: 0, eliteKills: 0, ...NO_BEHAVIOR };
    expect(checkLogAgainstCheckpoints({ ...log, rooms: [...rooms, nextStart] }, tracker, planFor)).toBeNull();
  });

  it("rejects claims the server never saw", () => {
    expect(checkLogAgainstCheckpoints({ ...log, floorsCleared: 2, floorReached: 3 }, tracker, planFor)).not.toBeNull();
    expect(checkLogAgainstCheckpoints({ ...log, bossesKilled: 2 }, tracker, planFor)).not.toBeNull();
    const partial = replay(history.slice(0, 2)).tracker;
    expect(checkLogAgainstCheckpoints(log, partial, planFor)).not.toBeNull();
  });
});
