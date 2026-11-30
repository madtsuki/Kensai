import { notFound } from "next/navigation";
import { isDatabaseConfigured } from "@kensai/db";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { rarityLabel } from "@kensai/game/shared/loot/items";
import { currentAdmin } from "@/lib/admin";
import { adminAugmentEntries, DRAFT_KINDS, draftSettings } from "@/lib/adminAugments";
import { formatChance } from "@/lib/adminItems";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export const dynamic = "force-dynamic";

function chanceText(chance: number | null): string {
  return chance === null ? "–" : formatChance(chance);
}

/** Every augment: rarity, tags, stacks, stats per stack, the unlock that adds it, shop prices and how often a draft offers it. */
export default async function AdminAugmentsPage() {
  if (!isDatabaseConfigured()) notFound();
  if ((await currentAdmin()) === null) notFound();
  const entries = adminAugmentEntries();

  return (
    <div className="p-8 space-y-6 max-w-7xl">
      <h1 className="text-2xl font-bold">Augments ({entries.length})</h1>

      <Card>
        <CardHeader>
          <CardTitle>Drafts</CardTitle>
          <CardDescription>packages/game/builds/draft.ts and content/augments.ts</CardDescription>
        </CardHeader>
        <CardContent>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-1 text-sm">
            {draftSettings().map(([label, value]) => (
              <div key={label} className="contents">
                <dt className="text-muted-foreground">{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Every augment</CardTitle>
          <CardDescription>
            Offer chance: how often a fresh draft (nothing owned yet) shows the augment among its choices. Left: the base pool with 3 choices.
            Right: every pool unlocked and Wider Draft (4 choices). Owning augments that share a tag raises the odds.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="py-2">Augment</th>
                <th>Effect</th>
                <th className="text-right pr-4">Stacks</th>
                <th>Pool</th>
                <th className="text-right pr-4">Shop price</th>
                {DRAFT_KINDS.map((kind) => (
                  <th key={kind.source} className="text-right pr-4">
                    {kind.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {entries.map((entry) => (
                <tr key={entry.id} className="border-t border-border align-top">
                  <td className="py-2 pr-4">
                    <div className="flex items-center gap-2">
                      {/* eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets */}
                      <img src={`/assets/${entry.icon}`} alt="" width={24} height={24} className="pixelated size-6 object-contain" />
                      <div>
                        <p className="font-medium whitespace-nowrap" style={{ color: LOOT_STYLE.rarityTextColors[entry.rarity] }}>
                          {entry.name}
                        </p>
                        <p className="text-xs text-muted-foreground whitespace-nowrap">
                          {rarityLabel(entry.rarity)} · {entry.id}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="pr-4 text-xs">
                    <p>{entry.description}</p>
                    {entry.statLines.length > 0 && <p className="text-muted-foreground">Per stack: {entry.statLines.join(", ")}</p>}
                    {entry.hasBehavior && <p className="text-muted-foreground">Has a triggered effect</p>}
                    <p className="text-muted-foreground">{entry.tags.join(", ")}</p>
                  </td>
                  <td className="pr-4 text-right">{entry.maxStacks}</td>
                  <td className="pr-4 text-xs whitespace-nowrap">{entry.unlockName === null ? "Base" : `Unlock: ${entry.unlockName}`}</td>
                  <td className="pr-4 text-right text-xs whitespace-nowrap">
                    {entry.shopPrice.firstFloor}g
                    <div className="text-muted-foreground">{entry.shopPrice.lastFloor}g on floor 30</div>
                  </td>
                  {entry.offerChances.map((chance, index) => (
                    <td key={DRAFT_KINDS[index]?.source} className="pr-4 text-right text-xs whitespace-nowrap">
                      {chanceText(chance.base)} / {chanceText(chance.allUnlocked)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
