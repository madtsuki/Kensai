import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { playerProfiles, runs } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { addRunToTotals, currentUser, EMPTY_TOTALS, ensureProfile } from "@/lib/profiles";
import { completeRunSchema } from "@/lib/runSchemas";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { soulsForRun } from "@kensai/game/shared/meta";
import { MIN_SESSION_DURATION_MS } from "@kensai/game/shared/scoring";
import type { RunLog } from "@kensai/game/shared/runLog";
import { validateRun } from "@kensai/game/shared/validation/validateRun";
import { assessRun, isSuspicious, type SuspicionReport } from "@kensai/game/shared/validation/suspicion";
import { recordFlaggedRun, visibleToViewer } from "@/lib/shadowban";
import { checkLogAgainstCheckpoints, CheckpointTracker, type RecordedCheckpoint } from "@kensai/game/shared/validation/checkpoints";
import { floorPlanner, floorSeedFor } from "@/lib/runSeeds";
import { checkMedals } from "@kensai/game/shared/validation/medals";

const idSchema = z.uuid();
const countSchema = z.object({ value: z.coerce.number() });

interface StoredRun {
  readonly seed: string;
  readonly checkpoints: readonly RecordedCheckpoint[];
}

type Submission =
  | { readonly ok: false; readonly reason: string }
  | { readonly ok: true; readonly score: number; readonly suspicion: SuspicionReport };

/** Real-time, checkpoint and seed checks, in that order; then behavior signals for a valid run. */
function validateSubmission(run: StoredRun, log: RunLog, serverElapsedMs: number, unlocks: readonly string[]): Submission {
  if (serverElapsedMs < MIN_SESSION_DURATION_MS) return { ok: false, reason: "run too short" };
  if (log.durationMs > serverElapsedMs + 5000) return { ok: false, reason: "run log longer than the real run" };
  const planFor = floorPlanner(run.seed);
  const replayed = CheckpointTracker.replay(run.checkpoints, planFor);
  if (!replayed.ok) return { ok: false, reason: replayed.reason };
  const mismatch = checkLogAgainstCheckpoints(log, replayed.tracker, planFor);
  if (mismatch !== null) return { ok: false, reason: mismatch };
  const validation = validateRun((floor) => floorSeedFor(run.seed, floor), log, unlocks);
  if (!validation.ok) return validation;
  // Medals that don't add up flag the run instead of rejecting it, so the reply tells a forger nothing.
  const tracker = replayed.tracker;
  const medalIssue = checkMedals(log, (floor, roomId) => tracker.medalsFor(floor, roomId), planFor);
  return { ok: true, score: validation.score, suspicion: assessRun(log, tracker.timings(), validation.score, planFor, medalIssue) };
}

/**
 * Finish a run. The server regenerates the floors from the run's floor seeds,
 * checks the log against them and against the checkpoints it stamped while the
 * run was played, and computes the score itself. Valid runs go active -> submitted
 * (atomically) and earn souls; invalid ones are kept as rejected. Valid runs also
 * get a suspicion report (behavior signals), stored for review only.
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
      .select({ seed: runs.seed, startedAt: runs.startedAt, status: runs.status, checkpoints: runs.checkpoints })
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
      .limit(1);
    if (!run || run.status !== "active") return jsonError(403, "Run not found, already finished, or not yours");

    const profile = await ensureProfile(db, user.id);
    const serverElapsedMs = Date.now() - run.startedAt.getTime();
    const validation = validateSubmission(run, log, serverElapsedMs, profile.unlocks);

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

    // Flagged runs still count for the player (souls, own board view); others never see them.
    const flagged = isSuspicious(validation.suspicion);
    const submitted = await db.transaction(async (transaction) => {
      const [claimed] = await transaction
        .update(runs)
        .set({ status: "submitted", endedAt: new Date(), score, result: log, soulsEarned, suspicion: validation.suspicion, flagged })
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
    if (flagged) await recordFlaggedRun(db, user.id);

    // Rank among the runs this player can see, so a flagged run ranks as it looks to them.
    const higherRows = await db.execute(sql`
      SELECT count(*) AS value FROM runs r JOIN users u ON u.id = r.user_id
      WHERE r.status = 'submitted' AND r.score > ${score} AND ${visibleToViewer(user.id)}`);
    const higher = countSchema.safeParse([...higherRows][0]);
    const updated = await ensureProfile(db, user.id);

    return Response.json({ rank: (higher.success ? higher.data.value : 0) + 1, score, soulsEarned, souls: updated.souls });
  });
}
