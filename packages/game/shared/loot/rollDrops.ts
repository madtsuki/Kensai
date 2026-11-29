import { createRng, type Rng } from "../../core/rng";
import { RARITIES, type Rarity } from "../../content/augments";
import { BALANCE } from "../../content/balance";
import { EXTRA_LINES, EXTRA_LINE_IDS, ITEM_SLOTS, itemBasesFor, type ItemBase } from "./catalog";
import type { ItemRoll } from "./items";
import { getTier } from "./tiers";

/**
 * Server-side drop rolls. The seed is derived on the server from the run's
 * stored seed (apps/website/lib/runSeeds.ts `lootSeedFor`) and never sent to the
 * client, so drops can't be predicted. The same inputs always give the same
 * drops: the checkpoint route previews a floor's drops on its boss clear and the
 * complete route rolls them again to grant them.
 */
export interface FloorDropInput {
  /** Per run and floor; secret. */
  readonly lootSeed: string;
  readonly tier: number;
  /** Fighting rooms cleared on this floor, boss room excluded. Order doesn't matter. */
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

/** Every item a floor drops: a chance per cleared fighting room, then the boss's guaranteed drop. */
export function rollFloorDrops(input: FloorDropInput): ItemRoll[] {
  const rng = createRng(input.lootSeed);
  const drops: ItemRoll[] = [];
  const rooms = [...new Set(input.clearedRoomIds)].sort();
  for (let index = 0; index < rooms.length; index += 1) {
    if (rng.chance(BALANCE.loot.roomDropChance)) drops.push(rollItem(rng, input.tier, RARITIES));
  }
  for (let index = 0; index < BALANCE.loot.bossDrops; index += 1) {
    drops.push(rollItem(rng, input.tier, BOSS_RARITIES));
  }
  return drops;
}
