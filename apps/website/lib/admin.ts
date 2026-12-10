import { eq } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { currentUser, type SessionUser } from "@/lib/profiles";

/**
 * Who opens the admin pages: an account (every account is a madtsuki sign-in) with
 * `users.is_admin` set. Guests never do, even with the flag set.
 */
export function isAdminAccount(user: Pick<SessionUser, "isGuest">, isAdminFlag: boolean): boolean {
  return !user.isGuest && isAdminFlag;
}

/** The signed-in admin, or null (`isAdminAccount`). */
export async function currentAdmin(): Promise<SessionUser | null> {
  const user = await currentUser();
  if (user === null || user.isGuest) return null;
  const [row] = await getDb().select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, user.id)).limit(1);
  return isAdminAccount(user, row?.isAdmin === true) ? user : null;
}
