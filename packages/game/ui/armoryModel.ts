import type { Profile } from "../services/ApiService";
import type { ItemSlot } from "../shared/loot/catalog";
import type { ItemInstance } from "../shared/loot/items";
import { MEDAL_IDS, MEDALS, medalCount, type MedalId, type MedalRarity } from "../shared/medals";
import { isPurchasable, requirementLabel, UNLOCKS, type UnlockDefinition } from "../shared/meta";

/**
 * Phaser-free view model for the Armory scene: the same inventory, unlock shop
 * and medal views as the profile page, so both stay in step.
 */

export const ARMORY_TABS = ["inventory", "shop", "medals"] as const;
export type ArmoryTab = (typeof ARMORY_TABS)[number];

export const INVENTORY_FILTERS = ["all", "weapon", "relic"] as const;
export type InventoryFilter = (typeof INVENTORY_FILTERS)[number];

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

/** Items in one slot (or all), weapons before relics, highest item level first. */
export function inventoryView(items: readonly ItemInstance[], filter: InventoryFilter): ItemInstance[] {
  const slotOrder: Readonly<Record<ItemSlot, number>> = { weapon: 0, relic: 1 };
  return items
    .filter((item) => filter === "all" || item.slot === filter)
    .sort((first, second) => slotOrder[first.slot] - slotOrder[second.slot] || second.itemLevel - first.itemLevel);
}

export type ShopEntryStatus = "owned" | "affordable" | "tooExpensive";

export interface ShopEntry {
  readonly unlock: UnlockDefinition;
  readonly status: ShopEntryStatus;
}

/** Every unlock souls can buy, with whether the player owns or can afford it. */
export function shopEntries(profile: Pick<Profile, "souls" | "unlocks">): ShopEntry[] {
  return UNLOCKS.filter(isPurchasable).map((unlock) => ({
    unlock,
    status: profile.unlocks.includes(unlock.id) ? "owned" : profile.souls >= unlock.cost ? "affordable" : "tooExpensive",
  }));
}

export interface MedalTotal {
  readonly id: MedalId;
  readonly name: string;
  readonly description: string;
  readonly rarity: MedalRarity;
  readonly count: number;
}

export function medalTotals(profile: Pick<Profile, "medalTotals">): MedalTotal[] {
  return MEDAL_IDS.map((id) => ({ ...MEDALS[id], count: medalCount(profile.medalTotals, id) }));
}

export type ExclusiveStatus =
  | { readonly kind: "owned" }
  | { readonly kind: "pending"; readonly grantAt: string }
  | { readonly kind: "progress"; readonly label: string; readonly progress: number; readonly needed: number };

export interface ExclusiveEntry {
  readonly unlock: UnlockDefinition;
  readonly status: ExclusiveStatus;
}

/** Medal-earned unlocks: owned, on hold until their grant time, or progress toward the requirement. */
export function exclusiveEntries(profile: Pick<Profile, "unlocks" | "medalTotals" | "pendingRewards">): ExclusiveEntry[] {
  return UNLOCKS.filter((unlock) => !isPurchasable(unlock)).map((unlock): ExclusiveEntry => {
    if (profile.unlocks.includes(unlock.id)) return { unlock, status: { kind: "owned" } };
    const pending = profile.pendingRewards.find((reward) => reward.unlockId === unlock.id);
    if (pending !== undefined) return { unlock, status: { kind: "pending", grantAt: pending.grantAt } };
    const requirement = unlock.requirement;
    const needed = requirement?.count ?? 0;
    const progress = requirement === undefined ? 0 : Math.min(medalCount(profile.medalTotals, requirement.medal), needed);
    return { unlock, status: { kind: "progress", label: requirementLabel(unlock) ?? "", progress, needed } };
  });
}
