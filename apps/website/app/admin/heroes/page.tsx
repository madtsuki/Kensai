import Link from "next/link";
import { notFound } from "next/navigation";
import { isDatabaseConfigured } from "@kensai/db";
import { STAT_IDS } from "@kensai/game/core/stats";
import { currentAdmin } from "@/lib/admin";
import { adminHeroEntries, formatStat } from "@/lib/adminHeroes";
import { PixelSprite } from "@/components/arcade/PixelSprite";
import { TalentTreeView } from "@/components/heroes/TalentTreeView";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

/** Every hero: base stats side by side, then one hero's full stat block, stats with a maxed tree and every talent node. */
export default async function AdminHeroesPage({ searchParams }: { searchParams: Promise<{ hero?: string }> }) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const entries = adminHeroEntries();
  const requested = (await searchParams).hero;
  const selected = entries.find((entry) => entry.hero.id === requested) ?? entries[0];
  if (selected === undefined) notFound();

  return (
    <div className="p-8 space-y-6 max-w-7xl">
      <h1 className="text-2xl font-bold">Heroes ({entries.length})</h1>

      <Card>
        <CardHeader>
          <CardTitle>Base stats</CardTitle>
          <CardDescription>
            The stat block a run starts with (content/heroes.ts over core/stats.ts defaults). Bold values differ from the default.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2 pr-4">Hero</th>
                <th className="pr-4">Unlock</th>
                <th className="pr-4">Tree</th>
                {STAT_IDS.map((stat) => (
                  <th key={stat} className="pr-3 text-right text-xs font-normal">
                    {stat}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.hero.id} className="border-t border-border">
                  <td className="py-1 pr-4 whitespace-nowrap">
                    <Link href={`/admin/heroes?hero=${entry.hero.id}`} className="hover:underline">
                      {entry.hero.displayName}
                    </Link>
                    <div className="text-xs text-muted-foreground">{entry.hero.id}</div>
                  </td>
                  <td className="pr-4 text-xs whitespace-nowrap">{entry.unlock}</td>
                  <td className="pr-4 text-xs whitespace-nowrap">{entry.tree.name}</td>
                  {entry.stats.map((row) => (
                    <td key={row.stat} className={`pr-3 text-right text-xs whitespace-nowrap ${row.overridden ? "font-bold" : ""}`}>
                      {formatStat(row.stat, row.base)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>

      <nav aria-label="Hero" className="flex flex-wrap gap-2 text-sm">
        {entries.map((entry) => (
          <Link
            key={entry.hero.id}
            href={`/admin/heroes?hero=${entry.hero.id}`}
            aria-current={entry === selected ? "page" : undefined}
            className={`rounded-md px-3 py-1 ${entry === selected ? "bg-muted font-bold" : "hover:bg-muted"}`}
          >
            {entry.hero.displayName}
          </Link>
        ))}
      </nav>

      <div className="grid gap-4 lg:grid-cols-[1fr_2fr]">
        <Card>
          <CardHeader>
            <div className="flex items-center gap-4">
              <div className="flex size-20 items-end justify-center border border-border bg-black pb-2">
                <PixelSprite
                  key={selected.hero.id}
                  src={`/assets/${selected.hero.assetPath}/SeparateAnim/Walk.png`}
                  frameWidth={16}
                  frameHeight={16}
                  frames={4}
                  axis="y"
                  scale={3}
                  fps={7}
                  label={`${selected.hero.displayName} walking`}
                />
              </div>
              <div>
                <CardTitle>{selected.hero.displayName}</CardTitle>
                <CardDescription>{selected.hero.description ?? "No description"}</CardDescription>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selected.unlock} · projectile {selected.hero.projectileAssetPath.split("/").at(-1)}
                </p>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-1">Stat</th>
                  <th className="text-right">Base</th>
                  {selected.tree.paths.map((path) => (
                    <th key={path.id} className="text-right">
                      {path.name} maxed
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selected.stats.map((row) => (
                  <tr key={row.stat} className="border-t border-border">
                    <td className={`py-1 ${row.overridden ? "font-bold" : ""}`}>{row.stat}</td>
                    <td className="text-right">{formatStat(row.stat, row.base)}</td>
                    {row.specMaxed.map((value, index) => (
                      <td key={selected.tree.paths[index]?.id ?? index} className={`text-right ${value === row.base ? "text-muted-foreground" : ""}`}>
                        {formatStat(row.stat, value)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-2 text-xs text-muted-foreground">Path maxed: every stat talent of that path at max rank ({selected.pathPoints.join(" / ")} points), stat caps applied, no effects, abilities or gear.</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{selected.tree.name}</CardTitle>
            <CardDescription>
              Talent tree &ldquo;{selected.tree.id}&rdquo; (content/talents.ts): paths {selected.tree.paths.map((path) => path.name).join(" and ")}, {selected.pathPoints.join(" / ")} points each to max, at most 20 points a run.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6 overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2 pr-2">Path</th>
                  <th className="pr-2">Tier</th>
                  <th className="pr-4">Talent</th>
                  <th className="pr-4">Kind</th>
                  <th className="pr-4">Per rank</th>
                  <th>Opens at</th>
                </tr>
              </thead>
              <tbody>
                {selected.talents.map((row) => (
                  <tr key={row.node.id} className="border-t border-border align-top">
                    <td className="py-1 pr-2 text-xs">{row.path.name}</td>
                    <td className="pr-2">{row.node.tier}</td>
                    <td className="pr-4">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art icon from /assets */}
                        <img src={`/assets/${row.node.icon}`} alt="" width={24} height={24} className="pixelated size-6 object-contain" />
                        <div>
                          <p className="font-medium">{row.node.name}</p>
                        </div>
                      </div>
                    </td>
                    <td className="pr-4 text-xs whitespace-nowrap">{row.kind}</td>
                    <td className="pr-4 text-xs">{row.ranks}</td>
                    <td className="text-xs whitespace-nowrap">{row.gate}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <TalentTreeView treeId={selected.tree.id} />
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
