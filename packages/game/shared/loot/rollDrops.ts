import { z } from "zod";
import { createRng, type Rng } from "../../core/rng";
import { RARITIES, type Rarity } from "../../content/augments";
import { BALANCE } from "../../content/balance";
import { isBossId } from "../../content/bosses";
import type { FloorPlan, RoomPlan } from "../dungeon/types";
import { EXTRA_LINES, EXTRA_LINE_IDS, ITEM_SLOTS, regularBasesFor, type DropSource, type ItemBase } from "./catalog";
import { itemLevelRange, signatureUniques, uniquesAt, type DropContext } from "./dropTable";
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
  readonly floor: number;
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

function pickWeighted(rng: Rng, bases: readonly ItemBase[]): ItemBase | undefined {
  if (bases.length === 0) return undefined;
  return rng.weighted(bases, (base) => base.unique?.weight ?? 1);
}

/** A named unique: always legendary, its own lines only, quality rolled. */
function rollUnique(rng: Rng, base: ItemBase, context: DropContext): ItemRoll {
  const levels = itemLevelRange(context.tier, context.floor);
  const itemLevel = rng.int(levels.min, levels.max);
  return { baseId: base.id, slot: base.slot, rarity: "legendary", itemLevel, quality: roundQuality(rng.next()), extras: [] };
}

/**
 * One drop. A boss first tries its signature uniques; a legendary roll may
 * become a unique that can drop here; anything else is a regular base, slot
 * first so every slot drops as often however many bases it has.
 */
function rollItem(rng: Rng, context: DropContext, rarities: readonly Rarity[]): ItemRoll {
  const definition = getTier(context.tier);
  const signature = rng.chance(BALANCE.loot.bossSignatureChance) ? pickWeighted(rng, signatureUniques(context)) : undefined;
  if (signature !== undefined) return rollUnique(rng, signature, context);
  const rarity = rng.weighted(rarities, (candidate) => definition.rarityWeights[candidate]);
  if (rarity === "legendary" && rng.chance(BALANCE.loot.uniqueShare)) {
    const unique = pickWeighted(rng, uniquesAt(context));
    if (unique !== undefined) return rollUnique(rng, unique, context);
  }
  const base: ItemBase = rng.pick(regularBasesFor(rng.pick(ITEM_SLOTS)));
  const levels = itemLevelRange(context.tier, context.floor);
  const itemLevel = rng.int(levels.min, levels.max);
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
  const at = (source: DropSource): DropContext => ({ tier: input.tier, floor: input.floor, source });
  const drops: RoomDrop[] = [];
  input.room.waves.forEach((wave, waveIndex) => {
    wave.forEach((enemyId, slot) => {
      if (input.room.type === "boss" && waveIndex === 0 && isBossId(enemyId)) {
        for (let index = 0; index < bossDrops; index += 1) {
          drops.push({ wave: waveIndex, slot, item: rollItem(rng, at(`boss:${enemyId}`), BOSS_RARITIES) });
        }
        return;
      }
      const elite = input.room.type === "elite";
      if (rng.chance(elite ? eliteDropChance : enemyDropChance)) {
        drops.push({ wave: waveIndex, slot, item: rollItem(rng, at(elite ? "elite" : "enemy"), RARITIES) });
      }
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
    .flatMap((room) => rollRoomDrops({ lootSeed: input.lootSeed, tier: input.tier, floor: input.plan.floor, room }).map((drop) => drop.item));
}
