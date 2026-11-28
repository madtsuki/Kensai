import { describe, expect, it } from "vitest";
import { MEDAL_RULES } from "../shared/medals";
import { MedalTracker } from "./MedalTracker";

const FULL = 1;

function medalsOf(events: readonly { medal: string }[]): string[] {
  return events.map((event) => event.medal);
}

describe("MedalTracker", () => {
  it("awards every chain tier as it is reached", () => {
    const tracker = new MedalTracker();
    expect(medalsOf(tracker.onKill({ atMs: 1000, healthRatio: FULL }))).toEqual([]);
    expect(medalsOf(tracker.onKill({ atMs: 1500, healthRatio: FULL }))).toEqual(["double_slash"]);
    expect(medalsOf(tracker.onKill({ atMs: 2000, healthRatio: FULL }))).toEqual(["triple_slash"]);
    expect(medalsOf(tracker.onKill({ atMs: 2500, healthRatio: FULL }))).toEqual(["quad_slash"]);
    // A fifth kill keeps the chain going but earns no new tier.
    expect(medalsOf(tracker.onKill({ atMs: 3000, healthRatio: FULL }))).toEqual(["rampage_5"]);
  });

  it("breaks a chain after the window and at a room clear", () => {
    const tracker = new MedalTracker();
    tracker.onKill({ atMs: 0, healthRatio: FULL });
    expect(medalsOf(tracker.onKill({ atMs: MEDAL_RULES.chainWindowMs + 1, healthRatio: FULL }))).toEqual([]);
    expect(medalsOf(tracker.onKill({ atMs: MEDAL_RULES.chainWindowMs * 2 + 1, healthRatio: FULL }))).toEqual(["double_slash"]);
    tracker.onRoomClear({ atMs: 5000, roomType: "combat", fighting: true, damageTaken: 1 });
    expect(medalsOf(tracker.onKill({ atMs: 5100, healthRatio: FULL }))).toEqual([]);
  });

  it("counts rampage kills across rooms until damage gets through", () => {
    const tracker = new MedalTracker();
    const earned: string[] = [];
    for (let kill = 0; kill < 4; kill += 1) earned.push(...medalsOf(tracker.onKill({ atMs: kill * 5000, healthRatio: FULL })));
    tracker.onRoomClear({ atMs: 20_000, roomType: "combat", fighting: true, damageTaken: 0 });
    earned.push(...medalsOf(tracker.onKill({ atMs: 30_000, healthRatio: FULL })));
    expect(earned).toEqual(["rampage_5"]);

    tracker.onDamaged();
    for (let kill = 0; kill < 4; kill += 1) earned.push(...medalsOf(tracker.onKill({ atMs: 40_000 + kill * 5000, healthRatio: FULL })));
    expect(earned).toEqual(["rampage_5"]);
  });

  it("awards last breath and one shadow strike per dodge", () => {
    const tracker = new MedalTracker();
    expect(medalsOf(tracker.onKill({ atMs: 0, healthRatio: 0.05 }))).toEqual(["last_breath"]);
    tracker.onDodge(10_000);
    expect(medalsOf(tracker.onKill({ atMs: 10_000 + MEDAL_RULES.shadowStrikeWindowMs, healthRatio: FULL }))).toEqual(["shadow_strike"]);
    expect(medalsOf(tracker.onKill({ atMs: 10_600, healthRatio: FULL }))).toEqual(["double_slash"]);
  });

  it("awards untouchable or flawless boss only for fighting rooms without damage", () => {
    const tracker = new MedalTracker();
    expect(medalsOf(tracker.onRoomClear({ atMs: 0, roomType: "combat", fighting: true, damageTaken: 0 }))).toEqual(["untouchable"]);
    expect(medalsOf(tracker.onRoomClear({ atMs: 0, roomType: "boss", fighting: true, damageTaken: 0 }))).toEqual(["flawless_boss"]);
    expect(medalsOf(tracker.onRoomClear({ atMs: 0, roomType: "boss", fighting: true, damageTaken: 3 }))).toEqual([]);
    expect(medalsOf(tracker.onRoomClear({ atMs: 0, roomType: "treasure", fighting: false, damageTaken: 0 }))).toEqual([]);
  });
});
