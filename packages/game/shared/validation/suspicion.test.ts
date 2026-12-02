import { describe, expect, it } from "vitest";
import { generateFloor } from "../dungeon/generateFloor";
import type { FloorPlan } from "../dungeon/types";
import type { RoomLog, RunLog } from "../runLog";
import type { RoomClearTiming } from "./checkpoints";
import { walkOrder } from "./fixtures";
import { assessRun, maxScoreForRun, SUSPICION_THRESHOLDS } from "./suspicion";
import { maxKillsForRoom, minClearMs, validateRun } from "./validateRun";

const planFor = (floor: number): FloorPlan => generateFloor(`SUSPECT-${floor}`, floor);
const fighting = walkOrder(planFor(1)).filter((room) => room.waves.length > 0);

/** A floor-1 run; `shape` decides the per-room numbers and clear times. */
function run(shape: (index: number, plannedKills: number, cap: number) => { room: Partial<RoomLog>; clearRatio: number }) {
  const timings: RoomClearTiming[] = [];
  const rooms: RoomLog[] = fighting.map((room, index) => {
    const planned = room.waves.reduce((sum, wave) => sum + wave.length, 0);
    const { room: overrides, clearRatio } = shape(index, planned, maxKillsForRoom(room));
    const minimumMs = minClearMs(room);
    const clearMs = Math.round(minimumMs * clearRatio);
    timings.push({ floor: 1, roomId: room.id, minimumMs, clearMs });
    return {
      floor: 1,
      roomId: room.id,
      enteredAtMs: index * 60_000,
      clearedAtMs: index * 60_000 + clearMs,
      kills: planned,
      eliteKills: 0,
      damageTaken: 0,
      attacks: 0,
      hits: 0,
      dodges: 0,
      medals: [],
      ...overrides,
    };
  });
  const log: RunLog = {
    rooms,
    talents: [],
    bossesKilled: 1,
    floorReached: 2,
    floorsCleared: 1,
    victory: false,
    damageTaken: 0,
    revives: 0,
    level: 5,
    xp: 0,
    durationMs: fighting.length * 60_000,
    clientScore: 0,
  };
  const validated = validateRun((floor) => `SUSPECT-${floor}`, log, { heroId: "NinjaDark", spec: "shadow" });
  const score = validated.ok ? validated.score : 0;
  return { log, timings, score };
}

describe("assessRun", () => {
  it("raises nothing for a messy human run", () => {
    const { log, timings, score } = run((index, planned) => ({
      room: { kills: planned, damageTaken: index % 3 === 0 ? 0 : 4 + index, attacks: planned * 4 + index, hits: planned * 3, dodges: index % 4 },
      clearRatio: 2 + ((index * 7) % 5) * 0.6,
    }));
    const report = assessRun(log, timings, score, planFor);
    expect(report.flags).toEqual([]);
    expect(report.score).toBe(0);
  });

  it("flags a forged run: minimum times, no damage, no attacks, kill caps", () => {
    const { log, timings, score } = run((_index, _planned, cap) => ({ room: { kills: cap }, clearRatio: 1 }));
    const report = assessRun(log, timings, score, planFor);
    expect(report.flags).toEqual(expect.arrayContaining(["fast_clears", "uniform_pace", "kills_without_attacks"]));
    expect(report.score).toBeGreaterThanOrEqual(SUSPICION_THRESHOLDS.flagScore);
    expect(report.features.fastClearShare).toBe(1);
  });

  it("flags superhuman accuracy only with enough attacks", () => {
    const perRoom = Math.ceil(SUSPICION_THRESHOLDS.minAttacksForAccuracy / fighting.length);
    const accurate = run((index) => ({ room: { attacks: perRoom, hits: perRoom * 4, damageTaken: 3 }, clearRatio: 2 + index * 0.4 }));
    expect(assessRun(accurate.log, accurate.timings, accurate.score, planFor).flags).toContain("superhuman_accuracy");

    const few = run((index) => ({ room: { attacks: 1, hits: 4, damageTaken: 3 }, clearRatio: 2 + index * 0.4 }));
    expect(assessRun(few.log, few.timings, few.score, planFor).flags).not.toContain("superhuman_accuracy");
  });
});

describe("assessRun medal signals", () => {
  const human = (index: number, planned: number) => ({
    kills: planned,
    damageTaken: 4 + index,
    attacks: planned * 4,
    hits: planned * 3,
    dodges: 2,
  });

  it("flags medals that don't add up and keeps the reason", () => {
    const { log, timings, score } = run((index, planned) => ({ room: human(index, planned), clearRatio: 2 + index * 0.4 }));
    const report = assessRun(log, timings, score, planFor, "room medal despite damage in room 1,0 on floor 1");
    expect(report.flags).toContain("impossible_medal");
    expect(report.score).toBeGreaterThanOrEqual(SUSPICION_THRESHOLDS.flagScore);
    expect(report.medalIssue).toMatch(/despite damage/);
  });

  it("flags too many rare medals and the same kill medal in every room", () => {
    const { log, timings, score } = run((index, planned) => ({
      room: {
        ...human(index, planned),
        medals: [
          { medal: "quad_slash", atMs: index * 60_000 + 10 },
          { medal: "last_breath", atMs: index * 60_000 + 11 },
        ],
      },
      clearRatio: 2 + index * 0.4,
    }));
    const report = assessRun(log, timings, score, planFor);
    expect(report.features.rareMedalsPerRoom).toBe(2);
    expect(report.features.uniformMedalShare).toBe(1);
    expect(report.flags).toEqual(expect.arrayContaining(["medal_rate", "uniform_medals"]));
    expect(report.medalIssue).toBeUndefined();
  });

  it("leaves a double slash in every room alone", () => {
    const { log, timings, score } = run((index, planned) => ({
      room: { ...human(index, planned), medals: [{ medal: "double_slash", atMs: index * 60_000 + 10 }] },
      clearRatio: 2 + ((index * 7) % 5) * 0.6,
    }));
    const report = assessRun(log, timings, score, planFor);
    expect(report.features.uniformMedalShare).toBe(0);
    expect(report.flags).not.toContain("uniform_medals");
  });

  it("counts only cleared fighting rooms, so the medal share stays at most 1", () => {
    const { log, timings, score } = run((index, planned) => ({
      room: { ...human(index, planned), medals: [{ medal: "triple_slash", atMs: index * 60_000 + 10 }] },
      clearRatio: 2 + ((index * 7) % 5) * 0.6,
    }));
    const last = log.rooms[log.rooms.length - 1];
    if (last === undefined) throw new Error("no rooms");
    // The room the player died in: medals earned, never cleared.
    const withDeathRoom = { ...log, rooms: [...log.rooms.slice(0, -1), { ...last, clearedAtMs: null }] };
    const report = assessRun(withDeathRoom, timings, score, planFor);
    expect(report.features.uniformMedalShare).toBe(1);
  });

  it("leaves an occasional medal alone", () => {
    const { log, timings, score } = run((index, planned) => ({
      room: { ...human(index, planned), medals: index % 3 === 0 ? [{ medal: "double_slash", atMs: index * 60_000 + 10 }] : [] },
      clearRatio: 2 + ((index * 7) % 5) * 0.6,
    }));
    expect(assessRun(log, timings, score, planFor).flags).toEqual([]);
  });
});

describe("maxScoreForRun", () => {
  it("is at least the score of any valid run on the same floors", () => {
    const { log, score } = run((_index, _planned, cap) => ({ room: { kills: cap }, clearRatio: 3 }));
    expect(maxScoreForRun(log, planFor)).toBeGreaterThanOrEqual(score);
  });
});

describe("assessRun with gear", () => {
  const mostlyFast = () =>
    run((index, planned) => ({
      room: { kills: planned, damageTaken: 2 + index, attacks: planned * 4 + index, hits: planned * 3, dodges: index % 3 },
      clearRatio: index % 5 < 3 ? 1.05 : 2.5 + index * 0.3,
    }));

  it("loosens the fast-clear flag for overgeared runs", () => {
    const { log, timings, score } = mostlyFast();
    expect(assessRun(log, timings, score, planFor).flags).toContain("fast_clears");
    const geared = assessRun(log, timings, score, planFor, null, 2);
    expect(geared.flags).not.toContain("fast_clears");
    expect(geared.features.gearPower).toBe(2);
  });

  it("caps how much gear can loosen the flags", () => {
    const { log, timings, score } = run((_index, _planned, cap) => ({ room: { kills: cap }, clearRatio: 1 }));
    expect(assessRun(log, timings, score, planFor, null, 50).flags).toContain("fast_clears");
  });
});
