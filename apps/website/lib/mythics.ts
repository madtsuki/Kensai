import { and, asc, eq, inArray, lte, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { mythicCopies, mythicEvents, playerItems, runs, users, type MythicEventKind } from "@kensai/db/schema";
import { BALANCE } from "@kensai/game/content/balance";
import { MYTHIC_BASES } from "@kensai/game/shared/loot/catalog";
import { itemRollSchema, type ItemRoll, type MythicCopy } from "@kensai/game/shared/loot/items";
import { resolveDrop, type RolledFloorDrop, type RolledItem } from "@kensai/game/shared/loot/rollDrops";
import type { FloorDrops, RolledFloor } from "@kensai/game/shared/loot/banked";
import type { CodexResponse } from "@kensai/game/shared/loot/codex";
import { z } from "zod";

/**
 * Mythics: named items with a fixed supply, one numbered row per copy in
 * `mythic_copies`. A run that finds one reserves the lowest free copy when the
 * room is entered; submitting the run holds the copies of banked floors for
 * BALANCE.loot.mythicHoldHours and releases the rest; after the hold the copy
 * becomes a player_items row, unless the run or player got flagged. Salvage,
 * an admin flag and account deletion put a copy back in the supply.
 */

const HOUR_MS = 60 * 60 * 1000;

let copiesEnsured = false;

/** Create the copy rows of every Mythic in the catalog (once per process; idempotent). */
export async function ensureMythicCopies(db: Database): Promise<void> {
  if (copiesEnsured) return;
  const rows: Array<{ mythicId: string; serial: number }> = [];
  for (const base of MYTHIC_BASES) {
    for (let serial = 1; serial <= (base.unique?.supply ?? 0); serial += 1) rows.push({ mythicId: base.id, serial });
  }
  if (rows.length > 0) await db.insert(mythicCopies).values(rows).onConflictDoNothing();
  copiesEnsured = true;
}

function supplyOf(mythicId: string): number {
  return MYTHIC_BASES.find((base) => base.id === mythicId)?.unique?.supply ?? 0;
}

async function logEvent(
  db: Database,
  event: { readonly mythicId: string; readonly serial: number; readonly kind: MythicEventKind; readonly userId: string | null; readonly runId: string | null }
): Promise<void> {
  await db.insert(mythicEvents).values(event);
}

/** A copy is free when nobody holds it: available, its reservation expired, or its player is gone. */
const copyIsFree = sql`(${mythicCopies.status} = 'available' OR ${mythicCopies.userId} IS NULL OR (${mythicCopies.status} = 'reserved' AND ${mythicCopies.reservedUntil} < now()))`;

export interface ReserveInput {
  readonly userId: string;
  readonly runId: string;
  readonly floor: number;
  readonly dropKey: string;
  /** The Mythic candidate as rolled. */
  readonly item: ItemRoll;
  readonly now?: Date;
}

/**
 * Reserve a copy of a rolled Mythic for this drop. Returns the copy, or null if
 * every copy is taken. Idempotent: the same drop gets the copy it already has.
 */
export async function reserveMythic(db: Database, input: ReserveInput): Promise<MythicCopy | null> {
  await ensureMythicCopies(db);
  const mythicId = input.item.baseId;
  const supply = supplyOf(mythicId);
  if (supply === 0) return null;
  const [existing] = await db
    .select({ serial: mythicCopies.serial })
    .from(mythicCopies)
    .where(
      and(
        eq(mythicCopies.runId, input.runId),
        eq(mythicCopies.floor, input.floor),
        eq(mythicCopies.dropKey, input.dropKey),
        eq(mythicCopies.userId, input.userId)
      )
    )
    .limit(1);
  if (existing) return { serial: existing.serial, supply };

  const now = input.now ?? new Date();
  const reservedUntil = new Date(now.getTime() + BALANCE.loot.mythicReserveHours * HOUR_MS);
  const rows = await db.execute(sql`
    UPDATE ${mythicCopies}
    SET status = 'reserved', user_id = ${input.userId}, run_id = ${input.runId}, floor = ${input.floor},
        drop_key = ${input.dropKey}, item = ${JSON.stringify(input.item)}::jsonb, drop_index = NULL,
        reserved_until = ${reservedUntil.toISOString()}, grant_at = NULL, player_item_id = NULL, updated_at = now()
    WHERE id = (
      SELECT id FROM ${mythicCopies}
      WHERE mythic_id = ${mythicId} AND ${copyIsFree}
      ORDER BY serial
      LIMIT 1
      FOR UPDATE SKIP LOCKED
    )
    RETURNING serial`);
  const first: unknown = [...rows][0];
  const serial = typeof first === "object" && first !== null && "serial" in first && typeof first.serial === "number" ? first.serial : null;
  if (serial === null) return null;
  await logEvent(db, { mythicId, serial, kind: "found", userId: input.userId, runId: input.runId });
  return { serial, supply };
}

/** Resolve a room's rolled drops: reserve a copy for each Mythic candidate (when allowed), else its fallback. */
export async function resolveRoomDrops<Drop extends RolledItem & { readonly wave: number; readonly slot: number }>(
  db: Database,
  drops: readonly Drop[],
  context: { readonly userId: string; readonly runId: string; readonly floor: number; readonly roomId: string; readonly mythicsAllowed: boolean }
): Promise<Array<{ readonly wave: number; readonly slot: number; readonly item: ItemRoll }>> {
  const resolved: Array<{ readonly wave: number; readonly slot: number; readonly item: ItemRoll }> = [];
  for (const drop of drops) {
    const copy =
      drop.fallback !== undefined && context.mythicsAllowed
        ? await reserveMythic(db, {
            userId: context.userId,
            runId: context.runId,
            floor: context.floor,
            dropKey: `${context.roomId}:${drop.wave}:${drop.slot}`,
            item: drop.item,
          })
        : null;
    resolved.push({ wave: drop.wave, slot: drop.slot, item: resolveDrop(drop, copy) });
  }
  return resolved;
}

/** This run's live reservations, by `floor|dropKey`. */
export async function runReservations(db: Database, runId: string, userId: string): Promise<Map<string, MythicCopy>> {
  const rows = await db
    .select({ mythicId: mythicCopies.mythicId, serial: mythicCopies.serial, floor: mythicCopies.floor, dropKey: mythicCopies.dropKey })
    .from(mythicCopies)
    .where(and(eq(mythicCopies.runId, runId), eq(mythicCopies.userId, userId), inArray(mythicCopies.status, ["reserved", "held"])));
  return new Map(rows.map((row) => [`${row.floor ?? 0}|${row.dropKey ?? ""}`, { serial: row.serial, supply: supplyOf(row.mythicId) }]));
}

/** Resolve rolled floors against the run's reservations (no new reservations). Pure. */
export function resolveFloors(floors: readonly RolledFloor[], reservations: ReadonlyMap<string, MythicCopy>): FloorDrops[] {
  return floors.map((floor) => ({
    floor: floor.floor,
    drops: floor.drops.map((drop: RolledFloorDrop) => resolveDrop(drop, reservations.get(`${floor.floor}|${drop.key}`) ?? null)),
  }));
}

/**
 * On submit: hold the Mythic copies the banked floors resolved to (they are the
 * player's after the hold) and release every other copy this run reserved.
 * `keep` false (flagged run, no loot) releases them all.
 */
export async function settleRunMythics(
  db: Database,
  input: { readonly userId: string; readonly runId: string; readonly banked: readonly FloorDrops[]; readonly keep: boolean; readonly now?: Date }
): Promise<ItemRoll[]> {
  const now = input.now ?? new Date();
  const grantAt = new Date(now.getTime() + BALANCE.loot.mythicHoldHours * HOUR_MS);
  const held: ItemRoll[] = [];
  if (input.keep) {
    for (const floor of input.banked) {
      for (const [dropIndex, item] of floor.drops.entries()) {
        if (item.mythic === undefined) continue;
        const [updated] = await db
          .update(mythicCopies)
          .set({ status: "held", dropIndex, grantAt, reservedUntil: null, updatedAt: now })
          .where(
            and(
              eq(mythicCopies.mythicId, item.baseId),
              eq(mythicCopies.serial, item.mythic.serial),
              eq(mythicCopies.runId, input.runId),
              eq(mythicCopies.userId, input.userId),
              eq(mythicCopies.status, "reserved")
            )
          )
          .returning({ serial: mythicCopies.serial });
        if (updated) held.push(item);
      }
    }
  }
  const released = await db
    .update(mythicCopies)
    .set(releasedCopy(now))
    .where(and(eq(mythicCopies.runId, input.runId), eq(mythicCopies.status, "reserved")))
    .returning({ mythicId: mythicCopies.mythicId, serial: mythicCopies.serial });
  for (const copy of released) await logEvent(db, { ...copy, kind: "released", userId: input.userId, runId: input.runId });
  return held;
}

function releasedCopy(now: Date) {
  return {
    status: "available" as const,
    userId: null,
    runId: null,
    floor: null,
    dropKey: null,
    item: null,
    dropIndex: null,
    reservedUntil: null,
    grantAt: null,
    playerItemId: null,
    updatedAt: now,
  };
}

export type MythicDecision = "wait" | "grant" | "void";

/** A held copy: void if its run or player got flagged, grant once the hold is over. Pure. */
export function decideMythic(input: { readonly grantAt: Date; readonly runFlagged: boolean; readonly shadowbanned: boolean }, now: Date): MythicDecision {
  if (input.runFlagged || input.shadowbanned) return "void";
  return input.grantAt.getTime() <= now.getTime() ? "grant" : "wait";
}

/** Grant or void the player's held Mythics whose hold is over. Called on profile load. */
export async function settleHeldMythics(db: Database, userId: string, now: Date = new Date()): Promise<void> {
  const due = await db
    .select({
      id: mythicCopies.id,
      mythicId: mythicCopies.mythicId,
      serial: mythicCopies.serial,
      runId: mythicCopies.runId,
      floor: mythicCopies.floor,
      dropIndex: mythicCopies.dropIndex,
      item: mythicCopies.item,
      grantAt: mythicCopies.grantAt,
      runFlagged: runs.flagged,
      shadowbanned: users.shadowbanned,
    })
    .from(mythicCopies)
    .innerJoin(users, eq(users.id, mythicCopies.userId))
    .leftJoin(runs, eq(runs.id, mythicCopies.runId))
    .where(and(eq(mythicCopies.userId, userId), eq(mythicCopies.status, "held"), lte(mythicCopies.grantAt, now)));
  for (const copy of due) {
    const decision = decideMythic({ grantAt: copy.grantAt ?? now, runFlagged: copy.runFlagged === true, shadowbanned: copy.shadowbanned }, now);
    if (decision === "wait") continue;
    const parsed = itemRollSchema.safeParse(copy.item);
    await db.transaction(async (transaction) => {
      if (decision === "void" || !parsed.success) {
        const [voided] = await transaction
          .update(mythicCopies)
          .set(releasedCopy(now))
          .where(and(eq(mythicCopies.id, copy.id), eq(mythicCopies.status, "held")))
          .returning({ id: mythicCopies.id });
        if (voided) await logEvent(transaction, { mythicId: copy.mythicId, serial: copy.serial, kind: "voided", userId, runId: copy.runId });
        return;
      }
      const item = parsed.data;
      const [row] = await transaction
        .insert(playerItems)
        .values({
          userId,
          runId: copy.runId,
          floor: copy.floor ?? 0,
          dropIndex: copy.dropIndex ?? 1000 + copy.serial,
          baseId: item.baseId,
          slot: item.slot,
          rarity: "mythic",
          itemLevel: item.itemLevel,
          quality: item.quality,
          extras: item.extras,
          mythicSerial: copy.serial,
        })
        .onConflictDoNothing()
        .returning({ id: playerItems.id });
      if (!row) return;
      await transaction
        .update(mythicCopies)
        .set({ status: "owned", playerItemId: row.id, grantAt: null, updatedAt: now })
        .where(and(eq(mythicCopies.id, copy.id), eq(mythicCopies.status, "held")));
      await logEvent(transaction, { mythicId: copy.mythicId, serial: copy.serial, kind: "granted", userId, runId: copy.runId });
    });
  }
}

/** Put a player's copy of a Mythic back in the supply (salvage). */
export async function releaseOwnedCopy(db: Database, input: { readonly userId: string; readonly mythicId: string; readonly serial: number; readonly kind: MythicEventKind }): Promise<void> {
  const now = new Date();
  const [released] = await db
    .update(mythicCopies)
    .set(releasedCopy(now))
    .where(and(eq(mythicCopies.mythicId, input.mythicId), eq(mythicCopies.serial, input.serial), eq(mythicCopies.userId, input.userId)))
    .returning({ id: mythicCopies.id });
  if (released) await logEvent(db, { mythicId: input.mythicId, serial: input.serial, kind: input.kind, userId: input.userId, runId: null });
}

/** Put every copy a run found back in the supply (an admin flagged the run). */
export async function revokeRunCopies(db: Database, runId: string): Promise<void> {
  const now = new Date();
  const released = await db
    .update(mythicCopies)
    .set(releasedCopy(now))
    .where(eq(mythicCopies.runId, runId))
    .returning({ mythicId: mythicCopies.mythicId, serial: mythicCopies.serial, userId: mythicCopies.userId });
  for (const copy of released) await logEvent(db, { mythicId: copy.mythicId, serial: copy.serial, kind: "revoked", userId: copy.userId, runId });
}

export interface HeldMythicView {
  readonly item: ItemRoll;
  readonly grantAt: string;
}

/** Mythics found and banked but still on hold, for the profile. */
export async function loadHeldMythics(db: Database, userId: string): Promise<HeldMythicView[]> {
  const rows = await db
    .select({ mythicId: mythicCopies.mythicId, serial: mythicCopies.serial, item: mythicCopies.item, grantAt: mythicCopies.grantAt })
    .from(mythicCopies)
    .where(and(eq(mythicCopies.userId, userId), eq(mythicCopies.status, "held")))
    .orderBy(asc(mythicCopies.grantAt));
  const views: HeldMythicView[] = [];
  for (const row of rows) {
    const parsed = itemRollSchema.safeParse(row.item);
    if (!parsed.success || row.grantAt === null) continue;
    views.push({ item: { ...parsed.data, mythic: { serial: row.serial, supply: supplyOf(row.mythicId) } }, grantAt: row.grantAt.toISOString() });
  }
  return views;
}

/** Copies of each Mythic someone holds (reserved, held or owned by a live player). */
export async function claimedCounts(db: Database): Promise<Map<string, number>> {
  await ensureMythicCopies(db);
  const rows = await db
    .select({ mythicId: mythicCopies.mythicId, claimed: sql<number>`count(*)::int` })
    .from(mythicCopies)
    .where(sql`NOT ${copyIsFree}`)
    .groupBy(mythicCopies.mythicId);
  return new Map(rows.map((row) => [row.mythicId, row.claimed]));
}


/** A player's name as boards show it: the chosen name once verified, masked before; shadowbanned players stay anonymous. */
const publicName = sql<string>`CASE WHEN ${users.shadowbanned} THEN 'A player'
  WHEN ${users.isGuest} OR ${users.emailVerified} THEN ${users.displayName}
  ELSE 'Player-' || upper(substr(${users.id}::text, 1, 4)) END`;

const FEED_LENGTH = 10;

const holderRowSchema = z.object({ mythicId: z.string(), serial: z.number(), name: z.string() });

/** Supply, holders (owned copies) and the latest finds, for the codex. */
export async function loadCodex(db: Database): Promise<CodexResponse> {
  const claimed = await claimedCounts(db);
  const holders = await db
    .select({ mythicId: mythicCopies.mythicId, serial: mythicCopies.serial, name: publicName })
    .from(mythicCopies)
    .innerJoin(users, eq(users.id, mythicCopies.userId))
    .where(eq(mythicCopies.status, "owned"))
    .orderBy(asc(mythicCopies.mythicId), asc(mythicCopies.serial));
  const feed = await db
    .select({ mythicId: mythicEvents.mythicId, serial: mythicEvents.serial, name: publicName, at: mythicEvents.createdAt })
    .from(mythicEvents)
    .innerJoin(users, eq(users.id, mythicEvents.userId))
    .where(eq(mythicEvents.kind, "granted"))
    .orderBy(sql`${mythicEvents.createdAt} DESC`)
    .limit(FEED_LENGTH);
  const parsedHolders = holders.map((row) => holderRowSchema.safeParse(row)).flatMap((row) => (row.success ? [row.data] : []));
  return {
    mythics: MYTHIC_BASES.map((base) => ({
      id: base.id,
      supply: supplyOf(base.id),
      claimed: claimed.get(base.id) ?? 0,
      holders: parsedHolders.filter((row) => row.mythicId === base.id).map((row) => ({ serial: row.serial, name: row.name })),
    })),
    feed: feed.map((row) => ({ mythicId: row.mythicId, serial: row.serial, supply: supplyOf(row.mythicId), name: row.name, at: row.at.toISOString() })),
  };
}
