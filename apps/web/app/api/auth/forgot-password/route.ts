import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { emailSchema } from "@/lib/accountSchemas";
import { sendPasswordResetEmail } from "@/lib/accountEmails";
import { clientIp, consumeToken, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const bodySchema = z.object({ email: emailSchema });

/**
 * Send a password reset link. Always answers 200 so the endpoint can't be used
 * to find out which emails have accounts.
 */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const db = getDb();
    const limited = await rateLimited(db, `reset:${clientIp(request)}`, RATE_LIMITS.passwordResetIp);
    if (limited !== null) return limited;
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = bodySchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid email");
    const { email } = parsed.data;

    if (await consumeToken(db, `reset-email:${email}`, RATE_LIMITS.passwordResetEmail)) {
      const [user] = await db
        .select({ id: users.id, email: users.email })
        .from(users)
        .where(sql`lower(${users.email}) = ${email}`)
        .limit(1);
      if (user?.email) await sendPasswordResetEmail(db, request, user.id, user.email);
    }
    return Response.json({ ok: true });
  });
}
