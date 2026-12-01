import { z } from "zod";
import { RARITIES } from "./rarity";
import { BALANCE } from "../../content/balance";
import type { StatModifier } from "../../core/stats";
import {
  EXTRA_LINES,
  EXTRA_LINE_IDS,
  ITEM_SLOTS,
  getItemBase,
  itemEffectOf,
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

/** Item rarities: common to legendary plus Mythic (fixed supply, numbered copies). */
export const ITEM_RARITIES = [...RARITIES, "mythic"] as const;
export type ItemRarity = (typeof ITEM_RARITIES)[number];

/** A Mythic copy's number and the Mythic's supply ("#3 / 10"). */
export const mythicCopySchema = z.object({
  serial: z.number().int().min(1).max(10_000),
  supply: z.number().int().min(1).max(10_000),
});
export type MythicCopy = z.infer<typeof mythicCopySchema>;

export const itemRollSchema = z.object({
  baseId: z.string().min(1).max(40),
  slot: z.enum(ITEM_SLOTS),
  rarity: z.enum(ITEM_RARITIES),
  itemLevel: z.number().int().min(1).max(MAX_ITEM_LEVEL),
  /** Quality of the base lines and relic power. */
  quality: qualitySchema,
  extras: z
    .array(z.object({ line: z.enum(EXTRA_LINE_IDS), quality: qualitySchema }))
    .max(4),
  /** Set on a Mythic once a copy is reserved or owned. */
  mythic: mythicCopySchema.optional(),
});
export type ItemRoll = z.infer<typeof itemRollSchema>;

export const itemInstanceSchema = itemRollSchema.extend({ id: z.string().min(1).max(64) });
export type ItemInstance = z.infer<typeof itemInstanceSchema>;

const equippedItem = itemInstanceSchema.nullable().default(null);

/** A run's equipped items, one per slot, snapshotted on the server at run start. Missing slots (older runs) are empty. */
export const loadoutSchema = z.object({
  weapon: equippedItem,
  helmet: equippedItem,
  chest: equippedItem,
  gloves: equippedItem,
  boots: equippedItem,
  relic: equippedItem,
}) satisfies z.ZodType<Record<ItemSlot, ItemInstance | null>>;
export type Loadout = z.infer<typeof loadoutSchema>;

export const EMPTY_LOADOUT: Loadout = { weapon: null, helmet: null, chest: null, gloves: null, boots: null, relic: null };

/** The loadout's items, in slot order, empty slots left out. */
export function loadoutItems(loadout: Loadout): ItemInstance[] {
  return ITEM_SLOTS.map((slot) => loadout[slot]).filter((item) => item !== null);
}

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

/** Strength of an item's effect (relics, uniques): about 1 at item level 100, common, average quality. */
export function relicPower(item: ItemRoll): number {
  const value =
    (item.itemLevel / BALANCE.loot.levelsPerTier) * BALANCE.loot.rarityPower[item.rarity] * qualityFactor(item.quality);
  return Math.round(value * 100) / 100;
}

/** Modifiers from every equipped item. */
export function loadoutModifiers(loadout: Loadout): StatModifier[] {
  return loadoutItems(loadout).flatMap((item) => itemModifiers(item));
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

const RARITY_LABELS: Readonly<Record<ItemRarity, string>> = {
  common: "Common",
  rare: "Rare",
  epic: "Epic",
  legendary: "Legendary",
  mythic: "Mythic",
};

export function rarityLabel(rarity: ItemRarity): string {
  return RARITY_LABELS[rarity];
}

/** Higher is rarer (sorting, "best drop"). */
export function rarityRank(rarity: ItemRarity): number {
  return ITEM_RARITIES.indexOf(rarity);
}

/** "#3 / 10" for a Mythic copy. */
export function mythicSerialText(copy: MythicCopy): string {
  return `#${copy.serial} / ${copy.supply}`;
}

/** "Rare Katana"; a named unique goes by its own name ("Kagemaru"), a Mythic adds its serial ("Muramasa #3 / 10"). */
export function itemName(item: ItemRoll): string {
  const base = itemBaseFor(item);
  if (base?.unique !== undefined) return item.mythic === undefined ? base.name : `${base.name} ${mythicSerialText(item.mythic)}`;
  return `${RARITY_LABELS[item.rarity]} ${base?.name ?? "Unknown item"}`;
}

/** A named unique's flavor text, if the item is one. */
export function itemFlavor(item: ItemRoll): string | null {
  return itemBaseFor(item)?.unique?.flavor ?? null;
}

/** Whether the item is a named unique. */
export function isUniqueItem(item: ItemRoll): boolean {
  return itemBaseFor(item)?.unique !== undefined;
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

/** Human-readable lines: the effect first (relics, uniques), then stats. */
export function describeItem(item: ItemRoll): string[] {
  const base = itemBaseFor(item);
  if (base === undefined) return [];
  const lines = itemModifiers(item).map(formatModifier);
  const effect = itemEffectOf(base);
  if (effect !== undefined) lines.unshift(effect.describe(relicPower(item)));
  return lines;
}

/**
 * Every equipped item's stats added up per stat and kind, as display lines
 * (e.g. "+18% damage reduction"), plus each equipped relic's effect.
 */
export function describeLoadout(items: readonly ItemRoll[]): string[] {
  const totals = new Map<string, StatModifier>();
  const effects: string[] = [];
  for (const item of items) {
    const base = itemBaseFor(item);
    const effect = base === undefined ? undefined : itemEffectOf(base);
    if (effect !== undefined) effects.push(effect.describe(relicPower(item)));
    for (const modifier of itemModifiers(item)) {
      const key = `${modifier.stat}:${modifier.kind}`;
      const current = totals.get(key);
      totals.set(key, { ...modifier, value: (current?.value ?? 0) + modifier.value, source: "loadout" });
    }
  }
  const lines = [...totals.values()].filter((modifier) => Math.abs(modifier.value) > 1e-9).map(formatModifier);
  return [...lines, ...effects];
}

/** The item's effect line (relics, uniques), or null when it has none. */
export function itemEffectLine(item: ItemRoll): string | null {
  const base = itemBaseFor(item);
  const effect = base === undefined ? undefined : itemEffectOf(base);
  return effect === undefined ? null : effect.describe(relicPower(item));
}

/** Stats where a lower value is the better one. */
const LOWER_IS_BETTER: ReadonlySet<StatModifier["stat"]> = new Set(["dodgeCooldown", "rangedCooldown"]);

export interface StatChange {
  /** "+1.2 melee damage": what swapping in the item changes. */
  readonly line: string;
  readonly better: boolean;
}

/** Stats summed per stat and kind. */
function statTotals(item: ItemRoll | null): Map<string, StatModifier> {
  const totals = new Map<string, StatModifier>();
  if (item === null) return totals;
  for (const modifier of itemModifiers(item)) {
    const key = `${modifier.stat}:${modifier.kind}`;
    totals.set(key, { ...modifier, value: (totals.get(key)?.value ?? 0) + modifier.value });
  }
  return totals;
}

/**
 * What wearing `candidate` instead of `equipped` (null: an empty slot) does to
 * each stat, gains first. Stats that don't change are left out.
 */
export function compareItems(candidate: ItemRoll, equipped: ItemRoll | null): StatChange[] {
  const gained = statTotals(candidate);
  const lost = statTotals(equipped);
  const changes: StatChange[] = [];
  for (const key of new Set([...gained.keys(), ...lost.keys()])) {
    const modifier = gained.get(key) ?? lost.get(key);
    if (modifier === undefined) continue;
    const delta = (gained.get(key)?.value ?? 0) - (lost.get(key)?.value ?? 0);
    if (Math.abs(delta) < 1e-9) continue;
    const change = formatModifier({ ...modifier, value: delta });
    // Rounded to nothing ("+0% crit chance"): not worth a line.
    if (/^[+-]0(%|x)? /.test(change)) continue;
    changes.push({ line: change, better: LOWER_IS_BETTER.has(modifier.stat) ? delta < 0 : delta > 0 });
  }
  return changes.sort((first, second) => Number(second.better) - Number(first.better));
}

export function salvageValue(item: ItemRoll): number {
  return BALANCE.loot.salvageSouls[item.rarity];
}

export function isItemSlot(value: string): value is ItemSlot {
  return ITEM_SLOTS.some((slot) => slot === value);
}
