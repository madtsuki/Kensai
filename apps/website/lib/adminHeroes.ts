import { HERO_PROFILES, V1_HERO_IDS } from "@kensai/game/content/heroes";
import {
  DEFAULT_TALENT_TREE_ID,
  formatTalentRanks,
  getTalentNode,
  getTalentTree,
  talentModifiers,
  type TalentNode,
  type TalentTree,
} from "@kensai/game/content/talents";
import type { HeroProfile } from "@kensai/game/content/types";
import { computeStats, DEFAULT_BASE_STATS, makeBaseStats, STAT_IDS, type StatBlock, type StatId } from "@kensai/game/core/stats";
import { getUnlock, STARTER_HERO_IDS } from "@kensai/game/shared/meta";

/**
 * Admin view of every playable hero: the full base stat block (as RunState
 * builds it), the stats with every talent at max rank, unlock cost and the
 * talent tree node by node. Website only (admin pages need no game parity).
 */

export interface AdminStatRow {
  readonly stat: StatId;
  readonly base: number;
  /** With every talent of the hero's tree at max rank. */
  readonly maxTalents: number;
  /** Whether the hero's base differs from the default every hero starts from. */
  readonly overridden: boolean;
}

export interface AdminTalentRow {
  readonly node: TalentNode;
  readonly ranks: string;
  readonly requires: readonly string[];
}

export interface AdminHeroEntry {
  readonly hero: HeroProfile;
  readonly unlock: string;
  readonly tree: TalentTree;
  readonly stats: readonly AdminStatRow[];
  readonly talents: readonly AdminTalentRow[];
  /** Talent points (levels) to max the whole tree. */
  readonly treePoints: number;
}

/** Same block RunState starts a run with (state/RunState.ts `heroBaseStats`), without importing Phaser-side code. */
export function heroStatBlock(hero: HeroProfile): StatBlock {
  return makeBaseStats({
    maxHealth: hero.stats.maxHealth,
    moveSpeed: hero.stats.speed,
    rangedDamage: hero.stats.projectileDamage,
    ...hero.baseStats,
  });
}

function unlockText(hero: HeroProfile): string {
  if (STARTER_HERO_IDS.includes(hero.id)) return "Starter";
  const cost = getUnlock(`hero:${hero.id}`)?.cost;
  return cost === undefined ? "Unlockable" : `${cost} souls`;
}

function entryFor(hero: HeroProfile): AdminHeroEntry {
  const tree = getTalentTree(hero.talentTreeId ?? DEFAULT_TALENT_TREE_ID);
  const base = heroStatBlock(hero);
  const maxed = computeStats(
    base,
    tree.nodes.flatMap((node) => talentModifiers(node, node.maxRanks))
  );
  return {
    hero,
    unlock: unlockText(hero),
    tree,
    stats: STAT_IDS.map((stat) => ({ stat, base: base[stat], maxTalents: maxed[stat], overridden: base[stat] !== DEFAULT_BASE_STATS[stat] })),
    talents: [...tree.nodes]
      .sort((left, right) => left.tier - right.tier || left.column - right.column)
      .map((node) => ({
        node,
        ranks: formatTalentRanks(node),
        requires: node.requires.map((id) => getTalentNode(tree, id)?.name ?? id),
      })),
    treePoints: tree.nodes.reduce((sum, node) => sum + node.maxRanks, 0),
  };
}

/** Every playable hero, in pick order. Other profiles only supply skins (their stats never apply), so they are left out. */
export function adminHeroEntries(): AdminHeroEntry[] {
  return V1_HERO_IDS.flatMap((id) => {
    const hero = HERO_PROFILES[id];
    return hero === undefined ? [] : [entryFor(hero)];
  });
}

const PERCENT_STATS: ReadonlySet<StatId> = new Set(["critChance", "armor", "tripleShotChance", "burstShotChance"]);
const MULTIPLIER_STATS: ReadonlySet<StatId> = new Set(["meleeDamage", "rangedDamage", "attackSpeed", "critMultiplier"]);

/** A stat value as players read it: "5%", "×1.4", "0.7s", "220". */
export function formatStat(stat: StatId, value: number): string {
  const rounded = Math.round(value * 1000) / 1000;
  if (PERCENT_STATS.has(stat)) return `${Math.round(value * 1000) / 10}%`;
  if (MULTIPLIER_STATS.has(stat)) return `×${rounded}`;
  if (stat === "dodgeCooldown" || stat === "rangedCooldown") return `${Math.round(value) / 1000}s`;
  return `${rounded}`;
}
