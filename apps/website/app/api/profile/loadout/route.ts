import { getDb } from "@kensai/db";
import { loadoutSeedRequestSchema, loadoutSlotRequestSchema } from "@kensai/game/shared/loot/loadouts";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { saveLoadoutSlot, seedLoadouts } from "@/lib/loadouts";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

/** Save one slot of a hero's gear for its next standard run: `{ heroId, slot, itemId | null }` → `{ loadouts }`. */
export async function PATCH(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = loadoutSlotRequestSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: heroId (playable hero), slot, itemId (uuid or null)");

    const db = getDb();
    const limited = await rateLimited(db, `loadout:${user.id}`, RATE_LIMITS.loadout);
    if (limited !== null) return limited;
    const result = await saveLoadoutSlot(db, user.id, parsed.data);
    if (!result.ok) return jsonError(400, result.reason);
    return Response.json({ loadouts: result.loadouts });
  });
}

/** Fill a never-synced server copy with this device's loadouts: `{ loadouts }` → the stored `{ loadouts }`. */
export async function PUT(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = loadoutSeedRequestSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: loadouts");

    const db = getDb();
    const limited = await rateLimited(db, `loadout:${user.id}`, RATE_LIMITS.loadout);
    if (limited !== null) return limited;
    return Response.json({ loadouts: await seedLoadouts(db, user.id, parsed.data.loadouts) });
  });
}
