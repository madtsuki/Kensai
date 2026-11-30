import { AUGMENTS, AUGMENT_ICONS, RARITIES, RARITY_WEIGHTS, augmentPrice, type AugmentDefinition, type AugmentTag, type Rarity } from "@kensai/game/content/augments";
import { draftWeight, MAX_SYNERGY_MULTIPLIER, ROOM_CLEAR_DRAFT_CHANCE, SOURCE_MIN_RARITY, TAG_SYNERGY_BONUS, type DraftSource } from "@kensai/game/builds/draft";
import { MAX_FLOOR } from "@kensai/game/shared/dungeon/floors";
import { draftChoiceCount, isAugmentAvailable, UNLOCKS } from "@kensai/game/shared/meta";

/**
 * Admin view of every augment: rarity, tags, stacks, what a stack gives, which
 * unlock adds it to the draft pool, shop prices and how often a fresh draft
 * offers it. Website only (admin pages need no game parity).
 */

/** Draft kinds with their own lowest rarity (room clears, elite rooms and the shop all start at common). */
export const DRAFT_KINDS = [
  { label: "Room clear, elite, shop", source: "roomClear" },
  { label: "Treasure", source: "treasure" },
  { label: "Boss", source: "boss" },
] as const satisfies ReadonlyArray<{ readonly label: string; readonly source: DraftSource }>;

export interface AdminAugmentEntry {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly rarity: Rarity;
  readonly tags: readonly AugmentTag[];
  readonly maxStacks: number;
  readonly icon: string;
  /** Stat bonuses per stack, e.g. "+0.5 meleeDamage (flat)". */
  readonly statLines: readonly string[];
  /** Whether it has a behavior (hooks) beyond plain stats. */
  readonly hasBehavior: boolean;
  /** The augment-pool unlock that adds it to drafts, or null when it is in the base pool. */
  readonly unlockName: string | null;
  readonly shopPrice: { readonly firstFloor: number; readonly lastFloor: number };
  /**
   * Chance a fresh draft (nothing owned) offers it, per draft kind: in the base
   * pool with 3 choices, and with every unlock (all pools, 4 choices). Null where
   * its rarity is below the draft's lowest rarity or it isn't in the pool.
   */
  readonly offerChances: ReadonlyArray<{ readonly base: number | null; readonly allUnlocked: number | null }>;
}

function rarityRank(rarity: Rarity): number {
  return RARITIES.indexOf(rarity);
}

const NO_AUGMENTS: ReadonlyMap<string, number> = new Map();

/**
 * Chance each augment of a pool is among `count` distinct picks drawn by
 * weight without replacement (as `rollDraft` draws them), nothing owned.
 */
export function offerChances(pool: readonly AugmentDefinition[], count: number, minRarity: Rarity): Map<string, number> {
  const candidates = pool.filter((augment) => rarityRank(augment.rarity) >= rarityRank(minRarity));
  const weights = new Map(candidates.map((augment) => [augment.id, draftWeight(augment, NO_AUGMENTS, pool)]));
  const chances = new Map<string, number>(candidates.map((augment) => [augment.id, 0]));
  const visit = (remaining: readonly AugmentDefinition[], picksLeft: number, probability: number) => {
    if (picksLeft === 0 || remaining.length === 0) return;
    const total = remaining.reduce((sum, augment) => sum + (weights.get(augment.id) ?? 0), 0);
    if (total <= 0) return;
    for (const augment of remaining) {
      const pick = (probability * (weights.get(augment.id) ?? 0)) / total;
      if (pick === 0) continue;
      chances.set(augment.id, (chances.get(augment.id) ?? 0) + pick);
      visit(
        remaining.filter((other) => other.id !== augment.id),
        picksLeft - 1,
        pick
      );
    }
  };
  visit(candidates, count, 1);
  return chances;
}

function statLine(bonus: NonNullable<AugmentDefinition["stats"]>[number]): string {
  const sign = bonus.perStack >= 0 ? "+" : "";
  const value = bonus.kind === "percent" ? `${Math.round(bonus.perStack * 100)}%` : `${bonus.perStack}`;
  return `${sign}${value} ${bonus.stat}${bonus.kind === "flat" ? "" : " (percent)"}`;
}

const ALL_UNLOCK_IDS = UNLOCKS.map((unlock) => unlock.id);

/** Every augment, by rarity then name order in the content file. */
export function adminAugmentEntries(): AdminAugmentEntry[] {
  const basePool = AUGMENTS.filter((augment) => isAugmentAvailable(augment.id, []));
  const baseCount = draftChoiceCount([]);
  const fullCount = draftChoiceCount(ALL_UNLOCK_IDS);
  const odds = DRAFT_KINDS.map((kind) => ({
    base: offerChances(basePool, baseCount, SOURCE_MIN_RARITY[kind.source]),
    allUnlocked: offerChances(AUGMENTS, fullCount, SOURCE_MIN_RARITY[kind.source]),
  }));
  return [...AUGMENTS]
    .sort((left, right) => rarityRank(left.rarity) - rarityRank(right.rarity))
    .map((augment) => ({
      id: augment.id,
      name: augment.name,
      description: augment.description,
      rarity: augment.rarity,
      tags: augment.tags,
      maxStacks: augment.maxStacks,
      icon: AUGMENT_ICONS[augment.icon],
      statLines: (augment.stats ?? []).map(statLine),
      hasBehavior: augment.hooks !== undefined,
      unlockName: UNLOCKS.find((unlock) => unlock.kind === "augmentPool" && unlock.augments?.includes(augment.id) === true)?.name ?? null,
      shopPrice: { firstFloor: augmentPrice(augment.rarity, 1), lastFloor: augmentPrice(augment.rarity, MAX_FLOOR) },
      offerChances: odds.map((kind) => ({ base: kind.base.get(augment.id) ?? null, allUnlocked: kind.allUnlocked.get(augment.id) ?? null })),
    }));
}

/** Draft facts shown above the table. */
export function draftSettings(): ReadonlyArray<readonly [string, string]> {
  return [
    ["Combat room clear offers a draft", `${Math.round(ROOM_CLEAR_DRAFT_CHANCE * 100)}%`],
    ["Choices per draft", `${draftChoiceCount([])} (${draftChoiceCount(ALL_UNLOCK_IDS)} with Wider Draft)`],
    ["Lowest rarity", DRAFT_KINDS.map((kind) => `${kind.label}: ${SOURCE_MIN_RARITY[kind.source]}`).join(" · ")],
    ["Weights", `Rarity weight (${RARITIES.map((rarity) => `${rarity} ${RARITY_WEIGHTS[rarity]}`).join(", ")}) × (1 + ${TAG_SYNERGY_BONUS} per owned augment sharing a tag, up to ×${MAX_SYNERGY_MULTIPLIER}); maxed augments drop out`],
  ];
}
