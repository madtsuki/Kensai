import { eq, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { playerProfiles } from "@kensai/db/schema";
import { EMPTY_EQUIPPED, sanitizeLoadouts, type HeroLoadouts, type LoadoutSlotRequest } from "@kensai/game/shared/loot/loadouts";
import { loadItems } from "@/lib/loot";
import { ensureProfile } from "@/lib/profiles";

/**
 * Gear per hero for its next standard run (`player_profiles.loadouts`). The
 * stored copy may name items since salvaged or revoked: every read goes
 * through `sanitizeLoadouts` against the items owned now.
 */

/** The stored loadouts, cleaned against the items owned now. */
export async function loadLoadouts(db: Database, userId: string): Promise<HeroLoadouts> {
  const [profile, items] = await Promise.all([ensureProfile(db, userId), loadItems(db, userId)]);
  return sanitizeLoadouts(profile.loadouts, items);
}

export type SaveSlotResult = { readonly ok: true; readonly loadouts: HeroLoadouts } | { readonly ok: false; readonly reason: string };

/**
 * Put an owned item in one slot of a hero's loadout (or empty it). Only that
 * slot changes, in one statement, so changes from two tabs never undo each other.
 */
export async function saveLoadoutSlot(db: Database, userId: string, request: LoadoutSlotRequest): Promise<SaveSlotResult> {
  const { heroId, slot, itemId } = request;
  if (itemId !== null) {
    const items = await loadItems(db, userId);
    const item = items.find((candidate) => candidate.id === itemId);
    if (item === undefined) return { ok: false, reason: "Item not found" };
    if (item.slot !== slot) return { ok: false, reason: `That item goes in the ${item.slot} slot` };
  }
  await ensureProfile(db, userId);
  // heroId is a playable hero id (checked by the request schema), safe as a jsonb path.
  await db
    .update(playerProfiles)
    .set({
      loadouts: sql`jsonb_set(${playerProfiles.loadouts}, ${`{${heroId}}`}::text[], coalesce(${playerProfiles.loadouts} -> ${heroId}, ${JSON.stringify(EMPTY_EQUIPPED)}::jsonb) || ${JSON.stringify({ [slot]: itemId })}::jsonb)`,
      updatedAt: new Date(),
    })
    .where(eq(playerProfiles.userId, userId));
  return { ok: true, loadouts: await loadLoadouts(db, userId) };
}

/**
 * A device's loadouts fill the stored copy only while it is empty (`{}`, never
 * synced): the first device to sync wins, later ones take its copy. Returns
 * the stored loadouts after the attempt.
 */
export async function seedLoadouts(db: Database, userId: string, loadouts: HeroLoadouts): Promise<HeroLoadouts> {
  const [, items] = await Promise.all([ensureProfile(db, userId), loadItems(db, userId)]);
  const clean = sanitizeLoadouts(loadouts, items);
  if (Object.keys(clean).length > 0) {
    await db
      .update(playerProfiles)
      .set({ loadouts: clean, updatedAt: new Date() })
      .where(sql`${playerProfiles.userId} = ${userId} AND ${playerProfiles.loadouts} = '{}'::jsonb`);
  }
  return loadLoadouts(db, userId);
}
