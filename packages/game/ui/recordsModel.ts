import type { Profile, RunHistoryEntry } from "../services/ApiService";
import { accountLevel } from "../shared/lifetimeXp";
import { HERO_PROFILES } from "../content/heroes";

/**
 * Phaser-free view model for the Records scene: the profile page's totals and
 * account summary and the stats page's run history.
 */

export const RECORDS_TABS = ["overview", "history"] as const;
export type RecordsTab = (typeof RECORDS_TABS)[number];

export interface TotalCell {
  readonly label: string;
  readonly value: number;
}

export function totalCells(profile: Pick<Profile, "totals">): TotalCell[] {
  return [
    { label: "Runs", value: profile.totals.runs },
    { label: "Victories", value: profile.totals.victories },
    { label: "Kills", value: profile.totals.kills },
    { label: "Best score", value: profile.totals.bestScore },
    { label: "Deepest floor", value: profile.totals.deepestFloor },
    { label: "Lifetime XP", value: profile.totals.lifetimeXp },
    { label: "Account level", value: accountLevel(profile.totals.lifetimeXp).level },
  ];
}

/** Who the player is, as the profile page's header and account card say it. */
export function accountSummary(profile: Pick<Profile, "isGuest" | "email" | "emailVerified">): string {
  if (profile.isGuest) return "Playing as a guest. Create an account to keep your progress everywhere.";
  if (profile.email === null) return "Signed in";
  return profile.emailVerified ? profile.email : `${profile.email} · verify your email to show your name on leaderboards`;
}

export const HISTORY_COLUMNS = ["Date", "Hero", "Mode", "Floor", "Kills", "Status", "Souls", "Score"] as const;

export type HistoryRow = Readonly<Record<(typeof HISTORY_COLUMNS)[number], string>>;

export function historyRow(entry: RunHistoryEntry): HistoryRow {
  const result = entry.result;
  return {
    Date: new Date(entry.startedAt).toLocaleDateString(),
    Hero: HERO_PROFILES[entry.heroId]?.displayName ?? entry.heroId,
    Mode: entry.mode === "daily" ? "Daily" : `Tier ${entry.tier}`,
    // A star marks runs that beat the campaign (they may have gone deeper).
    Floor: result === null ? "-" : result.victory ? `${result.floorReached}★` : String(result.floorReached),
    Kills: result === null ? "-" : String(result.kills),
    Status: entry.status.charAt(0).toUpperCase() + entry.status.slice(1),
    Souls: String(entry.soulsEarned),
    Score: String(entry.score),
  };
}
