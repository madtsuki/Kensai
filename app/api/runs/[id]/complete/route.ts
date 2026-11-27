import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@/lib/db";
import { playerProfiles, runs } from "@/lib/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { addRunToTotals, currentUser, EMPTY_TOTALS, ensureProfile } from "@/lib/profiles";
import { completeRunSchema } from "@/lib/runSchemas";
import { soulsForRun } from "@/game/shared/meta";
import { MAX_POINTS_PER_SECOND, MIN_SESSION_DURATION_MS } from "@/game/shared/scoring";

class RunRejected extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
    this.name = "RunRejected";
  }
}

const idSchema = z.uuid();

/** Finish a run: claim it atomically (active -> submitted), award souls, update totals. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = completeRunSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: score and result are required");
    const { score, result } = parsed.data;

    const db = getDb();
    let soulsEarned = 0;
    try {
      await db.transaction(async (transaction) => {
        const [claimed] = await transaction
          .update(runs)
          .set({ status: "submitted", endedAt: new Date() })
          .where(and(eq(runs.id, id), eq(runs.userId, user.id), eq(runs.status, "active")))
          .returning({ startedAt: runs.startedAt });
        if (!claimed) throw new RunRejected(403, "Run not found, already finished, or not yours");

        const elapsedMs = Date.now() - claimed.startedAt.getTime();
        if (elapsedMs < MIN_SESSION_DURATION_MS) throw new RunRejected(422, "Run too short");
        if (score > Math.ceil(MAX_POINTS_PER_SECOND * (elapsedMs / 1000))) {
          throw new RunRejected(422, "Score is not plausible for the run duration");
        }

        soulsEarned = soulsForRun(result);
        await transaction.update(runs).set({ score, result, soulsEarned }).where(eq(runs.id, id));

        const profile = await ensureProfile(transaction, user.id);
        await transaction
          .update(playerProfiles)
          .set({
            souls: profile.souls + soulsEarned,
            statsTotals: addRunToTotals(profile.statsTotals ?? EMPTY_TOTALS, {
              score,
              kills: result.kills,
              floorReached: result.floorReached,
              victory: result.victory,
            }),
            updatedAt: new Date(),
          })
          .where(eq(playerProfiles.userId, user.id));
      });
    } catch (error) {
      if (error instanceof RunRejected) {
        // Keep a record of the rejection without touching souls.
        await db.update(runs).set({ status: "rejected", endedAt: new Date() }).where(and(eq(runs.id, id), eq(runs.userId, user.id), eq(runs.status, "active")));
        return jsonError(error.status, error.message);
      }
      throw error;
    }

    const [higher] = await db
      .select({ value: count() })
      .from(runs)
      .where(and(eq(runs.status, "submitted"), gt(runs.score, score)));
    const profile = await ensureProfile(db, user.id);

    return Response.json({ rank: (higher?.value ?? 0) + 1, soulsEarned, souls: profile.souls }, { status: 200 });
  });
}
