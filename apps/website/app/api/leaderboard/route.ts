import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "@kensai/db";
import { RUN_MODES } from "@kensai/db/schema";
import { handleRoute, jsonError } from "@/lib/api";
import { BOARDS, isValidDay, utcDate, weekRange } from "@/lib/boards";
import { currentUser } from "@/lib/profiles";
import { visibleToViewer } from "@/lib/shadowban";
import { MIN_TIER, tierSchema } from "@kensai/game/shared/loot/tiers";

const querySchema = z.object({
  board: z.enum(BOARDS).default("alltime"),
  mode: z.enum(RUN_MODES).default("standard"),
  /** Standard boards are split by difficulty tier; daily runs are always tier 1. */
  tier: z.coerce.number().pipe(tierSchema).default(MIN_TIER),
  date: z.string().refine(isValidDay).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(10),
});

const rowSchema = z.object({
  score: z.coerce.number(),
  hero_id: z.string(),
  display_name: z.string(),
  ended_at: z.union([z.string(), z.date()]).nullable(),
  revived: z.boolean().nullable(),
  mythics: z.coerce.number().nullable(),
});

/**
 * Best score per player on a board: daily (one UTC day), weekly (Mon-Sun) or
 * all-time, per mode and (standard) tier. Display names only, never emails. An account's chosen
 * name shows once its email is verified (masked until then, matching
 * maskedDisplayName in lib/displayName.ts); guest names are generated.
 * Flagged runs and shadowbanned players show only to themselves (lib/shadowban.ts).
 * `mythics` is how many Mythics the player owns (a badge next to the name).
 */
export async function GET(request: Request) {
  return handleRoute(async () => {
    const params = Object.fromEntries(new URL(request.url).searchParams);
    const parsed = querySchema.safeParse(params);
    if (!parsed.success) return jsonError(400, "Invalid query: board, mode, tier (1-5), date (YYYY-MM-DD), limit");
    const { board, mode, limit } = parsed.data;
    const tier = mode === "daily" ? MIN_TIER : parsed.data.tier;
    const day = parsed.data.date ?? utcDate();
    const viewer = await currentUser();

    const dateFilter =
      board === "daily"
        ? sql`AND r.board_date = ${day}`
        : board === "weekly"
          ? sql`AND r.board_date BETWEEN ${weekRange(day).start} AND ${weekRange(day).end}`
          : sql``;

    const result = await getDb().execute(sql`
      SELECT best.score, best.hero_id, best.display_name, best.ended_at, best.revived,
        (SELECT count(*) FROM mythic_copies mc WHERE mc.user_id = best.user_id AND mc.status = 'owned')::int AS mythics
      FROM (
        SELECT DISTINCT ON (r.user_id) r.user_id, r.score, r.hero_id, r.ended_at,
          CASE WHEN u.is_guest OR u.email_verified THEN u.display_name
            ELSE 'Player-' || upper(substr(u.id::text, 1, 4)) END AS display_name,
          COALESCE((r.result->>'revives')::int, 0) > 0 AS revived
        FROM runs r
        JOIN users u ON u.id = r.user_id
        WHERE r.status = 'submitted' AND r.mode = ${mode} AND r.tier = ${tier} ${dateFilter} AND ${visibleToViewer(viewer?.id ?? null)}
        ORDER BY r.user_id, r.score DESC, r.ended_at ASC
      ) best
      ORDER BY best.score DESC, best.ended_at ASC
      LIMIT ${limit}
    `);

    const leaderboard = [...result].flatMap((row, index) => {
      const entry = rowSchema.safeParse(row);
      if (!entry.success) return [];
      const endedAt = entry.data.ended_at;
      return [
        {
          rank: index + 1,
          score: entry.data.score,
          username: entry.data.display_name,
          heroId: entry.data.hero_id,
          createdAt: endedAt === null ? "" : new Date(endedAt).toISOString(),
          revived: entry.data.revived === true,
          mythics: entry.data.mythics ?? 0,
        },
      ];
    });
    return Response.json({ board, mode, tier, date: board === "alltime" ? null : day, leaderboard });
  });
}
