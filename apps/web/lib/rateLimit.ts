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
  register: { capacity: 5, refillPerSecond: 5 / 600 },
  guestSignIn: { capacity: 10, refillPerSecond: 10 / 600 },
  unlock: { capacity: 20, refillPerSecond: 20 / 60 },
  signInIp: { capacity: 20, refillPerSecond: 20 / 600 },
  signInEmail: { capacity: 5, refillPerSecond: 5 / 900 },
  passwordResetIp: { capacity: 5, refillPerSecond: 5 / 3600 },
  passwordResetEmail: { capacity: 3, refillPerSecond: 3 / 3600 },
  verificationEmail: { capacity: 3, refillPerSecond: 3 / 3600 },
  tokenRedeem: { capacity: 10, refillPerSecond: 10 / 600 },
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
