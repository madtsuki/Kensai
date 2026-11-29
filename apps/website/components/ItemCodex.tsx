"use client";

import { useEffect, useState } from "react";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { ApiService } from "@kensai/game/services/ApiService";
import { getItemBase, ITEM_SLOT_LABELS } from "@kensai/game/shared/loot/catalog";
import { claimedText, codexEntries, findText, type CodexEntry, type CodexResponse } from "@kensai/game/shared/loot/codex";
import { Card, CardContent } from "@/components/ui/card";

type CodexState = { status: "loading" } | { status: "ready"; codex: CodexResponse } | { status: "offline" };

/** The item codex, as the Armory's Codex tab shows it in game. */
export function ItemCodex() {
  const [state, setState] = useState<CodexState>({ status: "loading" });

  useEffect(() => {
    let cancelled = false;
    ApiService.getCodex()
      .then((codex) => {
        if (!cancelled) setState(codex === null ? { status: "offline" } : { status: "ready", codex });
      })
      .catch(() => {
        if (!cancelled) setState({ status: "offline" });
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const codex = state.status === "ready" ? state.codex : null;
  const entries = codexEntries();

  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="space-y-1 py-4">
          <p className="font-display text-[8px] text-neon-cyan">LATEST FINDS</p>
          {state.status === "loading" && <p className="text-sm text-muted-foreground">Loading…</p>}
          {state.status === "offline" && <p className="text-sm text-muted-foreground">Mythic supply is unavailable right now.</p>}
          {codex !== null && codex.feed.length === 0 && <p className="text-sm text-muted-foreground">No Mythic found yet. Be the first.</p>}
          {codex !== null && codex.feed.length > 0 && (
            <ul className="space-y-1 text-sm">
              {codex.feed.map((find) => (
                <li key={`${find.mythicId}-${find.serial}-${find.at}`} style={{ color: LOOT_STYLE.rarityTextColors.mythic }}>
                  ◆ {findText(find)} <span className="text-xs text-muted-foreground">{new Date(find.at).toLocaleDateString()}</span>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        {entries.map((entry) => (
          <CodexCard key={entry.id} entry={entry} supply={codex?.mythics.find((mythic) => mythic.id === entry.id) ?? null} />
        ))}
      </div>
    </div>
  );
}

function CodexCard({ entry, supply }: { readonly entry: CodexEntry; readonly supply: CodexResponse["mythics"][number] | null }) {
  const color = LOOT_STYLE.rarityTextColors[entry.rarity];
  const icon = getItemBase(entry.id)?.icon;
  return (
    <Card className="border-2" style={{ borderColor: color }}>
      <CardContent className="space-y-2 py-4">
        <div className="flex items-center gap-3">
          {icon !== undefined && (
            // eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite from /assets
            <img src={`/assets/${icon}`} alt="" width={32} height={32} className="pixelated size-8 object-contain" />
          )}
          <div>
            <p className="font-medium" style={{ color }}>
              {entry.name}
              {entry.rarity === "mythic" && <span className="ml-2 text-xs">MYTHIC</span>}
            </p>
            <p className="text-xs text-muted-foreground">
              {ITEM_SLOT_LABELS[entry.slot]} · {entry.source}
            </p>
          </div>
        </div>
        <ul className="text-xs text-muted-foreground">
          {entry.lines.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
        <p className="text-xs italic text-primary/80">&ldquo;{entry.flavor}&rdquo;</p>
        {entry.supply !== null && (
          <div className="text-xs" style={{ color }}>
            <p>{supply === null ? `${entry.supply} copies ever` : claimedText(supply)}</p>
            {supply !== null && supply.holders.length > 0 && (
              <p className="text-muted-foreground">
                Held by:{" "}
                {supply.holders.map((holder) => `#${holder.serial} ${holder.name}`).join(", ")}
              </p>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
