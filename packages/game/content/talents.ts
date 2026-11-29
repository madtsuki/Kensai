import type { StatId, StatModifier } from "../core/stats";

/**
 * Per-hero talent trees. Points come from leveling up during a run (XP from kills)
 * and reset every run. A node is available once every node it requires has a rank.
 */
export interface TalentNode {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  /** Grid column (0 to TALENT_GRID_COLUMNS - 1); prerequisites sit above, so arrows run down. */
  readonly column: number;
  /** 24x24 skill icon from the Ninja Adventure pack, relative to /assets. */
  readonly icon: string;
  /** 1-3; drawn as rows in the tree overlay. */
  readonly tier: 1 | 2 | 3;
  readonly requires: readonly string[];
  readonly maxRanks: number;
  /** Value per rank (index 0 = rank 1). */
  readonly values: readonly number[];
  readonly stat: StatId;
  readonly kind: StatModifier["kind"];
}

/** Talent trees are drawn on a grid this many columns wide (in game and on the heroes page). */
export const TALENT_GRID_COLUMNS = 4;
export const TALENT_TIERS = [1, 2, 3] as const;

export interface TalentTree {
  readonly id: string;
  readonly name: string;
  readonly nodes: readonly TalentNode[];
}

export const NINJA_TREE: TalentTree = {
  id: "ninja",
  name: "Way of the Shadow",
  nodes: [
    { id: "swift", name: "Swift", description: "Run speed", column: 0, icon: "Ui/Skill Icon/Items & Weapon/Boot.png", tier: 1, requires: [], maxRanks: 3, values: [0.1, 0.22, 0.4], stat: "moveSpeed", kind: "percent" },
    { id: "extra_health", name: "Extra Health", description: "Max health", column: 3, icon: "Ui/Skill Icon/Spell/Heal.png", tier: 1, requires: [], maxRanks: 3, values: [1, 2, 3], stat: "maxHealth", kind: "flat" },
    { id: "keen", name: "Keen", description: "Crit chance", column: 1, icon: "Ui/Skill Icon/Spell/LuckUpgrade.png", tier: 1, requires: [], maxRanks: 3, values: [0.04, 0.08, 0.12], stat: "critChance", kind: "flat" },
    { id: "blade_dance", name: "Blade Dance", description: "Attack speed", column: 0, icon: "Ui/Skill Icon/Spell/Cut.png", tier: 2, requires: ["swift"], maxRanks: 3, values: [0.1, 0.2, 0.3], stat: "attackSpeed", kind: "percent" },
    { id: "triple_shot", name: "Triple Shot", description: "Chance to throw 3", column: 1, icon: "Ui/Skill Icon/Items & Weapon/Shuriken.png", tier: 2, requires: ["keen"], maxRanks: 3, values: [0.08, 0.18, 0.35], stat: "tripleShotChance", kind: "flat" },
    { id: "omnidirectional_burst", name: "Omni Burst", description: "Chance to throw all around", column: 2, icon: "Ui/Skill Icon/Spell/Explosion.png", tier: 2, requires: ["keen"], maxRanks: 3, values: [0.08, 0.18, 0.35], stat: "burstShotChance", kind: "flat" },
    { id: "evasion", name: "Evasion", description: "Dodge cooldown", column: 0, icon: "Ui/Skill Icon/Spell/Camouflage.png", tier: 3, requires: ["blade_dance"], maxRanks: 2, values: [-0.2, -0.35], stat: "dodgeCooldown", kind: "percent" },
    { id: "lethal", name: "Lethal", description: "Crit damage", column: 1, icon: "Ui/Skill Icon/Spell/Death.png", tier: 3, requires: ["triple_shot", "omnidirectional_burst"], maxRanks: 2, values: [0.5, 1], stat: "critMultiplier", kind: "flat" },
    { id: "fortitude", name: "Fortitude", description: "Damage taken", column: 3, icon: "Ui/Skill Icon/Spell/DefenseUpgrade.png", tier: 3, requires: ["extra_health"], maxRanks: 2, values: [0.1, 0.2], stat: "armor", kind: "flat" },
  ],
};

export const HUNTER_TREE: TalentTree = {
  id: "hunter",
  name: "Way of the Hunt",
  nodes: [
    { id: "quick_draw", name: "Quick Draw", description: "Throw cooldown", column: 0, icon: "Ui/Skill Icon/Spell/Upgrade.png", tier: 1, requires: [], maxRanks: 3, values: [-0.1, -0.2, -0.3], stat: "rangedCooldown", kind: "percent" },
    { id: "eagle_eye", name: "Eagle Eye", description: "Crit chance", column: 1, icon: "Ui/Skill Icon/Spell/Vision.png", tier: 1, requires: [], maxRanks: 3, values: [0.05, 0.1, 0.15], stat: "critChance", kind: "flat" },
    { id: "trail_runner", name: "Trail Runner", description: "Run speed", column: 2, icon: "Ui/Skill Icon/Items & Weapon/Boot.png", tier: 1, requires: [], maxRanks: 3, values: [0.08, 0.16, 0.25], stat: "moveSpeed", kind: "percent" },
    { id: "heavy_arrows", name: "Heavy Arrows", description: "Ranged damage", column: 1, icon: "Ui/Skill Icon/Spell/AttackUpgrade.png", tier: 2, requires: ["eagle_eye"], maxRanks: 3, values: [0.15, 0.3, 0.5], stat: "rangedDamage", kind: "percent" },
    { id: "split_shot", name: "Split Shot", description: "Chance to shoot 3", column: 0, icon: "Ui/Skill Icon/Items & Weapon/Arrow.png", tier: 2, requires: ["quick_draw"], maxRanks: 3, values: [0.1, 0.22, 0.4], stat: "tripleShotChance", kind: "flat" },
    { id: "hardy", name: "Hardy", description: "Max health", column: 2, icon: "Ui/Skill Icon/Spell/Heal.png", tier: 2, requires: ["trail_runner"], maxRanks: 2, values: [1, 2], stat: "maxHealth", kind: "flat" },
    { id: "deadeye", name: "Deadeye", description: "Crit damage", column: 1, icon: "Ui/Skill Icon/Spell/OrbLight.png", tier: 3, requires: ["heavy_arrows"], maxRanks: 2, values: [0.5, 1], stat: "critMultiplier", kind: "flat" },
    { id: "arrow_storm", name: "Arrow Storm", description: "Chance to shoot all around", column: 0, icon: "Ui/Skill Icon/Spell/BookWind.png", tier: 3, requires: ["split_shot"], maxRanks: 2, values: [0.12, 0.25], stat: "burstShotChance", kind: "flat" },
    { id: "nimble", name: "Nimble", description: "Dodge cooldown", column: 2, icon: "Ui/Skill Icon/Spell/Mist.png", tier: 3, requires: ["hardy"], maxRanks: 2, values: [-0.2, -0.35], stat: "dodgeCooldown", kind: "percent" },
  ],
};

export const BRAWLER_TREE: TalentTree = {
  id: "brawler",
  name: "Way of the Fist",
  nodes: [
    { id: "iron_body", name: "Iron Body", description: "Max health", column: 0, icon: "Ui/Skill Icon/Items & Weapon/Armor.png", tier: 1, requires: [], maxRanks: 3, values: [1, 2, 3], stat: "maxHealth", kind: "flat" },
    { id: "heavy_hands", name: "Heavy Hands", description: "Melee damage", column: 1, icon: "Ui/Skill Icon/Job & Action/Punch.png", tier: 1, requires: [], maxRanks: 3, values: [0.1, 0.2, 0.35], stat: "meleeDamage", kind: "percent" },
    { id: "footwork", name: "Footwork", description: "Run speed", column: 2, icon: "Ui/Skill Icon/Items & Weapon/Boot.png", tier: 1, requires: [], maxRanks: 3, values: [0.08, 0.16, 0.25], stat: "moveSpeed", kind: "percent" },
    { id: "stone_skin", name: "Stone Skin", description: "Damage taken", column: 0, icon: "Ui/Skill Icon/Spell/BookRock.png", tier: 2, requires: ["iron_body"], maxRanks: 3, values: [0.05, 0.1, 0.15], stat: "armor", kind: "flat" },
    { id: "flurry", name: "Flurry", description: "Attack speed", column: 1, icon: "Ui/Skill Icon/Spell/AttackUpgrade.png", tier: 2, requires: ["heavy_hands"], maxRanks: 3, values: [0.1, 0.2, 0.3], stat: "attackSpeed", kind: "percent" },
    { id: "rolling_guard", name: "Rolling Guard", description: "Dodge cooldown", column: 2, icon: "Ui/Skill Icon/Items & Weapon/Guard.png", tier: 2, requires: ["footwork"], maxRanks: 3, values: [-0.1, -0.2, -0.3], stat: "dodgeCooldown", kind: "percent" },
    { id: "unbreakable", name: "Unbreakable", description: "Max health", column: 0, icon: "Ui/Skill Icon/Spell/DefenseUpgrade.png", tier: 3, requires: ["stone_skin"], maxRanks: 2, values: [1, 2], stat: "maxHealth", kind: "flat" },
    { id: "crushing_blow", name: "Crushing Blow", description: "Crit damage", column: 1, icon: "Ui/Skill Icon/Spell/RockSpike.png", tier: 3, requires: ["flurry"], maxRanks: 2, values: [0.5, 1], stat: "critMultiplier", kind: "flat" },
    { id: "fighting_spirit", name: "Fighting Spirit", description: "Crit chance", column: 2, icon: "Ui/Skill Icon/Spell/OrbFire.png", tier: 3, requires: ["rolling_guard"], maxRanks: 2, values: [0.06, 0.12], stat: "critChance", kind: "flat" },
  ],
};

export const MONK_TREE: TalentTree = {
  id: "monk",
  name: "Way of the Lotus",
  nodes: [
    { id: "light_step", name: "Light Step", description: "Run speed", column: 0, icon: "Ui/Skill Icon/Items & Weapon/Boot.png", tier: 1, requires: [], maxRanks: 3, values: [0.08, 0.16, 0.25], stat: "moveSpeed", kind: "percent" },
    { id: "open_palm", name: "Open Palm", description: "Melee damage", column: 1, icon: "Ui/Skill Icon/Job & Action/Punch.png", tier: 1, requires: [], maxRanks: 3, values: [0.1, 0.2, 0.3], stat: "meleeDamage", kind: "percent" },
    { id: "calm_mind", name: "Calm Mind", description: "Dodge cooldown", column: 3, icon: "Ui/Skill Icon/Spell/Mist.png", tier: 1, requires: [], maxRanks: 3, values: [-0.1, -0.2, -0.3], stat: "dodgeCooldown", kind: "percent" },
    { id: "spirit_pull", name: "Spirit Pull", description: "Pickup radius", column: 0, icon: "Ui/Skill Icon/Spell/Permutation.png", tier: 2, requires: ["light_step"], maxRanks: 3, values: [20, 40, 64], stat: "pickupRadius", kind: "flat" },
    { id: "hundred_fists", name: "Hundred Fists", description: "Attack speed", column: 1, icon: "Ui/Skill Icon/Spell/Counter.png", tier: 2, requires: ["open_palm"], maxRanks: 3, values: [0.12, 0.24, 0.36], stat: "attackSpeed", kind: "percent" },
    { id: "pressure_points", name: "Pressure Points", description: "Crit chance", column: 2, icon: "Ui/Skill Icon/Spell/LuckUpgrade.png", tier: 2, requires: ["open_palm"], maxRanks: 3, values: [0.05, 0.1, 0.15], stat: "critChance", kind: "flat" },
    { id: "lotus_guard", name: "Lotus Guard", description: "Damage taken", column: 3, icon: "Ui/Skill Icon/Spell/OrbPlant.png", tier: 3, requires: ["calm_mind"], maxRanks: 2, values: [0.08, 0.16], stat: "armor", kind: "flat" },
    { id: "whirlwind", name: "Whirlwind", description: "Chance to throw all around", column: 1, icon: "Ui/Skill Icon/Spell/BookWind.png", tier: 3, requires: ["hundred_fists"], maxRanks: 2, values: [0.1, 0.22], stat: "burstShotChance", kind: "flat" },
    { id: "iron_palm", name: "Iron Palm", description: "Crit damage", column: 2, icon: "Ui/Skill Icon/Spell/MagicWeapon.png", tier: 3, requires: ["pressure_points"], maxRanks: 2, values: [0.5, 1], stat: "critMultiplier", kind: "flat" },
  ],
};

export const TALENT_TREES: Readonly<Record<string, TalentTree>> = {
  [NINJA_TREE.id]: NINJA_TREE,
  [HUNTER_TREE.id]: HUNTER_TREE,
  [BRAWLER_TREE.id]: BRAWLER_TREE,
  [MONK_TREE.id]: MONK_TREE,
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

/** Every talent icon path, for loading and the asset manifest. */
export function talentIconPaths(): string[] {
  return [...new Set(Object.values(TALENT_TREES).flatMap((tree) => tree.nodes.map((node) => node.icon)))].sort();
}

export function talentIconKey(iconPath: string): string {
  return `talent-icon-${iconPath}`;
}

/** Talent value at a rank as shown to players: "+10%", "+1", "-20%". */
export function formatTalentValue(node: TalentNode, rank: number): string {
  const value = getTalentValue(node, Math.max(1, rank));
  const sign = value > 0 ? "+" : "";
  if (node.kind === "percent" || node.stat.endsWith("Chance") || node.stat === "armor") return `${sign}${Math.round(value * 100)}%`;
  if (node.stat === "critMultiplier") return `${sign}${value}×`;
  return `${sign}${value}`;
}

/** Every rank's value: "+10% / +22% / +40%". */
export function formatTalentRanks(node: TalentNode): string {
  const ranks: string[] = [];
  for (let rank = 1; rank <= node.maxRanks; rank += 1) ranks.push(formatTalentValue(node, rank));
  return ranks.join(" / ");
}

/** Points spent in a tree. */
export function talentPointsSpent(ranks: ReadonlyMap<string, number>): number {
  let total = 0;
  for (const rank of ranks.values()) total += rank;
  return total;
}

/** XP needed to go from `level` to `level + 1`. */
export function xpForNextLevel(level: number): number {
  return 6 + level * 4;
}
