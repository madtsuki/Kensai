import { z } from "zod";

/**
 * Medals: small in-run rewards for how a fight went. Each one is also a claim
 * about the room it was earned in, which the server cross-checks against the
 * room's logged stats (validation/medals.ts). Phaser-free: shared with the API.
 */
export const MEDAL_IDS = [
  "double_slash",
  "triple_slash",
  "quad_slash",
  "rampage_5",
  "rampage_10",
  "rampage_20",
  "untouchable",
  "flawless_boss",
  "last_breath",
  "shadow_strike",
] as const;
export type MedalId = (typeof MEDAL_IDS)[number];

export const MEDAL_RARITIES = ["common", "rare", "legendary"] as const;
export type MedalRarity = (typeof MEDAL_RARITIES)[number];

export interface MedalDefinition {
  readonly id: MedalId;
  readonly name: string;
  readonly description: string;
  readonly rarity: MedalRarity;
}

export const MEDAL_RULES = {
  /** Longest gap between two kills of one chain. */
  chainWindowMs: 1500,
  /** Kills since the last damage taken that award each rampage tier. */
  rampageKills: { rampage_5: 5, rampage_10: 10, rampage_20: 20 },
  /** Health share below which a kill is a last-breath kill. */
  lastBreathHealthRatio: 0.1,
  /** A kill this soon after a dodge is a shadow strike. */
  shadowStrikeWindowMs: 500,
} as const;

/** Chain length that awards each multi-kill tier (a chain earns every tier it reaches). */
export const CHAIN_MEDALS = [
  { medal: "double_slash", kills: 2 },
  { medal: "triple_slash", kills: 3 },
  { medal: "quad_slash", kills: 4 },
] as const satisfies readonly { medal: MedalId; kills: number }[];

export const RAMPAGE_MEDALS = ["rampage_5", "rampage_10", "rampage_20"] as const satisfies readonly MedalId[];

export const MEDALS: Readonly<Record<MedalId, MedalDefinition>> = {
  double_slash: { id: "double_slash", name: "Double Slash", description: "Two kills in quick succession", rarity: "common" },
  triple_slash: { id: "triple_slash", name: "Triple Slash", description: "Three kills in quick succession", rarity: "common" },
  quad_slash: { id: "quad_slash", name: "Quad Slash", description: "Four or more kills in quick succession", rarity: "rare" },
  rampage_5: { id: "rampage_5", name: "Rampage", description: "Five kills without taking damage", rarity: "common" },
  rampage_10: { id: "rampage_10", name: "Unstoppable", description: "Ten kills without taking damage", rarity: "rare" },
  rampage_20: { id: "rampage_20", name: "Blade Storm", description: "Twenty kills without taking damage", rarity: "legendary" },
  untouchable: { id: "untouchable", name: "Untouchable", description: "Clear a room without taking damage", rarity: "rare" },
  flawless_boss: { id: "flawless_boss", name: "Flawless Boss", description: "Defeat a boss without taking damage", rarity: "legendary" },
  last_breath: { id: "last_breath", name: "Last Breath", description: "Kill an enemy below 10% health", rarity: "rare" },
  shadow_strike: { id: "shadow_strike", name: "Shadow Strike", description: "Kill an enemy right after a dodge", rarity: "common" },
};

export function isMedalId(value: string): value is MedalId {
  return MEDAL_IDS.some((id) => id === value);
}

export function isRareMedal(id: MedalId): boolean {
  return MEDALS[id].rarity !== "common";
}

export const medalEventSchema = z.object({
  medal: z.enum(MEDAL_IDS),
  /** Client milliseconds since run start (the run log's clock). */
  atMs: z.number().int().min(0),
});
export type MedalEvent = z.infer<typeof medalEventSchema>;

/** Medal id → times earned; medals not earned are left out. */
export const medalCountsSchema = z.partialRecord(z.enum(MEDAL_IDS), z.number().int().min(1).max(500));
export type MedalCounts = z.infer<typeof medalCountsSchema>;

export function countMedals(events: readonly MedalEvent[]): MedalCounts {
  const counts: Partial<Record<MedalId, number>> = {};
  for (const event of events) counts[event.medal] = (counts[event.medal] ?? 0) + 1;
  return counts;
}

export function medalCount(counts: MedalCounts, id: MedalId): number {
  return counts[id] ?? 0;
}

export function sameMedalCounts(left: MedalCounts, right: MedalCounts): boolean {
  return MEDAL_IDS.every((id) => medalCount(left, id) === medalCount(right, id));
}

export function totalMedals(counts: MedalCounts): number {
  return MEDAL_IDS.reduce((sum, id) => sum + medalCount(counts, id), 0);
}

/** "Untouchable ×2 · Double Slash ×3", rarest first; empty when no medals. */
export function formatMedalSummary(counts: MedalCounts, limit = 4): string {
  const rarityOrder: Readonly<Record<MedalRarity, number>> = { legendary: 0, rare: 1, common: 2 };
  const earned = MEDAL_IDS.filter((id) => medalCount(counts, id) > 0).sort(
    (left, right) => rarityOrder[MEDALS[left].rarity] - rarityOrder[MEDALS[right].rarity]
  );
  const shown = earned.slice(0, limit).map((id) => `${MEDALS[id].name} ×${medalCount(counts, id)}`);
  const more = earned.length - shown.length;
  return more > 0 ? `${shown.join("  ·  ")}  ·  +${more} more` : shown.join("  ·  ");
}
