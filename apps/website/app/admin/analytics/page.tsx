import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import Link from "next/link";
import { currentAdmin } from "@/lib/admin";
import { loadDashboard } from "@/lib/analyticsQueries";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function percent(value: number | null): string {
  return value === null ? "–" : `${Math.round(value * 100)}%`;
}

function decimal(value: number | null): string {
  return value === null ? "–" : value.toFixed(2);
}

/** Internal dashboard: retention, run depth and length, ad completion, cheat signals. Admins only (users.is_admin). */
export default async function AnalyticsPage() {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();

  const dashboard = await loadDashboard(getDb());
  const suspicion = dashboard.suspicion;
  const flaggedShare = suspicion.assessed > 0 ? suspicion.flagged / suspicion.assessed : null;
  const tiles: ReadonlyArray<readonly [string, string, string]> = [
    ["D1 retention", percent(dashboard.d1Retention), `${dashboard.d1Cohort} new players (30 days)`],
    ["Median floor reached", dashboard.medianFloor === null ? "–" : dashboard.medianFloor.toFixed(1), "submitted runs, 30 days"],
    ["Median run length", dashboard.medianRunMinutes === null ? "–" : `${dashboard.medianRunMinutes.toFixed(1)} min`, "submitted runs, 30 days"],
    ["Runs (7 days)", String(dashboard.runsLast7Days), "submitted"],
  ];

  return (
    <div className="p-8 space-y-6 max-w-5xl">
      <h1 className="text-2xl font-bold">Kensai analytics</h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {tiles.map(([label, value, note]) => (
          <Card key={label}>
            <CardHeader>
              <CardDescription>{label}</CardDescription>
              <CardTitle className="text-3xl">{value}</CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">{note}</CardContent>
          </Card>
        ))}
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Ad completion</CardTitle>
            <CardDescription>Rewarded placements, 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th>Placement</th>
                  <th className="text-right">Shown</th>
                  <th className="text-right">Completed</th>
                  <th className="text-right">Rate</th>
                </tr>
              </thead>
              <tbody>
                {dashboard.adCompletion.map((row) => (
                  <tr key={row.placement} className="border-t border-border">
                    <td className="py-1">{row.placement}</td>
                    <td className="text-right">{row.shown}</td>
                    <td className="text-right">{row.completed}</td>
                    <td className="text-right">{percent(row.shown > 0 ? row.completed / row.shown : null)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Deaths by floor</CardTitle>
            <CardDescription>Where runs end, 30 days</CardDescription>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <tbody>
                {dashboard.deathsByFloor.map((row) => (
                  <tr key={row.floor} className="border-t border-border">
                    <td className="py-1">Floor {row.floor}</td>
                    <td className="text-right">{row.deaths}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Cheat signals</CardTitle>
            <CardDescription>
              {suspicion.flagged} of {suspicion.assessed} submitted runs flagged ({percent(flaggedShare)}), 30 days
            </CardDescription>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th>Flag</th>
                  <th className="text-right">Runs</th>
                </tr>
              </thead>
              <tbody>
                {suspicion.flagCounts.map((row) => (
                  <tr key={row.flag} className="border-t border-border">
                    <td className="py-1">{row.flag}</td>
                    <td className="text-right">{row.runs}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Signal distributions</CardTitle>
            <CardDescription>
              Tune SUSPICION_THRESHOLDS from these. Review runs on{" "}
              <Link href="/admin/flags" className="underline">
                flagged runs
              </Link>
            </CardDescription>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th>Feature</th>
                  <th className="text-right">p10</th>
                  <th className="text-right">p50</th>
                  <th className="text-right">p90</th>
                </tr>
              </thead>
              <tbody>
                {suspicion.features.map((row) => (
                  <tr key={row.feature} className="border-t border-border">
                    <td className="py-1">{row.feature}</td>
                    <td className="text-right">{decimal(row.p10)}</td>
                    <td className="text-right">{decimal(row.p50)}</td>
                    <td className="text-right">{decimal(row.p90)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
