import { z } from "zod";
import { EventBus } from "../EventBus";
import { medalCountsSchema, type MedalCounts } from "../shared/medals";
import { itemInstanceSchema, itemRollSchema, type ItemInstance, type ItemRoll } from "../shared/loot/items";
import { ITEM_SLOTS, type ItemSlot } from "../shared/loot/catalog";
import { clampTier } from "../shared/loot/tiers";
import { getHeroProfile, V1_HERO_IDS } from "../content/heroes";
import { EMPTY_EQUIPPED, heroLoadoutsSchema, sanitizeLoadouts, withSlot, type EquippedIds, type HeroLoadouts } from "../shared/loot/loadouts";
import { DEFAULT_TALENT_TREE_ID, getTalentTree } from "../content/talents";
import { resolveSpec } from "../content/talentRules";

/** Storage abstraction so MetaState runs in tests and on the server without localStorage. */
export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const META_STORAGE_KEY = "kensai-meta";

export { EMPTY_EQUIPPED, type EquippedIds } from "../shared/loot/loadouts";

/**
 * Sends loadout changes to the server (wired by `getPlatform()`). Each call
 * resolves to the server's loadouts, or null when offline or signed out.
 */
export interface LoadoutSync {
  saveLoadoutSlot(heroId: string, slot: ItemSlot, itemId: string | null): Promise<HeroLoadouts | null>;
  /** Fills an empty server copy with this device's loadouts; a filled copy wins and comes back. */
  seedLoadouts(loadouts: HeroLoadouts): Promise<HeroLoadouts | null>;
}

export const metaSnapshotSchema = z.object({
  version: z.literal(1),
  souls: z.number().int().min(0),
  unlocks: z.array(z.string()),
  selectedHeroId: z.string().nullable(),
  runsPlayed: z.number().int().min(0),
  bestScore: z.number().int().min(0),
  /** Selected cosmetic skin per hero: heroId -> pack character id. */
  skins: z.record(z.string(), z.string()).default({}),
  /** Talent spec (path id) picked per hero in hero select: heroId -> path id. */
  specs: z.record(z.string(), z.string()).default({}),
  /** First-run tutorial completed. */
  tutorialDone: z.boolean().default(false),
  /** Lifetime medals from the server profile (progress toward exclusive unlocks). */
  medalTotals: medalCountsSchema.default({}),
  /** Loot owned, mirrored from the server profile. */
  items: z.array(itemInstanceSchema).default([]),
  /** Mythics on hold, mirrored from the server profile. */
  mythicsOnHold: z.array(z.object({ item: itemRollSchema, grantAt: z.string() })).default([]),
  /** Highest difficulty tier unlocked (server profile). */
  maxTier: z.number().int().min(1).default(1),
  /** Tier picked for the next standard run. */
  selectedTier: z.number().int().min(1).default(1),
  /** Item ids each hero takes on its next standard run: heroId -> slot -> item id. */
  loadouts: heroLoadoutsSchema.default({}),
});
export type HeldMythic = MetaSnapshot["mythicsOnHold"][number];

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
    specs: {},
    tutorialDone: false,
    medalTotals: {},
    items: [],
    mythicsOnHold: [],
    maxTier: 1,
    selectedTier: 1,
    loadouts: {},
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Saves from before per-hero loadouts kept one `equipped` set for every hero:
 * give each playable hero a copy so nobody loses their gear.
 */
function migrateSnapshot(value: unknown): unknown {
  if (!isRecord(value) || "loadouts" in value) return value;
  const equipped = value["equipped"];
  if (!isRecord(equipped)) return value;
  return { ...value, loadouts: Object.fromEntries(V1_HERO_IDS.map((heroId) => [heroId, { ...equipped }])) };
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
  private loadoutSync: LoadoutSync | null = null;

  private constructor(private readonly storage: KeyValueStorage | null) {
    this.snapshot = MetaState.read(storage);
  }

  /** Send loadout changes to the server from now on (`getPlatform()` wires its adapter here). */
  setLoadoutSync(sync: LoadoutSync | null): void {
    this.loadoutSync = sync;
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
      const parsed = metaSnapshotSchema.safeParse(migrateSnapshot(JSON.parse(raw)));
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
    return {
      ...this.snapshot,
      unlocks: [...this.snapshot.unlocks],
      skins: { ...this.snapshot.skins },
      specs: { ...this.snapshot.specs },
      items: [...this.snapshot.items],
      loadouts: Object.fromEntries(Object.entries(this.snapshot.loadouts).map(([heroId, equipped]) => [heroId, { ...equipped }])),
    };
  }

  /** Character id to draw for a hero: its selected skin, or the hero itself. */
  getSkin(heroId: string): string {
    return this.snapshot.skins[heroId] ?? heroId;
  }

  /** The talent path picked for a hero (its tree's first path until one is picked). */
  getSpec(heroId: string): string {
    const tree = getTalentTree(getHeroProfile(heroId)?.talentTreeId ?? DEFAULT_TALENT_TREE_ID);
    return resolveSpec(tree, this.snapshot.specs[heroId]);
  }

  selectSpec(heroId: string, spec: string): void {
    this.snapshot.specs = { ...this.snapshot.specs, [heroId]: spec };
    this.persist();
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

  /**
   * Replace souls, unlocks, items, tiers and loadouts with the server profile.
   * An empty server copy of the loadouts (never synced) keeps this device's
   * and sends them up once.
   */
  applyServerProfile(profile: {
    readonly souls: number;
    readonly unlocks: readonly string[];
    readonly medalTotals?: MedalCounts;
    readonly items?: readonly ItemInstance[];
    readonly mythicsOnHold?: readonly HeldMythic[];
    readonly maxTier?: number;
    readonly loadouts?: HeroLoadouts;
  }): void {
    this.snapshot.souls = Math.max(0, Math.floor(profile.souls));
    this.snapshot.unlocks = [...profile.unlocks];
    if (profile.medalTotals !== undefined) this.snapshot.medalTotals = { ...profile.medalTotals };
    if (profile.items !== undefined) this.snapshot.items = [...profile.items];
    if (profile.mythicsOnHold !== undefined) this.snapshot.mythicsOnHold = [...profile.mythicsOnHold];
    if (profile.maxTier !== undefined) this.snapshot.maxTier = clampTier(profile.maxTier);
    const serverHasLoadouts = profile.loadouts !== undefined && Object.keys(profile.loadouts).length > 0;
    if (profile.loadouts !== undefined && serverHasLoadouts) this.snapshot.loadouts = profile.loadouts;
    this.dropStaleChoices();
    this.persist();
    if (profile.loadouts !== undefined && !serverHasLoadouts && Object.keys(this.snapshot.loadouts).length > 0) this.seedServerLoadouts();
  }

  /** Fill the server's empty copy with this device's loadouts; if another device got there first, take its copy. */
  private seedServerLoadouts(): void {
    const sync = this.loadoutSync;
    if (sync === null) return;
    sync
      .seedLoadouts(this.snapshot.loadouts)
      .then((loadouts) => {
        if (loadouts === null) return;
        this.snapshot.loadouts = loadouts;
        this.dropStaleChoices();
        this.persist();
      })
      .catch((error: unknown) => console.warn("Could not save gear to the server", error));
  }

  // ---- Loot -------------------------------------------------------------

  getItems(): readonly ItemInstance[] {
    return this.snapshot.items;
  }

  /** Mythics found and banked, still on hold. */
  getMythicsOnHold(): readonly HeldMythic[] {
    return this.snapshot.mythicsOnHold;
  }

  /** A submitted run banked Mythics: on hold until the server grants them. */
  addMythicsOnHold(items: readonly ItemRoll[], grantAt: string): void {
    this.snapshot.mythicsOnHold = [...this.snapshot.mythicsOnHold, ...items.map((item) => ({ item, grantAt }))];
    this.persist();
  }

  /** Items granted by a submitted run; the next profile load replaces the list anyway. */
  addItems(items: readonly ItemInstance[]): void {
    const known = new Set(this.snapshot.items.map((item) => item.id));
    this.snapshot.items = [...this.snapshot.items, ...items.filter((item) => !known.has(item.id))];
    this.persist();
  }

  getMaxTier(): number {
    return this.snapshot.maxTier;
  }

  setMaxTier(tier: number): void {
    this.snapshot.maxTier = Math.max(this.snapshot.maxTier, clampTier(tier));
    this.persist();
  }

  getSelectedTier(): number {
    return Math.min(this.snapshot.selectedTier, this.snapshot.maxTier);
  }

  selectTier(tier: number): void {
    this.snapshot.selectedTier = Math.min(clampTier(tier), this.snapshot.maxTier);
    this.persist();
  }

  /** Item ids a hero takes on its next standard run (all empty until something is equipped). */
  getEquipped(heroId: string): EquippedIds {
    return this.snapshot.loadouts[heroId] ?? EMPTY_EQUIPPED;
  }

  getEquippedItem(heroId: string, slot: ItemSlot): ItemInstance | null {
    const id = this.getEquipped(heroId)[slot];
    return this.snapshot.items.find((item) => item.id === id && item.slot === slot) ?? null;
  }

  /** Ids of the owned items a hero has equipped in each slot, as the run start request sends them. */
  getEquippedLoadoutIds(heroId: string): Record<ItemSlot, string | null> {
    const ids = { ...EMPTY_EQUIPPED };
    for (const slot of ITEM_SLOTS) ids[slot] = this.getEquippedItem(heroId, slot)?.id ?? null;
    return ids;
  }

  /** Equip an owned item on a hero (or clear the slot with null). Returns false if the item isn't owned or fits another slot. */
  equip(heroId: string, slot: ItemSlot, itemId: string | null): boolean {
    if (itemId !== null && !this.snapshot.items.some((item) => item.id === itemId && item.slot === slot)) return false;
    this.snapshot.loadouts = withSlot(this.snapshot.loadouts, heroId, slot, itemId);
    this.persist();
    this.loadoutSync?.saveLoadoutSlot(heroId, slot, itemId).catch((error: unknown) => console.warn("Could not save gear to the server", error));
    return true;
  }

  /** Heroes that have an item equipped; one item can sit in several heroes' loadouts. */
  heroesWearing(itemId: string): string[] {
    return Object.entries(this.snapshot.loadouts)
      .filter(([, equipped]) => ITEM_SLOTS.some((slot) => equipped[slot] === itemId))
      .map(([heroId]) => heroId);
  }

  /** Equipped ids for items no longer owned are cleared on every hero; the selected tier stays within the max. */
  private dropStaleChoices(): void {
    this.snapshot.loadouts = sanitizeLoadouts(this.snapshot.loadouts, this.snapshot.items);
    this.snapshot.selectedTier = Math.min(this.snapshot.selectedTier, this.snapshot.maxTier);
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
