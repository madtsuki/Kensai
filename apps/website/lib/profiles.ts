import { eq, sql } from "drizzle-orm";
import { headers } from "next/headers";
import { getAuth, isGuestEmail } from "@/lib/auth";
import { loadHeldMythics, settleHeldMythics, type HeldMythicView } from "@/lib/mythics";
import type { Database } from "@kensai/db";
import { accounts, playerProfiles, users, type PlayerProfile, type StatsTotals } from "@kensai/db/schema";
import type { MedalCounts } from "@kensai/game/shared/medals";
import { loadPendingRewards, settleDueRewards, type PendingRewardView } from "@/lib/rewards";
import { loadItems } from "@/lib/loot";
import { refundRetiredUnlocks } from "@/lib/retiredUnlocks";
import type { ItemInstance } from "@kensai/game/shared/loot/items";
import { sanitizeLoadouts, type HeroLoadouts } from "@kensai/game/shared/loot/loadouts";

export const EMPTY_TOTALS: StatsTotals = { runs: 0, kills: 0, victories: 0, bestScore: 0, deepestFloor: 0 };

export interface SessionUser {
  readonly id: string;
  readonly isGuest: boolean;
  /** Null for guests (their stored email is a placeholder). */
  readonly email: string | null;
  readonly emailVerified: boolean;
}

/** The signed-in user (account or guest) from the session cookie or bearer token, or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  if (session === null) return null;
  const { user } = session;
  const isGuest = user.isAnonymous === true;
  return {
    id: user.id,
    isGuest,
    email: isGuest || isGuestEmail(user.email) ? null : user.email,
    emailVerified: user.emailVerified,
  };
}

/** Load the player's profile, creating an empty one on first use. */
export async function ensureProfile(db: Database, userId: string): Promise<PlayerProfile> {
  await db.insert(playerProfiles).values({ userId }).onConflictDoNothing();
  const [profile] = await db.select().from(playerProfiles).where(eq(playerProfiles.userId, userId)).limit(1);
  if (!profile) throw new Error("Profile could not be created");
  return profile;
}

/**
 * Inside a transaction: read the player's profile and lock its row until the transaction ends,
 * so an update computed from it can't overwrite a concurrent change (an unlock bought, items
 * salvaged, another run completed). The profile must exist (ensureProfile first).
 */
export async function lockProfile(transaction: Database, userId: string): Promise<PlayerProfile> {
  const [profile] = await transaction
    .select()
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, userId))
    .limit(1)
    .for("update");
  if (!profile) throw new Error("Profile not found");
  return profile;
}

export interface ProfileView {
  readonly displayName: string;
  readonly isGuest: boolean;
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly hasPassword: boolean;
  readonly linkedProviders: readonly string[];
  readonly souls: number;
  readonly unlocks: readonly string[];
  readonly totals: StatsTotals;
  /** Lifetime medals from unflagged runs. */
  readonly medalTotals: MedalCounts;
  /** Exclusive unlocks earned but still on hold. */
  readonly pendingRewards: readonly PendingRewardView[];
  /** Loot the player owns (shared/loot). */
  readonly items: readonly ItemInstance[];
  /** Mythics found and banked, on hold until `grantAt`. */
  readonly mythicsOnHold: readonly HeldMythicView[];
  /** Highest difficulty tier unlocked. */
  readonly maxTier: number;
  /** Gear per hero for its next standard run, only owned items; `{}` until a device first syncs. */
  readonly loadouts: HeroLoadouts;
}

export async function loadProfileView(db: Database, userId: string): Promise<ProfileView | null> {
  const [user] = await db
    .select({
      displayName: users.displayName,
      isGuest: users.isGuest,
      email: users.email,
      emailVerified: users.emailVerified,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;
  await ensureProfile(db, userId);
  await settleDueRewards(db, userId);
  await settleHeldMythics(db, userId);
  await refundRetiredUnlocks(db, userId);
  const profile = await ensureProfile(db, userId);
  const signInMethods = await db.select({ providerId: accounts.providerId }).from(accounts).where(eq(accounts.userId, userId));
  const items = await loadItems(db, userId);
  return {
    displayName: user.displayName,
    isGuest: user.isGuest,
    email: user.isGuest || isGuestEmail(user.email) ? null : user.email,
    emailVerified: user.emailVerified,
    hasPassword: signInMethods.some((row) => row.providerId === "credential"),
    linkedProviders: signInMethods.map((row) => row.providerId).filter((providerId) => providerId !== "credential"),
    souls: profile.souls,
    unlocks: profile.unlocks,
    totals: profile.statsTotals ?? EMPTY_TOTALS,
    medalTotals: profile.medalTotals,
    pendingRewards: await loadPendingRewards(db, userId),
    items,
    mythicsOnHold: await loadHeldMythics(db, userId),
    maxTier: profile.maxTier,
    loadouts: sanitizeLoadouts(profile.loadouts, items),
  };
}

/** Add one finished run's numbers to the running totals. */
export function addRunToTotals(
  totals: StatsTotals,
  run: {
    readonly score: number;
    readonly kills: number;
    readonly floorReached: number;
    readonly victory: boolean;
    /** Counted only for unflagged runs (pass 0 otherwise), like medal totals. */
    readonly fightingRoomsCleared: number;
    /** XP the run earned; 0 for flagged runs. */
    readonly xp: number;
  }
): StatsTotals {
  return {
    runs: totals.runs + 1,
    kills: totals.kills + run.kills,
    victories: totals.victories + (run.victory ? 1 : 0),
    bestScore: Math.max(totals.bestScore, run.score),
    deepestFloor: Math.max(totals.deepestFloor, run.floorReached),
    fightingRoomsCleared: (totals.fightingRoomsCleared ?? 0) + run.fightingRoomsCleared,
    lifetimeXp: (totals.lifetimeXp ?? 0) + run.xp,
  };
}

/** Atomically spend souls; returns false if the player can't afford it. */
export async function spendSouls(db: Database, userId: string, cost: number, unlockId: string): Promise<boolean> {
  const updated = await db
    .update(playerProfiles)
    .set({
      souls: sql`${playerProfiles.souls} - ${cost}`,
      unlocks: sql`${playerProfiles.unlocks} || ${JSON.stringify([unlockId])}::jsonb`,
      updatedAt: new Date(),
    })
    .where(
      sql`${playerProfiles.userId} = ${userId} AND ${playerProfiles.souls} >= ${cost} AND NOT (${playerProfiles.unlocks} ? ${unlockId})`
    )
    .returning({ userId: playerProfiles.userId });
  return updated.length > 0;
}
