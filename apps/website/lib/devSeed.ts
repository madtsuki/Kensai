import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { accounts, users } from "@kensai/db/schema";
import { getAuth } from "@/lib/auth";
import { devAdminCredentials, devAdminEnabled } from "@/lib/devAdmin";

const CREDENTIAL_PROVIDER = "credential";

/**
 * Creates (or repairs) the dev admin: a verified email + password account whose
 * password is always reset to the configured one. Idempotent; runs on every dev start.
 */
export async function seedDevAdmin(): Promise<void> {
  if (!devAdminEnabled()) return;
  const { email, password, displayName } = devAdminCredentials();
  const db = getDb();
  const authContext = await getAuth().$context;
  const passwordHash = await authContext.password.hash(password);

  const [existing] = await db
    .select({ id: users.id })
    .from(users)
    .where(sql`lower(${users.email}) = ${email}`)
    .limit(1);

  const userId =
    existing?.id ??
    (await db.insert(users).values({ email, displayName, emailVerified: true }).returning({ id: users.id }))[0]?.id;
  if (userId === undefined) throw new Error("dev admin: user insert returned no row");

  await db
    .update(users)
    .set({ emailVerified: true, isGuest: false, shadowbanned: false, isAdmin: true, updatedAt: new Date() })
    .where(eq(users.id, userId));

  const [credential] = await db
    .select({ id: accounts.id })
    .from(accounts)
    .where(and(eq(accounts.userId, userId), eq(accounts.providerId, CREDENTIAL_PROVIDER)))
    .limit(1);
  if (credential === undefined) {
    await db.insert(accounts).values({ accountId: userId, providerId: CREDENTIAL_PROVIDER, userId, password: passwordHash });
  } else {
    await db.update(accounts).set({ password: passwordHash, updatedAt: new Date() }).where(eq(accounts.id, credential.id));
  }
  console.log(`dev admin: sign in as ${email} (password in lib/devAdmin.ts or DEV_ADMIN_PASSWORD)`);
}
