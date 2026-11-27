import { getDb } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { auth } from "@/auth";
import { handleRoute, jsonError } from "@/lib/api";

export async function POST() {
  return handleRoute(async () => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return jsonError(401, "Unauthorized");

    const [gameSession] = await getDb()
      .insert(sessions)
      .values({ userId })
      .returning({ id: sessions.id });
    if (!gameSession) return jsonError(500, "Failed to create session");

    return Response.json({ sessionId: gameSession.id }, { status: 201 });
  });
}
