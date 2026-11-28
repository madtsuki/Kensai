import { sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { z } from "zod";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { SUSPICION_THRESHOLDS } from "@kensai/game/shared/validation/suspicion";
import { currentAdmin } from "@/lib/admin";
import { SHADOWBAN_AFTER_FLAGGED_RUNS } from "@/lib/shadowban";
import { MEDAL_OUTLIER_RULES, medalOutliers, type MedalOutlier } from "@/lib/medalSignals";
import { MEDALS, medalCountsSchema } from "@kensai/game/shared/medals";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { setRunFlagged, setShadowbanned } from "./actions";

export const dynamic = "force-dynamic";

const rowSchema = z.object({
  id: z.string(),
  user_id: z.string(),
  display_name: z.string(),
  email: z.string(),
  is_guest: z.boolean(),
  shadowbanned: z.boolean(),
  flagged: z.boolean(),
  mode: z.string(),
  score: z.coerce.number(),
  suspicion_score: z.coerce.number().nullable(),
  flags: z.array(z.string()).nullable(),
  medal_issue: z.string().nullable(),
  ended_at: z.union([z.string(), z.date()]).nullable(),
});

type FlaggedRow = z.infer<typeof rowSchema>;

async function loadRows(): Promise<FlaggedRow[]> {
  const result = await getDb().execute(sql`
    SELECT r.id, r.user_id, u.display_name, u.email, u.is_guest, u.shadowbanned, r.flagged, r.mode, r.score,
      (r.suspicion->>'score')::int AS suspicion_score,
      ARRAY(SELECT jsonb_array_elements_text(COALESCE(r.suspicion->'flags', '[]'::jsonb))) AS flags,
      r.suspicion->>'medalIssue' AS medal_issue,
      r.ended_at
    FROM runs r JOIN users u ON u.id = r.user_id
    WHERE r.status = 'submitted' AND (r.flagged OR u.shadowbanned OR (r.suspicion->>'score')::int > 0)
    ORDER BY r.ended_at DESC NULLS LAST
    LIMIT 100`);
  return [...result].flatMap((row) => {
    const parsed = rowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
}

function Toggle({ action, id, value, label }: { action: (formData: FormData) => Promise<void>; id: string; value: boolean; label: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="value" value={String(value)} />
      <Button type="submit" size="xs" variant={value ? "destructive" : "outline"}>
        {label}
      </Button>
    </form>
  );
}

/** Review runs with cheat signals: flag or unflag runs, shadowban or unban players. Admins only (ADMIN_EMAILS). */
const outlierRowSchema = z.object({
  user_id: z.string(),
  display_name: z.string(),
  shadowbanned: z.boolean(),
  runs: z.coerce.number(),
  fighting_rooms: z.coerce.number(),
  medal_totals: medalCountsSchema.catch({}),
});

interface OutlierRow {
  readonly userId: string;
  readonly displayName: string;
  readonly shadowbanned: boolean;
  readonly runs: number;
  readonly outliers: readonly MedalOutlier[];
}

/** Players whose lifetime medal rates no one should reach (lib/medalSignals.ts). Review only. */
async function loadMedalOutliers(): Promise<OutlierRow[]> {
  const result = await getDb().execute(sql`
    SELECT p.user_id, u.display_name, u.shadowbanned,
      COALESCE((p.stats_totals->>'runs')::int, 0) AS runs,
      COALESCE((p.stats_totals->>'fightingRoomsCleared')::int, 0) AS fighting_rooms,
      p.medal_totals
    FROM player_profiles p JOIN users u ON u.id = p.user_id
    WHERE COALESCE((p.stats_totals->>'runs')::int, 0) >= ${MEDAL_OUTLIER_RULES.minRuns}
    ORDER BY p.updated_at DESC
    LIMIT 1000`);
  return [...result].flatMap((row) => {
    const parsed = outlierRowSchema.safeParse(row);
    if (!parsed.success) return [];
    const outliers = medalOutliers({ runs: parsed.data.runs, fightingRoomsCleared: parsed.data.fighting_rooms, medals: parsed.data.medal_totals });
    if (outliers.length === 0) return [];
    return [{ userId: parsed.data.user_id, displayName: parsed.data.display_name, shadowbanned: parsed.data.shadowbanned, runs: parsed.data.runs, outliers }];
  });
}

export default async function FlagsPage() {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const rows = await loadRows();
  const outliers = await loadMedalOutliers();

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <h1 className="text-2xl font-bold">Flagged runs</h1>
      <Card>
        <CardHeader>
          <CardTitle>Runs with cheat signals</CardTitle>
          <CardDescription>
            A run is flagged automatically at suspicion score {SUSPICION_THRESHOLDS.flagScore}; {SHADOWBAN_AFTER_FLAGGED_RUNS} flagged runs
            shadowban the player. Flagged runs and shadowbanned players stay visible to themselves only.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th>Player</th>
                <th>Mode</th>
                <th className="text-right pr-4">Score</th>
                <th className="text-right pr-4">Suspicion</th>
                <th>Signals</th>
                <th>Ended</th>
                <th>Run</th>
                <th>Player</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-t border-border align-top">
                  <td className="py-1">
                    {row.display_name}
                    <div className="text-xs text-muted-foreground">{row.is_guest ? "guest" : row.email}</div>
                  </td>
                  <td>{row.mode}</td>
                  <td className="text-right pr-4">{row.score}</td>
                  <td className="text-right pr-4">{row.suspicion_score ?? "–"}</td>
                  <td className="text-xs">
                    {(row.flags ?? []).join(", ") || "–"}
                    {row.medal_issue !== null && <div className="text-muted-foreground">{row.medal_issue}</div>}
                  </td>
                  <td className="text-xs">{row.ended_at === null ? "–" : new Date(row.ended_at).toISOString().slice(0, 16).replace("T", " ")}</td>
                  <td>
                    <Toggle action={setRunFlagged} id={row.id} value={!row.flagged} label={row.flagged ? "Unflag" : "Flag"} />
                  </td>
                  <td>
                    <Toggle action={setShadowbanned} id={row.user_id} value={!row.shadowbanned} label={row.shadowbanned ? "Unban" : "Shadowban"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="text-sm text-muted-foreground py-4">No runs with cheat signals.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Medal outliers</CardTitle>
          <CardDescription>
            Players with at least {MEDAL_OUTLIER_RULES.minRuns} runs whose lifetime medal rate per fighting room is above what humans reach.
            Nothing happens automatically: review their runs above and shadowban if needed.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Player</th>
                <th className="text-right pr-4">Runs</th>
                <th>Medal rates (limit)</th>
                <th>Shadowban</th>
              </tr>
            </thead>
            <tbody>
              {outliers.map((row) => (
                <tr key={row.userId} className="border-t border-border">
                  <td className="py-2">{row.displayName}</td>
                  <td className="text-right pr-4">{row.runs}</td>
                  <td className="text-xs">
                    {row.outliers.map((outlier) => `${MEDALS[outlier.medal].name} ${outlier.rate} (${outlier.limit})`).join(", ")}
                  </td>
                  <td>
                    <Toggle action={setShadowbanned} id={row.userId} value={!row.shadowbanned} label={row.shadowbanned ? "Unban" : "Shadowban"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {outliers.length === 0 && <p className="text-sm text-muted-foreground py-4">No medal outliers.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
