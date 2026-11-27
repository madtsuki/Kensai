import { and, desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { runs, users } from "@/lib/db/schema";
import { handleRoute } from "@/lib/api";

const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;

function parseLimit(request: Request): number {
  const raw = new URL(request.url).searchParams.get("limit");
  const parsed = raw === null ? Number.NaN : Number.parseInt(raw, 10);
  if (!Number.isInteger(parsed) || parsed < 1) return DEFAULT_LIMIT;
  return Math.min(parsed, MAX_LIMIT);
}

/** Top submitted runs. Display names only, never emails. Boards per mode/date arrive in Phase 7. */
export async function GET(request: Request) {
  return handleRoute(async () => {
    const top = await getDb()
      .select({
        score: runs.score,
        heroId: runs.heroId,
        createdAt: runs.endedAt,
        username: users.displayName,
      })
      .from(runs)
      .innerJoin(users, eq(users.id, runs.userId))
      .where(and(eq(runs.status, "submitted"), eq(runs.mode, "standard")))
      .orderBy(desc(runs.score))
      .limit(parseLimit(request));

    const leaderboard = top.map((entry, index) => ({
      rank: index + 1,
      score: entry.score,
      username: entry.username,
      heroId: entry.heroId,
      createdAt: entry.createdAt?.toISOString() ?? "",
    }));
    return Response.json({ leaderboard });
  });
}
