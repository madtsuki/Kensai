"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiService, type LeaderboardBoard, type LeaderboardEntry, type RunMode } from "@kensai/game/services/ApiService";
import { Button } from "@/components/ui/button";

const BOARD_TABS: ReadonlyArray<{ readonly label: string; readonly board: LeaderboardBoard; readonly mode: RunMode }> = [
  { label: "Daily run", board: "daily", mode: "daily" },
  { label: "Today", board: "daily", mode: "standard" },
  { label: "This week", board: "weekly", mode: "standard" },
  { label: "All time", board: "alltime", mode: "standard" },
];
import { HERO_PROFILES } from "@kensai/game/content/heroes";

const runHistorySchema = z.object({
  runs: z.array(
    z.object({
      id: z.string(),
      heroId: z.string(),
      status: z.string(),
      score: z.number(),
      soulsEarned: z.number(),
      startedAt: z.string(),
      result: z
        .object({ floorReached: z.number(), victory: z.boolean(), kills: z.number() })
        .nullable(),
    })
  ),
});
type RunRow = z.infer<typeof runHistorySchema>["runs"][number];

function heroName(heroId: string): string {
  return HERO_PROFILES[heroId]?.displayName ?? heroId;
}

export default function StatsPage() {
  const [runs, setRuns] = useState<RunRow[] | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState(3);

  useEffect(() => {
    void (async () => {
      try {
        const historyResponse = await fetch("/api/runs", { credentials: "include" });
        const parsed = runHistorySchema.safeParse(historyResponse.ok ? await historyResponse.json() : null);
        setRuns(parsed.success ? parsed.data.runs : []);
      } catch {
        setError("Could not load stats.");
      }
    })();
  }, []);

  useEffect(() => {
    const selected = BOARD_TABS[tab];
    if (selected === undefined) return;
    let cancelled = false;
    ApiService.getLeaderboard({ board: selected.board, mode: selected.mode, limit: 10 })
      .then((board) => {
        if (!cancelled) setLeaderboard(board ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the leaderboard.");
      });
    return () => {
      cancelled = true;
    };
  }, [tab]);

  if (error) return <div className="p-8 text-destructive">{error}</div>;

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>Best score per player. The daily run uses the same seed for everyone each UTC day.</CardDescription>
          <div className="flex gap-2 pt-2">
            {BOARD_TABS.map((entry, index) => (
              <Button key={entry.label} size="sm" variant={index === tab ? "default" : "outline"} onClick={() => setTab(index)}>
                {entry.label}
              </Button>
            ))}
          </div>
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
                    <td>{entry.username}</td>
                    <td>{heroName(entry.heroId)}</td>
                    <td className="text-right font-mono">{entry.score}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </CardContent>
      </Card>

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
                    <td>{run.result ? (run.result.victory ? "Victory" : run.result.floorReached) : "-"}</td>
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
