import { db } from "@/lib/db";
import { scores } from "@/lib/db/schema";
import { clerkClient } from "@clerk/nextjs/server";
import { desc } from "drizzle-orm";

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

  // Fetch display names from Clerk for all unique user IDs
  const uniqueUserIds = [...new Set(topScores.map((s) => s.userId))];
  const client = await clerkClient();
  const usersResponse = await client.users.getUserList({
    userId: uniqueUserIds,
    limit: uniqueUserIds.length,
  });

  const usernameById = new Map(
    usersResponse.data.map((u) => [
      u.id,
      u.username ?? u.firstName ?? u.emailAddresses[0]?.emailAddress ?? "Unknown",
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
