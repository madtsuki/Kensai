import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { playerProfiles, runs } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { addRunToTotals, currentUser, EMPTY_TOTALS, ensureProfile } from "@/lib/profiles";
import { completeRunSchema } from "@/lib/runSchemas";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { soulsForRun } from "@kensai/game/shared/meta";
import { MIN_SESSION_DURATION_MS } from "@kensai/game/shared/scoring";
import { validateRun } from "@kensai/game/shared/validation/validateRun";

const idSchema = z.uuid();

/**
 * Finish a run. The server regenerates the floors from the run's seed, checks
 * the log, and computes the score itself. Valid runs go active -> submitted
 * (atomically) and earn souls; invalid ones are kept as rejected.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = completeRunSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: a run log is required");
    const { log } = parsed.data;

    const db = getDb();
    const limited = await rateLimited(db, `run-complete:${user.id}`, RATE_LIMITS.runComplete);
    if (limited !== null) return limited;

    const [run] = await db
      .select({ seed: runs.seed, startedAt: runs.startedAt, status: runs.status })
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
      .limit(1);
    if (!run || run.status !== "active") return jsonError(403, "Run not found, already finished, or not yours");

    const profile = await ensureProfile(db, user.id);
    const serverElapsedMs = Date.now() - run.startedAt.getTime();
    const validation =
      serverElapsedMs < MIN_SESSION_DURATION_MS
        ? { ok: false as const, reason: "run too short" }
        : log.durationMs > serverElapsedMs + 5000
          ? { ok: false as const, reason: "run log longer than the real run" }
          : validateRun(run.seed, log, profile.unlocks);

    if (!validation.ok) {
      await db
        .update(runs)
        .set({ status: "rejected", endedAt: new Date(), result: { ...log, rejectionReason: validation.reason } })
        .where(and(eq(runs.id, id), eq(runs.status, "active")));
      return jsonError(422, `Run rejected: ${validation.reason}`);
    }

    const score = validation.score;
    const soulsEarned = soulsForRun({
      floorsCleared: log.floorsCleared,
      roomsCleared: log.rooms.filter((room) => room.clearedAtMs !== null).length,
      kills: log.rooms.reduce((sum, room) => sum + room.kills, 0),
      bossesKilled: log.bossesKilled,
      victory: log.victory,
    });

    const submitted = await db.transaction(async (transaction) => {
      const [claimed] = await transaction
        .update(runs)
        .set({ status: "submitted", endedAt: new Date(), score, result: log, soulsEarned })
        .where(and(eq(runs.id, id), eq(runs.userId, user.id), eq(runs.status, "active")))
        .returning({ id: runs.id });
      if (!claimed) return false;
      const current = await ensureProfile(transaction, user.id);
      await transaction
        .update(playerProfiles)
        .set({
          souls: current.souls + soulsEarned,
          statsTotals: addRunToTotals(current.statsTotals ?? EMPTY_TOTALS, {
            score,
            kills: log.rooms.reduce((sum, room) => sum + room.kills, 0),
            floorReached: log.floorReached,
            victory: log.victory,
          }),
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, user.id));
      return true;
    });
    if (!submitted) return jsonError(403, "Run already finished");

    const [higher] = await db
      .select({ value: count() })
      .from(runs)
      .where(and(eq(runs.status, "submitted"), gt(runs.score, score)));
    const updated = await ensureProfile(db, user.id);

    return Response.json({ rank: (higher?.value ?? 0) + 1, score, soulsEarned, souls: updated.souls });
  });
}
