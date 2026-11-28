import { eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import type { Database } from "@kensai/db";
import { oauthAccounts, playerProfiles, users, type PlayerProfile, type StatsTotals } from "@kensai/db/schema";

export const EMPTY_TOTALS: StatsTotals = { runs: 0, kills: 0, victories: 0, bestScore: 0, deepestFloor: 0 };

export interface SessionUser {
  readonly id: string;
  readonly isGuest: boolean;
}

/** The signed-in user (account or guest), or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const session = await auth();
  const id = session?.user?.id;
  if (!id) return null;
  return { id, isGuest: session.user.isGuest === true };
}

/** Load the player's profile, creating an empty one on first use. */
export async function ensureProfile(db: Database, userId: string): Promise<PlayerProfile> {
  await db.insert(playerProfiles).values({ userId }).onConflictDoNothing();
  const [profile] = await db.select().from(playerProfiles).where(eq(playerProfiles.userId, userId)).limit(1);
  if (!profile) throw new Error("Profile could not be created");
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
}

export async function loadProfileView(db: Database, userId: string): Promise<ProfileView | null> {
  const [user] = await db
    .select({
      displayName: users.displayName,
      isGuest: users.isGuest,
      email: users.email,
      emailVerifiedAt: users.emailVerifiedAt,
      passwordHash: users.passwordHash,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);
  if (!user) return null;
  const profile = await ensureProfile(db, userId);
  const linked = await db.select({ provider: oauthAccounts.provider }).from(oauthAccounts).where(eq(oauthAccounts.userId, userId));
  return {
    displayName: user.displayName,
    isGuest: user.isGuest,
    email: user.email,
    emailVerified: user.emailVerifiedAt !== null,
    hasPassword: user.passwordHash !== null,
    linkedProviders: linked.map((row) => row.provider),
    souls: profile.souls,
    unlocks: profile.unlocks,
    totals: profile.statsTotals ?? EMPTY_TOTALS,
  };
}

/** Add one finished run's numbers to the running totals. */
export function addRunToTotals(
  totals: StatsTotals,
  run: { readonly score: number; readonly kills: number; readonly floorReached: number; readonly victory: boolean }
): StatsTotals {
  return {
    runs: totals.runs + 1,
    kills: totals.kills + run.kills,
    victories: totals.victories + (run.victory ? 1 : 0),
    bestScore: Math.max(totals.bestScore, run.score),
    deepestFloor: Math.max(totals.deepestFloor, run.floorReached),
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
