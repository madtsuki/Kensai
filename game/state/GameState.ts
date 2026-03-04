import { EventBus } from "../EventBus";
import type { GameStateShape, StatKey } from "./types";
import { createInitialStats } from "./types";
import { PLAYER_MAX_HEALTH } from "../config/gameplay";
import { KILLS_TO_ADVANCE_ROUND } from "../config/rounds";

export class GameState {
  private static instance: GameState | null = null;
  private state: GameStateShape;

  private constructor() {
    this.state = {
      sessionId: null,
      score: 0,
      startedAt: null,
      stats: createInitialStats(),
      inventory: [],
      health: PLAYER_MAX_HEALTH,
      round: 1,
      roundKills: 0,
      roundStartedAt: null,
    };
  }

  static get(): GameState {
    if (GameState.instance === null) {
      GameState.instance = new GameState();
    }
    return GameState.instance;
  }

  static reset(): void {
    if (GameState.instance !== null) {
      const { sessionId, startedAt } = GameState.instance.state;
      GameState.instance.state = {
        sessionId,
        score: 0,
        startedAt,
        stats: createInitialStats(),
        inventory: [],
        health: PLAYER_MAX_HEALTH,
        round: 1,
        roundKills: 0,
        roundStartedAt: Date.now(),
      };
    }
  }

  getHealth(): number {
    return this.state.health;
  }

  takeDamage(amount: number): void {
    this.state.health = Math.max(0, this.state.health - amount);
    EventBus.emit("game-state-changed");
  }

  getScore(): number {
    return this.state.score;
  }

  addScore(delta: number): void {
    this.state.score += delta;
    EventBus.emit("game-state-changed");
  }

  getStats(): Record<StatKey, number> {
    return { ...this.state.stats };
  }

  incrementStat(key: StatKey, delta = 1): void {
    this.state.stats[key] += delta;
    EventBus.emit("game-state-changed");
  }

  setSession(sessionId: string): void {
    this.state.sessionId = sessionId;
    this.state.startedAt = Date.now();
    this.state.roundStartedAt = Date.now();
  }

  getSessionId(): string | null {
    return this.state.sessionId;
  }

  getRound(): number {
    return this.state.round;
  }

  getRoundKills(): number {
    return this.state.roundKills;
  }

  getRoundStartedAt(): number | null {
    return this.state.roundStartedAt;
  }

  getElapsedMs(): number {
    const startedAt = this.state.startedAt;
    if (startedAt === null) return 0;
    return Date.now() - startedAt;
  }

  canAdvanceRound(): boolean {
    return this.state.roundKills >= KILLS_TO_ADVANCE_ROUND;
  }

  getRoundDurationMs(): number {
    const roundStartedAt = this.state.roundStartedAt;
    if (roundStartedAt === null) return 0;
    return Date.now() - roundStartedAt;
  }

  advanceRound(): void {
    this.state.round += 1;
    this.state.roundKills = 0;
    this.state.roundStartedAt = Date.now();
    EventBus.emit("game-state-changed");
  }

  incrementRoundKill(): void {
    this.state.roundKills += 1;
    EventBus.emit("game-state-changed");
  }

  toApiPayload(): {
    sessionId: string;
    score: number;
    stats: Record<string, number>;
  } {
    const sessionId = this.state.sessionId;
    if (sessionId === null) {
      throw new Error("Cannot create API payload: no session");
    }
    const stats = { ...this.state.stats };
    stats.roundsCompleted = this.state.round - 1;
    stats.maxRound = this.state.round;
    return {
      sessionId,
      score: this.state.score,
      stats,
    };
  }
}
