/**
 * Meta progression rules shared by client and server: souls earned per run and
 * the unlock catalog. Unlocks never add permanent stat power. Loot does (shared/loot),
 * but only in standard runs, whose boards are split by difficulty tier; daily runs
 * stay gear-free, so the daily board is an equal start for everyone.
 */
import { MEDALS, medalCount, type MedalCounts, type MedalId } from "./medals";
import { AUGMENTS_ENABLED } from "../config/features";
import { V1_HERO_IDS } from "../content/heroes";

export interface RunSummary {
  readonly floorsCleared: number;
  readonly roomsCleared: number;
  readonly kills: number;
  readonly bossesKilled: number;
  readonly victory: boolean;
}

/** Souls for a finished run. Computed on the server from the (validated) summary. */
export function soulsForRun(summary: RunSummary): number {
  const souls =
    Math.floor(summary.kills / 5) +
    summary.roomsCleared +
    summary.floorsCleared * 10 +
    summary.bossesKilled * 5 +
    (summary.victory ? 25 : 0);
  return Math.max(0, souls);
}

export const UNLOCK_KINDS = ["hero", "draftChoice", "augmentPool", "skin"] as const;
export type UnlockKind = (typeof UNLOCK_KINDS)[number];

export interface UnlockDefinition {
  readonly id: string;
  readonly kind: UnlockKind;
  readonly name: string;
  readonly description: string;
  readonly cost: number;
  /** For skins: the hero this skin applies to and the pack character it uses. */
  readonly heroId?: string;
  readonly characterId?: string;
  /** For augment pools: augment ids added to the draft pool. */
  readonly augments?: readonly string[];
  /**
   * Exclusive unlocks are never sold: earning this many of the medal (lifetime,
   * unflagged runs) grants it after a hold (apps/website/lib/rewards.ts). `cost` is unused.
   */
  readonly requirement?: { readonly medal: MedalId; readonly count: number };
}

export const UNLOCKS: readonly UnlockDefinition[] = [
  { id: "hero:Cavegirl", kind: "hero", name: "Cavegirl", description: "Unlock the archer hero and her hunter talent tree.", cost: 40, heroId: "Cavegirl" },
  { id: "hero:Hero", kind: "hero", name: "Hero", description: "Unlock the brawler hero and his Way of the Fist talent tree.", cost: 60, heroId: "Hero" },
  { id: "hero:Monk", kind: "hero", name: "Monk", description: "Unlock the martial artist and his Way of the Lotus talent tree.", cost: 80, heroId: "Monk" },
  { id: "draft:extra_choice", kind: "draftChoice", name: "Wider Draft", description: "Augment drafts offer 4 choices instead of 3.", cost: 80 },
  {
    id: "pool:arcane",
    kind: "augmentPool",
    name: "Arcane Arts",
    description: "Adds Chain Lightning, Volatile and Phantom Trail to the draft pool.",
    cost: 60,
    augments: ["chain_lightning", "volatile", "phantom_trail"],
  },
  {
    id: "pool:legends",
    kind: "augmentPool",
    name: "Legends",
    description: "Adds the legendary augments Executioner and Second Wind to the pool.",
    cost: 120,
    augments: ["executioner", "second_wind"],
  },
  { id: "skin:NinjaRed", kind: "skin", name: "Red Ninja", description: "Shadow Ninja skin.", cost: 30, heroId: "NinjaDark", characterId: "NinjaRed" },
  { id: "skin:NinjaBlue", kind: "skin", name: "Blue Ninja", description: "Shadow Ninja skin.", cost: 30, heroId: "NinjaDark", characterId: "NinjaBlue" },
  { id: "skin:EggBoy", kind: "skin", name: "Egg Boy", description: "Cavegirl skin.", cost: 30, heroId: "Cavegirl", characterId: "EggBoy" },
  {
    id: "skin:NinjaMasked",
    kind: "skin",
    name: "Masked Ninja",
    description: "Exclusive Shadow Ninja skin. Defeat a boss without taking damage.",
    cost: 0,
    heroId: "NinjaDark",
    characterId: "NinjaMasked",
    requirement: { medal: "flawless_boss", count: 1 },
  },
  {
    id: "skin:LionYellow",
    kind: "skin",
    name: "Lion Hunter",
    description: "Exclusive Cavegirl skin. Earn Untouchable 100 times.",
    cost: 0,
    heroId: "Cavegirl",
    characterId: "LionYellow",
    requirement: { medal: "untouchable", count: 100 },
  },
];

/** Bought with souls; exclusives (with a medal requirement) never are. */
export function isPurchasable(unlock: UnlockDefinition): boolean {
  return unlock.requirement === undefined;
}

/**
 * Shown and sold right now: augment unlocks wait while augments are paused
 * (AUGMENTS_ENABLED), and hero and skin unlocks only for the v1 heroes. Players
 * keep what they already own; the catalog entries stay.
 */
export function isUnlockOffered(unlock: UnlockDefinition): boolean {
  switch (unlock.kind) {
    case "draftChoice":
    case "augmentPool":
      return AUGMENTS_ENABLED;
    case "hero":
    case "skin":
      return V1_HERO_IDS.some((heroId) => heroId === unlock.heroId);
    default: {
      const exhaustiveCheck: never = unlock.kind;
      throw new Error(`Unhandled unlock kind: ${String(exhaustiveCheck)}`);
    }
  }
}

/** Exclusive unlocks whose medal requirement `totals` meets. */
export function earnedExclusives(totals: MedalCounts): UnlockDefinition[] {
  return UNLOCKS.filter((unlock) => unlock.requirement !== undefined && medalCount(totals, unlock.requirement.medal) >= unlock.requirement.count);
}

/** "Flawless Boss ×1" for an exclusive's requirement. */
export function requirementLabel(unlock: UnlockDefinition): string | null {
  if (unlock.requirement === undefined) return null;
  return `${MEDALS[unlock.requirement.medal].name} ×${unlock.requirement.count}`;
}

const UNLOCKS_BY_ID = new Map(UNLOCKS.map((unlock) => [unlock.id, unlock]));

export function getUnlock(id: string): UnlockDefinition | undefined {
  return UNLOCKS_BY_ID.get(id);
}

/** Augments that stay out of drafts until an augment-pool unlock adds them. */
export const LOCKED_AUGMENT_IDS: ReadonlySet<string> = new Set(
  UNLOCKS.flatMap((unlock) => (unlock.kind === "augmentPool" ? unlock.augments ?? [] : []))
);

export function isAugmentAvailable(augmentId: string, unlocks: readonly string[]): boolean {
  if (!LOCKED_AUGMENT_IDS.has(augmentId)) return true;
  return unlocks.some((unlockId) => getUnlock(unlockId)?.augments?.includes(augmentId) ?? false);
}

export function draftChoiceCount(unlocks: readonly string[]): number {
  return unlocks.includes("draft:extra_choice") ? 4 : 3;
}

/** Heroes that start unlocked. */
export const STARTER_HERO_IDS: readonly string[] = ["NinjaDark"];

/** Playable now: a v1 hero that is a starter or bought. Owned heroes outside v1 (Cavegirl, Monk) wait. */
export function isHeroUnlocked(heroId: string, unlocks: readonly string[]): boolean {
  if (!V1_HERO_IDS.some((id) => id === heroId)) return false;
  return STARTER_HERO_IDS.includes(heroId) || unlocks.includes(`hero:${heroId}`);
}
