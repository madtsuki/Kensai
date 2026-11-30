import { RARITIES, type Rarity } from "../../content/augments";
import { BALANCE } from "../../content/balance";
import { ITEM_SLOTS, regularBasesFor, type ItemBase } from "./catalog";
import { mythicChanceAt, mythicsAt, signatureUniques, uniquesAt, type DropContext } from "./dropTable";
import type { ItemRarity } from "./items";
import { getTier } from "./tiers";

/**
 * Exact odds of the drop rolls in rollDrops.ts (`rollItem`), for the admin
 * item table. Keys are `<baseId>:<rarity>`. Mythics count as dropping whenever
 * they are rolled (a copy is free); their legendary fallback is left out.
 */
export function dropOddsKey(baseId: string, rarity: ItemRarity): string {
  return `${baseId}:${rarity}`;
}

/** Rarities a drop at this source rolls from: bosses never drop common. */
export function dropRarities(context: DropContext): readonly Rarity[] {
  return context.source.startsWith("boss:") ? RARITIES.filter((rarity) => rarity !== "common") : RARITIES;
}

function addWeighted(odds: Map<string, number>, bases: readonly ItemBase[], rarity: ItemRarity, chance: number): void {
  const total = bases.reduce((sum, base) => sum + (base.unique?.weight ?? 1), 0);
  if (total <= 0) return;
  for (const base of bases) {
    const key = dropOddsKey(base.id, rarity);
    odds.set(key, (odds.get(key) ?? 0) + (chance * (base.unique?.weight ?? 1)) / total);
  }
}

/** Chance of each base and rarity for one item that drops at a spot. Sums to 1. */
export function singleDropOdds(context: DropContext): Map<string, number> {
  const odds = new Map<string, number>();
  const mythics = mythicsAt(context);
  const mythicChance = mythics.length > 0 ? mythicChanceAt(context) : 0;
  addWeighted(odds, mythics, "mythic", mythicChance);

  let ordinary = 1 - mythicChance;
  const signatures = signatureUniques(context);
  if (signatures.length > 0) {
    addWeighted(odds, signatures, "legendary", ordinary * BALANCE.loot.bossSignatureChance);
    ordinary *= 1 - BALANCE.loot.bossSignatureChance;
  }

  const rarities = dropRarities(context);
  const weights = getTier(context.tier).rarityWeights;
  const totalWeight = rarities.reduce((sum, rarity) => sum + weights[rarity], 0);
  const uniques = uniquesAt(context);
  for (const rarity of rarities) {
    let chance = totalWeight === 0 ? 0 : (ordinary * weights[rarity]) / totalWeight;
    if (rarity === "legendary" && uniques.length > 0) {
      addWeighted(odds, uniques, "legendary", chance * BALANCE.loot.uniqueShare);
      chance *= 1 - BALANCE.loot.uniqueShare;
    }
    for (const slot of ITEM_SLOTS) {
      const bases = regularBasesFor(slot);
      for (const base of bases) {
        const key = dropOddsKey(base.id, rarity);
        odds.set(key, (odds.get(key) ?? 0) + chance / ITEM_SLOTS.length / bases.length);
      }
    }
  }
  return odds;
}

/** Items one enemy (enemy, elite) or one boss kill drops at a spot. */
export function dropsPerKill(context: DropContext): number {
  if (context.source === "enemy") return BALANCE.loot.enemyDropChance;
  if (context.source === "elite") return BALANCE.loot.eliteDropChance;
  return BALANCE.loot.bossDrops;
}

/**
 * Chance that one kill at a spot drops this base at this rarity: the enemy's
 * carry chance times the item's share, or for a boss (several drops) the chance
 * that at least one of its drops is it.
 */
export function killDropChance(context: DropContext, baseId: string, rarity: ItemRarity): number {
  const share = singleDropOdds(context).get(dropOddsKey(baseId, rarity)) ?? 0;
  const drops = dropsPerKill(context);
  if (!context.source.startsWith("boss:")) return drops * share;
  return 1 - (1 - share) ** drops;
}
