import { z } from "zod";
import { MAX_FLOOR } from "../dungeon/floors";
import { ITEM_SLOTS, type ItemSlot } from "./catalog";
import type { FloorDrops } from "./banked";
import type { ItemInstance, Loadout } from "./items";

/**
 * Changing gear during a run (the Armory from the pause menu). A run can wear
 * items the player owns and the drops of floors it has banked (boss cleared):
 * those are granted on submit as usual, but can be worn for the rest of the run.
 * The server checks each change (`POST /api/runs/:id/equip`).
 */

const BANKED_PREFIX = "run:";

/** Id of a banked drop while the run lasts (granted items get a real id on submit). */
export function bankedItemId(floor: number, index: number): string {
  return `${BANKED_PREFIX}${floor}:${index}`;
}

export function isBankedItemId(id: string): boolean {
  return id.startsWith(BANKED_PREFIX);
}

/** Every banked drop of the run as an item it can wear, floor by floor. */
export function bankedRunItems(floors: readonly FloorDrops[]): ItemInstance[] {
  return floors.flatMap((floor) => floor.drops.map((drop, index) => ({ ...drop, id: bankedItemId(floor.floor, index) })));
}

export const runEquipRequestSchema = z.object({
  slot: z.enum(ITEM_SLOTS),
  /** null takes the slot's item off. */
  item: z.union([
    z.null(),
    z.object({ kind: z.literal("owned"), id: z.uuid() }),
    z.object({ kind: z.literal("banked"), floor: z.number().int().min(1).max(MAX_FLOOR), index: z.number().int().min(0).max(500) }),
  ]),
});
export type RunEquipRequest = z.infer<typeof runEquipRequestSchema>;

/** The request that puts `item` (owned or banked) in `slot`, or takes the slot's item off. */
export function runEquipRequest(slot: ItemSlot, item: ItemInstance | null): RunEquipRequest {
  if (item === null) return { slot, item: null };
  const banked = /^run:(\d+):(\d+)$/.exec(item.id);
  if (banked === null) return { slot, item: { kind: "owned", id: item.id } };
  return { slot, item: { kind: "banked", floor: Number(banked[1]), index: Number(banked[2]) } };
}

/** The loadout with one slot changed. */
export function withSlot(loadout: Loadout, slot: ItemSlot, item: ItemInstance | null): Loadout {
  return { ...loadout, [slot]: item };
}
