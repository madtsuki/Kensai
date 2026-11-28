import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { tokenSchema } from "@/lib/accountSchemas";
import { consumeAuthToken } from "@/lib/authTokens";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const bodySchema = z.object({ token: tokenSchema });

/** Redeem an email verification link. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const db = getDb();
    const limited = await rateLimited(db, `redeem:${clientIp(request)}`, RATE_LIMITS.tokenRedeem);
    if (limited !== null) return limited;
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = bodySchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid token");

    const userId = await consumeAuthToken(db, parsed.data.token, "verify-email");
    if (userId === null) return jsonError(400, "This verification link is invalid or has expired");
    await db
      .update(users)
      .set({ emailVerifiedAt: sql`COALESCE(${users.emailVerifiedAt}, now())` })
      .where(eq(users.id, userId));
    return Response.json({ ok: true });
  });
}
