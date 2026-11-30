import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";

const countsSchema = z.object({
  players: z.coerce.number(),
  accounts: z.coerce.number(),
  new_players_7d: z.coerce.number(),
  runs_today: z.coerce.number(),
  active_runs: z.coerce.number(),
  flagged_runs_7d: z.coerce.number(),
  rejected_runs_7d: z.coerce.number(),
  shadowbanned: z.coerce.number(),
  deepest_floor: z.coerce.number().nullable(),
});

const recentRunSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  display_name: z.string(),
  is_guest: z.boolean(),
  hero_id: z.string(),
  mode: z.string(),
  tier: z.coerce.number(),
  status: z.string(),
  flagged: z.boolean(),
  score: z.coerce.number(),
  floor_reached: z.coerce.number().nullable(),
  victory: z.boolean().nullable(),
  started_at: z.union([z.string(), z.date()]),
});

export type AdminCounts = z.infer<typeof countsSchema>;
export type AdminRecentRun = z.infer<typeof recentRunSchema>;

export interface AdminOverview {
  readonly counts: AdminCounts;
  readonly recentRuns: readonly AdminRecentRun[];
}

/** Headline numbers and the latest runs for the admin home page. */
export async function loadAdminOverview(db: Database, recentLimit = 25): Promise<AdminOverview> {
  const countsResult = await db.execute(sql`
    SELECT
      (SELECT count(*) FROM users) AS players,
      (SELECT count(*) FROM users WHERE NOT is_guest) AS accounts,
      (SELECT count(*) FROM users WHERE created_at > now() - interval '7 days') AS new_players_7d,
      (SELECT count(*) FROM runs WHERE started_at >= date_trunc('day', now() AT TIME ZONE 'utc') AT TIME ZONE 'utc') AS runs_today,
      (SELECT count(*) FROM runs WHERE status = 'active') AS active_runs,
      (SELECT count(*) FROM runs WHERE flagged AND ended_at > now() - interval '7 days') AS flagged_runs_7d,
      (SELECT count(*) FROM runs WHERE status = 'rejected' AND ended_at > now() - interval '7 days') AS rejected_runs_7d,
      (SELECT count(*) FROM users WHERE shadowbanned) AS shadowbanned,
      (SELECT max((result->>'floorReached')::int) FROM runs WHERE status = 'submitted' AND NOT flagged) AS deepest_floor
  `);
  const recentResult = await db.execute(sql`
    SELECT r.id, r.user_id, u.display_name, u.is_guest, r.hero_id, r.mode, r.tier, r.status, r.flagged, r.score,
      (r.result->>'floorReached')::int AS floor_reached,
      (r.result->>'victory')::boolean AS victory,
      r.started_at
    FROM runs r JOIN users u ON u.id = r.user_id
    ORDER BY r.started_at DESC
    LIMIT ${recentLimit}
  `);
  return {
    counts: countsSchema.parse([...countsResult][0]),
    recentRuns: z.array(recentRunSchema).parse([...recentResult]),
  };
}
