import { randomUUID } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { oauthAccounts, users } from "@kensai/db/schema";
import { maskedDisplayName, sanitizeDisplayName } from "@/lib/displayName";

/** Cookie set right before an OAuth redirect so the callback can upgrade the current guest. */
export const LINK_GUEST_COOKIE = "kensai-link-guest";

export interface OAuthIdentity {
  readonly provider: string;
  readonly providerAccountId: string;
  /** Lowercased; only trusted for linking when the provider says it is verified. */
  readonly email: string | null;
  readonly emailVerified: boolean;
  readonly name: string | null;
}

export interface ResolvedUser {
  readonly id: string;
  readonly email: string | null;
  readonly name: string;
}

/**
 * Find or create the user behind an OAuth identity, in this order:
 * 1. an identity already linked;
 * 2. an existing account with the same verified email (linked to it);
 * 3. the guest who started the sign-in (upgraded in place, keeping runs and souls);
 * 4. a new account.
 */
export async function resolveOAuthUser(db: Database, identity: OAuthIdentity, guestId: string | null): Promise<ResolvedUser> {
  const [linked] = await db
    .select({ id: users.id, email: users.email, name: users.displayName })
    .from(oauthAccounts)
    .innerJoin(users, eq(users.id, oauthAccounts.userId))
    .where(and(eq(oauthAccounts.provider, identity.provider), eq(oauthAccounts.providerAccountId, identity.providerAccountId)))
    .limit(1);
  if (linked) return linked;

  const verifiedEmail = identity.emailVerified ? identity.email : null;
  const link = async (user: ResolvedUser): Promise<ResolvedUser> => {
    await db
      .insert(oauthAccounts)
      .values({ provider: identity.provider, providerAccountId: identity.providerAccountId, userId: user.id })
      .onConflictDoNothing();
    return user;
  };

  if (verifiedEmail !== null) {
    const [existing] = await db
      .select({ id: users.id, email: users.email, name: users.displayName, isGuest: users.isGuest })
      .from(users)
      .where(sql`lower(${users.email}) = ${verifiedEmail}`)
      .limit(1);
    if (existing) {
      await db
        .update(users)
        .set({ emailVerifiedAt: sql`COALESCE(${users.emailVerifiedAt}, now())`, isGuest: false })
        .where(eq(users.id, existing.id));
      return link({ id: existing.id, email: existing.email, name: existing.name });
    }
  }

  const providerName = identity.name === null ? null : sanitizeDisplayName(identity.name);
  if (guestId !== null) {
    const [upgraded] = await db
      .update(users)
      .set({
        isGuest: false,
        email: verifiedEmail,
        emailVerifiedAt: verifiedEmail === null ? null : new Date(),
        ...(providerName === null ? {} : { displayName: providerName, name: providerName }),
      })
      .where(and(eq(users.id, guestId), eq(users.isGuest, true)))
      .returning({ id: users.id, email: users.email, name: users.displayName });
    if (upgraded) return link(upgraded);
  }

  const id = randomUUID();
  const [created] = await db
    .insert(users)
    .values({
      id,
      email: verifiedEmail,
      name: providerName,
      displayName: providerName ?? maskedDisplayName(id),
      emailVerifiedAt: verifiedEmail === null ? null : new Date(),
    })
    .returning({ id: users.id, email: users.email, name: users.displayName });
  if (!created) throw new Error("Could not create OAuth user");
  return link(created);
}

/** Pull the email-verified flag out of a provider profile (Google: email_verified, Discord: verified). */
export function profileEmailVerified(profile: unknown): boolean {
  if (typeof profile !== "object" || profile === null) return false;
  const google = "email_verified" in profile ? profile.email_verified : undefined;
  const discord = "verified" in profile ? profile.verified : undefined;
  return google === true || discord === true;
}
