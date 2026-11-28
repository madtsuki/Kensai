import { z } from "zod";
import { EventBus } from "../EventBus";
import { medalCountsSchema, type MedalCounts } from "../shared/medals";

/** Storage abstraction so MetaState runs in tests and on the server without localStorage. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const META_STORAGE_KEY = "kensai-meta";

export const metaSnapshotSchema = z.object({
  version: z.literal(1),
  souls: z.number().int().min(0),
  unlocks: z.array(z.string()),
  selectedHeroId: z.string().nullable(),
  runsPlayed: z.number().int().min(0),
  bestScore: z.number().int().min(0),
  /** Selected cosmetic skin per hero: heroId -> pack character id. */
  skins: z.record(z.string(), z.string()).default({}),
  /** First-run tutorial completed. */
  tutorialDone: z.boolean().default(false),
  /** Lifetime medals from the server profile (progress toward exclusive unlocks). */
  medalTotals: medalCountsSchema.default({}),
});

export type MetaSnapshot = z.infer<typeof metaSnapshotSchema>;

export function createEmptyMeta(): MetaSnapshot {
  return {
    version: 1,
    souls: 0,
    unlocks: [],
    selectedHeroId: null,
    runsPlayed: 0,
    bestScore: 0,
    skins: {},
    tutorialDone: false,
    medalTotals: {},
  };
}

function browserStorage(): KeyValueStorage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

/**
 * Persistent progression across runs: souls, unlocks, selected hero.
 * Stored locally now; synced with the server once accounts land (Phase 6).
 */
export class MetaState {
  private static instance: MetaState | null = null;
  private snapshot: MetaSnapshot;

  private constructor(private readonly storage: KeyValueStorage | null) {
    this.snapshot = MetaState.read(storage);
  }

  static get(): MetaState {
    if (MetaState.instance === null) {
      MetaState.instance = new MetaState(browserStorage());
    }
    return MetaState.instance;
  }

  /** Test-only: use an in-memory storage. */
  static useStorageForTests(storage: KeyValueStorage | null): MetaState {
    MetaState.instance = new MetaState(storage);
    return MetaState.instance;
  }

  private static read(storage: KeyValueStorage | null): MetaSnapshot {
    if (storage === null) return createEmptyMeta();
    try {
      const raw = storage.getItem(META_STORAGE_KEY);
      if (raw === null) return createEmptyMeta();
      const parsed = metaSnapshotSchema.safeParse(JSON.parse(raw));
      return parsed.success ? parsed.data : createEmptyMeta();
    } catch {
      return createEmptyMeta();
    }
  }

  private persist(): void {
    try {
      this.storage?.setItem(META_STORAGE_KEY, JSON.stringify(this.snapshot));
    } catch (error) {
      console.warn("Could not save progression", error);
    }
    EventBus.emit("game-state-changed");
  }

  toSnapshot(): MetaSnapshot {
    return { ...this.snapshot, unlocks: [...this.snapshot.unlocks], skins: { ...this.snapshot.skins } };
  }

  /** Character id to draw for a hero: its selected skin, or the hero itself. */
  getSkin(heroId: string): string {
    return this.snapshot.skins[heroId] ?? heroId;
  }

  isTutorialDone(): boolean {
    return this.snapshot.tutorialDone;
  }

  setTutorialDone(done: boolean): void {
    this.snapshot.tutorialDone = done;
    this.persist();
  }

  selectSkin(heroId: string, characterId: string): void {
    this.snapshot.skins = { ...this.snapshot.skins, [heroId]: characterId };
    this.persist();
  }

  /** Replace local state, e.g. with the server copy. */
  load(snapshot: MetaSnapshot): void {
    this.snapshot = { ...snapshot, unlocks: [...snapshot.unlocks] };
    this.persist();
  }

  getSouls(): number {
    return this.snapshot.souls;
  }

  /** Server is the source of truth for souls once signed in. */
  setSouls(souls: number): void {
    this.snapshot.souls = Math.max(0, Math.floor(souls));
    this.persist();
  }

  getUnlocks(): readonly string[] {
    return this.snapshot.unlocks;
  }

  /** Replace souls and unlocks with the server profile. */
  applyServerProfile(profile: { readonly souls: number; readonly unlocks: readonly string[]; readonly medalTotals?: MedalCounts }): void {
    this.snapshot.souls = Math.max(0, Math.floor(profile.souls));
    this.snapshot.unlocks = [...profile.unlocks];
    if (profile.medalTotals !== undefined) this.snapshot.medalTotals = { ...profile.medalTotals };
    this.persist();
  }

  addSouls(amount: number): void {
    this.snapshot.souls += Math.max(0, Math.floor(amount));
    this.persist();
  }

  getMedalTotals(): MedalCounts {
    return this.snapshot.medalTotals;
  }

  isUnlocked(unlockId: string): boolean {
    return this.snapshot.unlocks.includes(unlockId);
  }

  /** Spend souls on an unlock. Returns false if already owned or unaffordable. */
  purchaseUnlock(unlockId: string, cost: number): boolean {
    if (this.isUnlocked(unlockId) || cost > this.snapshot.souls) return false;
    this.snapshot.souls -= cost;
    this.snapshot.unlocks.push(unlockId);
    this.persist();
    return true;
  }

  getSelectedHeroId(): string | null {
    return this.snapshot.selectedHeroId;
  }

  selectHero(heroId: string): void {
    this.snapshot.selectedHeroId = heroId;
    this.persist();
  }

  recordRunEnd(score: number, soulsEarned: number): void {
    this.snapshot.runsPlayed += 1;
    this.snapshot.bestScore = Math.max(this.snapshot.bestScore, Math.floor(score));
    this.snapshot.souls += Math.max(0, Math.floor(soulsEarned));
    this.persist();
  }
}
