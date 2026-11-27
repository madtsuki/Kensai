import { beforeEach, describe, expect, it } from "vitest";
import { GameState } from "./GameState";
import { DEFAULT_HERO_PROFILE } from "../config/profiles/heroes";
import { KILLS_TO_ADVANCE_ROUND } from "../config/rounds";

describe("GameState", () => {
  beforeEach(() => {
    GameState.clearForTests();
  });

  it("reset works before any instance exists", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, "session-1");
    const state = GameState.get();
    expect(state.getSessionId()).toBe("session-1");
    expect(state.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth);
    expect(state.getRound()).toBe(1);
  });

  it("reset clears score and keeps the given session", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, "first");
    GameState.get().addScore(50);
    GameState.reset(DEFAULT_HERO_PROFILE, null);
    expect(GameState.get().getScore()).toBe(0);
    expect(GameState.get().getSessionId()).toBeNull();
  });

  it("damage never drops health below zero", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, null);
    GameState.get().takeDamage(999);
    expect(GameState.get().getHealth()).toBe(0);
  });

  it("advances rounds after enough kills", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, null);
    const state = GameState.get();
    for (let kill = 0; kill < KILLS_TO_ADVANCE_ROUND; kill += 1) {
      expect(state.canAdvanceRound()).toBe(false);
      state.incrementRoundKill();
    }
    expect(state.canAdvanceRound()).toBe(true);
    state.advanceRound();
    expect(state.getRound()).toBe(2);
    expect(state.getRoundKills()).toBe(0);
  });

  it("spends talent points up to the max rank and applies extra health", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, null);
    const state = GameState.get();
    expect(state.spendTalentPoint("extra_health")).toBe(false);
    state.addTalentPoint();
    expect(state.spendTalentPoint("extra_health")).toBe(true);
    expect(state.getMaxHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth + 1);
    expect(state.getHealth()).toBe(DEFAULT_HERO_PROFILE.stats.maxHealth + 1);
  });

  it("refuses to build an API payload without a session", () => {
    GameState.reset(DEFAULT_HERO_PROFILE, null);
    expect(() => GameState.get().toApiPayload()).toThrow();
  });
});
