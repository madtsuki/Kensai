import { z } from "zod";
import { createRng, type Rng } from "../../core/rng";
import { RARITIES, type Rarity } from "../../content/augments";
import { BALANCE } from "../../content/balance";
import { isBossId } from "../../content/bosses";
import type { FloorPlan, RoomPlan } from "../dungeon/types";
import { EXTRA_LINES, EXTRA_LINE_IDS, ITEM_SLOTS, itemBasesFor, type ItemBase } from "./catalog";
import { itemRollSchema, type ItemRoll } from "./items";
import { getTier } from "./tiers";

/**
 * Server-side drop rolls. The seed is derived on the server from the run's
 * stored seed (apps/website/lib/runSeeds.ts `lootSeedFor`) and never sent to the
 * client, so drops can't be predicted. The same inputs always give the same
 * drops: the checkpoint route reveals a room's drops when the room is entered
 * (so the item falls from the enemy carrying it), previews a floor's drops on
 * its boss clear, and the complete route rolls them again to grant them.
 */

/** An item carried by one planned enemy: wave index and position in the wave. */
export const roomDropSchema = z.object({
  wave: z.number().int().min(0).max(50),
  slot: z.number().int().min(0).max(50),
  item: itemRollSchema,
});
export type RoomDrop = z.infer<typeof roomDropSchema>;

export interface RoomDropInput {
  /** Per run and floor; secret. */
  readonly lootSeed: string;
  readonly tier: number;
  readonly room: RoomPlan;
}

export interface FloorDropInput {
  readonly lootSeed: string;
  readonly tier: number;
  readonly plan: FloorPlan;
  /** Rooms cleared on this floor. Order doesn't matter; rooms without enemies drop nothing. */
  readonly clearedRoomIds: readonly string[];
}

const BOSS_RARITIES: readonly Rarity[] = RARITIES.filter((rarity) => rarity !== "common");

function roundQuality(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function rollItem(rng: Rng, tier: number, rarities: readonly Rarity[]): ItemRoll {
  const definition = getTier(tier);
  const rarity = rng.weighted(rarities, (candidate) => definition.rarityWeights[candidate]);
  // Slot first, so every slot drops as often however many bases it has.
  const base: ItemBase = rng.pick(itemBasesFor(rng.pick(ITEM_SLOTS)));
  const itemLevel = rng.int(definition.itemLevelMin, definition.itemLevelMax);
  const quality = roundQuality(rng.next());
  const baseStats = new Set(base.lines.map((line) => line.stat));
  const candidates = EXTRA_LINE_IDS.filter((id) => !baseStats.has(EXTRA_LINES[id].stat));
  const extras = rng
    .shuffle(candidates)
    .slice(0, BALANCE.loot.extraLines[rarity])
    .map((line) => ({ line, quality: roundQuality(rng.next()) }));
  return { baseId: base.id, slot: base.slot, rarity, itemLevel, quality, extras };
}

/**
 * Items a room's enemies carry. Every planned enemy has a small chance
 * (higher in elite rooms); the floor boss always drops, never common.
 * Each room has its own stream, so rooms can be rolled in any order.
 */
export function rollRoomDrops(input: RoomDropInput): RoomDrop[] {
  const rng = createRng(`${input.lootSeed}:${input.room.id}`);
  const { enemyDropChance, eliteDropChance, bossDrops } = BALANCE.loot;
  const drops: RoomDrop[] = [];
  input.room.waves.forEach((wave, waveIndex) => {
    wave.forEach((enemyId, slot) => {
      if (input.room.type === "boss" && waveIndex === 0 && isBossId(enemyId)) {
        for (let index = 0; index < bossDrops; index += 1) {
          drops.push({ wave: waveIndex, slot, item: rollItem(rng, input.tier, BOSS_RARITIES) });
        }
        return;
      }
      const chance = input.room.type === "elite" ? eliteDropChance : enemyDropChance;
      if (rng.chance(chance)) drops.push({ wave: waveIndex, slot, item: rollItem(rng, input.tier, RARITIES) });
    });
  });
  return drops;
}

/** Every item a floor drops: the drops of each cleared room, rooms in id order. */
export function rollFloorDrops(input: FloorDropInput): ItemRoll[] {
  const cleared = new Set(input.clearedRoomIds);
  return input.plan.rooms
    .filter((room) => cleared.has(room.id))
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
    .flatMap((room) => rollRoomDrops({ lootSeed: input.lootSeed, tier: input.tier, room }).map((drop) => drop.item));
}
