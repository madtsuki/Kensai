import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { HERO_PROFILES } from "@kensai/game/content/heroes";
import { currentAdmin } from "@/lib/admin";
import { loadAdminOverview } from "@/lib/adminOverview";
import { formatAdminTime } from "@/lib/adminUsers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const ADMIN_TOOLS: ReadonlyArray<readonly [string, string, string]> = [
  ["/admin/analytics", "Analytics", "Retention, run depth and length, ad completion, deaths by floor, cheat-signal distributions"],
  ["/admin/users", "Players", "Search every player, filter shadowbanned or flagged, open a player's runs and items"],
  ["/admin/flags", "Flags & bans", "Review suspicious runs, flag or unflag, shadowban players, medal outliers"],
  ["/admin/items", "Item drops", "Every weapon, armor piece and relic that can drop: stats, sources, odds, owners, Mythic copies"],
];

/** Admin home: headline numbers, links to the other admin tools and the latest runs. */
export default async function AdminPage() {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();

  const { counts, recentRuns } = await loadAdminOverview(getDb());
  const tiles: ReadonlyArray<readonly [string, string, string]> = [
    ["Players", String(counts.players), `${counts.accounts} accounts, ${counts.players - counts.accounts} guests`],
    ["New players", String(counts.new_players_7d), "last 7 days"],
    ["Runs today", String(counts.runs_today), `${counts.active_runs} still active`],
    ["Deepest floor", counts.deepest_floor === null ? "–" : String(counts.deepest_floor), "unflagged submitted runs"],
    ["Flagged runs", String(counts.flagged_runs_7d), "last 7 days"],
    ["Rejected runs", String(counts.rejected_runs_7d), "last 7 days"],
    ["Shadowbanned", String(counts.shadowbanned), "players"],
  ];

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <h1 className="text-2xl font-bold">Kensai admin</h1>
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
        {ADMIN_TOOLS.map(([href, title, description]) => (
          <Link key={href} href={href}>
            <Card className="h-full hover:bg-muted/40">
              <CardHeader>
                <CardTitle>{title}</CardTitle>
                <CardDescription>{description}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Latest runs</CardTitle>
          <CardDescription>All players, newest first (UTC)</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th>Started</th>
                <th>Player</th>
                <th>Hero</th>
                <th>Mode</th>
                <th className="text-right">Floor</th>
                <th className="text-right">Score</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {recentRuns.map((run) => (
                <tr key={run.id} className={run.flagged ? "text-destructive" : undefined}>
                  <td className="whitespace-nowrap">{formatAdminTime(run.started_at)}</td>
                  <td>
                    <Link href={`/admin/users/${run.user_id}`} className="hover:underline">{run.display_name}</Link>
                    {run.is_guest ? <span className="text-muted-foreground"> (guest)</span> : null}
                  </td>
                  <td>{HERO_PROFILES[run.hero_id]?.displayName ?? run.hero_id}</td>
                  <td>{run.mode === "daily" ? "Daily" : `Tier ${run.tier}`}</td>
                  <td className="text-right">{run.floor_reached === null ? "–" : `${run.floor_reached}${run.victory === true ? "★" : ""}`}</td>
                  <td className="text-right">{run.score}</td>
                  <td>
                    {run.status}
                    {run.flagged ? " · flagged" : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
