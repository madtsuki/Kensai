import { db } from "@/lib/db";
import { userSettings } from "@/lib/db/schema";
import { auth } from "@/auth";
import { eq } from "drizzle-orm";
import type { GameSettings } from "@/lib/settings";
import { DEFAULT_SETTINGS } from "@/lib/settings";

function getProp(obj: object, key: string): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  return desc?.value;
}

function isValidSettings(body: unknown): body is GameSettings {
  if (typeof body !== "object" || body === null) return false;
  const aimMode = getProp(body, "aimMode");
  if (aimMode !== "aim" && aimMode !== "straight") return false;
  const keybindings = getProp(body, "keybindings");
  if (typeof keybindings !== "object" || keybindings === null) return false;
  const keys = [
    "moveUp",
    "moveDown",
    "moveLeft",
    "moveRight",
    "shoot",
    "pause",
  ] as const;
  for (const key of keys) {
    const val = Object.getOwnPropertyDescriptor(keybindings, key)?.value;
    if (typeof val !== "number") return false;
  }
  const musicVolume = getProp(body, "musicVolume");
  const sfxVolume = getProp(body, "sfxVolume");
  if (typeof musicVolume !== "number" || typeof sfxVolume !== "number") {
    return false;
  }
  if (
    musicVolume < 0 ||
    musicVolume > 1 ||
    sfxVolume < 0 ||
    sfxVolume > 1
  ) {
    return false;
  }
  return true;
}

export async function GET() {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, userId))
    .limit(1);

  const settings: GameSettings = row?.settings ?? DEFAULT_SETTINGS;
  return Response.json({ settings });
}

export async function PUT(request: Request) {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON" }, { status: 400 });
  }

  if (!isValidSettings(body)) {
    return Response.json(
      {
        error:
          "Invalid settings: must include aimMode, keybindings, musicVolume (0-1), sfxVolume (0-1)",
      },
      { status: 400 }
    );
  }

  await db
    .insert(userSettings)
    .values({
      userId,
      settings: body,
    })
    .onConflictDoUpdate({
      target: userSettings.userId,
      set: {
        settings: body,
        updatedAt: new Date(),
      },
    });

  return Response.json({ settings: body });
}
