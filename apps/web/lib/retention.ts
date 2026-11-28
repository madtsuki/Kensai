import { lt, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { authRateLimits, events, rateLimits, sessions, verifications } from "@kensai/db/schema";

/** How long we keep data that isn't tied to an account's lifetime (see /privacy). */
export const RETENTION = {
  analyticsEventsMonths: 13,
  expiredTokensDays: 1,
  idleRateLimitDays: 1,
} as const;

/** Share of event batches that also prune old data (keeps it cheap without a cron). */
const PRUNE_PROBABILITY = 0.01;

export async function pruneExpiredData(db: Database): Promise<void> {
  await db.delete(events).where(lt(events.createdAt, sql`now() - make_interval(months => ${RETENTION.analyticsEventsMonths})`));
  await db.delete(verifications).where(lt(verifications.expiresAt, sql`now() - make_interval(days => ${RETENTION.expiredTokensDays})`));
  await db.delete(sessions).where(lt(sessions.expiresAt, sql`now() - make_interval(days => ${RETENTION.expiredTokensDays})`));
  await db
    .delete(authRateLimits)
    .where(lt(authRateLimits.lastRequest, sql`(extract(epoch from now() - make_interval(days => ${RETENTION.idleRateLimitDays})) * 1000)::bigint`));
  await db.delete(rateLimits).where(lt(rateLimits.updatedAt, sql`now() - make_interval(days => ${RETENTION.idleRateLimitDays})`));
}

/** Occasionally prune; failures are logged, never surfaced to the caller. */
export async function maybePruneExpiredData(db: Database, roll: number = Math.random()): Promise<void> {
  if (roll >= PRUNE_PROBABILITY) return;
  try {
    await pruneExpiredData(db);
  } catch (error) {
    console.error("Retention prune failed", error);
  }
}
