import { z } from "zod";
import { getDb } from "@kensai/db";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { salvageItem } from "@/lib/loot";
import { currentUser, ensureProfile, loadProfileView } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const salvageSchema = z.object({ itemId: z.uuid() });

/** Turn an owned item into souls (content/balance.ts `loot.salvageSouls`). */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = salvageSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: itemId (uuid)");

    const db = getDb();
    const limited = await rateLimited(db, `salvage:${user.id}`, RATE_LIMITS.salvage);
    if (limited !== null) return limited;
    await ensureProfile(db, user.id);
    const souls = await salvageItem(db, user.id, parsed.data.itemId);
    if (souls === null) return jsonError(404, "Item not found");

    const profile = await loadProfileView(db, user.id);
    return Response.json({ souls, profile });
  });
}
