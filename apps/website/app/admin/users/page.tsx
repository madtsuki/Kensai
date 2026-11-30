import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { currentAdmin } from "@/lib/admin";
import {
  formatAdminTime,
  loadAdminUsers,
  parsePage,
  parseUserFilter,
  USER_FILTER_LABELS,
  USER_FILTERS,
  USERS_PAGE_SIZE,
  type UserFilter,
} from "@/lib/adminUsers";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { AdminToggle } from "../AdminToggle";
import { setShadowbanned } from "../flags/actions";

export const dynamic = "force-dynamic";

function listHref(search: string, filter: UserFilter, page: number): string {
  const params = new URLSearchParams();
  if (search !== "") params.set("q", search);
  if (filter !== "all") params.set("filter", filter);
  if (page > 1) params.set("page", String(page));
  const query = params.toString();
  return query === "" ? "/admin/users" : `/admin/users?${query}`;
}

/** Every player (accounts and guests): search, filter (shadowbanned, flagged runs, …), shadowban, open a player. */
export default async function AdminUsersPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string; page?: string }> }) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const params = await searchParams;
  const search = (params.q ?? "").slice(0, 100);
  const filter = parseUserFilter(params.filter);
  const page = parsePage(params.page);
  const { rows, total } = await loadAdminUsers(getDb(), { search, filter, page });
  const pages = Math.max(1, Math.ceil(total / USERS_PAGE_SIZE));

  return (
    <div className="p-8 space-y-6 max-w-7xl">
      <h1 className="text-2xl font-bold">Players</h1>
      <form action="/admin/users" className="flex flex-wrap items-center gap-2">
        <Input name="q" defaultValue={search} placeholder="Name, email or user id" className="max-w-sm text-base" />
        {filter !== "all" && <input type="hidden" name="filter" value={filter} />}
        <Button type="submit" size="sm">
          Search
        </Button>
      </form>
      <nav aria-label="Filter" className="flex flex-wrap gap-2 text-sm">
        {USER_FILTERS.map((option) => (
          <Link
            key={option}
            href={listHref(search, option, 1)}
            aria-current={option === filter ? "page" : undefined}
            className={`rounded-md px-3 py-1 ${option === filter ? "bg-muted font-bold" : "hover:bg-muted"}`}
          >
            {USER_FILTER_LABELS[option]}
          </Link>
        ))}
      </nav>
      <Card>
        <CardHeader>
          <CardTitle>
            {total} {total === 1 ? "player" : "players"}
          </CardTitle>
          <CardDescription>Newest first (UTC). Last seen is the latest session activity.</CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Player</th>
                <th>Joined</th>
                <th>Last seen</th>
                <th className="text-right pr-4">Runs</th>
                <th className="text-right pr-4">Flagged</th>
                <th className="text-right pr-4">Best</th>
                <th className="text-right pr-4">Souls</th>
                <th className="text-right pr-4">Tier</th>
                <th className="text-right pr-4">Items</th>
                <th>Shadowban</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className={`border-t border-border align-top ${row.shadowbanned ? "text-destructive" : ""}`}>
                  <td className="py-1 pr-4">
                    <Link href={`/admin/users/${row.id}`} className="font-medium hover:underline">
                      {row.display_name}
                    </Link>
                    <div className="text-xs text-muted-foreground">
                      {row.is_guest ? "guest" : row.email}
                      {!row.is_guest && !row.email_verified && " · unverified"}
                    </div>
                  </td>
                  <td className="text-xs whitespace-nowrap pr-4">{formatAdminTime(row.created_at)}</td>
                  <td className="text-xs whitespace-nowrap pr-4">{formatAdminTime(row.last_seen)}</td>
                  <td className="text-right pr-4">{row.runs}</td>
                  <td className="text-right pr-4">{row.flagged_runs}</td>
                  <td className="text-right pr-4">{row.best_score ?? "–"}</td>
                  <td className="text-right pr-4">{row.souls ?? 0}</td>
                  <td className="text-right pr-4">{row.max_tier ?? 1}</td>
                  <td className="text-right pr-4">{row.items}</td>
                  <td>
                    <AdminToggle action={setShadowbanned} id={row.id} value={!row.shadowbanned} label={row.shadowbanned ? "Unban" : "Shadowban"} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && <p className="text-sm text-muted-foreground py-4">No players match.</p>}
          {pages > 1 && (
            <div className="flex items-center gap-4 pt-4 text-sm">
              {page > 1 && <Link href={listHref(search, filter, page - 1)}>← Newer</Link>}
              <span className="text-muted-foreground">
                Page {page} of {pages}
              </span>
              {page < pages && <Link href={listHref(search, filter, page + 1)}>Older →</Link>}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
