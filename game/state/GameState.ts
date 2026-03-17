import { EventBus } from "../EventBus";
import type { GameStateShape, StatKey } from "./types";
import { createInitialStats, createInitialTalents } from "./types";
import { PLAYER_MAX_HEALTH } from "../config/gameplay";
import { KILLS_TO_ADVANCE_ROUND } from "../config/rounds";
import type { HeroProfile } from "../config/profiles/types";
import { getTalentDefinition, type TalentId } from "../config/talents";
import { getMaxHealthModifier, onTalentSpent } from "../talents/TalentEffects";

export class GameState {
  private static instance: GameState | null = null;
  private state: GameStateShape;
  private baseMaxHealth = PLAYER_MAX_HEALTH;
  private projectileDamage = 1;
  private projectileTextureKey = "projectile-shuriken";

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
      talents: createInitialTalents(),
      talentPoints: 0,
    };
  }

  static get(): GameState {
    if (GameState.instance === null) {
      GameState.instance = new GameState();
    }
    return GameState.instance;
  }

  static reset(heroProfile?: HeroProfile): void {
    if (GameState.instance !== null) {
      const instance = GameState.instance;
      if (heroProfile !== undefined) {
        instance.baseMaxHealth = heroProfile.stats.maxHealth;
        instance.projectileDamage = heroProfile.stats.projectileDamage;
        instance.projectileTextureKey = heroProfile.projectileTextureKey;
      } else {
        instance.baseMaxHealth = PLAYER_MAX_HEALTH;
        instance.projectileDamage = 1;
        instance.projectileTextureKey = "projectile-shuriken";
      }
      const { sessionId, startedAt } = instance.state;
      instance.state = {
        sessionId,
        score: 0,
        startedAt,
        stats: createInitialStats(),
        inventory: [],
        health: instance.baseMaxHealth,
        round: 1,
        roundKills: 0,
        roundStartedAt: Date.now(),
        talents: createInitialTalents(),
        talentPoints: 0,
      };
      instance.state.health = instance.getMaxHealth();
    }
  }

  getProjectileDamage(): number {
    return this.projectileDamage;
  }

  getProjectileTextureKey(): string {
    return this.projectileTextureKey;
  }

  getMaxHealth(): number {
    return this.baseMaxHealth + getMaxHealthModifier(this);
  }

  getTalentPoints(): number {
    return this.state.talentPoints;
  }

  getTalentRank(id: TalentId): number {
    return this.state.talents[id] ?? 0;
  }

  getTalentValue(id: TalentId): number {
    const rank = this.getTalentRank(id);
    return getTalentDefinition(id).getValue(rank);
  }

  addTalentPoint(): void {
    this.state.talentPoints += 1;
    EventBus.emit("game-state-changed");
  }

  spendTalentPoint(id: TalentId): boolean {
    if (this.state.talentPoints < 1) return false;
    const def = getTalentDefinition(id);
    const currentRank = this.getTalentRank(id);
    if (currentRank >= def.maxRanks) return false;

    this.state.talentPoints -= 1;
    this.state.talents[id] = currentRank + 1;

    onTalentSpent(id, this, currentRank, currentRank + 1);

    EventBus.emit("game-state-changed");
    return true;
  }

  getHealth(): number {
    return this.state.health;
  }

  takeDamage(amount: number): void {
    this.state.health = Math.max(0, this.state.health - amount);
    EventBus.emit("game-state-changed");
  }

  /** Heal by amount, capped at max health. Used by talents (e.g. extra_health on spend). */
  heal(amount: number): void {
    this.state.health = Math.min(
      this.getMaxHealth(),
      this.state.health + amount
    );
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
    const stats: Record<string, number> = {
      ...this.state.stats,
      roundsCompleted: this.state.round - 1,
      maxRound: this.state.round,
    };
    return {
      sessionId,
      score: this.state.score,
      stats,
    };
  }
}
