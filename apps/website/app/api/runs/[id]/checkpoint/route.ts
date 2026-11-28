import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { runs } from "@kensai/db/schema";
import { FLOOR_COUNT } from "@kensai/game/shared/dungeon/generateFloor";
import { sameMedalCounts } from "@kensai/game/shared/medals";
import {
  checkpointRequestSchema,
  CheckpointTracker,
  type CheckpointRequest,
  type RecordedCheckpoint,
} from "@kensai/game/shared/validation/checkpoints";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { floorPlanner, floorSeedFor } from "@/lib/runSeeds";

const idSchema = z.uuid();

function sameCheckpoint(stored: RecordedCheckpoint, request: CheckpointRequest): boolean {
  return (
    stored.kind === request.kind &&
    stored.floor === request.floor &&
    stored.roomId === request.roomId &&
    sameMedalCounts(stored.medals ?? {}, request.medals ?? {})
  );
}

/** Clearing a boss reveals the next floor's seed (none after the last floor). */
function checkpointResponse(runSeed: string, checkpoint: CheckpointRequest, bossCleared: boolean): Response {
  const nextFloor = checkpoint.floor + 1;
  if (!bossCleared || nextFloor > FLOOR_COUNT) return Response.json({ ok: true });
  return Response.json({ ok: true, nextFloorSeed: floorSeedFor(runSeed, nextFloor) });
}

/**
 * Record a room enter or clear with the server's clock. Checkpoints must come
 * in order (`seq`); resending an accepted one returns the same answer, so the
 * client can retry. A checkpoint that breaks the rules rejects the run.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = checkpointRequestSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: seq, kind (enter|clear), floor, roomId");
    const checkpoint = parsed.data;

    const db = getDb();
    const limited = await rateLimited(db, `run-checkpoint:${user.id}`, RATE_LIMITS.runCheckpoint);
    if (limited !== null) return limited;

    const [run] = await db
      .select({ seed: runs.seed, startedAt: runs.startedAt, status: runs.status, checkpoints: runs.checkpoints })
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
      .limit(1);
    if (!run || run.status !== "active") return jsonError(403, "Run not found, already finished, or not yours");

    const planFor = floorPlanner(run.seed);
    const history = run.checkpoints;
    const replayed = CheckpointTracker.replay(history, planFor);
    if (!replayed.ok) return jsonError(409, "Stored checkpoints are inconsistent");

    // A retry of a checkpoint we already accepted.
    const stored = history[checkpoint.seq];
    if (stored !== undefined) {
      if (!sameCheckpoint(stored, checkpoint)) return jsonError(409, "Checkpoint does not match the one already recorded");
      const before = CheckpointTracker.replay(history.slice(0, checkpoint.seq), planFor).tracker;
      const again = before.apply(stored);
      return checkpointResponse(run.seed, checkpoint, again.ok && again.bossCleared);
    }
    if (checkpoint.seq !== history.length) return jsonError(409, "Checkpoint out of order");

    const recorded: RecordedCheckpoint = { ...checkpoint, atMs: Math.max(0, Date.now() - run.startedAt.getTime()) };
    const result = replayed.tracker.apply(recorded);
    if (!result.ok) {
      await db
        .update(runs)
        .set({ status: "rejected", endedAt: new Date(), checkpoints: [...history, recorded] })
        .where(and(eq(runs.id, id), eq(runs.status, "active")));
      return jsonError(422, `Run rejected: ${result.reason}`);
    }

    // Append only if nobody else appended first (two tabs, or a retry racing the original).
    const [appended] = await db
      .update(runs)
      .set({ checkpoints: sql`${runs.checkpoints} || ${JSON.stringify([recorded])}::jsonb` })
      .where(
        and(
          eq(runs.id, id),
          eq(runs.status, "active"),
          sql`jsonb_array_length(${runs.checkpoints}) = ${checkpoint.seq}`
        )
      )
      .returning({ id: runs.id });
    if (!appended) return jsonError(409, "Checkpoint out of order");

    return checkpointResponse(run.seed, checkpoint, result.bossCleared);
  });
}
