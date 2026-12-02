import { eq } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { events, pendingRewards, playerItems, playerProfiles, runs, users, userSettings } from "@kensai/db/schema";

export interface GuestTransferInput {
  readonly guestId: string;
  readonly newUserId: string;
  /** True when the account already has progress (signing in to an existing account). */
  readonly newUserHasProfile: boolean;
}

/**
 * A guest's progress moves to the account they sign up or first sign in with.
 * Signing in to an account that already has progress keeps that account's
 * progress; the guest's is dropped with the guest row.
 */
export function shouldTransferGuest(input: GuestTransferInput): boolean {
  return input.guestId !== input.newUserId && !input.newUserHasProfile;
}

/**
 * Called from the anonymous plugin's onLinkAccount, before Better Auth deletes
 * the guest row. Moves runs, souls, unlocks, medals, gear per hero (loadouts), pending rewards, items, settings and analytics events,
 * and a shadowban (signing up must not clear one).
 * Returns true when data moved.
 */
export async function transferGuestData(db: Database, guestId: string, newUserId: string): Promise<boolean> {
  return db.transaction(async (transaction) => {
    const [existingProfile] = await transaction
      .select({ userId: playerProfiles.userId })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, newUserId))
      .limit(1);
    if (!shouldTransferGuest({ guestId, newUserId, newUserHasProfile: existingProfile !== undefined })) return false;

    await transaction.update(runs).set({ userId: newUserId }).where(eq(runs.userId, guestId));
    await transaction.update(playerProfiles).set({ userId: newUserId }).where(eq(playerProfiles.userId, guestId));
    await transaction.update(pendingRewards).set({ userId: newUserId }).where(eq(pendingRewards.userId, guestId));
    await transaction.update(playerItems).set({ userId: newUserId }).where(eq(playerItems.userId, guestId));
    const [guestSettings] = await transaction
      .select({ userId: userSettings.userId })
      .from(userSettings)
      .where(eq(userSettings.userId, guestId))
      .limit(1);
    if (guestSettings) {
      await transaction.delete(userSettings).where(eq(userSettings.userId, newUserId));
      await transaction.update(userSettings).set({ userId: newUserId }).where(eq(userSettings.userId, guestId));
    }
    await transaction.update(events).set({ userId: newUserId }).where(eq(events.userId, guestId));
    const [guest] = await transaction.select({ shadowbanned: users.shadowbanned }).from(users).where(eq(users.id, guestId)).limit(1);
    if (guest?.shadowbanned === true) await transaction.update(users).set({ shadowbanned: true }).where(eq(users.id, newUserId));
    return true;
  });
}
