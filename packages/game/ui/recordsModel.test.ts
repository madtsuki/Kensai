import { describe, expect, it } from "vitest";
import { toRunHistoryEntry } from "../services/ApiService";
import { MEDAL_IDS } from "../shared/medals";
import { isPurchasable, isUnlockOffered, UNLOCKS } from "../shared/meta";
import { accountSummary, exclusiveEntries, historyRow, medalTotals, totalCells } from "./recordsModel";

describe("toRunHistoryEntry", () => {
  it("totals kills across the stored log's rooms", () => {
    const entry = toRunHistoryEntry({
      id: "run",
      heroId: "NinjaDark",
      mode: "standard",
      tier: 2,
      status: "submitted",
      score: 900,
      soulsEarned: 12,
      startedAt: "2026-11-28T10:00:00.000Z",
      result: { floorReached: 2, victory: false, rooms: [{ kills: 4 }, { kills: 7 }] },
    });
    expect(entry.result).toEqual({ floorReached: 2, victory: false, kills: 11 });
  });

  it("keeps active runs without a result", () => {
    const entry = toRunHistoryEntry({
      id: "run",
      heroId: "NinjaDark",
      mode: "daily",
      tier: 1,
      status: "active",
      score: 0,
      soulsEarned: 0,
      startedAt: "2026-11-28T10:00:00.000Z",
      result: null,
    });
    expect(entry.result).toBeNull();
  });
});

describe("historyRow", () => {
  const base = {
    id: "run",
    heroId: "Cavegirl",
    mode: "standard",
    tier: 3,
    status: "submitted",
    score: 1500,
    soulsEarned: 20,
    startedAt: "2026-11-28T10:00:00.000Z",
  };

  it("shows victories, tiers and hero names", () => {
    const row = historyRow({ ...base, result: { floorReached: 3, victory: true, kills: 80 } });
    expect(row).toMatchObject({ Hero: "Cavegirl", Mode: "Tier 3", Floor: "3★", Kills: "80", Status: "Submitted", Souls: "20", Score: "1500" });
  });

  it("shows daily runs and dashes for active runs", () => {
    const row = historyRow({ ...base, mode: "daily", status: "active", result: null });
    expect(row).toMatchObject({ Mode: "Daily", Floor: "-", Kills: "-", Status: "Active" });
  });
});

describe("profile summary", () => {
  it("lists the lifetime totals, lifetime XP and account level", () => {
    const cells = totalCells({ totals: { runs: 5, victories: 1, kills: 300, bestScore: 4200, deepestFloor: 3, lifetimeXp: 600 } });
    expect(cells.map((cell) => cell.value)).toEqual([5, 1, 300, 4200, 3, 600, 3]);
  });

  it("describes guests, unverified and verified accounts", () => {
    expect(accountSummary({ isGuest: true, email: null, emailVerified: false })).toMatch(/guest/);
    expect(accountSummary({ isGuest: false, email: "a@b.test", emailVerified: false })).toMatch(/verify/);
    expect(accountSummary({ isGuest: false, email: "a@b.test", emailVerified: true })).toBe("a@b.test");
  });
});

describe("medal views", () => {
  it("reports a count for every medal", () => {
    const totals = medalTotals({ medalTotals: { double_slash: 4 } });
    expect(totals).toHaveLength(MEDAL_IDS.length);
    expect(totals.find((medal) => medal.id === "double_slash")?.count).toBe(4);
  });

  it("shows exclusives as owned, pending or in progress", () => {
    const exclusives = UNLOCKS.filter((unlock) => !isPurchasable(unlock) && isUnlockOffered(unlock));
    const [exclusive] = exclusives;
    if (exclusive === undefined) throw new Error("catalog needs an exclusive on offer");
    const status = (profile: Parameters<typeof exclusiveEntries>[0]) =>
      exclusiveEntries(profile).find((entry) => entry.unlock.id === exclusive.id)?.status;
    expect(status({ unlocks: [exclusive.id], medalTotals: {}, pendingRewards: [] })?.kind).toBe("owned");
    expect(status({ unlocks: [], medalTotals: {}, pendingRewards: [{ unlockId: exclusive.id, grantAt: "2026-12-01T00:00:00.000Z" }] })).toEqual({
      kind: "pending",
      grantAt: "2026-12-01T00:00:00.000Z",
    });
    expect(status({ unlocks: [], medalTotals: {}, pendingRewards: [] })?.kind).toBe("progress");
  });

  it("leaves out exclusives of heroes that are not playable now", () => {
    const ids = exclusiveEntries({ unlocks: [], medalTotals: {}, pendingRewards: [] }).map((entry) => entry.unlock.id);
    expect(ids).not.toContain("skin:LionYellow");
  });

  it("caps progress at the requirement", () => {
    const exclusive = UNLOCKS.find((unlock) => unlock.requirement !== undefined);
    if (exclusive?.requirement === undefined) throw new Error("catalog needs an exclusive");
    const entries = exclusiveEntries({ unlocks: [], medalTotals: { [exclusive.requirement.medal]: 9999 }, pendingRewards: [] });
    const status = entries.find((entry) => entry.unlock.id === exclusive.id)?.status;
    expect(status?.kind === "progress" ? status.progress : null).toBe(exclusive.requirement.count);
  });
});
