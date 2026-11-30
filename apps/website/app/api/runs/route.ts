import { desc, eq } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { runs } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { currentUser, ensureProfile } from "@/lib/profiles";
import { startRunSchema } from "@/lib/runSchemas";
import { RATE_LIMITS, rateLimited } from "@/lib/rateLimit";
import { dailySeed, utcDate } from "@/lib/boards";
import { generateSeed } from "@kensai/game/core/rng";
import { isHeroUnlocked } from "@kensai/game/shared/meta";
import { floorSeedFor, rngSeedFor } from "@/lib/runSeeds";
import { loadLoadout } from "@/lib/loot";
import { EMPTY_LOADOUT } from "@kensai/game/shared/loot/items";
import { MIN_TIER } from "@kensai/game/shared/loot/tiers";
import { getHeroProfile } from "@kensai/game/content/heroes";
import { DEFAULT_TALENT_TREE_ID, getTalentTree } from "@kensai/game/content/talents";
import { resolveSpec } from "@kensai/game/content/talentRules";

/** The hero's talent path the run is played in: the requested one, or the tree's first path. */
function specFor(heroId: string, requested: string | undefined): string {
  return resolveSpec(getTalentTree(getHeroProfile(heroId)?.talentTreeId ?? DEFAULT_TALENT_TREE_ID), requested);
}

/**
 * Start a run. The server picks the seed (random for standard, the day's seed
 * for daily) and keeps it: the client gets a seed for its random streams and
 * floor 1's seed. Later floors come from checkpoints, one boss at a time.
 * Standard runs also pick a tier (up to the player's max) and a loadout of owned
 * items, copied onto the run; daily runs are always tier 1 with no gear.
 */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const user = await currentUser();
    if (user === null) return jsonError(401, "Unauthorized");

    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = startRunSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: heroId (string), mode? (standard|daily), tier? (1-5), loadout? ({ weapon?, helmet?, chest?, gloves?, boots?, relic? }: item ids)");

    const db = getDb();
    const limited = await rateLimited(db, `run-start:${user.id}`, RATE_LIMITS.runStart);
    if (limited !== null) return limited;

    const profile = await ensureProfile(db, user.id);
    if (!isHeroUnlocked(parsed.data.heroId, profile.unlocks)) return jsonError(403, "Hero is locked");

    const { mode, heroId } = parsed.data;
    const daily = mode === "daily";
    const tier = daily ? MIN_TIER : parsed.data.tier;
    if (tier > profile.maxTier) return jsonError(403, "Tier is locked");
    const loadout = daily ? { ok: true as const, loadout: EMPTY_LOADOUT } : await loadLoadout(db, user.id, parsed.data.loadout);
    if (!loadout.ok) return jsonError(403, loadout.reason);

    const boardDate = utcDate();
    const secret = process.env.AUTH_SECRET ?? "";
    const seed = mode === "daily" && secret ? dailySeed(boardDate, secret) : generateSeed();
    const [run] = await db
      .insert(runs)
      .values({ userId: user.id, seed, mode, heroId, spec: specFor(heroId, parsed.data.spec), boardDate, tier, loadout: daily ? null : loadout.loadout })
      .returning({ id: runs.id, seed: runs.seed, mode: runs.mode, boardDate: runs.boardDate, tier: runs.tier });
    if (!run) return jsonError(500, "Failed to create run");

    return Response.json(
      { runId: run.id, seed: rngSeedFor(run.seed), floorSeed: floorSeedFor(run.seed, 1), mode: run.mode, boardDate: run.boardDate, tier: run.tier, loadout: loadout.loadout },
      { status: 201 }
    );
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
        tier: runs.tier,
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
