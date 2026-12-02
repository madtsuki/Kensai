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
import { generateFloor, CAMPAIGN_FLOORS, MAX_FLOOR } from "../shared/dungeon/generateFloor";
import type { FloorPlan } from "../shared/dungeon/types";
import { findRoom } from "../shared/dungeon/generateFloor";
import { computeScore } from "../shared/scoring";
import type { RoomLog, RunLog } from "../shared/runLog";
import { DEFAULT_HERO_PROFILE } from "../content/heroes";
import type { HeroProfile } from "../content/types";
import {
  DEFAULT_TALENT_TREE_ID,
  getTalentNode,
  getTalentTree,
  TALENT_POINT_CAP,
  talentModifiers,
  treeNodes,
  xpForNextLevel,
  type TalentTree,
} from "../content/talents";
import { applySpend, canSpend, EMPTY_BUILD, resolveSpec, type SpendCheck, type TalentBuild, type TalentSpend } from "../content/talentRules";
import type { AbilityId } from "../content/abilities";
import {
  createInitialCounters,
  type RunCounterKey,
} from "./types";
import { CheckpointQueue, type SendCheckpoint } from "./CheckpointQueue";
import { RoomLoot, type FallenItem, type LootCarrier } from "./RoomLoot";
import { MedalTracker } from "./MedalTracker";
import { countMedals, type MedalCounts, type MedalEvent } from "../shared/medals";
import { EMPTY_LOADOUT, itemModifiers, loadoutModifiers, type ItemInstance, type ItemRoll, type Loadout } from "../shared/loot/items";
import { clampTier } from "../shared/loot/tiers";
import { ITEM_SLOTS } from "../shared/loot/catalog";
import type { RunMode } from "../services/ApiService";

export interface StartRunOptions {
  readonly hero: HeroProfile;
  readonly runId: string | null;
  /** Omit for a fresh random seed. */
  readonly seed?: string;
  /** Floor 1's seed from the server. Offline runs generate floors from `seed`. */
  readonly floorSeed?: string;
  /** Reports room enters and clears to the server (ranked runs only). */
  readonly sendCheckpoint?: SendCheckpoint;
  /** Difficulty tier (shared/loot/tiers.ts); defaults to 1. */
  readonly tier?: number;
  /** Equipped items, as the server copied them onto the run. */
  readonly loadout?: Loadout;
  /** Standard or daily; daily runs wear no gear. Defaults to standard. */
  readonly mode?: RunMode;
  /** The talent path picked in hero select; unknown or missing falls back to the tree's first path. */
  readonly spec?: string;
}

export interface BankedFloor {
  readonly floor: number;
  readonly drops: readonly ItemRoll[];
}

/** Longest the next floor or the run submission waits for pending checkpoints. */
export const CHECKPOINT_FLUSH_TIMEOUT_MS = 8000;

export function heroBaseStats(hero: HeroProfile): StatBlock {
  return makeBaseStats({
    maxHealth: hero.stats.maxHealth,
    moveSpeed: hero.stats.speed,
    rangedDamage: hero.stats.projectileDamage,
    ...hero.baseStats,
  });
}

type MutableRoomLog = { -readonly [K in keyof RoomLog]: RoomLog[K] };

/**
 * State for one run (floor 1 until death or victory). Reset on every new run.
 * Persistent progression lives in MetaState.
 */
export class RunState {
  private static instance: RunState | null = null;

  readonly hero: HeroProfile;
  readonly runId: string | null;
  readonly rng: RunRng;
  readonly hooks = new GameplayHooks();
  readonly startedAt: number;
  readonly tier: number;
  readonly mode: RunMode;
  private equipped: Loadout;

  private baseStats: StatBlock;
  private modifiers: StatModifier[] = [];
  private stats: StatBlock;

  private health: number;
  private gold = 0;
  private counters = createInitialCounters();
  private readonly talentTree: TalentTree;
  readonly spec: string;
  private talentBuild: TalentBuild = EMPTY_BUILD;
  private readonly talentSpends: TalentSpend[] = [];
  private talentPoints = 0;
  /** Points earned so far (level-ups and debug grants), capped at TALENT_POINT_CAP. */
  private talentPointsEarned = 0;
  private level = 1;
  private xp = 0;
  private shield = 0;
  private floor = 1;
  private floorPlan: FloorPlan;
  private floorKills = 0;
  private floorStartedAt: number;
  private currentRoomId: string;
  private visitedRooms = new Set<string>();
  private clearedRooms = new Set<string>();
  private roomsCleared = 0;
  private floorsCleared = 0;
  private eliteKills = 0;
  private revives = 0;
  private fightingRoomsCleared = 0;
  private damageTaken = 0;
  private readonly roomLog: MutableRoomLog[] = [];
  private bossesKilled = 0;
  private victory = false;
  /** Debug tools touched this run: it is never submitted for a score. */
  private debugUsed = false;
  /** A checkpoint or floor seed went missing: the run plays on but is never submitted. */
  private unranked = false;
  private readonly floorSeeds = new Map<number, string>();
  private readonly checkpoints: CheckpointQueue | null;
  private readonly medals = new MedalTracker();
  private readonly banked: BankedFloor[] = [];
  private readonly roomLoot = new RoomLoot();
  /** Items picked up off the ground, per floor (they bank with the floor's boss clear). */
  private readonly pickedUp = new Map<number, ItemRoll[]>();

  private constructor(options: StartRunOptions, now: number) {
    this.hero = options.hero;
    this.runId = options.runId;
    this.rng = createRunRng(options.seed ?? generateSeed());
    this.talentTree = getTalentTree(options.hero.talentTreeId ?? DEFAULT_TALENT_TREE_ID);
    this.spec = resolveSpec(this.talentTree, options.spec);
    this.startedAt = now;
    this.floorStartedAt = now;
    this.tier = clampTier(options.tier ?? 1);
    this.mode = options.mode ?? "standard";
    this.equipped = options.loadout ?? EMPTY_LOADOUT;
    if (options.floorSeed !== undefined) this.floorSeeds.set(1, options.floorSeed);
    else if (options.runId !== null) this.unranked = true;
    this.checkpoints =
      options.runId !== null && options.sendCheckpoint !== undefined
        ? new CheckpointQueue({
            send: options.sendCheckpoint,
            onFloorSeed: (floor, seed) => this.floorSeeds.set(floor, seed),
            onFloorDrops: (floor, drops) => this.bankFloor(floor, drops),
            onRoomDrops: (floor, roomId, drops) => this.revealRoomDrops(floor, roomId, drops),
            onFailure: () => {
              this.unranked = true;
            },
          })
        : null;
    this.floorPlan = generateFloor(this.floorSeedFor(1), 1);
    this.currentRoomId = this.floorPlan.startRoomId;
    this.visitedRooms.add(this.currentRoomId);
    this.clearedRooms.add(this.currentRoomId);
    this.logRoomEntry(this.currentRoomId, true);
    this.baseStats = heroBaseStats(options.hero);
    this.modifiers = loadoutModifiers(this.equipped);
    this.stats = computeStats(this.baseStats, this.modifiers);
    this.health = this.stats.maxHealth;
  }

  /** Current run. Creates a default offline run if none was started (e.g. HUD in isolation). */
  static get(): RunState {
    if (RunState.instance === null) {
      RunState.instance = new RunState({ hero: DEFAULT_HERO_PROFILE, runId: null }, Date.now());
    }
    return RunState.instance;
  }

  /** The current run without creating one (error reporting reads this). */
  static peek(): RunState | null {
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

  /**
   * Seed a floor is generated from: the server's floor seed on ranked runs,
   * the run seed offline. A ranked run missing one falls back and is unranked.
   */
  private floorSeedFor(floor: number): string {
    const seed = this.floorSeeds.get(floor);
    if (seed !== undefined) return seed;
    if (this.runId !== null) this.unranked = true;
    return this.rng.seed;
  }

  /** Wait (bounded) for queued checkpoints, e.g. the boss clear that reveals the next floor. */
  async flushCheckpoints(timeoutMs: number = CHECKPOINT_FLUSH_TIMEOUT_MS): Promise<void> {
    if (this.checkpoints === null) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, timeoutMs);
    });
    await Promise.race([this.checkpoints.flush(), timeout]);
    clearTimeout(timer);
  }

  // ---- Loot ---------------------------------------------------------------

  /** Items equipped for this run. */
  get loadout(): Loadout {
    return this.equipped;
  }

  /** Debug only: swap one equipped item for the rest of the run (callers mark the run as debug). */
  equipForRun(item: ItemInstance): void {
    this.setLoadout({ ...this.equipped, [item.slot]: item });
  }

  /**
   * Wear a new loadout for the rest of the run (the Armory in the pause menu,
   * once the server accepted the change). Emits "loadout-changed" so the scene
   * re-subscribes item effects.
   */
  setLoadout(loadout: Loadout): void {
    this.equipped = loadout;
    for (const slot of ITEM_SLOTS) {
      const item = loadout[slot];
      this.setModifiersFrom(`item:${slot}`, item === null ? [] : itemModifiers(item));
    }
    EventBus.emit("loadout-changed");
  }

  /** Floors whose boss clear banked loot this run, as the server previewed them. */
  getBankedFloors(): readonly BankedFloor[] {
    return this.banked;
  }

  private revealRoomDrops(floor: number, roomId: string, drops: Parameters<RoomLoot["reveal"]>[2]): void {
    const fallen = this.roomLoot.reveal(floor, roomId, drops);
    if (fallen.length > 0) EventBus.emit("loot-dropped", fallen);
  }

  /** A planned enemy died at (x, y): the items it carried, if any, to drop there. */
  dropCarriedLoot(carrier: Omit<LootCarrier, "floor">, x: number, y: number): FallenItem[] {
    return this.roomLoot.onKill({ ...carrier, floor: this.floor }, x, y);
  }

  /** The player picked an item up. It is theirs once the floor's boss falls and the run is submitted. */
  pickUpItem(item: ItemRoll): void {
    this.pickedUp.set(this.floor, [...(this.pickedUp.get(this.floor) ?? []), item]);
    EventBus.emit("item-picked-up", item);
  }

  /** Items picked up on a floor. */
  getPickedUp(floor: number = this.floor): readonly ItemRoll[] {
    return this.pickedUp.get(floor) ?? [];
  }

  private bankFloor(floor: number, drops: readonly ItemRoll[]): void {
    if (this.banked.some((entry) => entry.floor === floor)) return;
    this.banked.push({ floor, drops });
    EventBus.emit("loot-banked", floor, drops);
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
    // A shield charge absorbs one whole hit.
    if (this.shield > 0) {
      this.shield -= 1;
      EventBus.emit("game-state-changed");
      return;
    }
    const reduced = amount * (1 - this.stats.armor);
    this.damageTaken += reduced;
    // A cleared room's record is closed: damage after its clear (a lingering
    // projectile, a burn tick, backtracking) must not contradict its untouchable medal.
    const entry = this.currentLogEntry();
    if (entry !== undefined && entry.clearedAtMs === null) entry.damageTaken = Math.round((entry.damageTaken + reduced) * 10) / 10;
    this.health = Math.max(0, this.health - reduced);
    if (reduced > 0) this.medals.onDamaged();
    this.hooks.emit("onDamaged", { amount: reduced, sourceId });
    EventBus.emit("game-state-changed");
  }

  heal(amount: number): void {
    this.health = Math.min(this.getMaxHealth(), this.health + amount);
    EventBus.emit("game-state-changed");
  }

  getRevives(): number {
    return this.revives;
  }

  /** Rewarded-ad revive: back to full health. Once per run. */
  revive(): boolean {
    if (this.revives > 0) return false;
    this.revives += 1;
    this.health = this.getMaxHealth();
    EventBus.emit("game-state-changed");
    return true;
  }

  isDead(): boolean {
    return this.health <= 0;
  }

  // ---- Score, gold, counters ---------------------------------------------

  /** Score from the shared rules (the server recomputes the same number from the run log). */
  getScore(): number {
    return computeScore({
      kills: this.counters.kills,
      eliteKills: this.eliteKills,
      bossesKilled: this.bossesKilled,
      roomsCleared: this.fightingRoomsCleared,
      floorsCleared: this.floorsCleared,
      victory: this.victory,
    });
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

  getTalentTree(): TalentTree {
    return this.talentTree;
  }

  getTalentRank(id: string): number {
    return this.talentBuild.ranks.get(id) ?? 0;
  }

  getTalentRanks(): ReadonlyMap<string, number> {
    return this.talentBuild.ranks;
  }

  getTalentBuild(): TalentBuild {
    return this.talentBuild;
  }

  /** The side picked on a choice node, if any. */
  getTalentChoice(nodeId: string): string | undefined {
    return this.talentBuild.choices.get(nodeId);
  }

  /** Whether a point can go into the node now, and why not (talentRules.ts). */
  checkTalentSpend(id: string, choiceId?: string): SpendCheck {
    return canSpend(this.talentTree, this.spec, this.talentBuild, id, choiceId, this.talentPoints);
  }

  /** True when a point can go into the node (for choice nodes: into either side). */
  canSpendTalent(id: string): boolean {
    const node = getTalentNode(this.talentTree, id);
    if (node === undefined) return false;
    if (node.kind === "choice") return node.options.some((option) => this.checkTalentSpend(id, option.id).ok);
    return this.checkTalentSpend(id).ok;
  }

  /** Points left to earn this run before the cap. */
  getTalentPointsToEarn(): number {
    return TALENT_POINT_CAP - this.talentPointsEarned;
  }

  /** One more point, unless the run already earned the cap. */
  addTalentPoint(): void {
    if (this.talentPointsEarned >= TALENT_POINT_CAP) return;
    this.talentPointsEarned += 1;
    this.talentPoints += 1;
    EventBus.emit("game-state-changed");
  }

  /** Spend a point; `choiceId` picks the side of a choice node. Logged for server validation. */
  spendTalentPoint(id: string, choiceId?: string): boolean {
    const node = getTalentNode(this.talentTree, id);
    if (node === undefined || !this.checkTalentSpend(id, choiceId).ok) return false;
    this.talentBuild = applySpend(this.talentBuild, id, choiceId);
    this.talentPoints -= 1;
    this.talentSpends.push(choiceId === undefined ? { nodeId: id, level: this.level } : { nodeId: id, choiceId, level: this.level });
    this.setModifiersFrom(`talent:${id}`, talentModifiers(node, this.getTalentRank(id)));
    EventBus.emit("talents-changed");
    EventBus.emit("game-state-changed");
    return true;
  }

  /** The capstone ability learned this run, if any. */
  getAbility(): AbilityId | null {
    for (const node of treeNodes(this.talentTree)) {
      if (node.kind === "ability" && this.getTalentRank(node.id) > 0) return node.ability;
    }
    return null;
  }

  // ---- XP and levels -------------------------------------------------------

  getLevel(): number {
    return this.level;
  }

  getXp(): number {
    return this.xp;
  }

  getXpToNextLevel(): number {
    return xpForNextLevel(this.level);
  }

  /** Add XP; each level gained grants a talent point. Returns levels gained. */
  addXp(amount: number): number {
    this.xp += amount;
    let gained = 0;
    while (this.xp >= xpForNextLevel(this.level)) {
      this.xp -= xpForNextLevel(this.level);
      this.level += 1;
      if (this.talentPointsEarned < TALENT_POINT_CAP) {
        this.talentPointsEarned += 1;
        this.talentPoints += 1;
      }
      gained += 1;
    }
    EventBus.emit("game-state-changed");
    return gained;
  }

  // ---- Shield ----------------------------------------------------------------

  getShield(): number {
    return this.shield;
  }

  addShield(amount: number): void {
    this.shield = Math.min(3, this.shield + amount);
    EventBus.emit("game-state-changed");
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

  /** Count a kill in the current room's log entry (and the run counters). */
  recordKill(isElite: boolean): void {
    this.counters.kills += 1;
    this.floorKills += 1;
    if (isElite) this.eliteKills += 1;
    const entry = this.currentLogEntry();
    if (entry !== undefined) {
      entry.kills += 1;
      if (isElite) entry.eliteKills += 1;
    }
    const healthRatio = this.stats.maxHealth > 0 ? this.health / this.stats.maxHealth : 0;
    const earned = this.medals.onKill({ atMs: this.medalClock(), healthRatio });
    // The clear checkpoint already carried this room's medals: a late kill adds none.
    if (entry?.clearedAtMs === null) this.awardMedals(entry, earned);
    EventBus.emit("game-state-changed");
  }

  /** Melee swing or shot fired, for the run log's behavior signals. */
  recordAttack(): void {
    const entry = this.currentLogEntry();
    if (entry !== undefined) entry.attacks += 1;
  }

  /** A direct hit on an enemy (not a burn or poison tick). */
  recordHit(): void {
    const entry = this.currentLogEntry();
    if (entry !== undefined) entry.hits += 1;
  }

  recordDodge(): void {
    const entry = this.currentLogEntry();
    if (entry !== undefined) entry.dodges += 1;
    this.medals.onDodge(this.medalClock());
  }

  private medalClock(): number {
    return Math.max(0, Math.round(this.getElapsedMs()));
  }

  private awardMedals(entry: MutableRoomLog | undefined, earned: readonly MedalEvent[]): void {
    if (entry === undefined) return;
    for (const event of earned) {
      entry.medals.push(event);
      EventBus.emit("medal-earned", event.medal);
    }
  }

  /** Medals earned so far this run. */
  getMedals(): MedalCounts {
    return countMedals(this.roomLog.flatMap((entry) => entry.medals));
  }

  /** Medals earned on the current floor. */
  getFloorMedals(): MedalCounts {
    return countMedals(this.roomLog.filter((entry) => entry.floor === this.floor).flatMap((entry) => entry.medals));
  }

  private logRoomEntry(roomId: string, cleared: boolean): void {
    const now = Math.max(0, Math.round(this.getElapsedMs()));
    this.roomLog.push({
      floor: this.floor,
      roomId,
      enteredAtMs: now,
      clearedAtMs: cleared ? now : null,
      kills: 0,
      eliteKills: 0,
      damageTaken: 0,
      attacks: 0,
      hits: 0,
      dodges: 0,
      medals: [],
    });
  }

  private currentLogEntry(): MutableRoomLog | undefined {
    for (let index = this.roomLog.length - 1; index >= 0; index -= 1) {
      const entry = this.roomLog[index];
      if (entry !== undefined && entry.floor === this.floor && entry.roomId === this.currentRoomId) return entry;
    }
    return undefined;
  }

  getFloorDurationMs(): number {
    return Date.now() - this.floorStartedAt;
  }

  enterRoom(roomId: string): void {
    if (this.currentRoomId === roomId) return;
    this.currentRoomId = roomId;
    // Log only the first visit; backtracking through cleared rooms adds nothing.
    if (!this.visitedRooms.has(roomId)) {
      this.logRoomEntry(roomId, false);
      this.checkpoints?.push("enter", this.floor, roomId);
    }
    this.visitedRooms.add(roomId);
    EventBus.emit("game-state-changed");
  }

  /** Mark a room cleared. Returns false if it already was. */
  clearRoom(roomId: string): boolean {
    if (this.clearedRooms.has(roomId)) return false;
    this.clearedRooms.add(roomId);
    this.roomsCleared += 1;
    const room = findRoom(this.floorPlan, roomId);
    if (room !== undefined && room.waves.length > 0) this.fightingRoomsCleared += 1;
    let medals: MedalCounts | undefined;
    for (let index = this.roomLog.length - 1; index >= 0; index -= 1) {
      const entry = this.roomLog[index];
      if (entry !== undefined && entry.floor === this.floor && entry.roomId === roomId) {
        entry.clearedAtMs = Math.max(entry.enteredAtMs, Math.round(this.getElapsedMs()));
        const earned = this.medals.onRoomClear({
          atMs: entry.clearedAtMs,
          roomType: room?.type ?? "combat",
          fighting: room !== undefined && room.waves.length > 0,
          damageTaken: entry.damageTaken,
        });
        this.awardMedals(entry, earned);
        if (entry.medals.length > 0) medals = countMedals(entry.medals);
        break;
      }
    }
    // Medals ride on the clear checkpoint so the server holds them before the run ends.
    this.checkpoints?.push("clear", this.floor, roomId, medals);
    EventBus.emit("game-state-changed");
    return true;
  }

  /** The deepest floor an endless run can reach; its boss ends the run. */
  isFinalFloor(): boolean {
    return this.floor >= MAX_FLOOR;
  }

  /** This floor's boss is the campaign's last: beating it is the victory. */
  isCampaignFinale(): boolean {
    return this.floor === CAMPAIGN_FLOORS;
  }

  /** Move to the next floor: generate its plan from its seed and reset room tracking. */
  advanceFloor(): void {
    this.floorsCleared += 1;
    this.floor += 1;
    this.floorPlan = generateFloor(this.floorSeedFor(this.floor), this.floor);
    this.currentRoomId = this.floorPlan.startRoomId;
    this.visitedRooms = new Set([this.currentRoomId]);
    this.clearedRooms = new Set([this.currentRoomId]);
    this.floorKills = 0;
    this.floorStartedAt = Date.now();
    this.logRoomEntry(this.currentRoomId, true);
    this.hooks.emit("onFloorStart", { floor: this.floor });
    EventBus.emit("game-state-changed");
  }

  markDebugUsed(): void {
    this.debugUsed = true;
  }

  isDebugRun(): boolean {
    return this.debugUsed;
  }

  /** A server run that can still be submitted: no debug tools, no lost checkpoints or floor seeds. */
  isRanked(): boolean {
    return this.runId !== null && !this.debugUsed && !this.unranked;
  }

  /** The campaign's last boss is down. The run goes on; floors still count as cleared through their portal. */
  markVictory(): void {
    if (this.victory) return;
    this.victory = true;
    EventBus.emit("game-state-changed");
  }

  getFloorsCleared(): number {
    return this.floorsCleared;
  }

  getElapsedMs(): number {
    return Date.now() - this.startedAt;
  }

  getRunId(): string | null {
    return this.runId;
  }

  getBossesKilled(): number {
    return this.bossesKilled;
  }

  recordBossKill(): void {
    this.bossesKilled += 1;
  }

  isVictory(): boolean {
    return this.victory;
  }

  /** Full log sent to the server when the run ends (validated against the seed). */
  toRunLog(): RunLog {
    return {
      rooms: this.roomLog.map((entry) => ({ ...entry, medals: [...entry.medals] })),
      talents: [...this.talentSpends],
      bossesKilled: this.bossesKilled,
      floorReached: this.floor,
      floorsCleared: this.floorsCleared,
      victory: this.victory,
      damageTaken: Math.round(this.damageTaken * 10) / 10,
      revives: this.revives,
      level: this.level,
      xp: Math.floor(this.xp),
      durationMs: Math.round(this.getElapsedMs()),
      clientScore: this.getScore(),
    };
  }

}
