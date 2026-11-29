import { BALANCE } from "../../content/balance";
import { getBoss } from "../../content/bosses";
import { MAX_FLOOR } from "../dungeon/floors";
import { ITEM_BASES, type DropSource, type ItemBase } from "./catalog";
import { itemBaseFor, type ItemRoll } from "./items";
import { getTier } from "./tiers";

/**
 * The curated drop table: which bases can drop at a spot (difficulty tier,
 * floor and source) and at which item levels. Regular bases drop anywhere;
 * named uniques only where their rules allow. Phaser-free, shared with the API.
 */
export interface DropContext {
  readonly tier: number;
  readonly floor: number;
  readonly source: DropSource;
}

/** Whether a unique's rules allow it at this spot. */
export function uniqueDropsAt(base: ItemBase, context: DropContext): boolean {
  const rules = base.unique;
  if (rules === undefined) return false;
  if (context.tier < rules.minTier || context.floor < rules.minFloor) return false;
  return rules.sources.some((source) => source === context.source || (source === "enemy" && context.source === "elite"));
}

/** Named uniques (Mythics excluded) that can drop at a spot. */
export function uniquesAt(context: DropContext): ItemBase[] {
  return ITEM_BASES.filter((base) => base.unique?.supply === undefined && uniqueDropsAt(base, context));
}

/** Mythics whose rules allow them at a spot (supply is the server's business). */
export function mythicsAt(context: DropContext): ItemBase[] {
  return ITEM_BASES.filter((base) => base.unique?.supply !== undefined && uniqueDropsAt(base, context));
}

/** Chance a drop at this spot is a Mythic. */
export function mythicChanceAt(context: DropContext): number {
  const chances = BALANCE.loot.mythicChance;
  if (context.source === "enemy") return chances.enemy;
  if (context.source === "elite") return chances.elite;
  return chances.boss;
}

/** The boss's own uniques (its signature drops), for a boss source. */
export function signatureUniques(context: DropContext): ItemBase[] {
  if (!context.source.startsWith("boss:")) return [];
  return uniquesAt(context).filter((base) => base.unique?.sources.includes(context.source) === true);
}

/** How deep a floor is, 0 on floor 1 to 1 on the last floor. */
export function floorDepth(floor: number): number {
  return Math.min(1, Math.max(0, (floor - 1) / (MAX_FLOOR - 1)));
}

/**
 * Item levels that can drop at a spot. Within a tier's range, deeper floors
 * roll higher: floor 1 drops the lower half, the last floor the upper half.
 */
export function itemLevelRange(tier: number, floor: number): { readonly min: number; readonly max: number } {
  const definition = getTier(tier);
  const span = definition.itemLevelMax - definition.itemLevelMin;
  const depth = floorDepth(floor) * BALANCE.loot.depthLevelShift;
  const min = Math.round(definition.itemLevelMin + span * depth);
  const max = Math.round(definition.itemLevelMin + span * (1 - BALANCE.loot.depthLevelShift + depth));
  return { min, max: Math.max(min, max) };
}

function sourceLabel(source: DropSource): string {
  if (source === "enemy") return "any enemy";
  if (source === "elite") return "elite rooms";
  const bossId = source.slice("boss:".length);
  return getBoss(bossId)?.name ?? "a boss";
}

/** "Drops from: Red Samurai" or "Drops from: any enemy, floor 4+" for a named unique. */
export function uniqueSourceText(base: ItemBase): string | null {
  const rules = base.unique;
  if (rules === undefined) return null;
  const where = rules.sources.includes("enemy") ? ["any enemy"] : rules.sources.map(sourceLabel);
  const limits = [rules.minFloor > 1 ? `floor ${rules.minFloor}+` : null, rules.minTier > 1 ? `tier ${rules.minTier}+` : null].filter(
    (limit) => limit !== null
  );
  return `Drops from: ${[...where, ...limits].join(", ")}`;
}

/** Extra lines for a named unique (its flavor and where it drops); none for regular items. */
export function itemLore(item: ItemRoll): string[] {
  const base = itemBaseFor(item);
  if (base?.unique === undefined) return [];
  const source = uniqueSourceText(base);
  return source === null ? [`"${base.unique.flavor}"`] : [`"${base.unique.flavor}"`, source];
}
