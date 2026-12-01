/**
 * Meta progression rules shared by client and server: souls earned per run and
 * the unlock catalog. Unlocks never add permanent stat power. Loot does (shared/loot),
 * but only in standard runs, whose boards are split by difficulty tier; daily runs
 * stay gear-free, so the daily board is an equal start for everyone.
 */
import { MEDALS, medalCount, type MedalCounts, type MedalId } from "./medals";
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

export const UNLOCK_KINDS = ["hero", "skin"] as const;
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
 * Shown and sold right now: hero and skin unlocks only for the v1 heroes. Players
 * keep what they already own; the catalog entries stay.
 */
export function isUnlockOffered(unlock: UnlockDefinition): boolean {
  switch (unlock.kind) {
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

/**
 * Unlocks that left the game with augments (talent trees v2): the souls they cost
 * go back to the players who bought them (apps/website/lib/retiredUnlocks.ts).
 */
export const RETIRED_UNLOCKS: readonly { readonly id: string; readonly cost: number }[] = [
  { id: "draft:extra_choice", cost: 80 },
  { id: "pool:arcane", cost: 60 },
  { id: "pool:legends", cost: 120 },
];

/** Souls owed back for the retired unlocks in a list, and the list without them. */
export function retiredUnlockRefund(unlocks: readonly string[]): { readonly souls: number; readonly unlocks: string[] } {
  const retired = RETIRED_UNLOCKS.filter((unlock) => unlocks.includes(unlock.id));
  return {
    souls: retired.reduce((total, unlock) => total + unlock.cost, 0),
    unlocks: unlocks.filter((id) => !retired.some((unlock) => unlock.id === id)),
  };
}

/** Heroes that start unlocked. */
export const STARTER_HERO_IDS: readonly string[] = ["NinjaDark"];

/** Playable now: a v1 hero that is a starter or bought. Owned heroes outside v1 (Cavegirl, Monk) wait. */
export function isHeroUnlocked(heroId: string, unlocks: readonly string[]): boolean {
  if (!V1_HERO_IDS.some((id) => id === heroId)) return false;
  return STARTER_HERO_IDS.includes(heroId) || unlocks.includes(`hero:${heroId}`);
}
