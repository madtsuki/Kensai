"use client";

import { useEffect, useState } from "react";
import { z } from "zod";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiService, type LeaderboardEntry } from "@/game/services/ApiService";
import { HERO_PROFILES } from "@/game/content/heroes";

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

  useEffect(() => {
    void (async () => {
      try {
        const [historyResponse, board] = await Promise.all([
          fetch("/api/runs", { credentials: "include" }),
          ApiService.getLeaderboard(10),
        ]);
        const parsed = runHistorySchema.safeParse(historyResponse.ok ? await historyResponse.json() : null);
        setRuns(parsed.success ? parsed.data.runs : []);
        setLeaderboard(board ?? []);
      } catch {
        setError("Could not load stats.");
      }
    })();
  }, []);

  if (error) return <div className="p-8 text-destructive">{error}</div>;

  return (
    <div className="p-8 space-y-6 max-w-4xl">
      <Card>
        <CardHeader>
          <CardTitle>Leaderboard</CardTitle>
          <CardDescription>Top runs (standard mode)</CardDescription>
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
