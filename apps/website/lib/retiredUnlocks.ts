import { eq, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { playerProfiles } from "@kensai/db/schema";
import { RETIRED_UNLOCKS } from "@kensai/game/shared/meta";

/**
 * Give back the souls of unlocks that left the game (augment drafts and pools,
 * removed with talent trees v2) and drop them from the profile. Runs on profile
 * load; each unlock is refunded at most once because it is removed in the same update.
 */
export async function refundRetiredUnlocks(db: Database, userId: string): Promise<number> {
  let refunded = 0;
  for (const unlock of RETIRED_UNLOCKS) {
    const updated = await db
      .update(playerProfiles)
      .set({
        souls: sql`${playerProfiles.souls} + ${unlock.cost}`,
        unlocks: sql`${playerProfiles.unlocks} - ${unlock.id}::text`,
        updatedAt: new Date(),
      })
      .where(sql`${eq(playerProfiles.userId, userId)} AND ${playerProfiles.unlocks} ? ${unlock.id}`)
      .returning({ userId: playerProfiles.userId });
    if (updated.length > 0) refunded += unlock.cost;
  }
  if (refunded > 0) console.info(`Refunded ${refunded} souls for retired unlocks to ${userId}`);
  return refunded;
}
