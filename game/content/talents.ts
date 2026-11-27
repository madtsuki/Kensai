import type { StatId, StatModifier } from "../core/stats";

export const TALENT_IDS = [
  "omnidirectional_burst",
  "triple_shot",
  "swift",
  "extra_health",
] as const;

export type TalentId = (typeof TALENT_IDS)[number];

export interface TalentDefinition {
  readonly id: TalentId;
  readonly name: string;
  readonly description: string;
  readonly maxRanks: number;
  /** Value per rank (index 0 = rank 1). */
  readonly values: readonly number[];
  /** The stat each rank's value feeds into, and how. */
  readonly stat: StatId;
  readonly kind: StatModifier["kind"];
}

export const TALENT_DEFINITIONS: Readonly<Record<TalentId, TalentDefinition>> = {
  omnidirectional_burst: {
    id: "omnidirectional_burst",
    name: "Omnidirectional Burst",
    description: "Chance to fire projectiles in every direction",
    maxRanks: 3,
    values: [0.08, 0.18, 0.35],
    stat: "burstShotChance",
    kind: "flat",
  },
  triple_shot: {
    id: "triple_shot",
    name: "Triple Shot",
    description: "Chance to shoot 3 projectiles at once",
    maxRanks: 3,
    values: [0.08, 0.18, 0.35],
    stat: "tripleShotChance",
    kind: "flat",
  },
  swift: {
    id: "swift",
    name: "Swift",
    description: "Increased run speed",
    maxRanks: 3,
    values: [0.1, 0.22, 0.4],
    stat: "moveSpeed",
    kind: "percent",
  },
  extra_health: {
    id: "extra_health",
    name: "Extra Health",
    description: "Additional health bars",
    maxRanks: 3,
    values: [1, 2, 3],
    stat: "maxHealth",
    kind: "flat",
  },
};

export function getTalentDefinition(id: TalentId): TalentDefinition {
  return TALENT_DEFINITIONS[id];
}

export function getTalentValue(id: TalentId, rank: number): number {
  if (rank <= 0) return 0;
  const definition = TALENT_DEFINITIONS[id];
  const clamped = Math.min(rank, definition.maxRanks);
  return definition.values[clamped - 1] ?? 0;
}

/** Stat modifiers contributed by a talent at a given rank (empty at rank 0). */
export function talentModifiers(id: TalentId, rank: number): StatModifier[] {
  const value = getTalentValue(id, rank);
  if (value === 0) return [];
  const definition = TALENT_DEFINITIONS[id];
  return [{ stat: definition.stat, kind: definition.kind, value, source: `talent:${id}` }];
}
