import { eq } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { handleRoute, jsonError } from "@/lib/api";
import { sendVerificationEmail } from "@/lib/accountEmails";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

/** Send a fresh verification link to the signed-in account's email. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const sessionUser = await currentUser();
    if (sessionUser === null || sessionUser.isGuest) return jsonError(401, "Unauthorized");
    const db = getDb();
    const limited = await rateLimited(db, `verify-email:${sessionUser.id}`, RATE_LIMITS.verificationEmail);
    if (limited !== null) return limited;
    const [user] = await db
      .select({ email: users.email, verifiedAt: users.emailVerifiedAt })
      .from(users)
      .where(eq(users.id, sessionUser.id))
      .limit(1);
    if (!user?.email) return jsonError(400, "This account has no email address");
    if (user.verifiedAt !== null) return Response.json({ ok: true, alreadyVerified: true });
    const delivery = await sendVerificationEmail(db, request, sessionUser.id, user.email);
    if (delivery === "failed") return jsonError(502, "Could not send the email, try again later");
    return Response.json({ ok: true, alreadyVerified: false });
  });
}
