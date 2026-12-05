import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { pendingRewards, playerProfiles, runs, type RunMode } from "@kensai/db/schema";
import type { FloorPlan } from "@kensai/game/shared/dungeon/types";
import { bankedDrops } from "@kensai/game/shared/loot/banked";
import { EMPTY_LOADOUT, type ItemInstance, type ItemRoll, type Loadout } from "@kensai/game/shared/loot/items";
import { gearPower, nextMaxTier } from "@kensai/game/shared/loot/tiers";
import { grantDrops, lootEligibility } from "@/lib/loot";
import { resolveFloors, runReservations, settleRunMythics } from "@/lib/mythics";
import { handleRoute, jsonError, readJson, RUN_LOG_MAX_JSON_BYTES } from "@/lib/api";
import { addRunToTotals, currentUser, EMPTY_TOTALS, ensureProfile, lockProfile } from "@/lib/profiles";
import { completeRunSchema } from "@/lib/runSchemas";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { soulsForRun } from "@kensai/game/shared/meta";
import { MIN_SESSION_DURATION_MS } from "@kensai/game/shared/scoring";
import type { RunLog } from "@kensai/game/shared/runLog";
import { validateRun } from "@kensai/game/shared/validation/validateRun";
import { assessRun, isSuspicious, type SuspicionReport } from "@kensai/game/shared/validation/suspicion";
import { recordFlaggedRun, visibleToViewer } from "@/lib/shadowban";
import { checkLogAgainstCheckpoints, CheckpointTracker, type RecordedCheckpoint } from "@kensai/game/shared/validation/checkpoints";
import { floorPlanner, floorSeedFor, lootSeedFor } from "@/lib/runSeeds";
import { checkMedals } from "@kensai/game/shared/validation/medals";
import { addMedalTotals, newExclusives, persistedMedals, REWARD_HOLD_MS } from "@/lib/rewards";
import { runXp } from "@kensai/game/shared/lifetimeXp";

const idSchema = z.uuid();
const countSchema = z.object({ value: z.coerce.number() });

interface StoredRun {
  readonly seed: string;
  readonly heroId: string;
  /** Talent spec the run started with; null for runs from before specs. */
  readonly spec: string | null;
  readonly tier: number;
  readonly loadout: Loadout | null;
  /** Set once the gear changed mid-run (equip route). */
  readonly peakGearPower: number | null;
  readonly checkpoints: readonly RecordedCheckpoint[];
}

type Submission =
  | { readonly ok: false; readonly reason: string }
  | {
      readonly ok: true;
      readonly score: number;
      readonly suspicion: SuspicionReport;
      readonly fightingRoomsCleared: number;
      readonly tracker: CheckpointTracker;
      readonly planFor: (floor: number) => FloorPlan;
    };

/** Real-time, checkpoint and seed checks, in that order; then behavior signals for a valid run. */
function validateSubmission(run: StoredRun, log: RunLog, serverElapsedMs: number): Submission {
  if (serverElapsedMs < MIN_SESSION_DURATION_MS) return { ok: false, reason: "run too short" };
  if (log.durationMs > serverElapsedMs + 5000) return { ok: false, reason: "run log longer than the real run" };
  const planFor = floorPlanner(run.seed);
  const replayed = CheckpointTracker.replay(run.checkpoints, planFor);
  if (!replayed.ok) return { ok: false, reason: replayed.reason };
  const mismatch = checkLogAgainstCheckpoints(log, replayed.tracker, planFor);
  if (mismatch !== null) return { ok: false, reason: mismatch };
  const validation = validateRun((floor) => floorSeedFor(run.seed, floor), log, { heroId: run.heroId, spec: run.spec });
  if (!validation.ok) return validation;
  // Medals that don't add up flag the run instead of rejecting it, so the reply tells a forger nothing.
  const tracker = replayed.tracker;
  const medalIssue = checkMedals(log, (floor, roomId) => tracker.medalsFor(floor, roomId), planFor);
  return {
    ok: true,
    score: validation.score,
    suspicion: assessRun(log, tracker.timings(), validation.score, planFor, medalIssue, Math.max(run.peakGearPower ?? 1, gearPower(run.loadout ?? EMPTY_LOADOUT, run.tier))),
    fightingRoomsCleared: tracker.timings().length,
    tracker,
    planFor,
  };
}

/**
 * Finish a run. The server regenerates the floors from the run's floor seeds,
 * checks the log against them and against the checkpoints it stamped while the
 * run was played, and computes the score itself. Valid runs go active -> submitted
 * (atomically) and earn souls; invalid ones are kept as rejected. Valid runs also
 * get a suspicion report (behavior signals), stored for review only.
 * Unflagged standard runs also get the drops of every floor whose boss clear was
 * checkpointed, and a victory on the player's top tier unlocks the next one.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const json = await readJson(request, RUN_LOG_MAX_JSON_BYTES);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = completeRunSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: a run log is required");
    const { log } = parsed.data;

    const db = getDb();
    const limited = await rateLimited(db, `run-complete:${user.id}`, RATE_LIMITS.runComplete);
    if (limited !== null) return limited;

    const [run] = await db
      .select({
        seed: runs.seed,
        heroId: runs.heroId,
        spec: runs.spec,
        mode: runs.mode,
        tier: runs.tier,
        loadout: runs.loadout,
        peakGearPower: runs.peakGearPower,
        startedAt: runs.startedAt,
        status: runs.status,
        checkpoints: runs.checkpoints,
      })
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
      .limit(1);
    if (!run || run.status !== "active") return jsonError(403, "Run not found, already finished, or not yours");

    await ensureProfile(db, user.id);
    const serverElapsedMs = Date.now() - run.startedAt.getTime();
    const validation = validateSubmission(run, log, serverElapsedMs);

    if (!validation.ok) {
      await db
        .update(runs)
        .set({ status: "rejected", endedAt: new Date(), result: { ...log, rejectionReason: validation.reason } })
        .where(and(eq(runs.id, id), eq(runs.status, "active")));
      // The reason stays in runs.result: naming the failed check would help tune a forged log.
      return jsonError(422, "Run rejected");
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
    const mode: RunMode = run.mode;
    const eligibility = lootEligibility(user);
    const earnsLoot = mode === "standard" && !flagged && eligibility.items;
    const submitted = await db.transaction(async (transaction) => {
      const [claimed] = await transaction
        .update(runs)
        .set({ status: "submitted", endedAt: new Date(), score, result: log, soulsEarned, suspicion: validation.suspicion, flagged })
        .where(and(eq(runs.id, id), eq(runs.userId, user.id), eq(runs.status, "active")))
        .returning({ id: runs.id });
      if (!claimed) return null;
      // Locked until commit: the update below is computed from this row.
      const current = await lockProfile(transaction, user.id);
      // Mythic candidates resolve to the copies this run reserved (none for guests): banked ones are held, the rest released.
      const banked = earnsLoot
        ? resolveFloors(
            bankedDrops(validation.tracker, validation.planFor, run.tier, (floor) => lootSeedFor(run.seed, id, floor)),
            await runReservations(transaction, id, user.id)
          )
        : [];
      const mythicsOnHold: ItemRoll[] = await settleRunMythics(transaction, { userId: user.id, runId: id, banked, keep: earnsLoot && eligibility.mythics });
      const loot = earnsLoot ? await grantDrops(transaction, user.id, id, banked) : { granted: [], salvageSouls: 0 };
      const maxTier = earnsLoot ? nextMaxTier(current.maxTier, run.tier, log.victory) : current.maxTier;
      // Only unflagged runs add medals; exclusives they earn wait out a hold before they are granted.
      const medalTotals = flagged ? current.medalTotals : addMedalTotals(current.medalTotals, persistedMedals(log));
      if (!flagged) {
        const earned = newExclusives(medalTotals, current.unlocks);
        if (earned.length > 0) {
          const grantAt = new Date(Date.now() + REWARD_HOLD_MS);
          await transaction
            .insert(pendingRewards)
            .values(earned.map((unlockId) => ({ userId: user.id, unlockId, runId: id, grantAt })))
            // A reward voided by an earlier flagged run can be earned again by a clean one.
            .onConflictDoUpdate({
              target: [pendingRewards.userId, pendingRewards.unlockId],
              set: { runId: id, grantAt, resolvedAt: null, voided: false },
              setWhere: sql`${pendingRewards.voided}`,
            });
        }
      }
      await transaction
        .update(playerProfiles)
        .set({
          souls: sql`${playerProfiles.souls} + ${soulsEarned + loot.salvageSouls}`,
          medalTotals,
          maxTier,
          statsTotals: addRunToTotals(current.statsTotals ?? EMPTY_TOTALS, {
            score,
            kills: log.rooms.reduce((sum, room) => sum + room.kills, 0),
            floorReached: log.floorReached,
            victory: log.victory,
            fightingRoomsCleared: flagged ? 0 : validation.fightingRoomsCleared,
            xp: flagged ? 0 : runXp(log.level, log.xp),
          }),
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, user.id));
      const drops: ItemInstance[] = loot.granted;
      return { drops, mythicsOnHold, salvageSouls: loot.salvageSouls, maxTier };
    });
    if (submitted === null) return jsonError(403, "Run already finished");
    if (flagged) await recordFlaggedRun(db, user.id);

    // Rank among the runs this player can see on the same board (mode and tier), so a flagged run ranks as it looks to them.
    const higherRows = await db.execute(sql`
      SELECT count(*) AS value FROM runs r JOIN users u ON u.id = r.user_id
      WHERE r.status = 'submitted' AND r.mode = ${mode} AND r.tier = ${run.tier} AND r.score > ${score} AND ${visibleToViewer(user.id)}`);
    const higher = countSchema.safeParse([...higherRows][0]);
    const updated = await ensureProfile(db, user.id);

    return Response.json({
      rank: (higher.success ? higher.data.value : 0) + 1,
      score,
      soulsEarned,
      souls: updated.souls,
      drops: submitted.drops,
      mythicsOnHold: submitted.mythicsOnHold,
      salvageSouls: submitted.salvageSouls,
      maxTier: submitted.maxTier,
    });
  });
}
