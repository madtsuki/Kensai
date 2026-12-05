import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { playerProfiles, runs } from "@kensai/db/schema";
import { handleRoute, jsonError } from "@/lib/api";
import { currentUser, ensureProfile } from "@/lib/profiles";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const idSchema = z.uuid();
/** The rewarded ad has to be claimed soon after the run ends. */
const CLAIM_WINDOW_MS = 10 * 60 * 1000;

/**
 * Double a submitted run's souls after a rewarded ad. Once per run, only for
 * the owner, only shortly after the run ended, never for a flagged run. The ad is
 * watched on the client: no provider here offers server-side proof of a view.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");
    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const db = getDb();
    // Limit per account and per IP (many guest accounts from one machine).
    for (const key of [`double-souls:${user.id}`, `double-souls-ip:${clientIp(request)}`]) {
      const limited = await rateLimited(db, key, RATE_LIMITS.runComplete);
      if (limited !== null) return limited;
    }

    const doubled = await db.transaction(async (transaction) => {
      const [claimed] = await transaction
        .update(runs)
        .set({ soulsDoubled: true })
        .where(
          and(
            eq(runs.id, id),
            eq(runs.userId, user.id),
            eq(runs.status, "submitted"),
            eq(runs.soulsDoubled, false),
            // Flagged runs keep their souls but get no bonus on top.
            eq(runs.flagged, false),
            gt(runs.endedAt, new Date(Date.now() - CLAIM_WINDOW_MS))
          )
        )
        .returning({ soulsEarned: runs.soulsEarned });
      if (!claimed) return null;
      await ensureProfile(transaction, user.id);
      await transaction
        .update(playerProfiles)
        .set({ souls: sql`${playerProfiles.souls} + ${claimed.soulsEarned}`, updatedAt: new Date() })
        .where(eq(playerProfiles.userId, user.id));
      return claimed.soulsEarned;
    });
    if (doubled === null) return jsonError(409, "Not eligible to double souls");

    const profile = await ensureProfile(db, user.id);
    return Response.json({ souls: profile.souls, bonus: doubled });
  });
}
