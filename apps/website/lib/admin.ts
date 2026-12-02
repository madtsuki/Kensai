import { eq } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { currentUser } from "@/lib/profiles";

/**
 * The signed-in admin (`users.is_admin`), or null. Admins must also have a
 * verified email, so an admin row whose email was never proven stays locked out.
 */
export async function currentAdmin() {
  const user = await currentUser();
  if (user === null || user.isGuest || !user.emailVerified) return null;
  const [row] = await getDb().select({ isAdmin: users.isAdmin }).from(users).where(eq(users.id, user.id)).limit(1);
  return row?.isAdmin === true ? user : null;
}
