import type { Rng } from "../core/rng";
import {
  AUGMENTS,
  RARITIES,
  RARITY_WEIGHTS,
  type AugmentDefinition,
  type Rarity,
} from "../content/augments";
import { BALANCE } from "../content/balance";

export const DRAFT_SOURCES = ["roomClear", "treasure", "elite", "boss", "shop"] as const;
export type DraftSource = (typeof DRAFT_SOURCES)[number];

/** Lowest rarity each source may offer. */
export const SOURCE_MIN_RARITY: Readonly<Record<DraftSource, Rarity>> = {
  roomClear: "common",
  treasure: "rare",
  elite: "common",
  boss: "epic",
  shop: "common",
};

/** Chance that clearing a normal combat room offers a draft. */
export const ROOM_CLEAR_DRAFT_CHANCE = BALANCE.rewards.roomClearDraftChance;

/** Each owned augment sharing a tag adds this much to a candidate's weight multiplier (capped). */
export const TAG_SYNERGY_BONUS = 0.5;
export const MAX_SYNERGY_MULTIPLIER = 2.5;

export type OwnedAugments = ReadonlyMap<string, number>;

function rarityRank(rarity: Rarity): number {
  return RARITIES.indexOf(rarity);
}

/** Draft weight: rarity weight times a synergy bonus for tags the player already owns. */
export function draftWeight(augment: AugmentDefinition, owned: OwnedAugments, pool: readonly AugmentDefinition[] = AUGMENTS): number {
  const ownedTags = new Map<string, number>();
  for (const [id, stacks] of owned) {
    const definition = pool.find((candidate) => candidate.id === id);
    if (definition === undefined || stacks <= 0) continue;
    for (const tag of definition.tags) ownedTags.set(tag, (ownedTags.get(tag) ?? 0) + 1);
  }
  const matches = augment.tags.reduce((sum, tag) => sum + (ownedTags.get(tag) ?? 0), 0);
  const synergy = Math.min(MAX_SYNERGY_MULTIPLIER, 1 + matches * TAG_SYNERGY_BONUS);
  return RARITY_WEIGHTS[augment.rarity] * synergy;
}

export function isMaxed(augment: AugmentDefinition, owned: OwnedAugments): boolean {
  return (owned.get(augment.id) ?? 0) >= augment.maxStacks;
}

/**
 * Pick up to `count` distinct augments the player can still take, at or above
 * `minRarity`, weighted by rarity and tag synergy. Deterministic for an rng state.
 */
export function rollDraft(
  rng: Rng,
  owned: OwnedAugments,
  options: { readonly count?: number; readonly minRarity?: Rarity; readonly pool?: readonly AugmentDefinition[] } = {}
): AugmentDefinition[] {
  const pool = options.pool ?? AUGMENTS;
  const minimum = rarityRank(options.minRarity ?? "common");
  let candidates = pool.filter((augment) => rarityRank(augment.rarity) >= minimum && !isMaxed(augment, owned));
  // Fall back to any rarity rather than offering nothing.
  if (candidates.length === 0) candidates = pool.filter((augment) => !isMaxed(augment, owned));

  const picks: AugmentDefinition[] = [];
  const count = options.count ?? 3;
  while (picks.length < count && candidates.length > 0) {
    const pick = rng.weighted(candidates, (augment) => draftWeight(augment, owned, pool));
    picks.push(pick);
    candidates = candidates.filter((augment) => augment.id !== pick.id);
  }
  return picks;
}
