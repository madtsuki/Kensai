"use client";

import { useEffect, useState } from "react";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { ApiService, type LeaderboardBoard, type LeaderboardEntry } from "@kensai/game/services/ApiService";
import { HERO_PROFILES } from "@kensai/game/content/heroes";
import { cn } from "@/lib/utils";

type BoardState =
  | { status: "loading" }
  | { status: "ready"; entries: LeaderboardEntry[] }
  | { status: "offline" };

const TABS: readonly { readonly board: LeaderboardBoard; readonly label: string }[] = [
  { board: "daily", label: "Today" },
  { board: "weekly", label: "Week" },
  { board: "alltime", label: "All-time" },
];

const RANK_COLORS = ["text-neon-yellow", "text-neon-cyan", "text-neon-pink"] as const;

function ordinal(rank: number): string {
  const lastTwo = rank % 100;
  if (lastTwo >= 11 && lastTwo <= 13) return `${rank}TH`;
  switch (rank % 10) {
    case 1:
      return `${rank}ST`;
    case 2:
      return `${rank}ND`;
    case 3:
      return `${rank}RD`;
    default:
      return `${rank}TH`;
  }
}

function facesetFor(heroId: string): string | null {
  const hero = HERO_PROFILES[heroId];
  return hero ? `/assets/${hero.assetPath}/Faceset.png` : null;
}

/** Classic attract-mode high score table backed by /api/leaderboard. */
export function HighScoreBoard() {
  const [board, setBoard] = useState<LeaderboardBoard>("alltime");
  // The last result and which board it belongs to; anything else is still loading.
  const [loaded, setLoaded] = useState<{ readonly board: LeaderboardBoard; readonly state: BoardState } | null>(null);
  const state: BoardState = loaded?.board === board ? loaded.state : { status: "loading" };

  useEffect(() => {
    let cancelled = false;
    ApiService.getLeaderboard({ board, limit: 10 })
      .then((entries) => {
        if (cancelled) return;
        setLoaded({ board, state: entries === null ? { status: "offline" } : { status: "ready", entries } });
      })
      .catch(() => {
        if (!cancelled) setLoaded({ board, state: { status: "offline" } });
      });
    return () => {
      cancelled = true;
    };
  }, [board]);

  return (
    <div className="mx-auto w-full max-w-2xl border-2 border-neon-cyan/60 bg-card/80 p-5 shadow-[0_0_0_4px_#000,0_0_40px_rgb(34_227_255/0.18)] sm:p-8">
      <div role="tablist" aria-label="Leaderboard period" className="mb-6 flex justify-center gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.board}
            role="tab"
            type="button"
            aria-selected={board === tab.board}
            onClick={() => setBoard(tab.board)}
            className={cn(
              "px-3 py-2 font-display text-[9px] uppercase transition-colors sm:text-[10px]",
              board === tab.board
                ? "bg-neon-cyan text-background"
                : "text-muted-foreground hover:text-neon-cyan"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="mb-3 grid grid-cols-[3.5rem_1fr_auto] gap-3 font-display text-[9px] text-neon-pink sm:text-[10px]">
        <span>RANK</span>
        <span>NAME</span>
        <span className="text-right">SCORE</span>
      </div>

      {state.status === "loading" && (
        <p className="py-10 text-center font-display text-[10px] text-muted-foreground animate-blink">LOADING...</p>
      )}
      {state.status === "offline" && (
        <p className="py-10 text-center font-arcade text-2xl text-muted-foreground">
          SCOREBOARD OFFLINE. THE ARENA STILL AWAITS.
        </p>
      )}
      {state.status === "ready" && state.entries.length === 0 && (
        <p className="py-10 text-center font-arcade text-2xl text-neon-yellow">
          NO SCORES YET. <span className="animate-blink">BE THE FIRST!</span>
        </p>
      )}
      {state.status === "ready" && state.entries.length > 0 && (
        <ol className="space-y-1">
          {state.entries.map((entry) => {
            const faceset = facesetFor(entry.heroId);
            return (
              <li
                key={`${entry.rank}-${entry.username}`}
                className={cn(
                  "grid grid-cols-[3.5rem_1fr_auto] items-center gap-3 font-arcade text-2xl",
                  RANK_COLORS[entry.rank - 1] ?? "text-foreground"
                )}
              >
                <span>{ordinal(entry.rank)}</span>
                <span className="flex min-w-0 items-center gap-2">
                  {faceset && (
                    // eslint-disable-next-line @next/next/no-img-element -- tiny pixel-art sprite, no optimisation wanted
                    <img src={faceset} alt="" width={20} height={20} className="pixelated size-5 shrink-0" />
                  )}
                  <span className="truncate uppercase">{entry.username}</span>
                  {entry.mythics > 0 && (
                    <span className="text-sm" style={{ color: LOOT_STYLE.rarityTextColors.mythic }} title={`Owns ${entry.mythics} Mythic${entry.mythics === 1 ? "" : "s"}`}>
                      ◆{entry.mythics > 1 ? entry.mythics : ""}
                    </span>
                  )}
                  {entry.revived && <span className="text-sm text-muted-foreground">+REV</span>}
                </span>
                <span className="text-right tabular-nums">{String(entry.score).padStart(7, "0")}</span>
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
