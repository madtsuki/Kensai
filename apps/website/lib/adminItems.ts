import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";
import { BALANCE } from "@kensai/game/content/balance";
import { BOSSES, getBoss } from "@kensai/game/content/bosses";
import { RARITIES, type Rarity } from "@kensai/game/shared/loot/rarity";
import { MAX_FLOOR } from "@kensai/game/shared/dungeon/floors";
import { EXTRA_LINES, EXTRA_LINE_IDS, ITEM_BASES, ITEM_SLOTS, type DropSource, type ItemBase, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { killDropChance } from "@kensai/game/shared/loot/dropOdds";
import { itemLevelRange, uniqueSourceText } from "@kensai/game/shared/loot/dropTable";
import { describeItem, itemName, salvageValue, type ItemRarity, type ItemRoll } from "@kensai/game/shared/loot/items";
import { getTier, TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { ensureMythicCopies } from "@/lib/mythics";

/**
 * Admin view of the drop table: every version of every item that can drop
 * (each rarity of a regular base, each named unique and Mythic), what it rolls,
 * how often it drops and where, plus how many players own one. Website only
 * (admin pages need no game parity, see docs/PARITY.md).
 */
export type AdminItemKind = "regular" | "unique" | "mythic";

export interface ChanceRange {
  readonly min: number;
  readonly max: number;
}

/** Drop chance per kill at one kind of kill, per difficulty tier (index 0 = tier 1); null where it can't drop. */
export interface AdminDropRate {
  readonly label: string;
  /** Lowest and highest chance across the spots the row covers (one spot, or every boss). */
  readonly perTier: ReadonlyArray<ChanceRange | null>;
}

export interface AdminItemEntry {
  /** Base id and rarity: one row per version. */
  readonly key: string;
  readonly id: string;
  /** "Rare Katana", or a named item's own name. */
  readonly name: string;
  readonly slot: ItemSlot;
  readonly kind: AdminItemKind;
  readonly rarity: ItemRarity;
  readonly icon: string;
  /** Effect and stats at item level 100, average quality, at this rarity, without rolled extra lines. */
  readonly lines: readonly string[];
  /** Regular rare or better: how many bonus lines it rolls, and the lines it can roll. */
  readonly extraLines: { readonly count: number; readonly options: readonly string[] } | null;
  /** "Drops from: …" for named items, null for regular bases (they drop anywhere). */
  readonly source: string | null;
  readonly flavor: string | null;
  readonly minTier: number;
  readonly minFloor: number;
  /** Relative weight among named items that can drop at the same spot. */
  readonly weight: number | null;
  readonly dropRates: readonly AdminDropRate[];
  readonly salvageSouls: number;
  readonly supply: number | null;
}

/** A chance as a short percentage that keeps small odds readable: "12.5%", "0.42%", "0.0031%". */
export function formatChance(chance: number): string {
  if (chance <= 0) return "0%";
  const percent = chance * 100;
  if (percent >= 10) return `${Math.round(percent * 10) / 10}%`;
  return `${Number(percent.toPrecision(2))}%`;
}

/** "1 in 240" for a chance. */
export function oneInText(chance: number): string {
  if (chance <= 0) return "never";
  return `1 in ${Math.round(1 / chance).toLocaleString("en-US")}`;
}

function kindOf(base: ItemBase): AdminItemKind {
  if (base.unique === undefined) return "regular";
  return base.unique.supply === undefined ? "unique" : "mythic";
}

function sampleRoll(base: ItemBase, rarity: ItemRarity): ItemRoll {
  return { baseId: base.id, slot: base.slot, rarity, itemLevel: 100, quality: 0.5, extras: [] };
}

const KIND_ORDER: readonly AdminItemKind[] = ["regular", "unique", "mythic"];
const BOSS_SOURCES: readonly DropSource[] = BOSSES.map((boss): DropSource => `boss:${boss.id}`);

function rateRow(label: string, base: ItemBase, rarity: ItemRarity, sources: readonly DropSource[]): AdminDropRate {
  const minTier = base.unique?.minTier ?? 1;
  const floor = Math.max(1, base.unique?.minFloor ?? 1);
  const perTier: Array<ChanceRange | null> = [];
  for (let tier = 1; tier <= TIER_COUNT; tier += 1) {
    if (tier < minTier) {
      perTier.push(null);
      continue;
    }
    const chances = sources.map((source) => killDropChance({ tier, floor, source }, base.id, rarity));
    perTier.push({ min: Math.min(...chances), max: Math.max(...chances) });
  }
  return { label, perTier };
}

function bossLabel(source: DropSource): string {
  return getBoss(source.slice("boss:".length))?.name ?? source;
}

/** Where a version drops: one row per kind of kill. */
function dropRatesFor(base: ItemBase, rarity: ItemRarity): AdminDropRate[] {
  const rules = base.unique;
  if (rules === undefined) {
    const rows = [rateRow("Per enemy", base, rarity, ["enemy"]), rateRow("Per elite-room enemy", base, rarity, ["elite"])];
    // Bosses never drop common.
    return rarity === "common" ? rows : [...rows, rateRow("Per boss kill", base, rarity, BOSS_SOURCES)];
  }
  const rows: AdminDropRate[] = [];
  if (rules.sources.includes("enemy")) rows.push(rateRow("Per enemy", base, rarity, ["enemy"]));
  if (rules.sources.includes("enemy") || rules.sources.includes("elite")) rows.push(rateRow("Per elite-room enemy", base, rarity, ["elite"]));
  for (const source of rules.sources.filter((candidate) => candidate.startsWith("boss:"))) {
    rows.push(rateRow(`Per ${bossLabel(source)} kill`, base, rarity, [source]));
  }
  return rows;
}

function extraLinesFor(base: ItemBase, rarity: ItemRarity): AdminItemEntry["extraLines"] {
  if (base.unique !== undefined) return null;
  const count = BALANCE.loot.extraLines[rarity];
  if (count === 0) return null;
  const baseStats = new Set(base.lines.map((line) => line.stat));
  return { count, options: EXTRA_LINE_IDS.filter((id) => !baseStats.has(EXTRA_LINES[id].stat)) };
}

function entryFor(base: ItemBase, rarity: ItemRarity): AdminItemEntry {
  const rules = base.unique;
  const roll = sampleRoll(base, rarity);
  return {
    key: `${base.id}:${rarity}`,
    id: base.id,
    name: itemName(roll),
    slot: base.slot,
    kind: kindOf(base),
    rarity,
    icon: base.icon,
    lines: describeItem(roll),
    extraLines: extraLinesFor(base, rarity),
    source: uniqueSourceText(base),
    flavor: rules?.flavor ?? null,
    minTier: rules?.minTier ?? 1,
    minFloor: rules?.minFloor ?? 1,
    weight: rules?.weight ?? null,
    dropRates: dropRatesFor(base, rarity),
    salvageSouls: salvageValue(roll),
    supply: rules?.supply ?? null,
  };
}

/** A regular base drops at every rarity; a named unique only as legendary, a Mythic as Mythic. */
function versionsOf(base: ItemBase): AdminItemEntry[] {
  const kind = kindOf(base);
  if (kind === "regular") return RARITIES.map((rarity) => entryFor(base, rarity));
  return [entryFor(base, kind === "mythic" ? "mythic" : "legendary")];
}

/** Every version that can drop, in one slot or all: by slot, then regular bases (each rarity), uniques, Mythics. */
export function adminItemEntries(slot: ItemSlot | null = null): AdminItemEntry[] {
  return ITEM_BASES.filter((base) => slot === null || base.slot === slot)
    .sort(
      (left, right) =>
        ITEM_SLOTS.indexOf(left.slot) - ITEM_SLOTS.indexOf(right.slot) || KIND_ORDER.indexOf(kindOf(left)) - KIND_ORDER.indexOf(kindOf(right))
    )
    .flatMap(versionsOf);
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

const countRowSchema = z.object({ base_id: z.string(), rarity: z.string(), owned: z.coerce.number(), players: z.coerce.number() });

export interface OwnedCount {
  readonly owned: number;
  readonly players: number;
}

/** How many copies of each version (base and rarity, the entry `key`) players own, and by how many players. */
export async function loadOwnedCounts(db: Database): Promise<Map<string, OwnedCount>> {
  const result = await db.execute(sql`
    SELECT base_id, rarity, count(*) AS owned, count(DISTINCT user_id) AS players
    FROM player_items GROUP BY base_id, rarity`);
  const counts = new Map<string, OwnedCount>();
  for (const row of result) {
    const parsed = countRowSchema.safeParse(row);
    if (parsed.success) counts.set(`${parsed.data.base_id}:${parsed.data.rarity}`, { owned: parsed.data.owned, players: parsed.data.players });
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
