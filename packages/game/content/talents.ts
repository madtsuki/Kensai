import type { StatId, StatModifier } from "../core/stats";
import type { HookHandlers } from "../core/hooks";
import type { GameplayEffects } from "../builds/effects";
import { ABILITIES, type AbilityId } from "./abilities";

/**
 * Per-hero talent trees (docs/TALENT_TREE_PLAN.md). Every hero has two paths; the
 * player picks one as their spec before the run. Points come from leveling up
 * during the run and reset every run. Spending rules live in `talentRules.ts`.
 */

export const TALENT_TIERS = [1, 2, 3, 4, 5] as const;
export type TalentTier = (typeof TALENT_TIERS)[number];

/** Points a path needs before its tier opens. */
export const TIER_GATES: Readonly<Record<TalentTier, number>> = { 1: 0, 2: 3, 3: 6, 4: 8, 5: 12 };
/** Deepest tier open in the path that is not your spec. */
export const OFF_PATH_MAX_TIER: TalentTier = 2;
/** Most talent points a run can earn (levels 2 to 21). */
export const TALENT_POINT_CAP = 20;

interface TalentNodeBase {
  readonly id: string;
  readonly name: string;
  /** 24x24 skill icon from the Ninja Adventure pack, relative to /assets. */
  readonly icon: string;
  readonly tier: TalentTier;
  /** Column inside its path: 0 (left), 1 (right) or 0.5 (centered, for single-node tiers). */
  readonly column: 0 | 0.5 | 1;
  readonly maxRanks: number;
}

/** A stat modifier per rank. */
export interface StatTalentNode extends TalentNodeBase {
  readonly kind: "stat";
  /** What the value changes, e.g. "Crit chance". */
  readonly description: string;
  readonly stat: StatId;
  readonly modifier: StatModifier["kind"];
  /** Value per rank (index 0 = rank 1). */
  readonly values: readonly number[];
}

/** A gameplay behavior; ranks scale it. */
export interface EffectTalentNode extends TalentNodeBase {
  readonly kind: "effect";
  /** What each rank does (index 0 = rank 1). */
  readonly rankDescriptions: readonly string[];
  readonly hooks: (effects: GameplayEffects, rank: number) => HookHandlers;
}

/** One side of an either/or node. */
export interface TalentChoice {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly icon: string;
  readonly hooks: (effects: GameplayEffects) => HookHandlers;
}

/** Pick one of two behaviors for the rest of the run. */
export interface ChoiceTalentNode extends TalentNodeBase {
  readonly kind: "choice";
  readonly options: readonly [TalentChoice, TalentChoice];
}

/** The capstone: an active ability on the secondary button. */
export interface AbilityTalentNode extends TalentNodeBase {
  readonly kind: "ability";
  readonly ability: AbilityId;
}

export type TalentNode = StatTalentNode | EffectTalentNode | ChoiceTalentNode | AbilityTalentNode;

export interface TalentPath {
  readonly id: string;
  readonly name: string;
  /** One line on how the path plays. */
  readonly description: string;
  readonly nodes: readonly TalentNode[];
}

export interface TalentTree {
  readonly id: string;
  readonly name: string;
  readonly paths: readonly [TalentPath, TalentPath];
}

const ICON = {
  boot: "Ui/Skill Icon/Items & Weapon/Boot.png",
  luck: "Ui/Skill Icon/Spell/LuckUpgrade.png",
  cut: "Ui/Skill Icon/Spell/Cut.png",
  mist: "Ui/Skill Icon/Spell/Mist.png",
  camouflage: "Ui/Skill Icon/Spell/Camouflage.png",
  plant: "Ui/Skill Icon/Spell/BookPlant.png",
  death: "Ui/Skill Icon/Spell/Death.png",
  darkness: "Ui/Skill Icon/Spell/OrbDarkness.png",
  upgrade: "Ui/Skill Icon/Spell/Upgrade.png",
  heal: "Ui/Skill Icon/Spell/Heal.png",
  shuriken: "Ui/Skill Icon/Items & Weapon/Shuriken.png",
  attackUpgrade: "Ui/Skill Icon/Spell/AttackUpgrade.png",
  thunder: "Ui/Skill Icon/Spell/BookThunder.png",
  fire: "Ui/Skill Icon/Spell/Fireball.png",
  wind: "Ui/Skill Icon/Spell/BookWind.png",
  ice: "Ui/Skill Icon/Spell/BookIce.png",
  punch: "Ui/Skill Icon/Job & Action/Punch.png",
  counter: "Ui/Skill Icon/Spell/Counter.png",
  orbFire: "Ui/Skill Icon/Spell/OrbFire.png",
  rockSpike: "Ui/Skill Icon/Spell/RockSpike.png",
  armor: "Ui/Skill Icon/Items & Weapon/Armor.png",
  rock: "Ui/Skill Icon/Spell/BookRock.png",
  guard: "Ui/Skill Icon/Items & Weapon/Guard.png",
  orbLight: "Ui/Skill Icon/Spell/OrbLight.png",
  defense: "Ui/Skill Icon/Spell/DefenseUpgrade.png",
  orbPlant: "Ui/Skill Icon/Spell/OrbPlant.png",
} as const;

/** Hits that come from an attack (not from bleeds, explosions or other effects). */
const isAttackHit = (source: "melee" | "ranged" | "effect"): boolean => source !== "effect";

export const NINJA_TREE: TalentTree = {
  id: "ninja",
  name: "Way of the Shadow",
  paths: [
    {
      id: "shadow",
      name: "Shadow",
      description: "One target at a time: crits, bleeds and slipping away.",
      nodes: [
        { kind: "stat", id: "keen_edge", name: "Keen Edge", description: "Crit chance", icon: ICON.luck, tier: 1, column: 0, maxRanks: 3, stat: "critChance", modifier: "flat", values: [0.04, 0.08, 0.12] },
        { kind: "stat", id: "fleet", name: "Fleet", description: "Run speed", icon: ICON.boot, tier: 1, column: 1, maxRanks: 3, stat: "moveSpeed", modifier: "percent", values: [0.08, 0.16, 0.25] },
        {
          kind: "effect",
          id: "serrated_stars",
          name: "Serrated Stars",
          icon: ICON.cut,
          tier: 2,
          column: 0,
          maxRanks: 2,
          rankDescriptions: ["Throws make enemies bleed (1 stack).", "Throws make enemies bleed (2 stacks)."],
          hooks: (effects, rank) => ({ onHit: (hit) => { if (hit.source === "ranged") effects.applyStatus(hit.targetId, "bleed", rank); } }),
        },
        { kind: "stat", id: "evasion", name: "Evasion", description: "Dodge cooldown", icon: ICON.mist, tier: 2, column: 1, maxRanks: 2, stat: "dodgeCooldown", modifier: "percent", values: [-0.15, -0.3] },
        {
          kind: "choice",
          id: "shadow_footwork",
          name: "Shadow Footwork",
          icon: ICON.camouflage,
          tier: 3,
          column: 0.5,
          maxRanks: 1,
          options: [
            { id: "reflex", name: "Reflex", description: "Dodging resets your throw.", icon: ICON.camouflage, hooks: (effects) => ({ onDodge: () => effects.resetRangedCooldown() }) },
            {
              id: "phantom_trail",
              name: "Phantom Trail",
              description: "Dodging poisons enemies around you (2 stacks).",
              icon: ICON.plant,
              hooks: (effects) => ({ onDodge: (dodge) => effects.applyStatusInRadius(dodge.x, dodge.y, 70, "poison", 2) }),
            },
          ],
        },
        { kind: "stat", id: "lethal", name: "Lethal", description: "Crit damage", icon: ICON.death, tier: 4, column: 0, maxRanks: 2, stat: "critMultiplier", modifier: "flat", values: [0.5, 1] },
        {
          kind: "effect",
          id: "opportunist",
          name: "Opportunist",
          icon: ICON.darkness,
          tier: 4,
          column: 1,
          maxRanks: 2,
          rankDescriptions: ["+25% damage to enemies with a status effect.", "+50% damage to enemies with a status effect."],
          hooks: (effects, rank) => ({
            onHit: (hit) => {
              if (isAttackHit(hit.source) && effects.targetHasStatus(hit.targetId)) effects.damageTarget(hit.targetId, hit.damage * 0.25 * rank);
            },
          }),
        },
        { kind: "ability", id: "shadow_clone", name: ABILITIES.shadow_clone.name, icon: ABILITIES.shadow_clone.icon, tier: 5, column: 0.5, maxRanks: 1, ability: "shadow_clone" },
      ],
    },
    {
      id: "storm",
      name: "Storm",
      description: "Many blades at once: extra throws, chains and explosions.",
      nodes: [
        { kind: "stat", id: "quick_draw", name: "Quick Draw", description: "Throw cooldown", icon: ICON.upgrade, tier: 1, column: 0, maxRanks: 3, stat: "rangedCooldown", modifier: "percent", values: [-0.08, -0.16, -0.24] },
        { kind: "stat", id: "hardy", name: "Hardy", description: "Max health", icon: ICON.heal, tier: 1, column: 1, maxRanks: 3, stat: "maxHealth", modifier: "flat", values: [1, 2, 3] },
        { kind: "stat", id: "split_shot", name: "Split Shot", description: "Chance to throw 3", icon: ICON.shuriken, tier: 2, column: 0, maxRanks: 2, stat: "tripleShotChance", modifier: "flat", values: [0.15, 0.35] },
        { kind: "stat", id: "heavy_stars", name: "Heavy Stars", description: "Ranged damage", icon: ICON.attackUpgrade, tier: 2, column: 1, maxRanks: 2, stat: "rangedDamage", modifier: "percent", values: [0.15, 0.3] },
        {
          kind: "choice",
          id: "storm_fury",
          name: "Storm Fury",
          icon: ICON.thunder,
          tier: 3,
          column: 0.5,
          maxRanks: 1,
          options: [
            {
              id: "chain_lightning",
              name: "Chain Lightning",
              description: "Crits arc to 3 nearby enemies for half the damage.",
              icon: ICON.thunder,
              hooks: (effects) => ({
                onHit: (hit) => { if (hit.isCrit && isAttackHit(hit.source)) effects.chainLightning(hit.targetId, 3, Math.max(1, Math.round(hit.damage / 2))); },
              }),
            },
            {
              id: "volatile",
              name: "Volatile",
              description: "Enemies explode when they die, hurting those around them.",
              icon: ICON.fire,
              hooks: (effects) => ({ onKill: (kill) => effects.damageInRadius(kill.x, kill.y, 55, 3) }),
            },
          ],
        },
        { kind: "stat", id: "omni_burst", name: "Omni Burst", description: "Chance to throw all around", icon: ICON.wind, tier: 4, column: 0, maxRanks: 2, stat: "burstShotChance", modifier: "flat", values: [0.1, 0.22] },
        {
          kind: "effect",
          id: "static",
          name: "Static",
          icon: ICON.ice,
          tier: 4,
          column: 1,
          maxRanks: 2,
          rankDescriptions: ["Hits slow enemies.", "Hits slow enemies, and deal +20% damage to slowed enemies."],
          hooks: (effects, rank) => ({
            onHit: (hit) => {
              if (!isAttackHit(hit.source)) return;
              if (rank >= 2 && effects.targetHasStatus(hit.targetId, "slow")) effects.damageTarget(hit.targetId, hit.damage * 0.2);
              effects.applyStatus(hit.targetId, "slow");
            },
          }),
        },
        { kind: "ability", id: "fan_of_blades", name: ABILITIES.fan_of_blades.name, icon: ABILITIES.fan_of_blades.icon, tier: 5, column: 0.5, maxRanks: 1, ability: "fan_of_blades" },
      ],
    },
  ],
};

export const BRAWLER_TREE: TalentTree = {
  id: "brawler",
  name: "Way of the Fist",
  paths: [
    {
      id: "fury",
      name: "Fury",
      description: "Fast hands and sustain: bleeds, burns and healing on kills.",
      nodes: [
        { kind: "stat", id: "heavy_hands", name: "Heavy Hands", description: "Melee damage", icon: ICON.punch, tier: 1, column: 0, maxRanks: 3, stat: "meleeDamage", modifier: "percent", values: [0.1, 0.2, 0.3] },
        { kind: "stat", id: "footwork", name: "Footwork", description: "Run speed", icon: ICON.boot, tier: 1, column: 1, maxRanks: 3, stat: "moveSpeed", modifier: "percent", values: [0.08, 0.16, 0.25] },
        { kind: "stat", id: "flurry", name: "Flurry", description: "Attack speed", icon: ICON.counter, tier: 2, column: 0, maxRanks: 2, stat: "attackSpeed", modifier: "percent", values: [0.15, 0.3] },
        {
          kind: "effect",
          id: "bleeding_edge",
          name: "Bleeding Edge",
          icon: ICON.cut,
          tier: 2,
          column: 1,
          maxRanks: 2,
          rankDescriptions: ["Melee hits make enemies bleed (1 stack).", "Melee hits make enemies bleed (2 stacks)."],
          hooks: (effects, rank) => ({ onHit: (hit) => { if (hit.source === "melee") effects.applyStatus(hit.targetId, "bleed", rank); } }),
        },
        {
          kind: "choice",
          id: "battle_hunger",
          name: "Battle Hunger",
          icon: ICON.orbFire,
          tier: 3,
          column: 0.5,
          maxRanks: 1,
          options: [
            {
              id: "bloodlust",
              name: "Bloodlust",
              description: "10% chance to heal 1 when you kill an enemy.",
              icon: ICON.heal,
              hooks: (effects) => ({ onKill: () => { if (effects.rng.chance(0.1)) effects.healPlayer(1); } }),
            },
            {
              id: "ember_fists",
              name: "Ember Fists",
              description: "Melee hits have a 25% chance to burn.",
              icon: ICON.orbFire,
              hooks: (effects) => ({ onHit: (hit) => { if (hit.source === "melee" && effects.rng.chance(0.25)) effects.applyStatus(hit.targetId, "burn"); } }),
            },
          ],
        },
        { kind: "stat", id: "crushing_blow", name: "Crushing Blow", description: "Crit damage", icon: ICON.rockSpike, tier: 4, column: 0, maxRanks: 2, stat: "critMultiplier", modifier: "flat", values: [0.5, 1] },
        { kind: "stat", id: "fighting_spirit", name: "Fighting Spirit", description: "Crit chance", icon: ICON.luck, tier: 4, column: 1, maxRanks: 2, stat: "critChance", modifier: "flat", values: [0.06, 0.12] },
        { kind: "ability", id: "whirlwind", name: ABILITIES.whirlwind.name, icon: ABILITIES.whirlwind.icon, tier: 5, column: 0.5, maxRanks: 1, ability: "whirlwind" },
      ],
    },
    {
      id: "iron",
      name: "Iron",
      description: "Toughness and punishment: armor, thorns and shockwaves.",
      nodes: [
        { kind: "stat", id: "iron_body", name: "Iron Body", description: "Max health", icon: ICON.armor, tier: 1, column: 0, maxRanks: 3, stat: "maxHealth", modifier: "flat", values: [1, 2, 3] },
        { kind: "stat", id: "stone_skin", name: "Stone Skin", description: "Damage taken", icon: ICON.rock, tier: 1, column: 1, maxRanks: 3, stat: "armor", modifier: "flat", values: [0.05, 0.1, 0.15] },
        {
          kind: "effect",
          id: "thorns",
          name: "Thorns",
          icon: ICON.rockSpike,
          tier: 2,
          column: 0,
          maxRanks: 2,
          rankDescriptions: ["Getting hit deals 2 damage to enemies around you.", "Getting hit deals 4 damage to enemies around you."],
          hooks: (effects, rank) => ({
            onDamaged: () => {
              const position = effects.playerPosition();
              effects.damageInRadius(position.x, position.y, 70, 2 * rank);
            },
          }),
        },
        { kind: "stat", id: "rolling_guard", name: "Rolling Guard", description: "Dodge cooldown", icon: ICON.guard, tier: 2, column: 1, maxRanks: 2, stat: "dodgeCooldown", modifier: "percent", values: [-0.15, -0.3] },
        {
          kind: "choice",
          id: "iron_will",
          name: "Iron Will",
          icon: ICON.orbLight,
          tier: 3,
          column: 0.5,
          maxRanks: 1,
          options: [
            { id: "aegis", name: "Aegis", description: "Gain a 1-point shield when you enter a room.", icon: ICON.orbLight, hooks: (effects) => ({ onRoomEnter: () => effects.addShield(1) }) },
            { id: "second_wind", name: "Second Wind", description: "Heal 1 when you clear a room.", icon: ICON.orbPlant, hooks: (effects) => ({ onRoomClear: () => effects.healPlayer(1) }) },
          ],
        },
        { kind: "stat", id: "unbreakable", name: "Unbreakable", description: "Max health", icon: ICON.defense, tier: 4, column: 0, maxRanks: 2, stat: "maxHealth", modifier: "flat", values: [1, 2] },
        {
          kind: "effect",
          id: "shockwave",
          name: "Shockwave",
          icon: ICON.rock,
          tier: 4,
          column: 1,
          maxRanks: 2,
          rankDescriptions: [
            "The third hit of your combo also hits everything around you for 50% damage.",
            "The third hit of your combo also hits everything around you for full damage.",
          ],
          hooks: (effects, rank) => ({
            onMeleeSwing: (swing) => { if (swing.comboIndex === 2) effects.damageInRadius(swing.x, swing.y, 64, swing.damage * 0.5 * rank, false); },
          }),
        },
        { kind: "ability", id: "ground_slam", name: ABILITIES.ground_slam.name, icon: ABILITIES.ground_slam.icon, tier: 5, column: 0.5, maxRanks: 1, ability: "ground_slam" },
      ],
    },
  ],
};

export const TALENT_TREES: Readonly<Record<string, TalentTree>> = {
  [NINJA_TREE.id]: NINJA_TREE,
  [BRAWLER_TREE.id]: BRAWLER_TREE,
};

export const DEFAULT_TALENT_TREE_ID = NINJA_TREE.id;

/** A hero's tree; heroes without one of their own (hidden heroes) use the default. */
export function getTalentTree(id: string): TalentTree {
  return TALENT_TREES[id] ?? NINJA_TREE;
}

/** Every node of a tree, both paths. */
export function treeNodes(tree: TalentTree): readonly TalentNode[] {
  return tree.paths.flatMap((path) => path.nodes);
}

export function getTalentPath(tree: TalentTree, pathId: string): TalentPath | undefined {
  return tree.paths.find((path) => path.id === pathId);
}

/** The node and the path it sits in. */
export function findTalentNode(tree: TalentTree, nodeId: string): { readonly node: TalentNode; readonly path: TalentPath } | undefined {
  for (const path of tree.paths) {
    const node = path.nodes.find((candidate) => candidate.id === nodeId);
    if (node !== undefined) return { node, path };
  }
  return undefined;
}

export function getTalentNode(tree: TalentTree, nodeId: string): TalentNode | undefined {
  return findTalentNode(tree, nodeId)?.node;
}

/** The capstone ability of a path. */
export function pathAbility(path: TalentPath): AbilityId | undefined {
  for (const node of path.nodes) if (node.kind === "ability") return node.ability;
  return undefined;
}

export function getTalentValue(node: StatTalentNode, rank: number): number {
  if (rank <= 0) return 0;
  return node.values[Math.min(rank, node.maxRanks) - 1] ?? 0;
}

/** Stat modifiers contributed by a talent at a given rank (empty at rank 0 and for nodes that are not stats). */
export function talentModifiers(node: TalentNode, rank: number): StatModifier[] {
  if (node.kind !== "stat") return [];
  const value = getTalentValue(node, rank);
  if (value === 0) return [];
  return [{ stat: node.stat, kind: node.modifier, value, source: `talent:${node.id}` }];
}

/** Every talent icon path (nodes, choice sides, abilities), for loading and the asset manifest. */
export function talentIconPaths(): string[] {
  const icons = Object.values(TALENT_TREES).flatMap((tree) =>
    treeNodes(tree).flatMap((node) => (node.kind === "choice" ? [node.icon, ...node.options.map((option) => option.icon)] : [node.icon]))
  );
  return [...new Set(icons)].sort();
}

export function talentIconKey(iconPath: string): string {
  return `talent-icon-${iconPath}`;
}

/** A stat talent's value at a rank as shown to players: "+10%", "+1", "-20%". */
export function formatTalentValue(node: StatTalentNode, rank: number): string {
  const value = getTalentValue(node, Math.max(1, rank));
  const sign = value > 0 ? "+" : "";
  if (node.modifier === "percent" || node.stat.endsWith("Chance") || node.stat === "armor") return `${sign}${Math.round(value * 100)}%`;
  if (node.stat === "critMultiplier") return `${sign}${value}×`;
  return `${sign}${value}`;
}

/** Every rank's value of a stat talent: "+10% / +22% / +40%". */
export function formatTalentRanks(node: StatTalentNode): string {
  const ranks: string[] = [];
  for (let rank = 1; rank <= node.maxRanks; rank += 1) ranks.push(formatTalentValue(node, rank));
  return ranks.join(" / ");
}

/** What a node does at a rank (rank 1 when it has none yet), in one line. */
export function describeTalent(node: TalentNode, rank: number): string {
  const shown = Math.min(Math.max(1, rank), node.maxRanks);
  switch (node.kind) {
    case "stat":
      return `${node.description} ${formatTalentValue(node, shown)}`;
    case "effect":
      return node.rankDescriptions[shown - 1] ?? "";
    case "choice":
      return `Pick one: ${node.options[0].name} or ${node.options[1].name}.`;
    case "ability":
      return ABILITIES[node.ability].description;
    default: {
      const exhaustiveCheck: never = node;
      throw new Error(`Unhandled talent node: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }
}

/** Short label of a node's kind for tooltips. */
export function talentKindLabel(node: TalentNode): string {
  switch (node.kind) {
    case "stat":
      return "Stat";
    case "effect":
      return "Effect";
    case "choice":
      return "Choice";
    case "ability":
      return "Ability";
    default: {
      const exhaustiveCheck: never = node;
      throw new Error(`Unhandled talent node: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }
}

/**
 * XP needed to go from `level` to `level + 1`. Quadratic, so the spec's path
 * (16 points) fills in around floor 9 and the 20-point cap around floor 12,
 * not by floor 5 (balanceModel `talentsMaxedByFloor`).
 */
export function xpForNextLevel(level: number): number {
  return 6 + level * 4 + Math.floor((level * level) / 2);
}
