import { db } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { auth } from "@/auth";

export async function POST() {
  const session = await auth();
  const userId = session?.user?.id;

  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [gameSession] = await db
    .insert(sessions)
    .values({ userId })
    .returning({ id: sessions.id });

  return Response.json({ sessionId: gameSession.id }, { status: 201 });
}
