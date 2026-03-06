import { db } from "@/lib/db";
import { rounds, sessions } from "@/lib/db/schema";
import { auth } from "@/auth";
import { and, eq } from "drizzle-orm";

interface RoundSubmission {
  sessionId: string;
  roundNumber: number;
  kills: number;
  durationMs: number;
  scoreAtEnd: number;
}

function isRoundSubmission(body: unknown): body is RoundSubmission {
  return (
    typeof body === "object" &&
    body !== null &&
    typeof (body as Record<string, unknown>).sessionId === "string" &&
    typeof (body as Record<string, unknown>).roundNumber === "number" &&
    typeof (body as Record<string, unknown>).kills === "number" &&
    typeof (body as Record<string, unknown>).durationMs === "number" &&
    typeof (body as Record<string, unknown>).scoreAtEnd === "number"
  );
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

  if (!isRoundSubmission(body)) {
    return Response.json(
      {
        error:
          "Missing required fields: sessionId (string), roundNumber (number), kills (number), durationMs (number), scoreAtEnd (number)",
      },
      { status: 400 }
    );
  }

  const { sessionId, roundNumber, kills, durationMs, scoreAtEnd } = body;

  if (
    !Number.isInteger(roundNumber) ||
    roundNumber < 1 ||
    !Number.isInteger(kills) ||
    kills < 0 ||
    !Number.isInteger(durationMs) ||
    durationMs < 0 ||
    !Number.isInteger(scoreAtEnd) ||
    scoreAtEnd < 0
  ) {
    return Response.json(
      { error: "Invalid round data: values must be non-negative integers" },
      { status: 400 }
    );
  }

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
      {
        error:
          "Session not found, already used, or does not belong to you",
      },
      { status: 403 }
    );
  }

  await db.insert(rounds).values({
    sessionId,
    roundNumber,
    kills,
    durationMs,
    scoreAtEnd,
  });

  return Response.json({ ok: true }, { status: 201 });
}
