import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Database } from "@kensai/db";
import { runs, type RunMode } from "@kensai/db/schema";
import type { FloorPlan } from "@kensai/game/shared/dungeon/types";
import { floorDropsFor } from "@kensai/game/shared/loot/banked";
import { rollRoomDrops } from "@kensai/game/shared/loot/rollDrops";
import { lootEligibility } from "@/lib/loot";
import { resolveFloors, resolveRoomDrops, runReservations } from "@/lib/mythics";
import { MAX_FLOOR } from "@kensai/game/shared/dungeon/floors";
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
import { floorPlanner, floorSeedFor, lootSeedFor } from "@/lib/runSeeds";

const idSchema = z.uuid();

function sameCheckpoint(stored: RecordedCheckpoint, request: CheckpointRequest): boolean {
  return (
    stored.kind === request.kind &&
    stored.floor === request.floor &&
    stored.roomId === request.roomId &&
    sameMedalCounts(stored.medals ?? {}, request.medals ?? {})
  );
}

interface CheckpointRun {
  readonly id: string;
  readonly seed: string;
  readonly mode: RunMode;
  readonly tier: number;
}

/**
 * On standard runs, entering a room reveals which of its enemies carry an item
 * (the client drops it where that enemy dies). Clearing a boss reveals the next
 * floor's seed (none after the last floor) and, on standard runs, the floor's
 * banked drops. Both are previews: the complete route rolls the drops again
 * from the same seed and grants those of the cleared rooms on banked floors.
 */
async function checkpointResponse(
  db: Database,
  user: { readonly id: string; readonly isGuest: boolean },
  run: CheckpointRun,
  checkpoint: CheckpointRequest,
  tracker: CheckpointTracker,
  planFor: (floor: number) => FloorPlan,
  bossCleared: boolean
): Promise<Response> {
  const eligibility = lootEligibility(user);
  const dropsLoot = run.mode === "standard" && eligibility.items;
  if (checkpoint.kind === "enter") {
    const room = dropsLoot ? planFor(checkpoint.floor).rooms.find((entry) => entry.id === checkpoint.roomId) : undefined;
    if (room === undefined || room.waves.length === 0) return Response.json({ ok: true });
    const rolled = rollRoomDrops({ lootSeed: lootSeedFor(run.seed, run.id, checkpoint.floor), tier: run.tier, floor: checkpoint.floor, room });
    // A Mythic candidate reserves a copy now (accounts only), so the player sees its serial when it falls.
    const roomDrops = await resolveRoomDrops(db, rolled, {
      userId: user.id,
      runId: run.id,
      floor: checkpoint.floor,
      roomId: room.id,
      mythicsAllowed: eligibility.mythics,
    });
    return Response.json({ ok: true, roomDrops });
  }
  if (!bossCleared) return Response.json({ ok: true });
  const rolledFloor = dropsLoot
    ? floorDropsFor(tracker, planFor, checkpoint.floor, run.tier, (floor) => lootSeedFor(run.seed, run.id, floor))
    : null;
  const banked = rolledFloor === null ? null : (resolveFloors([rolledFloor], await runReservations(db, run.id, user.id))[0] ?? null);
  const nextFloor = checkpoint.floor + 1;
  return Response.json({
    ok: true,
    ...(nextFloor <= MAX_FLOOR ? { nextFloorSeed: floorSeedFor(run.seed, nextFloor) } : {}),
    ...(banked !== null ? { floorDrops: banked.drops } : {}),
  });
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
      .select({
        id: runs.id,
        seed: runs.seed,
        mode: runs.mode,
        tier: runs.tier,
        startedAt: runs.startedAt,
        status: runs.status,
        checkpoints: runs.checkpoints,
      })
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
      return checkpointResponse(db, user, run, checkpoint, before, planFor, again.ok && again.bossCleared);
    }
    if (checkpoint.seq !== history.length) return jsonError(409, "Checkpoint out of order");

    const recorded: RecordedCheckpoint = { ...checkpoint, atMs: Math.max(0, Date.now() - run.startedAt.getTime()) };
    const result = replayed.tracker.apply(recorded);
    if (!result.ok) {
      await db
        .update(runs)
        .set({ status: "rejected", endedAt: new Date(), checkpoints: [...history, recorded] })
        .where(and(eq(runs.id, id), eq(runs.status, "active")));
      // Logged, not returned: naming the failed check would help tune forged checkpoints.
      console.warn(`run ${id} rejected at checkpoint ${checkpoint.seq}: ${result.reason}`);
      return jsonError(422, "Run rejected");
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

    return checkpointResponse(db, user, run, checkpoint, replayed.tracker, planFor, result.bossCleared);
  });
}
