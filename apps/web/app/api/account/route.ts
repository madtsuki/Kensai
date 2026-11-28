import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { validateDisplayName } from "@/lib/displayName";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const renameSchema = z.object({ displayName: z.string().max(64) });
const deleteSchema = z.object({ confirm: z.literal("DELETE") });

/** Change the display name shown on leaderboards. */
export async function PATCH(request: Request) {
  return handleRoute(async () => {
    const sessionUser = await currentUser();
    if (sessionUser === null) return jsonError(401, "Unauthorized");
    if (sessionUser.isGuest) return jsonError(403, "Create an account to pick a name");
    const db = getDb();
    const limited = await rateLimited(db, `account:${sessionUser.id}`, RATE_LIMITS.accountUpdate);
    if (limited !== null) return limited;
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = renameSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "displayName is required");
    const name = validateDisplayName(parsed.data.displayName);
    if (!name.ok) return jsonError(400, name.error);
    await db.update(users).set({ displayName: name.name, updatedAt: new Date() }).where(eq(users.id, sessionUser.id));
    return Response.json({ ok: true, displayName: name.name });
  });
}

/**
 * Delete the signed-in player (account or guest). Runs, profile, settings,
 * sessions and sign-in accounts cascade; analytics events are kept without the user id.
 * The client signs out afterwards.
 */
export async function DELETE(request: Request) {
  return handleRoute(async () => {
    const sessionUser = await currentUser();
    if (sessionUser === null) return jsonError(401, "Unauthorized");
    const json = await readJson(request);
    if (!json.ok || !deleteSchema.safeParse(json.body).success) {
      return jsonError(400, 'Send { "confirm": "DELETE" } to delete your account');
    }
    await getDb().delete(users).where(eq(users.id, sessionUser.id));
    return Response.json({ ok: true });
  });
}
