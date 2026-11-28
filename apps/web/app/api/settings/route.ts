import { getDb } from "@kensai/db";
import { userSettings } from "@kensai/db/schema";
import { auth } from "@/auth";
import { eq } from "drizzle-orm";
import { DEFAULT_SETTINGS, gameSettingsSchema, parseSettingsLenient } from "@kensai/settings/settings";
import { handleRoute, jsonError, readJson } from "@/lib/api";

export async function GET() {
  return handleRoute(async () => {
    const session = await auth();
    const userId = session?.user?.id;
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
    const session = await auth();
    const userId = session?.user?.id;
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

    await getDb()
      .insert(userSettings)
      .values({ userId, settings })
      .onConflictDoUpdate({
        target: userSettings.userId,
        set: { settings, updatedAt: new Date() },
      });

    return Response.json({ settings });
  });
}
