"use client";

import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LOOT_STYLE } from "@kensai/game/config/ui";
import { ApiService, type LeaderboardBoard, type LeaderboardEntry, type RunHistoryEntry, type RunMode } from "@kensai/game/services/ApiService";
import { Button } from "@/components/ui/button";

const BOARD_TABS: ReadonlyArray<{ readonly label: string; readonly board: LeaderboardBoard; readonly mode: RunMode }> = [
  { label: "Daily run", board: "daily", mode: "daily" },
  { label: "Today", board: "daily", mode: "standard" },
  { label: "This week", board: "weekly", mode: "standard" },
  { label: "All time", board: "alltime", mode: "standard" },
];
import { HERO_PROFILES } from "@kensai/game/content/heroes";
import { TIER_COUNT } from "@kensai/game/shared/loot/tiers";
import { MetaState } from "@kensai/game/state/MetaState";
import { LEADERBOARDS_ENABLED } from "@kensai/game/config/features";

const TIERS = [...Array(TIER_COUNT).keys()].map((index) => index + 1);


function heroName(heroId: string): string {
  return HERO_PROFILES[heroId]?.displayName ?? heroId;
}

export default function StatsPage() {
  const [runs, setRuns] = useState<RunHistoryEntry[] | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(3);
  const [tier, setTier] = useState(() => MetaState.get().getSelectedTier());

  useEffect(() => {
    void (async () => {
      try {
        setRuns((await ApiService.getRunHistory()) ?? []);
      } catch {
        setError("Could not load stats.");
      }
    })();
  }, []);

  useEffect(() => {
    const selected = BOARD_TABS[tab];
    if (!LEADERBOARDS_ENABLED || selected === undefined) return;
    let cancelled = false;
    ApiService.getLeaderboard({ board: selected.board, mode: selected.mode, limit: 10, tier: selected.mode === "standard" ? tier : 1 })
      .then((board) => {
        if (!cancelled) setLeaderboard(board ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the leaderboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [tab, tier]);

  if (error) return <div className="p-8 text-destructive">{error}</div>;

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      {LEADERBOARDS_ENABLED && (
        <Card>
          <CardHeader>
            <CardTitle>Leaderboard</CardTitle>
            <CardDescription>
              Best score per player. The daily run uses the same seed for everyone each UTC day; standard boards are split by difficulty tier.
            </CardDescription>
            <div className="flex gap-2 pt-2">
              {BOARD_TABS.map((entry, index) => (
                <Button key={entry.label} size="sm" variant={index === tab ? "default" : "outline"} onClick={() => {
                    setLeaderboard(null);
                    setTab(index);
                  }}>
                  {entry.label}
                </Button>
              ))}
            </div>
            {BOARD_TABS[tab]?.mode === "standard" && (
              <div className="flex gap-2 pt-1">
                {TIERS.map((value) => (
                  <Button key={value} size="sm" variant={value === tier ? "secondary" : "ghost"} onClick={() => {
                      setLeaderboard(null);
                      setTier(value);
                    }}>
                    Tier {value}
                  </Button>
                ))}
              </div>
          )}
        </CardHeader>
        <CardContent>
          {leaderboard === null ? (
            <p className="text-muted-foreground text-sm">Loading...</p>
          ) : leaderboard.length === 0 ? (
            <p className="text-muted-foreground text-sm">No runs yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left">
                <tr>
                  <th className="py-1">#</th>
                  <th>Player</th>
                  <th>Hero</th>
                  <th className="text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((entry) => (
                  <tr key={`${entry.rank}-${entry.username}`} className="border-t border-border">
                    <td className="py-1">{entry.rank}</td>
                    <td>
                      {entry.username}
                      {entry.mythics > 0 && (
                        <span className="ml-1" style={{ color: LOOT_STYLE.rarityTextColors.mythic }} title={`Owns ${entry.mythics} Mythic${entry.mythics === 1 ? "" : "s"}`}>
                          ◆{entry.mythics > 1 ? entry.mythics : ""}
                        </span>
                      )}
                      {entry.revived && (
                        <span className="ml-1 text-muted-foreground" title="Used a revive">
                          ♻
                        </span>
                      )}
                    </td>
                    <td>{heroName(entry.heroId)}</td>
                    <td className="text-right font-mono">{entry.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {leaderboard?.some((entry) => entry.revived) === true && <p className="pt-2 text-xs text-muted-foreground">♻ used a revive</p>}
        </CardContent>
      </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Your recent runs</CardTitle>
          <CardDescription>The last 25 runs on this account</CardDescription>
        </CardHeader>
        <CardContent>
          {runs === null ? (
            <p className="text-muted-foreground text-sm">Loading...</p>
          ) : runs.length === 0 ? (
            <p className="text-muted-foreground text-sm">Play a run to see it here.</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-muted-foreground text-left">
                <tr>
                  <th className="py-1">Date</th>
                  <th>Hero</th>
                  <th>Mode</th>
                  <th>Floor</th>
                  <th>Kills</th>
                  <th>Status</th>
                  <th className="text-right">Souls</th>
                  <th className="text-right">Score</th>
                </tr>
              </thead>
              <tbody>
                {runs.map((run) => (
                  <tr key={run.id} className="border-t border-border">
                    <td className="py-1">{new Date(run.startedAt).toLocaleDateString()}</td>
                    <td>{heroName(run.heroId)}</td>
                    <td>{run.mode === "daily" ? "Daily" : `Tier ${run.tier}`}</td>
                    <td>{run.result ? (run.result.victory ? `${run.result.floorReached}★` : run.result.floorReached) : "-"}</td>
                    <td>{run.result?.kills ?? "-"}</td>
                    <td className="capitalize">{run.status}</td>
                    <td className="text-right font-mono">{run.soulsEarned}</td>
                    <td className="text-right font-mono">{run.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
