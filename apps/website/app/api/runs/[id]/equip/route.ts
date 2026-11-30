import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Database } from "@kensai/db";
import { playerItems, runs } from "@kensai/db/schema";
import { floorDropsFor } from "@kensai/game/shared/loot/banked";
import { EMPTY_LOADOUT, type ItemInstance } from "@kensai/game/shared/loot/items";
import { bankedItemId, runEquipRequestSchema, withSlot, type RunEquipRequest } from "@kensai/game/shared/loot/runGear";
import { gearPower } from "@kensai/game/shared/loot/tiers";
import { CheckpointTracker } from "@kensai/game/shared/validation/checkpoints";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { itemFromRow, lootEligibility } from "@/lib/loot";
import { resolveFloors, runReservations } from "@/lib/mythics";
import { currentUser } from "@/lib/profiles";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { floorPlanner, lootSeedFor } from "@/lib/runSeeds";

const idSchema = z.uuid();

interface EquipRun {
  readonly id: string;
  readonly seed: string;
  readonly tier: number;
  readonly checkpoints: Parameters<typeof CheckpointTracker.replay>[0];
}

type Lookup = { readonly ok: true; readonly item: ItemInstance | null } | { readonly ok: false; readonly status: number; readonly reason: string };

/** The item a request names: one the player owns, or a drop of a floor this run banked. */
async function lookUpItem(db: Database, user: { readonly id: string; readonly isGuest: boolean }, run: EquipRun, request: RunEquipRequest): Promise<Lookup> {
  const choice = request.item;
  if (choice === null) return { ok: true, item: null };
  if (choice.kind === "owned") {
    const [row] = await db
      .select()
      .from(playerItems)
      .where(and(eq(playerItems.id, choice.id), eq(playerItems.userId, user.id)))
      .limit(1);
    const item = row === undefined ? null : itemFromRow(row);
    if (item === null || item.slot !== request.slot) return { ok: false, status: 403, reason: "Item not owned or in the wrong slot" };
    return { ok: true, item };
  }
  if (!lootEligibility(user).items) return { ok: false, status: 403, reason: "This run banks no loot" };
  const planFor = floorPlanner(run.seed);
  const replayed = CheckpointTracker.replay(run.checkpoints, planFor);
  if (!replayed.ok) return { ok: false, status: 409, reason: "Stored checkpoints are inconsistent" };
  const rolled = floorDropsFor(replayed.tracker, planFor, choice.floor, run.tier, (floor) => lootSeedFor(run.seed, run.id, floor));
  if (rolled === null) return { ok: false, status: 409, reason: "That floor is not banked yet" };
  const banked = resolveFloors([rolled], await runReservations(db, run.id, user.id))[0];
  const drop = banked?.drops[choice.index];
  if (drop === undefined || drop.slot !== request.slot) return { ok: false, status: 403, reason: "No such banked item for that slot" };
  return { ok: true, item: { ...drop, id: bankedItemId(choice.floor, choice.index) } };
}

/**
 * Change one slot of an active standard run's gear (the Armory in the pause
 * menu). The item must be owned or a drop of a floor whose boss clear this run
 * checkpointed; banked drops are still granted on submit as usual. The run keeps
 * the highest gear power it wore, so the suspicion signals stay as loose as the
 * strongest gear it played with.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const { id } = await context.params;
    if (!idSchema.safeParse(id).success) return jsonError(400, "Invalid run id");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = runEquipRequestSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: slot and item (null, owned id, or banked floor and index)");

    const db = getDb();
    const limited = await rateLimited(db, `run-equip:${user.id}`, RATE_LIMITS.runEquip);
    if (limited !== null) return limited;

    const [run] = await db
      .select({
        id: runs.id,
        seed: runs.seed,
        mode: runs.mode,
        tier: runs.tier,
        status: runs.status,
        loadout: runs.loadout,
        peakGearPower: runs.peakGearPower,
        checkpoints: runs.checkpoints,
      })
      .from(runs)
      .where(and(eq(runs.id, id), eq(runs.userId, user.id)))
      .limit(1);
    if (!run || run.status !== "active") return jsonError(403, "Run not found, already finished, or not yours");
    if (run.mode !== "standard") return jsonError(403, "Daily runs use no gear");

    const lookup = await lookUpItem(db, user, run, parsed.data);
    if (!lookup.ok) return jsonError(lookup.status, lookup.reason);

    const current = run.loadout ?? EMPTY_LOADOUT;
    const loadout = withSlot(current, parsed.data.slot, lookup.item);
    const peakGearPower = Math.max(run.peakGearPower ?? gearPower(current, run.tier), gearPower(loadout, run.tier));
    const [updated] = await db
      .update(runs)
      .set({ loadout, peakGearPower })
      .where(and(eq(runs.id, id), eq(runs.status, "active")))
      .returning({ id: runs.id });
    if (!updated) return jsonError(403, "Run already finished");
    return Response.json({ loadout });
  });
}
