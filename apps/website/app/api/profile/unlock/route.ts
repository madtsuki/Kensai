import { z } from "zod";
import { getDb } from "@kensai/db";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { currentUser, ensureProfile, loadProfileView, spendSouls } from "@/lib/profiles";
import { getUnlock, isPurchasable, isUnlockOffered } from "@kensai/game/shared/meta";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const unlockSchema = z.object({ unlockId: z.string().min(1).max(60) });

/** Spend souls on an unlock from the catalog in game/shared/meta.ts. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = unlockSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: unlockId (string)");

    const unlock = getUnlock(parsed.data.unlockId);
    if (unlock === undefined) return jsonError(404, "Unknown unlock");
    if (!isPurchasable(unlock)) return jsonError(403, "Exclusive unlocks are earned with medals, not bought");
    if (!isUnlockOffered(unlock)) return jsonError(403, "This unlock is not available right now");

    const db = getDb();
    const limited = await rateLimited(db, `unlock:${user.id}`, RATE_LIMITS.unlock);
    if (limited !== null) return limited;
    await ensureProfile(db, user.id);
    const purchased = await spendSouls(db, user.id, unlock.cost, unlock.id);
    if (!purchased) return jsonError(409, "Not enough souls, or already unlocked");

    const profile = await loadProfileView(db, user.id);
    return Response.json({ profile });
  });
}
