import { createHash, randomBytes } from "node:crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { authTokens, type AuthTokenPurpose } from "@kensai/db/schema";

export const TOKEN_TTL_MS: Readonly<Record<AuthTokenPurpose, number>> = {
  "verify-email": 24 * 60 * 60 * 1000,
  "reset-password": 60 * 60 * 1000,
};

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

/**
 * Issue a new token for an email link. Earlier unused tokens of the same
 * purpose are revoked, so only the latest email works.
 */
export async function issueAuthToken(db: Database, userId: string, purpose: AuthTokenPurpose, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await db.delete(authTokens).where(and(eq(authTokens.userId, userId), eq(authTokens.purpose, purpose), isNull(authTokens.usedAt)));
  await db.insert(authTokens).values({
    tokenHash: hashToken(token),
    userId,
    purpose,
    expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[purpose]),
  });
  return token;
}

/** Atomically mark a token used. Returns its user id, or null when unknown, used or expired. */
export async function consumeAuthToken(db: Database, token: string, purpose: AuthTokenPurpose): Promise<string | null> {
  if (token.length < 16 || token.length > 128) return null;
  const [row] = await db
    .update(authTokens)
    .set({ usedAt: new Date() })
    .where(
      and(
        eq(authTokens.tokenHash, hashToken(token)),
        eq(authTokens.purpose, purpose),
        isNull(authTokens.usedAt),
        gt(authTokens.expiresAt, new Date())
      )
    )
    .returning({ userId: authTokens.userId });
  return row?.userId ?? null;
}
