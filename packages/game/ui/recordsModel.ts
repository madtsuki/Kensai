import type { Profile, RunHistoryEntry } from "../services/ApiService";
import { accountLevel } from "../shared/lifetimeXp";
import { HERO_PROFILES } from "../content/heroes";
import { MEDAL_IDS, MEDALS, medalCount, type MedalId, type MedalRarity } from "../shared/medals";
import { isPurchasable, isUnlockOffered, requirementLabel, UNLOCKS, type UnlockDefinition } from "../shared/meta";

/**
 * Phaser-free view model for the Records scene: the profile page's totals and
 * account summary, medals and exclusives, and the stats page's run history.
 */

export const RECORDS_TABS = ["overview", "medals", "history"] as const;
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

export interface MedalTotal {
  readonly id: MedalId;
  readonly name: string;
  readonly description: string;
  readonly rarity: MedalRarity;
  readonly count: number;
}

export function medalTotals(profile: Pick<Profile, "medalTotals">): MedalTotal[] {
  return MEDAL_IDS.map((id) => ({ ...MEDALS[id], count: medalCount(profile.medalTotals, id) }));
}

export type ExclusiveStatus =
  | { readonly kind: "owned" }
  | { readonly kind: "pending"; readonly grantAt: string }
  | { readonly kind: "progress"; readonly label: string; readonly progress: number; readonly needed: number };

export interface ExclusiveEntry {
  readonly unlock: UnlockDefinition;
  readonly status: ExclusiveStatus;
}

/** Medal-earned unlocks: owned, on hold until their grant time, or progress toward the requirement. */
export function exclusiveEntries(profile: Pick<Profile, "unlocks" | "medalTotals" | "pendingRewards">): ExclusiveEntry[] {
  return UNLOCKS.filter((unlock) => !isPurchasable(unlock) && isUnlockOffered(unlock)).map((unlock): ExclusiveEntry => {
    if (profile.unlocks.includes(unlock.id)) return { unlock, status: { kind: "owned" } };
    const pending = profile.pendingRewards.find((reward) => reward.unlockId === unlock.id);
    if (pending !== undefined) return { unlock, status: { kind: "pending", grantAt: pending.grantAt } };
    const requirement = unlock.requirement;
    const needed = requirement?.count ?? 0;
    const progress = requirement === undefined ? 0 : Math.min(medalCount(profile.medalTotals, requirement.medal), needed);
    return { unlock, status: { kind: "progress", label: requirementLabel(unlock) ?? "", progress, needed } };
  });
}
