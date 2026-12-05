import { z } from "zod";
import { V1_HERO_IDS } from "../../content/heroes";
import { ITEM_SLOTS, type ItemSlot } from "./catalog";
import type { ItemInstance } from "./items";

/**
 * Gear chosen per hero for its next standard run: heroId -> slot -> owned item
 * id. Stored on the device (MetaState) and on the server
 * (`player_profiles.loadouts`), shared by the game, the API and the DB schema.
 * One item can sit in several heroes' loadouts: a run copies its items.
 */

/** Item ids are uuids; the bound keeps a forged body from carrying huge strings. */
const equippedId = z.string().max(64).nullable().default(null);

export const equippedIdsSchema = z.object({
  weapon: equippedId,
  helmet: equippedId,
  chest: equippedId,
  gloves: equippedId,
  boots: equippedId,
  relic: equippedId,
});

export type EquippedIds = z.infer<typeof equippedIdsSchema>;

export const heroLoadoutsSchema = z.record(z.string(), equippedIdsSchema);

export type HeroLoadouts = z.infer<typeof heroLoadoutsSchema>;

/** No item in any slot. */
export const EMPTY_EQUIPPED: Readonly<EquippedIds> = {
  weapon: null,
  helmet: null,
  chest: null,
  gloves: null,
  boots: null,
  relic: null,
};

export function isPlayableHeroId(heroId: string): boolean {
  return V1_HERO_IDS.some((candidate) => candidate === heroId);
}

/**
 * Only playable heroes, and in each slot only an owned item that fits it;
 * anything else is emptied. Heroes left with nothing equipped are kept (an
 * emptied loadout is still a choice the player made).
 */
export function sanitizeLoadouts(loadouts: HeroLoadouts, owned: readonly Pick<ItemInstance, "id" | "slot">[]): HeroLoadouts {
  const fits = (slot: ItemSlot, id: string | null): string | null => (id !== null && owned.some((item) => item.id === id && item.slot === slot) ? id : null);
  const result: HeroLoadouts = {};
  for (const [heroId, current] of Object.entries(loadouts)) {
    if (!isPlayableHeroId(heroId)) continue;
    const equipped = { ...EMPTY_EQUIPPED };
    for (const slot of ITEM_SLOTS) equipped[slot] = fits(slot, current[slot]);
    result[heroId] = equipped;
  }
  return result;
}

/** A hero's loadout with one slot changed. */
export function withSlot(loadouts: HeroLoadouts, heroId: string, slot: ItemSlot, itemId: string | null): HeroLoadouts {
  return { ...loadouts, [heroId]: { ...(loadouts[heroId] ?? EMPTY_EQUIPPED), [slot]: itemId } };
}

/** One slot change as the client sends it (PATCH /api/profile/loadout). */
export const loadoutSlotRequestSchema = z.object({
  heroId: z.string().refine(isPlayableHeroId, "Unknown hero"),
  slot: z.enum(ITEM_SLOTS),
  itemId: z.uuid().nullable(),
});

export type LoadoutSlotRequest = z.infer<typeof loadoutSlotRequestSchema>;

/** The device's loadouts, sent once to fill an empty server copy (PUT /api/profile/loadout). */
/** A device has a loadout for at most a few heroes; more keys than this is not a real client. */
const MAX_SEEDED_LOADOUTS = 16;

export const loadoutSeedRequestSchema = z.object({
  loadouts: heroLoadoutsSchema.refine((loadouts) => Object.keys(loadouts).length <= MAX_SEEDED_LOADOUTS, "Too many loadouts"),
});

export const loadoutsResponseSchema = z.object({ loadouts: heroLoadoutsSchema });
