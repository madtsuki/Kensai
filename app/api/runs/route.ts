import { desc, eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { runs } from "@/lib/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { currentUser, ensureProfile } from "@/lib/profiles";
import { startRunSchema } from "@/lib/runSchemas";
import { generateSeed } from "@/game/core/rng";
import { isHeroUnlocked } from "@/game/shared/meta";

/** Start a run: the server picks the seed so it can regenerate the floors later. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = startRunSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: heroId (string), mode? (standard|daily)");

    const db = getDb();
    const profile = await ensureProfile(db, user.id);
    if (!isHeroUnlocked(parsed.data.heroId, profile.unlocks)) return jsonError(403, "Hero is locked");

    const seed = generateSeed();
    const [run] = await db
      .insert(runs)
      .values({ userId: user.id, seed, mode: parsed.data.mode, heroId: parsed.data.heroId })
      .returning({ id: runs.id, seed: runs.seed, mode: runs.mode });
    if (!run) return jsonError(500, "Failed to create run");

    return Response.json({ runId: run.id, seed: run.seed, mode: run.mode }, { status: 201 });
  });
}

/** The signed-in player's recent runs. */
export async function GET() {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const history = await getDb()
      .select({
        id: runs.id,
        heroId: runs.heroId,
        mode: runs.mode,
        status: runs.status,
        score: runs.score,
        soulsEarned: runs.soulsEarned,
        result: runs.result,
        startedAt: runs.startedAt,
        endedAt: runs.endedAt,
      })
      .from(runs)
      .where(eq(runs.userId, user.id))
      .orderBy(desc(runs.startedAt))
      .limit(25);

    return Response.json({ runs: history });
  });
}
