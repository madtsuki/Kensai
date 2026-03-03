import { db } from "@/lib/db";
import { sessions } from "@/lib/db/schema";
import { auth } from "@clerk/nextjs/server";

export async function POST() {
  const { userId } = await auth();

  if (!userId) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  const [session] = await db
    .insert(sessions)
    .values({ userId })
    .returning({ id: sessions.id });

  return Response.json({ sessionId: session.id }, { status: 201 });
}
