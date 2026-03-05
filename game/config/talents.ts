export type TalentId =
  | "omnidirectional_burst"
  | "triple_shot"
  | "swift"
  | "extra_health";

export const TALENT_IDS: TalentId[] = [
  "omnidirectional_burst",
  "triple_shot",
  "swift",
  "extra_health",
];

export interface TalentDefinition {
  id: TalentId;
  name: string;
  description: string;
  maxRanks: number;
  getValue: (rank: number) => number;
}

/** Chance values (0–1) for Omnidirectional Burst and Triple Shot per rank. */
const CHANCE_VALUES: Record<number, number> = {
  1: 0.08,
  2: 0.18,
  3: 0.35,
};

/** Speed multiplier (0.1, 0.22, 0.4) for Swift per rank. */
const SWIFT_VALUES: Record<number, number> = {
  1: 0.1,
  2: 0.22,
  3: 0.4,
};

/** Extra health bars for Extra Health per rank. */
const EXTRA_HEALTH_VALUES: Record<number, number> = {
  1: 1,
  2: 2,
  3: 3,
};

export const TALENT_DEFINITIONS: Record<TalentId, TalentDefinition> = {
  omnidirectional_burst: {
    id: "omnidirectional_burst",
    name: "Omnidirectional Burst",
    description: "Chance to fire projectiles in every direction",
    maxRanks: 3,
    getValue: (rank) => CHANCE_VALUES[rank] ?? 0,
  },
  triple_shot: {
    id: "triple_shot",
    name: "Triple Shot",
    description: "Chance to shoot 3 projectiles at once",
    maxRanks: 3,
    getValue: (rank) => CHANCE_VALUES[rank] ?? 0,
  },
  swift: {
    id: "swift",
    name: "Swift",
    description: "Increased run speed",
    maxRanks: 3,
    getValue: (rank) => SWIFT_VALUES[rank] ?? 0,
  },
  extra_health: {
    id: "extra_health",
    name: "Extra Health",
    description: "Additional health bars",
    maxRanks: 3,
    getValue: (rank) => EXTRA_HEALTH_VALUES[rank] ?? 0,
  },
};

export function getTalentDefinition(id: TalentId): TalentDefinition {
  return TALENT_DEFINITIONS[id];
}
