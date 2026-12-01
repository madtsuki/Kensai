import { z } from "zod";
import { createRng, type Rng } from "../../core/rng";
import { RARITIES, type Rarity } from "./rarity";
import { BALANCE } from "../../content/balance";
import { isBossId } from "../../content/bosses";
import { chestCarrierWave, hasChest, type FloorPlan, type RoomPlan } from "../dungeon/types";
import { EXTRA_LINES, EXTRA_LINE_IDS, ITEM_SLOTS, regularBasesFor, type DropSource, type ItemBase } from "./catalog";
import { itemLevelRange, mythicChanceAt, mythicsAt, signatureUniques, uniquesAt, type DropContext } from "./dropTable";
import { itemRollSchema, type ItemRarity, type ItemRoll, type MythicCopy } from "./items";
import { getTier } from "./tiers";

/**
 * Server-side drop rolls. The seed is derived on the server from the run's
 * stored seed (apps/website/lib/runSeeds.ts `lootSeedFor`) and never sent to the
 * client, so drops can't be predicted. The same inputs always give the same
 * drops: the checkpoint route reveals a room's drops when the room is entered
 * (so the item falls from the enemy carrying it), previews a floor's drops on
 * its boss clear, and the complete route rolls them again to grant them.
 *
 * A Mythic drop is only a candidate here: it comes with a legendary fallback,
 * and the server decides which one drops from the Mythic's remaining supply and
 * the player (apps/website/lib/mythics.ts, `resolveDrop`).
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

/** A named unique (legendary) or Mythic: its own lines only, quality rolled. */
function rollNamed(rng: Rng, base: ItemBase, context: DropContext, rarity: ItemRarity): ItemRoll {
  const levels = itemLevelRange(context.tier, context.floor);
  const itemLevel = rng.int(levels.min, levels.max);
  return { baseId: base.id, slot: base.slot, rarity, itemLevel, quality: roundQuality(rng.next()), extras: [] };
}

/** A rolled drop: the item, and for a Mythic candidate the legendary that drops if no copy can be had. */
export interface RolledItem {
  readonly item: ItemRoll;
  readonly fallback?: ItemRoll;
}

/**
 * One drop. Rarely a Mythic candidate (with a legendary fallback). Otherwise a
 * boss first tries its signature uniques; a legendary roll may become a unique
 * that can drop here; anything else is a regular base, slot first so every
 * slot drops as often however many bases it has.
 */
export function rollItem(rng: Rng, context: DropContext, rarities: readonly Rarity[]): RolledItem {
  if (rng.chance(mythicChanceAt(context))) {
    const mythic = pickWeighted(rng, mythicsAt(context));
    if (mythic !== undefined) {
      const item = rollNamed(rng, mythic, context, "mythic");
      return { item, fallback: rollOrdinary(rng, context, ["legendary"]) };
    }
  }
  return { item: rollOrdinary(rng, context, rarities) };
}

function rollOrdinary(rng: Rng, context: DropContext, rarities: readonly Rarity[]): ItemRoll {
  const definition = getTier(context.tier);
  const signature = rng.chance(BALANCE.loot.bossSignatureChance) ? pickWeighted(rng, signatureUniques(context)) : undefined;
  if (signature !== undefined) return rollNamed(rng, signature, context, "legendary");
  const rarity = rng.weighted(rarities, (candidate) => definition.rarityWeights[candidate]);
  if (rarity === "legendary" && rng.chance(BALANCE.loot.uniqueShare)) {
    const unique = pickWeighted(rng, uniquesAt(context));
    if (unique !== undefined) return rollNamed(rng, unique, context, "legendary");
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

/** A rolled drop before the server resolves Mythic candidates. */
export interface RolledRoomDrop extends RolledItem {
  readonly wave: number;
  readonly slot: number;
}

/** A drop's key within its floor: room, wave and position in the wave. */
export function dropKey(roomId: string, wave: number, slot: number): string {
  return `${roomId}:${wave}:${slot}`;
}

/**
 * Items a room's enemies carry. Every planned enemy has a small chance
 * (higher in elite rooms); the floor boss always drops, never common. The
 * chest of a treasure or shop room holds an item at `chestDropChance`.
 * Each room has its own stream, so rooms can be rolled in any order.
 */
export function rollRoomDrops(input: RoomDropInput): RolledRoomDrop[] {
  const rng = createRng(`${input.lootSeed}:${input.room.id}`);
  const { enemyDropChance, eliteDropChance, chestDropChance, bossDrops } = BALANCE.loot;
  const at = (source: DropSource): DropContext => ({ tier: input.tier, floor: input.floor, source });
  const drops: RolledRoomDrop[] = [];
  input.room.waves.forEach((wave, waveIndex) => {
    wave.forEach((enemyId, slot) => {
      if (input.room.type === "boss" && waveIndex === 0 && isBossId(enemyId)) {
        for (let index = 0; index < bossDrops; index += 1) {
          drops.push({ wave: waveIndex, slot, ...rollItem(rng, at(`boss:${enemyId}`), BOSS_RARITIES) });
        }
        return;
      }
      const elite = input.room.type === "elite";
      if (rng.chance(elite ? eliteDropChance : enemyDropChance)) {
        drops.push({ wave: waveIndex, slot, ...rollItem(rng, at(elite ? "elite" : "enemy"), RARITIES) });
      }
    });
  });
  // The room's chest carries its item as one more carrier after the planned waves.
  if (hasChest(input.room.type) && rng.chance(chestDropChance)) {
    drops.push({ wave: chestCarrierWave(input.room), slot: 0, ...rollItem(rng, at("elite"), RARITIES) });
  }
  return drops;
}

/** A floor's drop with its key (`dropKey`), before Mythic candidates are resolved. */
export interface RolledFloorDrop extends RolledItem {
  readonly key: string;
}

/** Every drop of a floor: the drops of each cleared room, rooms in id order. */
export function rollFloorDrops(input: FloorDropInput): RolledFloorDrop[] {
  const cleared = new Set(input.clearedRoomIds);
  return input.plan.rooms
    .filter((room) => cleared.has(room.id))
    .sort((left, right) => (left.id < right.id ? -1 : left.id > right.id ? 1 : 0))
    .flatMap((room) =>
      rollRoomDrops({ lootSeed: input.lootSeed, tier: input.tier, floor: input.plan.floor, room }).map((drop) => ({
        ...drop,
        key: dropKey(room.id, drop.wave, drop.slot),
      }))
    );
}

/**
 * The item that actually drops: a Mythic candidate with a copy (its serial and
 * supply) is the Mythic; without one it is the fallback legendary.
 */
export function resolveDrop(drop: RolledItem, copy: MythicCopy | null): ItemRoll {
  if (drop.fallback === undefined) return drop.item;
  return copy === null ? drop.fallback : { ...drop.item, mythic: copy };
}
