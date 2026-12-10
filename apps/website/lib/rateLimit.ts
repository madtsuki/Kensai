import { sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { rateLimits } from "@kensai/db/schema";
import { jsonError } from "@/lib/api";

export interface RateLimitRule {
  /** Burst size. */
  readonly capacity: number;
  /** Tokens added back per second. */
  readonly refillPerSecond: number;
}

export const RATE_LIMITS = {
  runStart: { capacity: 10, refillPerSecond: 10 / 60 },
  runComplete: { capacity: 10, refillPerSecond: 10 / 60 },
  /** Two per room (enter, clear); a fast player clears a room every few seconds. */
  runCheckpoint: { capacity: 60, refillPerSecond: 1 },
  /** Gear changes from the Armory during a run. */
  runEquip: { capacity: 30, refillPerSecond: 30 / 60 },
  unlock: { capacity: 20, refillPerSecond: 20 / 60 },
  salvage: { capacity: 30, refillPerSecond: 30 / 60 },
  /** Gear saved per hero from the Armory and profile page (drag and drop, so bursts). */
  loadout: { capacity: 60, refillPerSecond: 1 },
  /** Settings saves (volume sliders and key rebinds come in bursts). */
  settings: { capacity: 30, refillPerSecond: 30 / 60 },
  /** Device sign-ins started with madtsuki, per IP (each one asks madtsuki for a code). */
  madtsukiDeviceStart: { capacity: 10, refillPerSecond: 10 / 600 },
  /** Device sign-in polls per IP; a client polls every few seconds while the player approves. */
  madtsukiDevicePoll: { capacity: 60, refillPerSecond: 1 },
  accountUpdate: { capacity: 10, refillPerSecond: 10 / 600 },
  accountExport: { capacity: 5, refillPerSecond: 5 / 3600 },
} as const satisfies Record<string, RateLimitRule>;

/**
 * Postgres token bucket: one atomic upsert refills by elapsed time and takes a token.
 * Returns true when the action is allowed.
 */
export async function consumeToken(db: Database, key: string, rule: RateLimitRule): Promise<boolean> {
  const rows = await db
    .insert(rateLimits)
    .values({ key, tokens: rule.capacity - 1, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: rateLimits.key,
      set: {
        tokens: sql`GREATEST(-1, LEAST(${rule.capacity}, ${rateLimits.tokens} + EXTRACT(EPOCH FROM (now() - ${rateLimits.updatedAt})) * ${rule.refillPerSecond}) - 1)`,
        updatedAt: sql`now()`,
      },
    })
    .returning({ tokens: rateLimits.tokens });
  return (rows[0]?.tokens ?? -1) >= 0;
}

/** Best-effort client IP from proxy headers (Vercel sets x-forwarded-for). */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return forwarded?.split(",")[0]?.trim() || request.headers.get("x-real-ip") || "unknown";
}

/** Returns a 429 response when limited, otherwise null. */
export async function rateLimited(db: Database, key: string, rule: RateLimitRule): Promise<Response | null> {
  const allowed = await consumeToken(db, key, rule);
  return allowed ? null : jsonError(429, "Too many requests, slow down");
}
