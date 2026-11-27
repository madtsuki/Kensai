import { beforeEach, describe, expect, it } from "vitest";
import { RunState } from "./RunState";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";
import { KILLS_TO_ADVANCE_ROUND } from "../config/rounds";

function startRun(sessionId: string | null = null, seed = "TESTSEED"): RunState {
  return RunState.start({ hero: DEFAULT_HERO_PROFILE, sessionId, seed });
}

describe("RunState", () => {
  beforeEach(() => {
    RunState.clearForTests();
  });

  it("get() works before any run was started", () => {
    expect(RunState.get().getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
  });

  it("starts from the hero base stats", () => {
    const run = startRun("session-1");
    expect(run.getSessionId()).toBe("session-1");
    expect(run.getStat("moveSpeed")).toBe(DEFAULT_HERO_PROFILE.stats.speed);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
    expect(run.seed).toBe("TESTSEED");
  });

  it("a new run keeps nothing from the old one", () => {
    startRun("first").addScore(50);
    const next = startRun(null);
    expect(next.getScore()).toBe(0);
    expect(next.getSessionId()).toBeNull();
  });

  it("same seed gives the same rolls", () => {
    const first = startRun(null, "SAME").rng.stream("loot").next();
    const second = startRun(null, "SAME").rng.stream("loot").next();
    expect(first).toBe(second);
  });

  it("damage never drops health below zero", () => {
    const run = startRun();
    run.takeDamage(999);
    expect(run.getHealth()).toBe(0);
    expect(run.isDead()).toBe(true);
  });

  it("emits onDamaged through gameplay hooks", () => {
    const run = startRun();
    let received = 0;
    run.hooks.on("onDamaged", (context) => {
      received = context.amount;
    });
    run.takeDamage(1, "slime");
    expect(received).toBe(1);
  });

  it("advances rounds after enough kills", () => {
    const run = startRun();
    for (let kill = 0; kill < KILLS_TO_ADVANCE_ROUND; kill += 1) {
      expect(run.canAdvanceRound()).toBe(false);
      run.incrementRoundKill();
    }
    expect(run.canAdvanceRound()).toBe(true);
    run.advanceRound();
    expect(run.getRound()).toBe(2);
    expect(run.getRoundKills()).toBe(0);
  });

  it("talents feed the stat pipeline", () => {
    const run = startRun();
    expect(run.spendTalentPoint("swift")).toBe(false);
    run.addTalentPoint();
    expect(run.spendTalentPoint("swift")).toBe(true);
    expect(run.getStat("moveSpeed")).toBeCloseTo(DEFAULT_HERO_PROFILE.stats.speed * 1.1);
  });

  it("extra health raises max health and heals by the same amount", () => {
    const run = startRun();
    run.takeDamage(1);
    run.addTalentPoint();
    run.spendTalentPoint("extra_health");
    expect(run.getMaxHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth + 1);
    expect(run.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
  });

  it("gold cannot be overspent", () => {
    const run = startRun();
    run.addGold(10);
    expect(run.spendGold(11)).toBe(false);
    expect(run.spendGold(10)).toBe(true);
    expect(run.getGold()).toBe(0);
  });

  it("refuses to build an API payload without a session", () => {
    expect(() => startRun(null).toApiPayload()).toThrow();
  });
});
