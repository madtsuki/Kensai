import { describe, expect, it } from "vitest";
import type { RoomLog, RunLog } from "@kensai/game/shared/runLog";
import { addMedalTotals, decideReward, newExclusives, persistedMedals, REWARD_HOLD_MS } from "./rewards";

function room(roomId: string, cleared: boolean, medals: RoomLog["medals"]): RoomLog {
  return {
    floor: 1,
    roomId,
    enteredAtMs: 0,
    clearedAtMs: cleared ? 10_000 : null,
    kills: 4,
    eliteKills: 0,
    damageTaken: 0,
    attacks: 10,
    hits: 6,
    dodges: 1,
    medals,
  };
}

function log(rooms: RoomLog[]): RunLog {
  return { rooms, augments: [], bossesKilled: 0, floorReached: 1, floorsCleared: 0, victory: false, damageTaken: 0, revives: 0, level: 1, xp: 0, durationMs: 60_000, clientScore: 0 };
}

describe("rewards", () => {
  it("keeps only medals from cleared rooms", () => {
    const run = log([
      room("a", true, [{ medal: "untouchable", atMs: 10_000 }]),
      room("b", false, [{ medal: "double_slash", atMs: 5000 }]),
    ]);
    expect(persistedMedals(run)).toEqual({ untouchable: 1 });
  });

  it("adds medal totals", () => {
    expect(addMedalTotals({ untouchable: 2 }, { untouchable: 1, quad_slash: 1 })).toEqual({ untouchable: 3, quad_slash: 1 });
  });

  it("finds exclusives the totals newly earn", () => {
    expect(newExclusives({ flawless_boss: 1 }, [])).toEqual(["skin:NinjaMasked"]);
    expect(newExclusives({ flawless_boss: 1 }, ["skin:NinjaMasked"])).toEqual([]);
    expect(newExclusives({ untouchable: 99 }, [])).toEqual([]);
    expect(newExclusives({ untouchable: 100 }, [])).toEqual(["skin:LionYellow"]);
  });

  it("waits out the hold, then grants, and voids flagged ones", () => {
    const now = new Date("2026-11-28T12:00:00Z");
    const later = new Date(now.getTime() + REWARD_HOLD_MS);
    expect(decideReward({ grantAt: later, runFlagged: false, shadowbanned: false }, now)).toBe("wait");
    expect(decideReward({ grantAt: now, runFlagged: false, shadowbanned: false }, now)).toBe("grant");
    expect(decideReward({ grantAt: now, runFlagged: true, shadowbanned: false }, now)).toBe("void");
    expect(decideReward({ grantAt: now, runFlagged: false, shadowbanned: true }, now)).toBe("void");
  });
});
