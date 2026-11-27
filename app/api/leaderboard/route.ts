import { getDb } from "@/lib/db";
import { scores, users } from "@/lib/db/schema";
import { desc, inArray } from "drizzle-orm";
import { handleRoute } from "@/lib/api";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parseLimit(request: Request): number {
  const raw = new URL(request.url).searchParams.get("limit");
  const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_LIMIT;
  return Math.min(parsed, MAX_LIMIT);
}

export async function GET(request: Request) {
  return handleRoute(async () => {
    const db = getDb();
    const topScores = await db
      .select({
        userId: scores.userId,
        score: scores.score,
        createdAt: scores.createdAt,
      })
      .from(scores)
      .orderBy(desc(scores.score))
      .limit(parseLimit(request));

    if (topScores.length === 0) {
      return Response.json({ leaderboard: [] });
    }

    const uniqueUserIds = [...new Set(topScores.map((entry) => entry.userId))];
    const userRows = await db
      .select({ id: users.id, name: users.name })
      .from(users)
      .where(inArray(users.id, uniqueUserIds));

    // Never expose emails: fall back to an anonymous label.
    const usernameById = new Map(
      userRows.map((user) => [user.id, user.name ?? "Anonymous"])
    );

    const leaderboard = topScores.map((entry, index) => ({
      rank: index + 1,
      score: entry.score,
      username: usernameById.get(entry.userId) ?? "Anonymous",
      createdAt: entry.createdAt,
    }));

    return Response.json({ leaderboard });
  });
}
