import { getDb } from "@/lib/db";
import { rounds, sessions } from "@/lib/db/schema";
import { auth } from "@/auth";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { handleRoute, jsonError, readJson } from "@/lib/api";

const nonNegativeInteger = z.number().int().min(0);

const roundSubmissionSchema = z.object({
  sessionId: z.uuid(),
  roundNumber: z.number().int().min(1),
  kills: nonNegativeInteger,
  durationMs: nonNegativeInteger,
  scoreAtEnd: nonNegativeInteger,
});

export async function POST(request: Request) {
  return handleRoute(async () => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");

    const parsed = roundSubmissionSchema.safeParse(json.body);
    if (!parsed.success) {
      return jsonError(
        400,
        "Invalid round data: sessionId (uuid), roundNumber (>=1), kills, durationMs, scoreAtEnd (non-negative integers)"
      );
    }
    const { sessionId, roundNumber, kills, durationMs, scoreAtEnd } = parsed.data;

    const db = getDb();
    const [gameSession] = await db
      .select({ id: sessions.id })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.userId, userId),
          eq(sessions.used, false)
        )
      )
      .limit(1);

    if (!gameSession) {
      return jsonError(403, "Session not found, already used, or does not belong to you");
    }

    await db.insert(rounds).values({ sessionId, roundNumber, kills, durationMs, scoreAtEnd });
    return Response.json({ ok: true }, { status: 201 });
  });
}
