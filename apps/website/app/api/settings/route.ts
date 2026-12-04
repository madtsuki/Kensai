import { getDb } from "@kensai/db";
import { userSettings } from "@kensai/db/schema";
import { currentUser } from "@/lib/profiles";
import { eq } from "drizzle-orm";
import { DEFAULT_SETTINGS, gameSettingsSchema, parseSettingsLenient } from "@kensai/settings/settings";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

export async function GET() {
  return handleRoute(async () => {
    const userId = (await currentUser())?.id;
    if (!userId) return jsonError(401, "Unauthorized");

    const [row] = await getDb()
      .select()
      .from(userSettings)
      .where(eq(userSettings.userId, userId))
      .limit(1);

    const settings = row === undefined ? DEFAULT_SETTINGS : parseSettingsLenient(row.settings);
    return Response.json({ settings });
  });
}

export async function PUT(request: Request) {
  return handleRoute(async () => {
    const userId = (await currentUser())?.id;
    if (!userId) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");

    const parsed = gameSettingsSchema.safeParse(json.body);
    if (!parsed.success) {
      return jsonError(
        400,
        "Invalid settings: must include aimMode, keybindings, musicVolume (0-1), sfxVolume (0-1)"
      );
    }
    const settings = parsed.data;

    const db = getDb();
    const limited = await rateLimited(db, `settings:${userId}`, RATE_LIMITS.settings);
    if (limited !== null) return limited;

    await db
      .insert(userSettings)
      .values({ userId, settings })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: { settings, updatedAt: new Date() },
      });

    return Response.json({ settings });
  });
}
