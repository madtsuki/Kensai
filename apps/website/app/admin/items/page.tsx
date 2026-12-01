import Link from "next/link";
import { notFound } from "next/navigation";
import { getDb, isDatabaseConfigured } from "@kensai/db";
import { RARITIES } from "@kensai/game/shared/loot/rarity";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { ITEM_SLOT_LABELS, ITEM_SLOTS, type ItemSlot } from "@kensai/game/shared/loot/catalog";
import { rarityLabel } from "@kensai/game/shared/loot/items";
import { TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { currentAdmin } from "@/lib/admin";
import {
  adminItemEntries,
  dropSettings,
  formatChance,
  loadMythicCopies,
  loadOwnedCounts,
  oneInText,
  tierDropTable,
  type AdminItemEntry,
  type AdminItemKind,
  type ChanceRange,
} from "@/lib/adminItems";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

const KIND_LABELS: Readonly<Record<AdminItemKind, string>> = { regular: "Regular", unique: "Unique", mythic: "Mythic" };
const TIERS = [...Array(TIER_COUNT).keys()].map((index) => index + 1);

function percent(value: number): string {
  return `${Math.round(value * 1000) / 10}%`;
}

function parseSlot(value: string | undefined): ItemSlot | null {
  return ITEM_SLOTS.find((slot) => slot === value) ?? null;
}

function whereText(entry: AdminItemEntry): string {
  if (entry.kind === "regular") return entry.rarity === "common" ? "Any enemy, any tier and floor (never bosses)" : "Any enemy or boss, any tier and floor";
  return entry.source?.replace(/^Drops from: /, "") ?? "–";
}

function chanceText(range: ChanceRange | null): string {
  if (range === null) return "–";
  if (formatChance(range.min) === formatChance(range.max)) return formatChance(range.max);
  return `${formatChance(range.min)}–${formatChance(range.max)}`;
}

function DropRates({ entry }: { readonly entry: AdminItemEntry }) {
  return (
    <table className="text-xs">
      <thead className="text-muted-foreground">
        <tr>
          <th className="pr-2 text-left font-normal" />
          {TIERS.map((tier) => (
            <th key={tier} className="px-1 text-right font-normal">
              T{tier}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {entry.dropRates.map((rate) => (
          <tr key={rate.label}>
            <td className="pr-2 whitespace-nowrap text-muted-foreground">{rate.label}</td>
            {rate.perTier.map((range, index) => (
              <td key={TIERS[index]} className="px-1 text-right whitespace-nowrap" title={range === null ? undefined : oneInText(range.max)}>
                {chanceText(range)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** Every version of every item that can drop, by slot (weapons first): stats, drop rates per tier, where it drops and how many players own one. */
export default async function AdminItemsPage({ searchParams }: { searchParams: Promise<{ slot?: string }> }) {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const slot = parseSlot((await searchParams).slot) ?? "weapon";
  const db = getDb();
  const [owned, copies] = await Promise.all([loadOwnedCounts(db), loadMythicCopies(db)]);
  const entries = adminItemEntries(slot);

  return (
    <div className="p-8 space-y-6 max-w-7xl">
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
          <CardTitle>{ITEM_SLOT_LABELS[slot]} items</CardTitle>
          <CardDescription>
            One row per version: each rarity of a regular base, each named unique (legendary) and Mythic. Stats at item level 100, average
            quality, before rolled bonus lines. Drop rate is the chance one kill drops that exact version, per difficulty tier (T1–T5), on its
            earliest floor; hover a rate for &ldquo;1 in N&rdquo;. Boss rows of regular items span the three bosses (their signature drops take
            a share). Mythic rates assume a free copy; guests never get one.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Item</th>
                <th>Lines</th>
                <th>Drops from</th>
                <th>Drop rate per kill</th>
                <th className="text-right">Owned</th>
              </tr>
            </thead>
            <tbody>
              {entries.map((entry, index) => {
                const counts = owned.get(entry.key);
                const mythicCopies = copies.get(entry.id) ?? [];
                const claimed = mythicCopies.filter((copy) => copy.status !== "available" && copy.user_id !== null);
                const color = LOOT_STYLE.rarityTextColors[entry.rarity];
                const firstOfBase = index === 0 || entries[index - 1]?.id !== entry.id;
                return (
                  <tr key={entry.key} className={`align-top ${firstOfBase ? "border-t-2 border-border" : "border-t border-border/40"}`}>
                    <td className="py-2 pr-4">
                      <div className="flex items-center gap-2">
                        {/* eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets */}
                        <img src={`/assets/${entry.icon}`} alt="" width={24} height={24} className="pixelated size-6 object-contain" />
                        <div>
                          <p className="font-medium whitespace-nowrap" style={{ color }}>
                            {entry.name}
                          </p>
                          <p className="text-xs text-muted-foreground whitespace-nowrap">
                            {KIND_LABELS[entry.kind]} · {entry.id}
                          </p>
                          <p className="text-xs text-muted-foreground whitespace-nowrap">Salvage: {entry.salvageSouls} souls</p>
                        </div>
                      </div>
                    </td>
                    <td className="pr-4 text-xs">
                      <ul>
                        {entry.lines.map((line) => (
                          <li key={line}>{line}</li>
                        ))}
                      </ul>
                      {entry.extraLines !== null && (
                        <p className="text-muted-foreground">
                          +{entry.extraLines.count} random bonus line{entry.extraLines.count === 1 ? "" : "s"} from: {entry.extraLines.options.join(", ")}
                        </p>
                      )}
                      {entry.flavor !== null && <p className="italic text-muted-foreground">&ldquo;{entry.flavor}&rdquo;</p>}
                    </td>
                    <td className="pr-4 text-xs">
                      {whereText(entry)}
                      {entry.weight !== null && <div className="text-muted-foreground">weight {entry.weight}</div>}
                    </td>
                    <td className="pr-4">
                      <DropRates entry={entry} />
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
