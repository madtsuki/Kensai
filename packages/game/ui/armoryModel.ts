import type { Profile } from "../services/ApiService";
import { ITEM_SLOTS, type ItemSlot } from "../shared/loot/catalog";
import { itemName, rarityRank, type ItemInstance, type ItemRoll } from "../shared/loot/items";
import { isPurchasable, isUnlockOffered, UNLOCKS, type UnlockDefinition } from "../shared/meta";

/**
 * Phaser-free view model for the Armory scene and the profile page's inventory:
 * the paper doll (one slot per equipment piece), inventory filters and sorting,
 * and the unlock shop, so the game and the website show the same thing.
 */

export const ARMORY_TABS = ["inventory", "shop", "codex"] as const;
export type ArmoryTab = (typeof ARMORY_TABS)[number];

export const INVENTORY_FILTERS = ["all", ...ITEM_SLOTS] as const;
export type InventoryFilter = (typeof INVENTORY_FILTERS)[number];

export const INVENTORY_SORTS = ["slot", "level", "rarity"] as const;
export type InventorySort = (typeof INVENTORY_SORTS)[number];

export const INVENTORY_SORT_LABELS: Readonly<Record<InventorySort, string>> = { slot: "Slot", level: "Item level", rarity: "Rarity" };

export const INVENTORY_FILTER_LABELS: Readonly<Record<InventoryFilter, string>> = {
  all: "All",
  weapon: "Weapons",
  helmet: "Helmets",
  chest: "Chests",
  gloves: "Gloves",
  boots: "Boots",
  relic: "Relics",
};

export interface Page<T> {
  readonly items: readonly T[];
  /** Zero-based, clamped to the last page. */
  readonly page: number;
  readonly pageCount: number;
}

/** Slice a list into pages; an empty list is one empty page. */
export function paginate<T>(items: readonly T[], page: number, pageSize: number): Page<T> {
  const pageCount = Math.max(1, Math.ceil(items.length / pageSize));
  const clamped = Math.min(Math.max(0, page), pageCount - 1);
  return { items: items.slice(clamped * pageSize, (clamped + 1) * pageSize), page: clamped, pageCount };
}

const slotRank = (slot: ItemSlot): number => ITEM_SLOTS.indexOf(slot);

function compareBy(sort: InventorySort): (first: ItemInstance, second: ItemInstance) => number {
  const byLevel = (first: ItemInstance, second: ItemInstance): number => second.itemLevel - first.itemLevel;
  const byRarity = (first: ItemInstance, second: ItemInstance): number => rarityRank(second.rarity) - rarityRank(first.rarity);
  const bySlot = (first: ItemInstance, second: ItemInstance): number => slotRank(first.slot) - slotRank(second.slot);
  switch (sort) {
    case "slot":
      return (first, second) => bySlot(first, second) || byLevel(first, second) || byRarity(first, second);
    case "level":
      return (first, second) => byLevel(first, second) || byRarity(first, second) || bySlot(first, second);
    case "rarity":
      return (first, second) => byRarity(first, second) || byLevel(first, second) || bySlot(first, second);
    default: {
      const exhaustiveCheck: never = sort;
      throw new Error(`Unhandled inventory sort: ${String(exhaustiveCheck)}`);
    }
  }
}

/** Items in one slot (or all), sorted; ties fall back to the other keys. */
export function inventoryView(items: readonly ItemInstance[], filter: InventoryFilter, sort: InventorySort = "slot"): ItemInstance[] {
  return items.filter((item) => filter === "all" || item.slot === filter).sort(compareBy(sort));
}

/** How many owned items each filter shows. */
export function filterCounts(items: readonly ItemInstance[]): Record<InventoryFilter, number> {
  const counts: Record<InventoryFilter, number> = { all: items.length, weapon: 0, helmet: 0, chest: 0, gloves: 0, boots: 0, relic: 0 };
  for (const item of items) counts[item.slot] += 1;
  return counts;
}

export interface PaperDollSlot {
  readonly slot: ItemSlot;
  readonly item: ItemInstance | null;
}

/** Every slot with the owned item equipped in it, in paper-doll order. */
export function paperDoll(items: readonly ItemInstance[], equipped: Readonly<Record<ItemSlot, string | null>>): PaperDollSlot[] {
  return ITEM_SLOTS.map((slot) => ({ slot, item: items.find((item) => item.id === equipped[slot] && item.slot === slot) ?? null }));
}

/** The equipped items, empty slots left out. */
export function equippedItems(items: readonly ItemInstance[], equipped: Readonly<Record<ItemSlot, string | null>>): ItemInstance[] {
  return paperDoll(items, equipped)
    .map((entry) => entry.item)
    .filter((item) => item !== null);
}

/** Whether an item can go in a slot (drag and drop targets). */
export function fitsSlot(item: Pick<ItemInstance, "slot">, slot: ItemSlot): boolean {
  return item.slot === slot;
}

export type ShopEntryStatus = "owned" | "affordable" | "tooExpensive";

export interface ShopEntry {
  readonly unlock: UnlockDefinition;
  readonly status: ShopEntryStatus;
}

/** Every unlock souls can buy now (isUnlockOffered), with whether the player owns or can afford it. */
export function shopEntries(profile: Pick<Profile, "souls" | "unlocks">): ShopEntry[] {
  return UNLOCKS.filter((unlock) => isPurchasable(unlock) && isUnlockOffered(unlock)).map((unlock) => ({
    unlock,
    status: profile.unlocks.includes(unlock.id) ? "owned" : profile.souls >= unlock.cost ? "affordable" : "tooExpensive",
  }));
}

/** "Muramasa #3 / 10 · yours in 23h" for each Mythic on hold (Armory and profile page). */
export function heldMythicLines(held: readonly { readonly item: ItemRoll; readonly grantAt: string }[], now: number): string[] {
  return held.map((entry) => {
    const hours = Math.max(0, Math.ceil((Date.parse(entry.grantAt) - now) / (60 * 60 * 1000)));
    return `${itemName(entry.item)} · ${hours > 0 ? `yours in ${hours}h` : "yours on your next visit"}`;
  });
}

/** A leaderboard name with its markers: ◆ per owned Mythic (up to 3, then ◆N) and ♻ for a revive. */
export function boardName(entry: { readonly username: string; readonly mythics: number; readonly revived: boolean }): string {
  const badge = entry.mythics <= 0 ? "" : entry.mythics <= 3 ? ` ${"◆".repeat(entry.mythics)}` : ` ◆${entry.mythics}`;
  return `${entry.username}${badge}${entry.revived ? " ♻" : ""}`;
}
