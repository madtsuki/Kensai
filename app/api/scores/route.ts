import { getDb } from "@/lib/db";
import { scores, sessions } from "@/lib/db/schema";
import {
  MAX_POINTS_PER_SECOND,
  MIN_SESSION_DURATION_MS,
} from "@/game/config/scoring";
import { auth } from "@/auth";
import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { handleRoute, jsonError, readJson } from "@/lib/api";

const scoreSubmissionSchema = z.object({
  sessionId: z.uuid(),
  score: z.number().int().min(0),
  stats: z.record(z.string(), z.number()).optional(),
});

class SubmissionRejected extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "SubmissionRejected";
  }
}

export async function POST(request: Request) {
  return handleRoute(async () => {
    const session = await auth();
    const userId = session?.user?.id;
    if (!userId) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");

    const parsed = scoreSubmissionSchema.safeParse(json.body);
    if (!parsed.success) {
      return jsonError(
        400,
        "Invalid body: sessionId (uuid), score (non-negative integer), stats? (record of numbers)"
      );
    }
    const { sessionId, score, stats } = parsed.data;

    const db = getDb();
    try {
      await db.transaction(async (transaction) => {
        // Atomically claim the session: only one submission can flip used=false to true.
        const [claimed] = await transaction
          .update(sessions)
          .set({ used: true })
          .where(
            and(
              eq(sessions.id, sessionId),
              eq(sessions.userId, userId),
              eq(sessions.used, false)
            )
          )
          .returning({ startedAt: sessions.startedAt });

        if (!claimed) {
          throw new SubmissionRejected(
            403,
            "Session not found, already used, or does not belong to you"
          );
        }

        const elapsedMs = Date.now() - claimed.startedAt.getTime();
        if (elapsedMs < MIN_SESSION_DURATION_MS) {
          throw new SubmissionRejected(422, "Session too short to submit a score");
        }
        const maxAllowedScore = Math.ceil(MAX_POINTS_PER_SECOND * (elapsedMs / 1000));
        if (score > maxAllowedScore) {
          throw new SubmissionRejected(422, "Score is not plausible for the session duration");
        }

        await transaction.insert(scores).values({
          userId,
          score,
          sessionId,
          ...(stats !== undefined && { stats }),
        });
      });
    } catch (error) {
      // Throwing inside the transaction rolls back the session claim.
      if (error instanceof SubmissionRejected) {
        return jsonError(error.status, error.message);
      }
      throw error;
    }

    const [higher] = await db
      .select({ value: count() })
      .from(scores)
      .where(gt(scores.score, score));
    const rank = (higher?.value ?? 0) + 1;

    return Response.json({ rank }, { status: 201 });
  });
}
