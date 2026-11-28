import bcrypt from "bcryptjs";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { firstIssue, passwordSchema, tokenSchema } from "@/lib/accountSchemas";
import { consumeAuthToken } from "@/lib/authTokens";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const bodySchema = z.object({ token: tokenSchema, password: passwordSchema });

/** Set a new password from a reset link. The link also proves the email, so it is marked verified. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const db = getDb();
    const limited = await rateLimited(db, `redeem:${clientIp(request)}`, RATE_LIMITS.tokenRedeem);
    if (limited !== null) return limited;
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = bodySchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, firstIssue(parsed.error));

    const userId = await consumeAuthToken(db, parsed.data.token, "reset-password");
    if (userId === null) return jsonError(400, "This reset link is invalid or has expired");
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    await db
      .update(users)
      .set({ passwordHash, emailVerifiedAt: sql`COALESCE(${users.emailVerifiedAt}, now())` })
      .where(eq(users.id, userId));
    return Response.json({ ok: true });
  });
}
