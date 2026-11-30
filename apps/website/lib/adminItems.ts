import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";
import { BALANCE } from "@kensai/game/content/balance";
import { RARITIES, type Rarity } from "@kensai/game/content/augments";
import { MAX_FLOOR } from "@kensai/game/shared/dungeon/floors";
import { ITEM_BASES, ITEM_SLOTS, regularBasesFor, type ItemBase, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { itemLevelRange, uniqueSourceText } from "@kensai/game/shared/loot/dropTable";
import { describeItem, type ItemRarity } from "@kensai/game/shared/loot/items";
import { getTier, TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { ensureMythicCopies } from "@/lib/mythics";

/**
 * Admin view of the drop table: every item base that can drop, what it rolls
 * and where, plus how many players own one. Website only (admin pages need no
 * game parity, see docs/PARITY.md).
 */
export type AdminItemKind = "regular" | "unique" | "mythic";

export interface AdminItemEntry {
  readonly id: string;
  readonly name: string;
  readonly slot: ItemSlot;
  readonly kind: AdminItemKind;
  readonly icon: string;
  /** Effect and stats at item level 100, average quality, at the rarity it drops as (common for regular bases). */
  readonly lines: readonly string[];
  /** Regular bases only: the same at legendary, with no extra lines. */
  readonly legendaryLines: readonly string[] | null;
  /** "Drops from: …" for named items, null for regular bases (they drop anywhere). */
  readonly source: string | null;
  readonly flavor: string | null;
  readonly minTier: number;
  readonly minFloor: number;
  /** Relative weight among named items that can drop at the same spot. */
  readonly weight: number | null;
  /** Regular bases only: share of regular drops that are this base (slot picked first, then a base of it). */
  readonly regularShare: number | null;
  readonly supply: number | null;
}

function kindOf(base: ItemBase): AdminItemKind {
  if (base.unique === undefined) return "regular";
  return base.unique.supply === undefined ? "unique" : "mythic";
}

function linesAt(base: ItemBase, rarity: ItemRarity): string[] {
  return describeItem({ baseId: base.id, slot: base.slot, rarity, itemLevel: 100, quality: 0.5, extras: [] });
}

const RARITY_OF_KIND: Readonly<Record<AdminItemKind, ItemRarity>> = { regular: "common", unique: "legendary", mythic: "mythic" };
const KIND_ORDER: readonly AdminItemKind[] = ["regular", "unique", "mythic"];

function entryFor(base: ItemBase): AdminItemEntry {
  const kind = kindOf(base);
  const rules = base.unique;
  return {
    id: base.id,
    name: base.name,
    slot: base.slot,
    kind,
    icon: base.icon,
    lines: linesAt(base, RARITY_OF_KIND[kind]),
    legendaryLines: kind === "regular" ? linesAt(base, "legendary") : null,
    source: uniqueSourceText(base),
    flavor: rules?.flavor ?? null,
    minTier: rules?.minTier ?? 1,
    minFloor: rules?.minFloor ?? 1,
    weight: rules?.weight ?? null,
    regularShare: kind === "regular" ? 1 / ITEM_SLOTS.length / regularBasesFor(base.slot).length : null,
    supply: rules?.supply ?? null,
  };
}

/** Every base that can drop, in one slot or all, by slot then regular, unique, Mythic. */
export function adminItemEntries(slot: ItemSlot | null = null): AdminItemEntry[] {
  return ITEM_BASES.filter((base) => slot === null || base.slot === slot)
    .map(entryFor)
    .sort((left, right) => ITEM_SLOTS.indexOf(left.slot) - ITEM_SLOTS.indexOf(right.slot) || KIND_ORDER.indexOf(left.kind) - KIND_ORDER.indexOf(right.kind));
}

export interface TierDropRow {
  readonly tier: number;
  readonly firstFloorLevels: { readonly min: number; readonly max: number };
  readonly lastFloorLevels: { readonly min: number; readonly max: number };
  /** Rarity chances of a regular drop, 0..1. */
  readonly rarityChances: Readonly<Record<Rarity, number>>;
}

/** Item levels and rarity odds per difficulty tier. */
export function tierDropTable(): TierDropRow[] {
  const rows: TierDropRow[] = [];
  for (let tier = 1; tier <= TIER_COUNT; tier += 1) {
    const weights = getTier(tier).rarityWeights;
    const total = RARITIES.reduce((sum, rarity) => sum + weights[rarity], 0);
    const chance = (rarity: Rarity) => (total === 0 ? 0 : weights[rarity] / total);
    rows.push({
      tier,
      firstFloorLevels: itemLevelRange(tier, 1),
      lastFloorLevels: itemLevelRange(tier, MAX_FLOOR),
      rarityChances: { common: chance("common"), rare: chance("rare"), epic: chance("epic"), legendary: chance("legendary") },
    });
  }
  return rows;
}

/** The drop knobs from BALANCE.loot, as label/value pairs. */
export function dropSettings(): ReadonlyArray<readonly [string, string]> {
  const loot = BALANCE.loot;
  const percent = (value: number) => `${Math.round(value * 10000) / 100}%`;
  return [
    ["Enemy carries an item", percent(loot.enemyDropChance)],
    ["Elite-room enemy carries an item", percent(loot.eliteDropChance)],
    ["Floor boss drops", `${loot.bossDrops} (never common)`],
    ["Boss drop is a signature unique", percent(loot.bossSignatureChance)],
    ["Legendary becomes a named unique", percent(loot.uniqueShare)],
    ["Mythic chance (enemy / elite / boss)", `${percent(loot.mythicChance.enemy)} / ${percent(loot.mythicChance.elite)} / ${percent(loot.mythicChance.boss)}`],
    ["Mythic hold / reserve", `${loot.mythicHoldHours}h / ${loot.mythicReserveHours}h`],
    ["Guest loot", loot.guestLoot],
    ["Inventory cap", String(loot.inventoryCap)],
  ];
}

const countRowSchema = z.object({ base_id: z.string(), owned: z.coerce.number(), players: z.coerce.number() });

export interface OwnedCount {
  readonly owned: number;
  readonly players: number;
}

/** How many copies of each base players own, and by how many players. */
export async function loadOwnedCounts(db: Database): Promise<Map<string, OwnedCount>> {
  const result = await db.execute(sql`
    SELECT base_id, count(*) AS owned, count(DISTINCT user_id) AS players
    FROM player_items GROUP BY base_id`);
  const counts = new Map<string, OwnedCount>();
  for (const row of result) {
    const parsed = countRowSchema.safeParse(row);
    if (parsed.success) counts.set(parsed.data.base_id, { owned: parsed.data.owned, players: parsed.data.players });
  }
  return counts;
}

const copyRowSchema = z.object({
  mythic_id: z.string(),
  serial: z.coerce.number(),
  status: z.string(),
  user_id: z.string().nullable(),
  display_name: z.string().nullable(),
});

export type AdminMythicCopy = z.infer<typeof copyRowSchema>;

/** Every Mythic copy with its state and the player it is reserved for, held for or owned by (real names). */
export async function loadMythicCopies(db: Database): Promise<Map<string, AdminMythicCopy[]>> {
  await ensureMythicCopies(db);
  const result = await db.execute(sql`
    SELECT c.mythic_id, c.serial, c.status, c.user_id, u.display_name
    FROM mythic_copies c LEFT JOIN users u ON u.id = c.user_id
    ORDER BY c.mythic_id, c.serial`);
  const copies = new Map<string, AdminMythicCopy[]>();
  for (const row of result) {
    const parsed = copyRowSchema.safeParse(row);
    if (!parsed.success) continue;
    const list = copies.get(parsed.data.mythic_id) ?? [];
    list.push(parsed.data);
    copies.set(parsed.data.mythic_id, list);
  }
  return copies;
}
