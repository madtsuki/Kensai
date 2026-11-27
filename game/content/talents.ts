import type { StatId, StatModifier } from "../core/stats";

/**
 * Per-hero talent trees. Points come from leveling up during a run (XP from kills)
 * and reset every run. A node is available once every node it requires has a rank.
 */
export interface TalentNode {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** 1-3; drawn as rows in the tree overlay. */
  readonly tier: 1 | 2 | 3;
  readonly requires: readonly string[];
  readonly maxRanks: number;
  /** Value per rank (index 0 = rank 1). */
  readonly values: readonly number[];
  readonly stat: StatId;
  readonly kind: StatModifier["kind"];
}

export interface TalentTree {
  readonly id: string;
  readonly name: string;
  readonly nodes: readonly TalentNode[];
}

export const NINJA_TREE: TalentTree = {
  id: "ninja",
  name: "Way of the Shadow",
  nodes: [
    { id: "swift", name: "Swift", description: "Run speed", tier: 1, requires: [], maxRanks: 3, values: [0.1, 0.22, 0.4], stat: "moveSpeed", kind: "percent" },
    { id: "extra_health", name: "Extra Health", description: "Max health", tier: 1, requires: [], maxRanks: 3, values: [1, 2, 3], stat: "maxHealth", kind: "flat" },
    { id: "keen", name: "Keen", description: "Crit chance", tier: 1, requires: [], maxRanks: 3, values: [0.04, 0.08, 0.12], stat: "critChance", kind: "flat" },
    { id: "blade_dance", name: "Blade Dance", description: "Attack speed", tier: 2, requires: ["swift"], maxRanks: 3, values: [0.1, 0.2, 0.3], stat: "attackSpeed", kind: "percent" },
    { id: "triple_shot", name: "Triple Shot", description: "Chance to throw 3", tier: 2, requires: ["keen"], maxRanks: 3, values: [0.08, 0.18, 0.35], stat: "tripleShotChance", kind: "flat" },
    { id: "omnidirectional_burst", name: "Omni Burst", description: "Chance to throw all around", tier: 2, requires: ["keen"], maxRanks: 3, values: [0.08, 0.18, 0.35], stat: "burstShotChance", kind: "flat" },
    { id: "evasion", name: "Evasion", description: "Dodge cooldown", tier: 3, requires: ["blade_dance"], maxRanks: 2, values: [-0.2, -0.35], stat: "dodgeCooldown", kind: "percent" },
    { id: "lethal", name: "Lethal", description: "Crit damage", tier: 3, requires: ["triple_shot", "omnidirectional_burst"], maxRanks: 2, values: [0.5, 1], stat: "critMultiplier", kind: "flat" },
    { id: "fortitude", name: "Fortitude", description: "Damage taken", tier: 3, requires: ["extra_health"], maxRanks: 2, values: [0.1, 0.2], stat: "armor", kind: "flat" },
  ],
};

export const TALENT_TREES: Readonly<Record<string, TalentTree>> = {
  [NINJA_TREE.id]: NINJA_TREE,
};

export const DEFAULT_TALENT_TREE_ID = NINJA_TREE.id;

export function getTalentTree(id: string): TalentTree {
  return TALENT_TREES[id] ?? NINJA_TREE;
}

export function getTalentNode(tree: TalentTree, id: string): TalentNode | undefined {
  return tree.nodes.find((node) => node.id === id);
}

export function getTalentValue(node: TalentNode, rank: number): number {
  if (rank <= 0) return 0;
  return node.values[Math.min(rank, node.maxRanks) - 1] ?? 0;
}

/** Stat modifiers contributed by a talent at a given rank (empty at rank 0). */
export function talentModifiers(node: TalentNode, rank: number): StatModifier[] {
  const value = getTalentValue(node, rank);
  if (value === 0) return [];
  return [{ stat: node.stat, kind: node.kind, value, source: `talent:${node.id}` }];
}

/** True when every prerequisite has at least one rank. */
export function isTalentUnlocked(node: TalentNode, ranks: ReadonlyMap<string, number>): boolean {
  return node.requires.every((requirement) => (ranks.get(requirement) ?? 0) > 0);
}

/** XP needed to go from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return 6 + level * 4;
}
