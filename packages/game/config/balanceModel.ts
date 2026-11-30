/**
 * Balance model: how enemy toughness on each floor compares with what a
 * player can reach by then. Phaser-free; used by `balanceModel.test.ts`
 * (guardrails, and a curve snapshot in `__snapshots__/balance-curve.md`).
 * How to retune: `.agent/skills/balance-tuning/SKILL.md`.
 *
 * The player side is a best case read from the content data (hero stats,
 * augments, talents, gear bases): each figure takes every pick that helps it,
 * so damage and toughness are separate builds. If the best case falls behind
 * enemy scaling, every real run does too.
 */
import { BALANCE } from "../content/balance";
import { AUGMENTS } from "../content/augments";
import { BOSSES } from "../content/bosses";
import { getHeroProfile } from "../content/heroes";
import { getTalentTree } from "../content/talents";
import type { HeroProfile } from "../content/types";
import { applyArmor } from "../combat/Damage";
import { DEFAULT_STAT_CAPS, makeBaseStats, type StatBlock, type StatId } from "../core/stats";
import { ITEM_BASES, ITEM_SLOTS, MYTHIC_BASES } from "../shared/loot/catalog";
import { getTier } from "../shared/loot/tiers";
import { CAMPAIGN_FLOORS, MAX_FLOOR } from "../shared/dungeon/floors";
import { attackTempo, bossHpFloorMultiplier, effectDamageScale, enemyHpFloorMultiplier, getEnemyDamage, tierDamage } from "./scaling";

/** What the model assumes about a run. Change these only when the game's pacing changes. */
export const MODEL_ASSUMPTIONS = {
  /** Floor by which every augment the build wants is at max stacks. */
  augmentsMaxedByFloor: 6,
  /** Floor by which the build's talents are at max rank. */
  talentsMaxedByFloor: 4,
  /** A typical monster: base HP and base contact damage. */
  referenceEnemy: { baseHp: 2, damage: 1 },
} as const;

/** What endless floors should feel like. `balanceModel.test.ts` fails when the curve leaves these bounds. */
export const ENDLESS_TARGETS = {
  /** Kill time on the last floor as a multiple of the campaign's last floor: harder, never a sponge. */
  killTimeVsCampaign: { min: 1.5, max: 6 },
  /**
   * No endless floor kills faster than this share of the campaign's last
   * floor. Builds finish ramping around floor 6, so floors 4-10 dip below 1;
   * Cavegirl's ranged build dips the most (about 0.37).
   */
  minKillTimeVsCampaignAnyFloor: 0.35,
  /** A full-defense build survives at least this many contact hits on the last floor. */
  minTankHitsToDie: 3,
} as const;

export interface FloorBalance {
  readonly floor: number;
  /** Enemy HP multiplier from depth (1 on floor 1), tier included. */
  readonly enemyHp: number;
  /** Boss HP multiplier from depth (1 on floor 1), tier included. */
  readonly bossHp: number;
  /** Best-case player damage rate (expected hit with crits, times attack rate). */
  readonly playerDamage: number;
  /** Reference enemy HP over player damage: how long one kill takes, in arbitrary units. */
  readonly killTime: number;
  /** `killTime` over the campaign's last floor. */
  readonly killTimeVsCampaign: number;
  /** Toughest boss's HP over player damage. */
  readonly bossKillTime: number;
  /** Reference enemy's contact damage, tier included, before armor. */
  readonly contactDamage: number;
  /** Contact hits a hero with no health or armor picks survives. */
  readonly hitsToDieBase: number;
  /** Contact hits a full health and armor build survives. */
  readonly hitsToDieTank: number;
  /** How much more often enemies and bosses attack than in the campaign. */
  readonly attackTempo: number;
  /** Multiplier on fixed effect damage (procs, damage over time). */
  readonly effectScale: number;
  /** Effect damage against enemy HP, relative to the campaign's last floor (1 = keeps up). */
  readonly effectShare: number;
}

interface Totals {
  readonly flat: number;
  readonly percent: number;
}

const NO_TOTALS: Totals = { flat: 0, percent: 0 };

function addTotals(left: Totals, right: Totals): Totals {
  return { flat: left.flat + right.flat, percent: left.percent + right.percent };
}

function scaleTotals(totals: Totals, factor: number): Totals {
  return { flat: totals.flat * factor, percent: totals.percent * factor };
}

function totalsOf(kind: "flat" | "percent", value: number): Totals {
  return kind === "flat" ? { flat: value, percent: 0 } : { flat: 0, percent: value };
}

/**
 * Every augment's bonus to a stat at max stacks (only bonuses that help). Still counted
 * while augments are paused (AUGMENTS_ENABLED): the guardrails keep that power budget
 * for whatever replaces them (a deeper talent tree, item effects).
 */
function augmentTotals(stat: StatId, wantsLower: boolean): Totals {
  let totals = NO_TOTALS;
  for (const augment of AUGMENTS) {
    for (const bonus of augment.stats ?? []) {
      const value = bonus.perStack * augment.maxStacks;
      if (bonus.stat === stat && (wantsLower ? value < 0 : value > 0)) totals = addTotals(totals, totalsOf(bonus.kind, value));
    }
  }
  return totals;
}

/** The hero's talents for a stat at max rank. */
function talentTotals(hero: HeroProfile, stat: StatId): Totals {
  if (hero.talentTreeId === undefined) return NO_TOTALS;
  let totals = NO_TOTALS;
  for (const node of getTalentTree(hero.talentTreeId).nodes) {
    const value = node.values[node.values.length - 1] ?? 0;
    if (node.stat === stat) totals = addTotals(totals, totalsOf(node.kind, value));
  }
  return totals;
}

/** The best base per slot for a stat, legendary at the tier's top item level and best quality (Mythics left out). */
function gearTotals(tier: number, stat: StatId): Totals {
  const itemLevel = getTier(tier).itemLevelMax;
  const power = BALANCE.loot.rarityPower.legendary * BALANCE.loot.qualityRange.max;
  let totals = NO_TOTALS;
  for (const slot of ITEM_SLOTS) {
    let best = NO_TOTALS;
    for (const base of ITEM_BASES) {
      if (base.slot !== slot || MYTHIC_BASES.includes(base)) continue;
      let candidate = NO_TOTALS;
      for (const line of base.lines) {
        if (line.stat !== stat) continue;
        const levelFactor = line.scaling === "level" ? itemLevel / BALANCE.loot.levelsPerTier : 1;
        candidate = addTotals(candidate, totalsOf(line.kind, line.base * levelFactor * power));
      }
      if (Math.abs(candidate.flat) + Math.abs(candidate.percent) > Math.abs(best.flat) + Math.abs(best.percent)) best = candidate;
    }
    totals = addTotals(totals, best);
  }
  return totals;
}

/** Share of a ceiling reached by a floor: 0 on floor 1, 1 from `maxedBy` on. */
function ramp(floor: number, maxedBy: number): number {
  return Math.min(1, Math.max(0, floor - 1) / Math.max(1, maxedBy - 1));
}

function heroStats(hero: HeroProfile): StatBlock {
  // Same as heroBaseStats in state/RunState.ts.
  return makeBaseStats({ maxHealth: hero.stats.maxHealth, moveSpeed: hero.stats.speed, rangedDamage: hero.stats.projectileDamage, ...hero.baseStats });
}

function statAt(hero: HeroProfile, tier: number, floor: number, stat: StatId, wantsLower = false): number {
  const augments = scaleTotals(augmentTotals(stat, wantsLower), ramp(floor, MODEL_ASSUMPTIONS.augmentsMaxedByFloor));
  const talents = scaleTotals(talentTotals(hero, stat), ramp(floor, MODEL_ASSUMPTIONS.talentsMaxedByFloor));
  const totals = addTotals(addTotals(augments, talents), gearTotals(tier, stat));
  const value = (heroStats(hero)[stat] + totals.flat) * (1 + totals.percent);
  const cap = DEFAULT_STAT_CAPS[stat];
  return cap === undefined ? value : Math.min(cap.max, Math.max(cap.min, value));
}

/** Best-case damage rate of the hero's one attack: melee (per swing, times attack speed) or ranged (per shot, times shots per second). */
function playerDamageAt(hero: HeroProfile, tier: number, floor: number): number {
  const critChance = statAt(hero, tier, floor, "critChance");
  const critMultiplier = statAt(hero, tier, floor, "critMultiplier");
  const critFactor = 1 + critChance * (critMultiplier - 1);
  const melee = statAt(hero, tier, floor, "meleeDamage") * statAt(hero, tier, floor, "attackSpeed");
  const shotsPerSecond = 1000 / statAt(hero, tier, floor, "rangedCooldown", true);
  const meleeSwingsPerSecond = 1000 / makeBaseStats().rangedCooldown;
  const ranged = statAt(hero, tier, floor, "rangedDamage") * (shotsPerSecond / meleeSwingsPerSecond);
  return (hero.attackStyle === "melee" ? melee : ranged) * critFactor;
}

const TOUGHEST_BOSS_HP = Math.max(...BOSSES.map((boss) => boss.baseHp));

function hitsToDie(health: number, contact: number, armor: number): number {
  return Math.ceil(health / applyArmor(contact, armor));
}

/** The balance of every floor for a hero and difficulty tier. */
export function floorBalance(heroId: string, tier = 1): FloorBalance[] {
  const hero = getHeroProfile(heroId);
  if (hero === undefined) throw new Error(`Unknown hero: ${heroId}`);
  const tierRow = getTier(tier);
  const { referenceEnemy } = MODEL_ASSUMPTIONS;
  const killTimeAt = (floor: number): number =>
    (referenceEnemy.baseHp * enemyHpFloorMultiplier(floor) * tierRow.enemyHpMultiplier) / playerDamageAt(hero, tier, floor);
  const campaignKillTime = killTimeAt(CAMPAIGN_FLOORS);
  const campaignHp = enemyHpFloorMultiplier(CAMPAIGN_FLOORS);

  const rows: FloorBalance[] = [];
  for (let floor = 1; floor <= MAX_FLOOR; floor += 1) {
    const playerDamage = playerDamageAt(hero, tier, floor);
    const contactDamage = tierDamage(getEnemyDamage(floor, referenceEnemy.damage), tier, floor);
    const effectScale = effectDamageScale(floor);
    rows.push({
      floor,
      enemyHp: enemyHpFloorMultiplier(floor) * tierRow.enemyHpMultiplier,
      bossHp: bossHpFloorMultiplier(floor) * tierRow.bossHpMultiplier,
      playerDamage,
      killTime: killTimeAt(floor),
      killTimeVsCampaign: killTimeAt(floor) / campaignKillTime,
      bossKillTime: (TOUGHEST_BOSS_HP * bossHpFloorMultiplier(floor) * tierRow.bossHpMultiplier) / playerDamage,
      contactDamage,
      hitsToDieBase: hitsToDie(heroStats(hero).maxHealth, contactDamage, 0),
      hitsToDieTank: hitsToDie(statAt(hero, tier, floor, "maxHealth"), contactDamage, statAt(hero, tier, floor, "armor")),
      attackTempo: attackTempo(floor),
      effectScale,
      effectShare: effectScale / (enemyHpFloorMultiplier(floor) / campaignHp),
    });
  }
  return rows;
}

/** Floors shown in the curve snapshot. */
export const REPORT_FLOORS = [1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30] as const;

function fixed(value: number): string {
  return value.toFixed(1);
}

/** A markdown table of the curve for a hero and tier. */
export function balanceTable(heroId: string, tier: number): string {
  const header =
    "| Floor | Enemy HP × | Boss HP × | Player dmg | Kill time | vs campaign | Boss kill time | Contact dmg | Hits to die (base) | Hits to die (tank) | Attack tempo × | Effect × |";
  const divider = "|---|---|---|---|---|---|---|---|---|---|---|---|";
  const rows = floorBalance(heroId, tier)
    .filter((row) => REPORT_FLOORS.some((floor) => floor === row.floor))
    .map((row) =>
      [
        row.floor,
        fixed(row.enemyHp),
        fixed(row.bossHp),
        fixed(row.playerDamage),
        fixed(row.killTime),
        `${fixed(row.killTimeVsCampaign)}×`,
        Math.round(row.bossKillTime),
        row.contactDamage,
        row.hitsToDieBase,
        row.hitsToDieTank,
        fixed(row.attackTempo),
        fixed(row.effectScale),
      ].join(" | "),
    )
    .map((line) => `| ${line} |`);
  return [header, divider, ...rows].join("\n");
}
