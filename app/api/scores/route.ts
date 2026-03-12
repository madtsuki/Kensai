import { db } from "@/lib/db";
import { scores, sessions } from "@/lib/db/schema";
import {
  MAX_POINTS_PER_SECOND,
  MIN_SESSION_DURATION_MS,
} from "@/game/config/scoring";
import { auth } from "@/auth";
import { and, eq, sql } from "drizzle-orm";

interface ScoreSubmission {
  sessionId: string;
  score: number;
  stats?: Record<string, number>;
}

function getProp(obj: object, key: string): unknown {
  const desc = Object.getOwnPropertyDescriptor(obj, key);
  return desc?.value;
}

function isScoreSubmission(body: unknown): body is ScoreSubmission {
  if (typeof body !== "object" || body === null) return false;
  return (
    typeof getProp(body, "sessionId") === "string" &&
    typeof getProp(body, "score") === "number"
  );
}

function isRecordOfNumbers(
  value: unknown
): value is Record<string, number> {
  if (typeof value !== "object" || value === null) return false;
  for (const v of Object.values(value)) {
    if (typeof v !== "number") return false;
  }
  return true;
}

export async function POST(request: Request) {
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

  if (!isScoreSubmission(body)) {
    return Response.json(
      { error: "Missing required fields: sessionId (string), score (number)" },
      { status: 400 }
    );
  }

  const { sessionId, score, stats } = body;

  const statsToStore =
    stats !== undefined && isRecordOfNumbers(stats) ? stats : undefined;

  if (!Number.isInteger(score) || score < 0) {
    return Response.json(
      { error: "Score must be a non-negative integer" },
      { status: 400 }
    );
  }

  // Fetch the session — must exist, be unused, and belong to this user
  const [gameSession] = await db
    .select()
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
    return Response.json(
      { error: "Session not found, already used, or does not belong to you" },
      { status: 403 }
    );
  }

  // Plausibility check: score vs elapsed time
  const elapsedMs = Date.now() - gameSession.startedAt.getTime();

  if (elapsedMs < MIN_SESSION_DURATION_MS) {
    return Response.json(
      { error: "Session too short to submit a score" },
      { status: 422 }
    );
  }

  const elapsedSeconds = elapsedMs / 1000;
  const maxAllowedScore = Math.ceil(MAX_POINTS_PER_SECOND * elapsedSeconds);

  if (score > maxAllowedScore) {
    return Response.json(
      { error: "Score is not plausible for the session duration" },
      { status: 422 }
    );
  }

  // Persist score and mark session as used in a transaction
  await db.transaction(async (tx) => {
    await tx.insert(scores).values({
      userId,
      score,
      sessionId,
      ...(statsToStore !== undefined && { stats: statsToStore }),
    });
    await tx
      .update(sessions)
      .set({ used: true })
      .where(eq(sessions.id, sessionId));
  });

  // Return the player's rank (1-indexed)
  const rankResult = await db.execute<{ rank: string }>(
    sql`SELECT COUNT(*)::int + 1 AS rank FROM ${scores} WHERE score > ${score}`
  );

  const rank = Number(rankResult[0]?.rank ?? 1);

  return Response.json({ rank }, { status: 201 });
}
