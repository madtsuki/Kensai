import { EventBus } from "../EventBus";
import type { GameStateShape, StatKey } from "./types";
import { createInitialStats } from "./types";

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
      };
    }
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
  }

  getSessionId(): string | null {
    return this.state.sessionId;
  }

  toApiPayload(): { sessionId: string; score: number; stats: Record<string, number> } {
    const sessionId = this.state.sessionId;
    if (sessionId === null) {
      throw new Error("Cannot create API payload: no session");
    }
    return {
      sessionId,
      score: this.state.score,
      stats: { ...this.state.stats },
    };
  }
}
