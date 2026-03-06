import { db } from "@/lib/db";
import { scores, users } from "@/lib/db/schema";
import { desc, inArray } from "drizzle-orm";

const TOP_N = 10;

export async function GET() {
  const topScores = await db
    .select({
      id: scores.id,
      userId: scores.userId,
      score: scores.score,
      createdAt: scores.createdAt,
    })
    .from(scores)
    .orderBy(desc(scores.score))
    .limit(TOP_N);

  if (topScores.length === 0) {
    return Response.json({ leaderboard: [] });
  }

  const uniqueUserIds = [...new Set(topScores.map((s) => s.userId))];
  const userRows = await db
    .select({ id: users.id, name: users.name, email: users.email })
    .from(users)
    .where(inArray(users.id, uniqueUserIds));

  const usernameById = new Map(
    userRows.map((u) => [
      u.id,
      u.name ?? u.email ?? "Unknown",
    ])
  );

  const leaderboard = topScores.map((entry, index) => ({
    rank: index + 1,
    score: entry.score,
    username: usernameById.get(entry.userId) ?? "Unknown",
    createdAt: entry.createdAt,
  }));

  return Response.json({ leaderboard });
}
