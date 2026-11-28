import { and, count, eq, sql, type SQL } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { runs, users } from "@kensai/db/schema";

/** This many flagged runs hide every run of the player, not just the flagged ones. */
export const SHADOWBAN_AFTER_FLAGGED_RUNS = 3;

export function shouldShadowban(flaggedRuns: number): boolean {
  return flaggedRuns >= SHADOWBAN_AFTER_FLAGGED_RUNS;
}

/**
 * Leaderboard filter for runs aliased `r` joined to users `u`. Flagged runs and
 * shadowbanned players are hidden from everyone except themselves, so a
 * cheater still sees their own entry and can't tell which check caught them.
 */
export function visibleToViewer(viewerId: string | null): SQL {
  const visible = sql`(NOT r.flagged AND NOT u.shadowbanned)`;
  return viewerId === null ? visible : sql`(${visible} OR r.user_id = ${viewerId})`;
}

/** After a run was flagged: shadowban the player once they have enough flagged runs. */
export async function recordFlaggedRun(db: Database, userId: string): Promise<boolean> {
  const [row] = await db
    .select({ value: count() })
    .from(runs)
    .where(and(eq(runs.userId, userId), eq(runs.status, "submitted"), eq(runs.flagged, true)));
  if (!shouldShadowban(row?.value ?? 0)) return false;
  await db.update(users).set({ shadowbanned: true }).where(eq(users.id, userId));
  return true;
}
