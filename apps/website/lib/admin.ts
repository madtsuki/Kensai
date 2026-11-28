import { isAdminEmail } from "@/lib/analyticsQueries";
import { currentUser } from "@/lib/profiles";

/**
 * The signed-in admin (ADMIN_EMAILS), or null. Admins must have verified the
 * email, so an unverified sign-up can't claim an admin address.
 */
export async function currentAdmin() {
  const user = await currentUser();
  if (user === null || !user.emailVerified || !isAdminEmail(user.email)) return null;
  return user;
}
