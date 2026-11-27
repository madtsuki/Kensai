import { EventBus } from "../EventBus";
import { createRunRng, generateSeed, type RunRng } from "../core/rng";
import { GameplayHooks } from "../core/hooks";
import {
  computeStats,
  makeBaseStats,
  withoutSource,
  type StatBlock,
  type StatId,
  type StatModifier,
} from "../core/stats";
import { generateFloor, FLOOR_COUNT } from "../shared/dungeon/generateFloor";
import type { FloorPlan } from "../shared/dungeon/types";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";
import type { HeroProfile } from "../content/types";
import { getTalentDefinition, talentModifiers, type TalentId } from "../content/talents";
import {
  createInitialCounters,
  createInitialTalents,
  type RunCounterKey,
} from "./types";

export interface StartRunOptions {
  readonly hero: HeroProfile;
  readonly sessionId: string | null;
  /** Omit for a fresh random seed. */
  readonly seed?: string;
}

export interface ScorePayload {
  readonly sessionId: string;
  readonly score: number;
  readonly stats: Record<string, number>;
}

export function heroBaseStats(hero: HeroProfile): StatBlock {
  return makeBaseStats({
    maxHealth: hero.stats.maxHealth,
    moveSpeed: hero.stats.speed,
    rangedDamage: hero.stats.projectileDamage,
    ...hero.baseStats,
  });
}

/**
 * State for one run (floor 1 until death or victory). Reset on every new run.
 * Persistent progression lives in MetaState.
 */
export class RunState {
  private static instance: RunState | null = null;

  readonly hero: HeroProfile;
  readonly sessionId: string | null;
  readonly rng: RunRng;
  readonly hooks = new GameplayHooks();
  readonly startedAt: number;

  private baseStats: StatBlock;
  private modifiers: StatModifier[] = [];
  private stats: StatBlock;

  private score = 0;
  private health: number;
  private gold = 0;
  private counters = createInitialCounters();
  private talents = createInitialTalents();
  private talentPoints = 0;
  private floor = 1;
  private floorPlan: FloorPlan;
  private floorKills = 0;
  private floorStartedAt: number;
  private currentRoomId: string;
  private visitedRooms = new Set<string>();
  private clearedRooms = new Set<string>();
  private roomsCleared = 0;
  private floorsCleared = 0;

  private constructor(options: StartRunOptions, now: number) {
    this.hero = options.hero;
    this.sessionId = options.sessionId;
    this.rng = createRunRng(options.seed ?? generateSeed());
    this.startedAt = now;
    this.floorStartedAt = now;
    this.floorPlan = generateFloor(this.rng.seed, 1);
    this.currentRoomId = this.floorPlan.startRoomId;
    this.visitedRooms.add(this.currentRoomId);
    this.clearedRooms.add(this.currentRoomId);
    this.baseStats = heroBaseStats(options.hero);
    this.stats = computeStats(this.baseStats, this.modifiers);
    this.health = this.stats.maxHealth;
  }

  /** Current run. Creates a default offline run if none was started (e.g. HUD in isolation). */
  static get(): RunState {
    if (RunState.instance === null) {
      RunState.instance = new RunState({ hero: DEFAULT_HERO_PROFILE, sessionId: null }, Date.now());
    }
    return RunState.instance;
  }

  static start(options: StartRunOptions): RunState {
    RunState.instance?.hooks.clear();
    RunState.instance = new RunState(options, Date.now());
    EventBus.emit("game-state-changed");
    return RunState.instance;
  }

  /** Test-only: drop the singleton so each test starts clean. */
  static clearForTests(): void {
    RunState.instance = null;
  }

  get seed(): string {
    return this.rng.seed;
  }

  // ---- Stats -------------------------------------------------------------

  getStat(id: StatId): number {
    return this.stats[id];
  }

  getStats(): StatBlock {
    return this.stats;
  }

  getModifiers(): readonly StatModifier[] {
    return this.modifiers;
  }

  /** Replace all modifiers from `source` with `next`, then recompute stats. */
  setModifiersFrom(source: string, next: readonly StatModifier[]): void {
    this.modifiers = [...withoutSource(this.modifiers, source), ...next];
    this.recomputeStats();
  }

  private recomputeStats(): void {
    const previousMax = this.stats.maxHealth;
    this.stats = computeStats(this.baseStats, this.modifiers);
    const gained = this.stats.maxHealth - previousMax;
    // Raising max health heals by the same amount; lowering it clamps.
    this.health = Math.min(this.stats.maxHealth, this.health + Math.max(0, gained));
    EventBus.emit("game-state-changed");
  }

  getMaxHealth(): number {
    return Math.round(this.stats.maxHealth);
  }

  getProjectileDamage(): number {
    return this.stats.rangedDamage;
  }

  getProjectileTextureKey(): string {
    return this.hero.projectileTextureKey;
  }

  // ---- Health ------------------------------------------------------------

  getHealth(): number {
    return this.health;
  }

  takeDamage(amount: number, sourceId = "unknown"): void {
    const reduced = amount * (1 - this.stats.armor);
    this.health = Math.max(0, this.health - reduced);
    this.hooks.emit("onDamaged", { amount: reduced, sourceId });
    EventBus.emit("game-state-changed");
  }

  heal(amount: number): void {
    this.health = Math.min(this.getMaxHealth(), this.health + amount);
    EventBus.emit("game-state-changed");
  }

  isDead(): boolean {
    return this.health <= 0;
  }

  // ---- Score, gold, counters ---------------------------------------------

  getScore(): number {
    return this.score;
  }

  addScore(delta: number): void {
    this.score += delta;
    EventBus.emit("game-state-changed");
  }

  getGold(): number {
    return this.gold;
  }

  addGold(delta: number): void {
    this.gold = Math.max(0, this.gold + delta);
    EventBus.emit("game-state-changed");
  }

  /** Spend gold if affordable. */
  spendGold(amount: number): boolean {
    if (amount > this.gold) return false;
    this.gold -= amount;
    EventBus.emit("game-state-changed");
    return true;
  }

  getCounters(): Readonly<Record<RunCounterKey, number>> {
    return { ...this.counters };
  }

  incrementCounter(key: RunCounterKey, delta = 1): void {
    this.counters[key] += delta;
    EventBus.emit("game-state-changed");
  }

  // ---- Talents -----------------------------------------------------------

  getTalentPoints(): number {
    return this.talentPoints;
  }

  getTalentRank(id: TalentId): number {
    return this.talents[id];
  }

  addTalentPoint(): void {
    this.talentPoints += 1;
    EventBus.emit("game-state-changed");
  }

  spendTalentPoint(id: TalentId): boolean {
    if (this.talentPoints < 1) return false;
    const currentRank = this.getTalentRank(id);
    if (currentRank >= getTalentDefinition(id).maxRanks) return false;

    this.talentPoints -= 1;
    this.talents[id] = currentRank + 1;
    this.setModifiersFrom(`talent:${id}`, talentModifiers(id, currentRank + 1));
    return true;
  }

  // ---- Floors and rooms -------------------------------------------------

  getFloor(): number {
    return this.floor;
  }

  getFloorPlan(): FloorPlan {
    return this.floorPlan;
  }

  getCurrentRoomId(): string {
    return this.currentRoomId;
  }

  isRoomVisited(roomId: string): boolean {
    return this.visitedRooms.has(roomId);
  }

  isRoomCleared(roomId: string): boolean {
    return this.clearedRooms.has(roomId);
  }

  getRoomsCleared(): number {
    return this.roomsCleared;
  }

  getFloorKills(): number {
    return this.floorKills;
  }

  incrementFloorKill(): void {
    this.floorKills += 1;
    EventBus.emit("game-state-changed");
  }

  getFloorDurationMs(): number {
    return Date.now() - this.floorStartedAt;
  }

  enterRoom(roomId: string): void {
    if (this.currentRoomId === roomId) return;
    this.currentRoomId = roomId;
    this.visitedRooms.add(roomId);
    EventBus.emit("game-state-changed");
  }

  /** Mark a room cleared. Returns false if it already was. */
  clearRoom(roomId: string): boolean {
    if (this.clearedRooms.has(roomId)) return false;
    this.clearedRooms.add(roomId);
    this.roomsCleared += 1;
    EventBus.emit("game-state-changed");
    return true;
  }

  isFinalFloor(): boolean {
    return this.floor >= FLOOR_COUNT;
  }

  /** Move to the next floor: generate its plan from the run seed and reset room tracking. */
  advanceFloor(): void {
    this.floorsCleared += 1;
    this.floor += 1;
    this.floorPlan = generateFloor(this.rng.seed, this.floor);
    this.currentRoomId = this.floorPlan.startRoomId;
    this.visitedRooms = new Set([this.currentRoomId]);
    this.clearedRooms = new Set([this.currentRoomId]);
    this.floorKills = 0;
    this.floorStartedAt = Date.now();
    this.hooks.emit("onFloorStart", { floor: this.floor });
    EventBus.emit("game-state-changed");
  }

  /** Counts the last floor as cleared on victory. */
  markVictory(): void {
    this.floorsCleared += 1;
    EventBus.emit("game-state-changed");
  }

  getFloorsCleared(): number {
    return this.floorsCleared;
  }

  getElapsedMs(): number {
    return Date.now() - this.startedAt;
  }

  getSessionId(): string | null {
    return this.sessionId;
  }

  toApiPayload(): ScorePayload {
    if (this.sessionId === null) {
      throw new Error("Cannot create API payload: no session");
    }
    return {
      sessionId: this.sessionId,
      score: this.score,
      stats: {
        ...this.counters,
        floorsCleared: this.floorsCleared,
        maxFloor: this.floor,
        roomsCleared: this.roomsCleared,
        gold: this.gold,
      },
    };
  }
}
