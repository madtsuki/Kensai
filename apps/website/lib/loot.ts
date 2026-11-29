import { and, asc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";
import { playerItems, playerProfiles, type PlayerItem } from "@kensai/db/schema";
import { BALANCE } from "@kensai/game/content/balance";
import type { FloorDrops } from "@kensai/game/shared/loot/banked";
import { ITEM_SLOTS, mythicSupply } from "@kensai/game/shared/loot/catalog";
import { releaseOwnedCopy } from "@/lib/mythics";
import { EMPTY_LOADOUT, itemInstanceSchema, salvageValue, type ItemInstance, type ItemRoll, type Loadout } from "@kensai/game/shared/loot/items";

const requestedId = z.uuid().nullable().optional();

/** Item ids the client asks to equip at run start, one per slot; the server looks them up. */
export const loadoutRequestSchema = z
  .object({
    weapon: requestedId,
    helmet: requestedId,
    chest: requestedId,
    gloves: requestedId,
    boots: requestedId,
    relic: requestedId,
  })
  .default({});
export type LoadoutRequest = z.infer<typeof loadoutRequestSchema>;

export type LoadoutResult = { readonly ok: true; readonly loadout: Loadout } | { readonly ok: false; readonly reason: string };

/** Check each requested id is an owned item of that slot. Pure. */
export function resolveLoadout(request: LoadoutRequest, owned: readonly ItemInstance[]): LoadoutResult {
  const loadout: Loadout = { ...EMPTY_LOADOUT };
  for (const slot of ITEM_SLOTS) {
    const id = request[slot];
    if (id === null || id === undefined) continue;
    const item = owned.find((candidate) => candidate.id === id);
    if (item === undefined || item.slot !== slot) return { ok: false, reason: "Item not owned or in the wrong slot" };
    loadout[slot] = item;
  }
  return { ok: true, loadout };
}

/** Who can receive which loot. Guests get no Mythics (BALANCE.loot.guestLoot can widen this to all items). Pure. */
export function lootEligibility(user: { readonly isGuest: boolean }): { readonly items: boolean; readonly mythics: boolean } {
  if (!user.isGuest) return { items: true, mythics: true };
  const rule: string = BALANCE.loot.guestLoot;
  if (rule === "none") return { items: false, mythics: false };
  return { items: true, mythics: rule === "all" };
}

/** A stored row as the item the game and API use. Rows that no longer parse (an old base) are dropped. */
export function itemFromRow(row: PlayerItem): ItemInstance | null {
  const supply = row.mythicSerial === null ? null : mythicSupply(row.baseId);
  const parsed = itemInstanceSchema.safeParse({
    id: row.id,
    baseId: row.baseId,
    slot: row.slot,
    rarity: row.rarity,
    itemLevel: row.itemLevel,
    quality: row.quality,
    extras: row.extras,
    ...(row.mythicSerial !== null && supply !== null ? { mythic: { serial: row.mythicSerial, supply } } : {}),
  });
  return parsed.success ? parsed.data : null;
}

export async function loadItems(db: Database, userId: string): Promise<ItemInstance[]> {
  const rows = await db.select().from(playerItems).where(eq(playerItems.userId, userId)).orderBy(asc(playerItems.createdAt));
  return rows.map(itemFromRow).filter((item) => item !== null);
}

export async function loadLoadout(db: Database, userId: string, request: LoadoutRequest): Promise<LoadoutResult> {
  const ids = ITEM_SLOTS.map((slot) => request[slot]).filter((id) => typeof id === "string");
  if (ids.length === 0) return { ok: true, loadout: EMPTY_LOADOUT };
  const rows = await db
    .select()
    .from(playerItems)
    .where(and(eq(playerItems.userId, userId), inArray(playerItems.id, ids)));
  return resolveLoadout(request, rows.map(itemFromRow).filter((item) => item !== null));
}

export interface DropToGrant {
  readonly floor: number;
  readonly dropIndex: number;
  readonly item: ItemRoll;
}

export interface GrantPlan {
  readonly keep: readonly DropToGrant[];
  /** Over the inventory cap: turned into souls instead. */
  readonly salvaged: readonly DropToGrant[];
  readonly salvageSouls: number;
}

/**
 * Split banked drops into what fits the inventory and what is salvaged. Mythics
 * are left out: they are held, then granted outside the cap (lib/mythics.ts). Pure.
 */
export function planGrant(banked: readonly FloorDrops[], ownedCount: number, cap: number = BALANCE.loot.inventoryCap): GrantPlan {
  const all = banked
    .flatMap((floor) => floor.drops.map((item, dropIndex) => ({ floor: floor.floor, dropIndex, item })))
    .filter((drop) => drop.item.mythic === undefined && drop.item.rarity !== "mythic");
  const room = Math.max(0, cap - ownedCount);
  const keep = all.slice(0, room);
  const salvaged = all.slice(room);
  return { keep, salvaged, salvageSouls: salvaged.reduce((sum, drop) => sum + salvageValue(drop.item), 0) };
}

/**
 * Store a run's banked drops. Idempotent per (run, floor, drop): a retried
 * complete inserts nothing twice. Returns the items granted and salvage souls.
 */
export async function grantDrops(
  db: Database,
  userId: string,
  runId: string,
  banked: readonly FloorDrops[]
): Promise<{ readonly granted: ItemInstance[]; readonly salvageSouls: number }> {
  const [owned] = await db.select({ value: sql<number>`count(*)::int` }).from(playerItems).where(eq(playerItems.userId, userId));
  const plan = planGrant(banked, owned?.value ?? 0);
  let granted: ItemInstance[] = [];
  if (plan.keep.length > 0) {
    const rows = await db
      .insert(playerItems)
      .values(
        plan.keep.map((drop) => ({
          userId,
          runId,
          floor: drop.floor,
          dropIndex: drop.dropIndex,
          baseId: drop.item.baseId,
          slot: drop.item.slot,
          rarity: drop.item.rarity,
          itemLevel: drop.item.itemLevel,
          quality: drop.item.quality,
          extras: drop.item.extras,
        }))
      )
      .onConflictDoNothing()
      .returning();
    granted = rows.map(itemFromRow).filter((item) => item !== null);
  }
  return { granted, salvageSouls: plan.salvageSouls };
}

/** Delete an owned item for souls. Returns the souls gained, or null if the item isn't the player's. */
export async function salvageItem(db: Database, userId: string, itemId: string): Promise<number | null> {
  return db.transaction(async (transaction) => {
    const [deleted] = await transaction
      .delete(playerItems)
      .where(and(eq(playerItems.id, itemId), eq(playerItems.userId, userId)))
      .returning();
    if (!deleted) return null;
    // A Mythic goes back into the supply for someone else to find.
    if (deleted.mythicSerial !== null) {
      await releaseOwnedCopy(transaction, { userId, mythicId: deleted.baseId, serial: deleted.mythicSerial, kind: "salvaged" });
    }
    const item = itemFromRow(deleted);
    const souls = item === null ? 0 : salvageValue(item);
    await transaction
      .update(playerProfiles)
      .set({ souls: sql`${playerProfiles.souls} + ${souls}`, updatedAt: new Date() })
      .where(eq(playerProfiles.userId, userId));
    return souls;
  });
}
