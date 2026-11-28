/**
 * Meta progression rules shared by client and server: souls earned per run and
 * the unlock catalog. Unlocks never add permanent stat power, so leaderboards stay fair.
 */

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
}

export const UNLOCKS: readonly UnlockDefinition[] = [
  { id: "hero:Cavegirl", kind: "hero", name: "Cavegirl", description: "Unlock the archer hero and her hunter talent tree.", cost: 40, heroId: "Cavegirl" },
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
];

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

export function isHeroUnlocked(heroId: string, unlocks: readonly string[]): boolean {
  return STARTER_HERO_IDS.includes(heroId) || unlocks.includes(`hero:${heroId}`);
}
