import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { RARITIES } from "@kensai/game/content/augments";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { ITEM_SLOT_LABELS, ITEM_SLOTS, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { rarityLabel } from "@kensai/game/shared/loot/items";
import { currentAdmin } from "@/lib/admin";
import { adminItemEntries, dropSettings, loadMythicCopies, loadOwnedCounts, tierDropTable, type AdminItemEntry, type AdminItemKind } from "@/lib/adminItems";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const KIND_LABELS: Readonly<Record<AdminItemKind, string>> = { regular: "Regular", unique: "Unique", mythic: "Mythic" };
const KIND_COLORS: Readonly<Record<AdminItemKind, string>> = {
  regular: LOOT_STYLE.rarityTextColors.common,
  unique: LOOT_STYLE.rarityTextColors.legendary,
  mythic: LOOT_STYLE.rarityTextColors.mythic,
};

function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

function parseSlot(value: string | undefined): ItemSlot | null {
  return ITEM_SLOTS.find((slot) => slot === value) ?? null;
}

function whereText(entry: AdminItemEntry): string {
  if (entry.kind === "regular") return "Any drop, any tier and floor";
  return entry.source?.replace(/^Drops from: /, "") ?? "–";
}

/** Every item base that can drop, by slot (weapons first): stats, drop rules, odds and how many players own one. */
export default async function AdminItemsPage({ searchParams }: { searchParams: Promise<{ slot?: string }> }) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const slot = parseSlot((await searchParams).slot) ?? "weapon";
  const db = getDb();
  const [owned, copies] = await Promise.all([loadOwnedCounts(db), loadMythicCopies(db)]);
  const entries = adminItemEntries(slot);

  return (
    <div className="p-8 space-y-6 max-w-6xl">
      <h1 className="text-2xl font-bold">Item drops</h1>
      <nav aria-label="Slot" className="flex flex-wrap gap-2 text-sm">
        {ITEM_SLOTS.map((option) => (
          <Link
            key={option}
            href={`/admin/items?slot=${option}`}
            aria-current={option === slot ? "page" : undefined}
            className={`rounded-md px-3 py-1 ${option === slot ? "bg-muted font-bold" : "hover:bg-muted"}`}
          >
            {ITEM_SLOT_LABELS[option]} ({adminItemEntries(option).length})
          </Link>
        ))}
      </nav>

      <Card>
        <CardHeader>
          <CardTitle>{ITEM_SLOT_LABELS[slot]} bases</CardTitle>
          <CardDescription>
            Stats at item level 100, average quality: regular bases as common (and legendary, without rolled extra lines), uniques as legendary,
            Mythics as Mythic. A regular drop picks the slot first, then one of its regular bases, so the share is per regular drop.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Item</th>
                <th>Kind</th>
                <th>Lines</th>
                <th>Drops from</th>
                <th className="text-right pr-4">Odds</th>
                <th className="text-right">Owned</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => {
                const counts = owned.get(entry.id);
                const mythicCopies = copies.get(entry.id) ?? [];
                const claimed = mythicCopies.filter((copy) => copy.status !== "available" && copy.user_id !== null);
                return (
                  <tr key={entry.id} className="border-t border-border align-top">
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets */}
                        <img src={`/assets/${entry.icon}`} alt="" width={24} height={24} className="pixelated size-6 object-contain" />
                        <div>
                          <p className="font-medium" style={{ color: KIND_COLORS[entry.kind] }}>
                            {entry.name}
                          </p>
                          <p className="text-xs text-muted-foreground">{entry.id}</p>
                        </div>
                      </div>
                    </td>
                    <td className="pr-4" style={{ color: KIND_COLORS[entry.kind] }}>
                      {KIND_LABELS[entry.kind]}
                    </td>
                    <td className="pr-4 text-xs">
                      <ul>
                        {entry.lines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {entry.legendaryLines !== null && (
                        <p className="text-muted-foreground" style={{ color: LOOT_STYLE.rarityTextColors.legendary }}>
                          Legendary: {entry.legendaryLines.join(", ")}
                        </p>
                      )}
                      {entry.flavor !== null && <p className="italic text-muted-foreground">&ldquo;{entry.flavor}&rdquo;</p>}
                    </td>
                    <td className="pr-4 text-xs">{whereText(entry)}</td>
                    <td className="pr-4 text-right text-xs whitespace-nowrap">
                      {entry.regularShare !== null && `${percent(entry.regularShare)} of regular drops`}
                      {entry.weight !== null && `weight ${entry.weight}`}
                    </td>
                    <td className="text-right text-xs whitespace-nowrap">
                      {entry.supply === null ? (
                        <>
                          {counts?.owned ?? 0}
                          <div className="text-muted-foreground">{counts?.players ?? 0} players</div>
                        </>
                      ) : (
                        <>
                          {claimed.length} / {entry.supply} claimed
                          {claimed.map((copy) => (
                            <div key={copy.serial} className="text-muted-foreground">
                              #{copy.serial} {copy.status}{" "}
                              <Link href={`/admin/users/${copy.user_id ?? ""}`} className="hover:underline">
                                {copy.display_name ?? "?"}
                              </Link>
                            </div>
                          ))}
                        </>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {entries.length === 0 && <p className="text-sm text-muted-foreground py-4">Nothing drops in this slot.</p>}
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Rarity and item level by tier</CardTitle>
            <CardDescription>Rarity odds of a regular drop; item levels on floor 1 and on the last floor.</CardDescription>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="py-2">Tier</th>
                  {RARITIES.map((rarity) => (
                    <th key={rarity} className="text-right pr-2" style={{ color: LOOT_STYLE.rarityTextColors[rarity] }}>
                      {rarityLabel(rarity)}
                    </th>
                  ))}
                  <th className="text-right">Item level</th>
                </tr>
              </thead>
              <tbody>
                {tierDropTable().map((row) => (
                  <tr key={row.tier} className="border-t border-border">
                    <td className="py-1">{row.tier}</td>
                    {RARITIES.map((rarity) => (
                      <td key={rarity} className="text-right pr-2">
                        {percent(row.rarityChances[rarity])}
                      </td>
                    ))}
                    <td className="text-right text-xs whitespace-nowrap">
                      {row.firstFloorLevels.min}–{row.firstFloorLevels.max} → {row.lastFloorLevels.min}–{row.lastFloorLevels.max}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Drop settings</CardTitle>
            <CardDescription>BALANCE.loot in packages/game/content/balance.ts</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 text-sm">
              {dropSettings().map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="text-right">{value}</dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
