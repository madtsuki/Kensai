import { z } from "zod";
import { RARITIES, type Rarity } from "../../content/augments";
import { BALANCE } from "../../content/balance";
import type { StatModifier } from "../../core/stats";
import {
  EXTRA_LINES,
  EXTRA_LINE_IDS,
  ITEM_SLOTS,
  getItemBase,
  type ItemBase,
  type ItemSlot,
  type ItemStatLine,
} from "./catalog";

/**
 * Dropped items. The server rolls an ItemRoll (rollDrops.ts) and stores it; the
 * stored row's id makes it an ItemInstance. Values are derived from the base,
 * rarity, item level and qualities every time, so balance changes reach old items.
 */
const MAX_ITEM_LEVEL = 10_000;

const qualitySchema = z.number().min(0).max(1);

export const itemRollSchema = z.object({
  baseId: z.string().min(1).max(40),
  slot: z.enum(ITEM_SLOTS),
  rarity: z.enum(RARITIES),
  itemLevel: z.number().int().min(1).max(MAX_ITEM_LEVEL),
  /** Quality of the base lines and relic power. */
  quality: qualitySchema,
  extras: z
    .array(z.object({ line: z.enum(EXTRA_LINE_IDS), quality: qualitySchema }))
    .max(4),
});
export type ItemRoll = z.infer<typeof itemRollSchema>;

export const itemInstanceSchema = itemRollSchema.extend({ id: z.string().min(1).max(64) });
export type ItemInstance = z.infer<typeof itemInstanceSchema>;

/** A run's equipped items, snapshotted on the server at run start. */
export const loadoutSchema = z.object({
  weapon: itemInstanceSchema.nullable().default(null),
  relic: itemInstanceSchema.nullable().default(null),
});
export type Loadout = z.infer<typeof loadoutSchema>;

export const EMPTY_LOADOUT: Loadout = { weapon: null, relic: null };

function qualityFactor(quality: number): number {
  const { min, max } = BALANCE.loot.qualityRange;
  return min + Math.min(1, Math.max(0, quality)) * (max - min);
}

function lineValue(line: ItemStatLine, item: ItemRoll, quality: number): number {
  const levelFactor = line.scaling === "level" ? item.itemLevel / BALANCE.loot.levelsPerTier : 1;
  const value = line.base * levelFactor * BALANCE.loot.rarityPower[item.rarity] * qualityFactor(quality);
  return Math.round(value * 1000) / 1000;
}

/** The base, if the roll's base exists and fits its slot. */
export function itemBaseFor(item: ItemRoll): ItemBase | undefined {
  const base = getItemBase(item.baseId);
  return base !== undefined && base.slot === item.slot ? base : undefined;
}

/** Stat modifiers an equipped item adds (source `item:<slot>`). */
export function itemModifiers(item: ItemRoll): StatModifier[] {
  const base = itemBaseFor(item);
  if (base === undefined) return [];
  const source = `item:${item.slot}`;
  const modifiers: StatModifier[] = base.lines.map((line) => ({
    stat: line.stat,
    kind: line.kind,
    value: lineValue(line, item, item.quality),
    source,
  }));
  for (const extra of item.extras) {
    const line = EXTRA_LINES[extra.line];
    modifiers.push({ stat: line.stat, kind: line.kind, value: lineValue(line, item, extra.quality), source });
  }
  return modifiers;
}

/** Strength of a relic's effect: about 1 at item level 100, common, average quality. */
export function relicPower(item: ItemRoll): number {
  const value =
    (item.itemLevel / BALANCE.loot.levelsPerTier) * BALANCE.loot.rarityPower[item.rarity] * qualityFactor(item.quality);
  return Math.round(value * 100) / 100;
}

/** Modifiers from every equipped item. */
export function loadoutModifiers(loadout: Loadout): StatModifier[] {
  const items = [loadout.weapon, loadout.relic].filter((item) => item !== null);
  return items.flatMap((item) => itemModifiers(item));
}

/** How much a loadout multiplies base melee damage (1 = no gear). The server scales damage signals by it. */
export function loadoutDamageFactor(loadout: Loadout, baseMeleeDamage = 1): number {
  let flat = 0;
  let percent = 0;
  for (const modifier of loadoutModifiers(loadout)) {
    if (modifier.stat !== "meleeDamage") continue;
    if (modifier.kind === "flat") flat += modifier.value;
    else percent += modifier.value;
  }
  if (baseMeleeDamage <= 0) return 1;
  return Math.max(1, ((baseMeleeDamage + flat) * (1 + percent)) / baseMeleeDamage);
}

const RARITY_LABELS: Readonly<Record<Rarity, string>> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
};

export function itemName(item: ItemRoll): string {
  const base = itemBaseFor(item);
  return `${RARITY_LABELS[item.rarity]} ${base?.name ?? "Unknown item"}`;
}

const STAT_LABELS: Readonly<Record<StatModifier["stat"], string>> = {
  maxHealth: "max health",
  moveSpeed: "move speed",
  meleeDamage: "melee damage",
  rangedDamage: "ranged damage",
  attackSpeed: "attack speed",
  critChance: "crit chance",
  critMultiplier: "crit damage",
  dodgeCooldown: "dodge cooldown",
  rangedCooldown: "throw cooldown",
  pickupRadius: "pickup radius",
  armor: "damage reduction",
  tripleShotChance: "triple shot chance",
  burstShotChance: "burst shot chance",
};

/** Stats shown as percentages even when the modifier is flat. */
const PERCENT_STATS: ReadonlySet<StatModifier["stat"]> = new Set(["critChance", "armor", "tripleShotChance", "burstShotChance"]);

function formatModifier(modifier: StatModifier): string {
  const sign = modifier.value >= 0 ? "+" : "-";
  const magnitude = Math.abs(modifier.value);
  const asPercent = modifier.kind === "percent" || PERCENT_STATS.has(modifier.stat);
  const amount = asPercent ? `${Math.round(magnitude * 100)}%` : `${Math.round(magnitude * 10) / 10}`;
  const suffix = modifier.stat === "critMultiplier" && !asPercent ? "x" : "";
  return `${sign}${amount}${suffix} ${STAT_LABELS[modifier.stat]}`;
}

/** Human-readable lines: relic effect first, then stats. */
export function describeItem(item: ItemRoll): string[] {
  const base = itemBaseFor(item);
  if (base === undefined) return [];
  const lines = itemModifiers(item).map(formatModifier);
  if (base.slot === "relic") lines.unshift(base.describe(relicPower(item)));
  return lines;
}

export function salvageValue(item: ItemRoll): number {
  return BALANCE.loot.salvageSouls[item.rarity];
}

export function isItemSlot(value: string): value is ItemSlot {
  return ITEM_SLOTS.some((slot) => slot === value);
}
