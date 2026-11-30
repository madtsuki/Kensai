import { sql } from "drizzle-orm";
import { z } from "zod";
import type { Database } from "@kensai/db";
import { SUSPICION_THRESHOLDS, type SuspicionFeatures } from "@kensai/game/shared/validation/suspicion";
import { isDevAdminEmail } from "@/lib/devAdmin";

const numberish = z.coerce.number().nullable();

export interface Dashboard {
  readonly d1Retention: number | null;
  readonly d1Cohort: number;
  readonly medianFloor: number | null;
  readonly medianRunMinutes: number | null;
  readonly runsLast7Days: number;
  readonly adCompletion: ReadonlyArray<{ readonly placement: string; readonly shown: number; readonly completed: number }>;
  readonly deathsByFloor: ReadonlyArray<{ readonly floor: number; readonly deaths: number }>;
  readonly suspicion: SuspicionSummary;
}

/** Behavior signals of submitted runs (validation/suspicion.ts), to tune the thresholds. */
export interface SuspicionSummary {
  readonly assessed: number;
  /** Runs at or above the flag score. */
  readonly flagged: number;
  readonly flagCounts: ReadonlyArray<{ readonly flag: string; readonly runs: number }>;
  readonly features: ReadonlyArray<{ readonly feature: string; readonly p10: number | null; readonly p50: number | null; readonly p90: number | null }>;
}

/** Features worth a distribution; keys of SuspicionFeatures, so safe to inline. */
const SUSPICION_FEATURE_KEYS = [
  "fastClearShare",
  "paceVariation",
  "scoreShare",
  "damageTaken",
  "maxKillRooms",
  "rareMedalsPerRoom",
  "uniformMedalShare",
] as const satisfies readonly (keyof SuspicionFeatures)[];

async function loadSuspicion(db: Database): Promise<SuspicionSummary> {
  const recent = sql`status = 'submitted' AND suspicion IS NOT NULL AND started_at > now() - interval '30 days'`;
  const totals = await single(
    db,
    sql`SELECT count(*) AS assessed, count(*) FILTER (WHERE (suspicion->>'score')::int >= ${SUSPICION_THRESHOLDS.flagScore}) AS flagged
      FROM runs WHERE ${recent}`,
    z.object({ assessed: numberish, flagged: numberish })
  );
  const flagRows = await db.execute(sql`
    SELECT flag, count(*) AS runs FROM runs, jsonb_array_elements_text(suspicion->'flags') AS flag
    WHERE ${recent} GROUP BY flag ORDER BY runs DESC`);
  const flagSchema = z.object({ flag: z.string(), runs: z.coerce.number() });
  const percentileSchema = z.object({ p10: numberish, p50: numberish, p90: numberish });
  const features: Array<SuspicionSummary["features"][number]> = [];
  for (const feature of SUSPICION_FEATURE_KEYS) {
    const value = sql.raw(`(suspicion->'features'->>'${feature}')::float`);
    const row = await single(
      db,
      sql`SELECT percentile_cont(0.1) WITHIN GROUP (ORDER BY ${value}) AS p10,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY ${value}) AS p50,
        percentile_cont(0.9) WITHIN GROUP (ORDER BY ${value}) AS p90
        FROM runs WHERE ${recent}`,
      percentileSchema
    );
    features.push({ feature, p10: row?.p10 ?? null, p50: row?.p50 ?? null, p90: row?.p90 ?? null });
  }
  return {
    assessed: totals?.assessed ?? 0,
    flagged: totals?.flagged ?? 0,
    flagCounts: [...flagRows].flatMap((row) => {
      const parsed = flagSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    }),
    features,
  };
}

async function single<T extends z.ZodTypeAny>(db: Database, query: ReturnType<typeof sql>, schema: T): Promise<z.infer<T> | null> {
  const rows = await db.execute(query);
  const parsed = schema.safeParse([...rows][0]);
  return parsed.success ? parsed.data : null;
}

/** Product metrics from runs and events (last 30 days). */
export async function loadDashboard(db: Database): Promise<Dashboard> {
  const retention = await single(
    db,
    sql`
      WITH first_day AS (
        SELECT user_id, min(started_at::date) AS day FROM runs GROUP BY user_id
      ), cohort AS (
        SELECT * FROM first_day WHERE day BETWEEN current_date - 30 AND current_date - 1
      )
      SELECT count(*) AS cohort,
        count(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM runs r WHERE r.user_id = cohort.user_id AND r.started_at::date = cohort.day + 1
        )) AS returned
      FROM cohort`,
    z.object({ cohort: numberish, returned: numberish })
  );
  const medians = await single(
    db,
    sql`
      SELECT
        percentile_cont(0.5) WITHIN GROUP (ORDER BY (result->>'floorReached')::int) AS median_floor,
        percentile_cont(0.5) WITHIN GROUP (ORDER BY (result->>'durationMs')::bigint) AS median_ms,
        count(*) FILTER (WHERE started_at > now() - interval '7 days') AS runs_7d
      FROM runs WHERE status = 'submitted' AND result IS NOT NULL AND started_at > now() - interval '30 days'`,
    z.object({ median_floor: numberish, median_ms: numberish, runs_7d: numberish })
  );
  const adRows = await db.execute(sql`
    SELECT props->>'placement' AS placement,
      count(*) FILTER (WHERE name = 'ad_shown') AS shown,
      count(*) FILTER (WHERE name = 'ad_completed') AS completed
    FROM events WHERE name IN ('ad_shown', 'ad_completed') AND created_at > now() - interval '30 days'
    GROUP BY 1 ORDER BY 1`);
  const deathRows = await db.execute(sql`
    SELECT (props->>'floor')::int AS floor, count(*) AS deaths
    FROM events WHERE name = 'death' AND created_at > now() - interval '30 days'
    GROUP BY 1 ORDER BY 1`);

  const adSchema = z.object({ placement: z.string().nullable(), shown: z.coerce.number(), completed: z.coerce.number() });
  const deathSchema = z.object({ floor: z.coerce.number(), deaths: z.coerce.number() });
  const cohort = retention?.cohort ?? 0;

  return {
    d1Cohort: cohort,
    d1Retention: cohort > 0 ? (retention?.returned ?? 0) / cohort : null,
    medianFloor: medians?.median_floor ?? null,
    medianRunMinutes: medians?.median_ms == null ? null : medians.median_ms / 60_000,
    runsLast7Days: medians?.runs_7d ?? 0,
    adCompletion: [...adRows].flatMap((row) => {
      const parsed = adSchema.safeParse(row);
      return parsed.success ? [{ placement: parsed.data.placement ?? "unknown", shown: parsed.data.shown, completed: parsed.data.completed }] : [];
    }),
    deathsByFloor: [...deathRows].flatMap((row) => {
      const parsed = deathSchema.safeParse(row);
      return parsed.success ? [parsed.data] : [];
    }),
    suspicion: await loadSuspicion(db),
  };
}

/** Comma-separated ADMIN_EMAILS env var; empty means nobody. */
export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false;
  if (isDevAdminEmail(email)) return true;
  const admins = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return admins.includes(email.toLowerCase());
}
