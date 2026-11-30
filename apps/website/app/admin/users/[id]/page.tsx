import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { HERO_PROFILES } from "@kensai/game/content/heroes";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { getItemBase } from "@kensai/game/shared/loot/catalog";
import { ITEM_RARITIES, rarityLabel, type ItemRarity } from "@kensai/game/shared/loot/items";
import { currentAdmin } from "@/lib/admin";
import { formatAdminTime, loadAdminUser } from "@/lib/adminUsers";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminToggle } from "../../AdminToggle";
import { setRunFlagged, setShadowbanned } from "../../flags/actions";

export const dynamic = "force-dynamic";

function asRarity(value: string): ItemRarity | null {
  return ITEM_RARITIES.find((rarity) => rarity === value) ?? null;
}

/** One player: account, profile, latest runs (flag or unflag each) and owned items; shadowban from here. */
export default async function AdminUserPage({ params }: { params: Promise<{ id: string }> }) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const detail = await loadAdminUser(getDb(), (await params).id);
  if (detail === null) notFound();
  const { user, runs, items } = detail;

  const facts: ReadonlyArray<readonly [string, string]> = [
    ["Email", user.is_guest ? "guest" : `${user.email}${user.email_verified ? "" : " (unverified)"}`],
    ["User id", user.id],
    ["Sign-in", (user.sign_in_methods ?? []).join(", ") || (user.is_guest ? "guest session" : "–")],
    ["Joined", formatAdminTime(user.created_at)],
    ["Last seen", formatAdminTime(user.last_seen)],
    ["Active sessions", String(user.sessions)],
    ["Runs", `${user.runs} (${user.flagged_runs} flagged)`],
    ["Best score", user.best_score === null ? "–" : String(user.best_score)],
    ["Souls", String(user.souls ?? 0)],
    ["Max tier", String(user.max_tier ?? 1)],
    ["Unlocks", user.unlocks.join(", ") || "–"],
  ];

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center gap-4">
        <Link href="/admin/users" className="text-sm text-muted-foreground hover:underline">
          ← Players
        </Link>
        <h1 className="text-2xl font-bold">{user.display_name}</h1>
        {user.shadowbanned && <span className="text-sm text-destructive">shadowbanned</span>}
        <AdminToggle action={setShadowbanned} id={user.id} value={!user.shadowbanned} label={user.shadowbanned ? "Unban" : "Shadowban"} />
      </div>

      <Card>
        <CardContent className="py-4">
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {facts.map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-all">{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Runs</CardTitle>
          <CardDescription>Latest {runs.length}, newest first (UTC). Flagging deletes the run&apos;s loot and returns its Mythics.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Started</th>
                <th>Hero</th>
                <th>Mode</th>
                <th className="text-right pr-4">Floor</th>
                <th className="text-right pr-4">Score</th>
                <th className="text-right pr-4">Souls</th>
                <th>Status</th>
                <th>Suspicion</th>
                <th>Flag</th>
              </tr>
            </thead>
            <tbody>
              {runs.map((run) => (
                <tr key={run.id} className={`border-t border-border align-top ${run.flagged ? "text-destructive" : ""}`}>
                  <td className="py-1 text-xs whitespace-nowrap pr-4">{formatAdminTime(run.started_at)}</td>
                  <td>{HERO_PROFILES[run.hero_id]?.displayName ?? run.hero_id}</td>
                  <td>{run.mode === "daily" ? "Daily" : `Tier ${run.tier}`}</td>
                  <td className="text-right pr-4">{run.floor_reached === null ? "–" : `${run.floor_reached}${run.victory === true ? "★" : ""}`}</td>
                  <td className="text-right pr-4">{run.score}</td>
                  <td className="text-right pr-4">{run.souls_earned}</td>
                  <td>{run.status}</td>
                  <td className="text-xs">
                    {run.suspicion_score ?? "–"}
                    {(run.signals ?? []).length > 0 && <div className="text-muted-foreground">{(run.signals ?? []).join(", ")}</div>}
                  </td>
                  <td>
                    {run.status === "submitted" && (
                      <AdminToggle action={setRunFlagged} id={run.id} value={!run.flagged} label={run.flagged ? "Unflag" : "Flag"} />
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {runs.length === 0 && <p className="text-sm text-muted-foreground py-4">No runs yet.</p>}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
          <CardDescription>{items.length} owned, newest first</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Item</th>
                <th>Slot</th>
                <th>Rarity</th>
                <th className="text-right pr-4">Item level</th>
                <th className="text-right pr-4">Floor</th>
                <th>Found</th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => {
                const rarity = asRarity(item.rarity);
                return (
                  <tr key={item.id} className="border-t border-border">
                    <td className="py-1" style={rarity === null ? undefined : { color: LOOT_STYLE.rarityTextColors[rarity] }}>
                      {getItemBase(item.base_id)?.name ?? item.base_id}
                      {item.mythic_serial !== null && ` #${item.mythic_serial}`}
                    </td>
                    <td>{item.slot}</td>
                    <td>{rarity === null ? item.rarity : rarityLabel(rarity)}</td>
                    <td className="text-right pr-4">{item.item_level}</td>
                    <td className="text-right pr-4">{item.floor}</td>
                    <td className="text-xs whitespace-nowrap">{formatAdminTime(item.created_at)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {items.length === 0 && <p className="text-sm text-muted-foreground py-4">No items.</p>}
        </CardContent>
      </Card>
    </div>
  );
}
