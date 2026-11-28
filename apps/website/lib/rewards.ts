import { and, eq, isNull, lte, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { pendingRewards, playerProfiles, runs, users } from "@kensai/db/schema";
import { countMedals, MEDAL_IDS, medalCount, type MedalCounts } from "@kensai/game/shared/medals";
import { earnedExclusives } from "@kensai/game/shared/meta";
import type { RunLog } from "@kensai/game/shared/runLog";

/** Exclusive unlocks wait this long before they are granted, so a late flag can still void them. */
export const REWARD_HOLD_MS = 24 * 60 * 60 * 1000;

/** Medals that count toward lifetime totals: those of cleared rooms (their clear checkpoints carried them). */
export function persistedMedals(log: RunLog): MedalCounts {
  return countMedals(log.rooms.filter((room) => room.clearedAtMs !== null).flatMap((room) => room.medals));
}

export function addMedalTotals(totals: MedalCounts, run: MedalCounts): MedalCounts {
  const sum: Partial<Record<(typeof MEDAL_IDS)[number], number>> = {};
  for (const id of MEDAL_IDS) {
    const value = medalCount(totals, id) + medalCount(run, id);
    if (value > 0) sum[id] = value;
  }
  return sum;
}

/** Exclusives the new totals earn that the player doesn't own yet. */
export function newExclusives(totals: MedalCounts, owned: readonly string[]): string[] {
  return earnedExclusives(totals)
    .map((unlock) => unlock.id)
    .filter((id) => !owned.includes(id));
}

export type RewardDecision = "wait" | "grant" | "void";

/** What to do with a pending reward now: void it if its run or player got flagged, else grant it once the hold is over. */
export function decideReward(input: { readonly grantAt: Date; readonly runFlagged: boolean; readonly shadowbanned: boolean }, now: Date): RewardDecision {
  if (input.runFlagged || input.shadowbanned) return "void";
  return input.grantAt.getTime() <= now.getTime() ? "grant" : "wait";
}

/** Grant or void the player's pending rewards whose hold is over. Called on profile load. */
export async function settleDueRewards(db: Database, userId: string, now: Date = new Date()): Promise<void> {
  const due = await db
    .select({ id: pendingRewards.id, unlockId: pendingRewards.unlockId, grantAt: pendingRewards.grantAt, runFlagged: runs.flagged, shadowbanned: users.shadowbanned })
    .from(pendingRewards)
    .innerJoin(runs, eq(runs.id, pendingRewards.runId))
    .innerJoin(users, eq(users.id, pendingRewards.userId))
    .where(and(eq(pendingRewards.userId, userId), isNull(pendingRewards.resolvedAt), lte(pendingRewards.grantAt, now)));
  for (const reward of due) {
    const decision = decideReward(reward, now);
    if (decision === "wait") continue;
    await db.transaction(async (transaction) => {
      const [resolved] = await transaction
        .update(pendingRewards)
        .set({ resolvedAt: now, voided: decision === "void" })
        .where(and(eq(pendingRewards.id, reward.id), isNull(pendingRewards.resolvedAt)))
        .returning({ id: pendingRewards.id });
      if (!resolved || decision === "void") return;
      await transaction
        .update(playerProfiles)
        .set({ unlocks: sql`${playerProfiles.unlocks} || ${JSON.stringify([reward.unlockId])}::jsonb`, updatedAt: now })
        .where(sql`${playerProfiles.userId} = ${userId} AND NOT (${playerProfiles.unlocks} ? ${reward.unlockId})`);
    });
  }
}

export interface PendingRewardView {
  readonly unlockId: string;
  readonly grantAt: string;
}

/** Rewards still on hold, for the profile. */
export async function loadPendingRewards(db: Database, userId: string): Promise<PendingRewardView[]> {
  const rows = await db
    .select({ unlockId: pendingRewards.unlockId, grantAt: pendingRewards.grantAt })
    .from(pendingRewards)
    .where(and(eq(pendingRewards.userId, userId), isNull(pendingRewards.resolvedAt)));
  return rows.map((row) => ({ unlockId: row.unlockId, grantAt: row.grantAt.toISOString() }));
}
