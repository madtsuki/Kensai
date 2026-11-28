import NextAuth, { type NextAuthConfig } from "next-auth";
import Credentials from "next-auth/providers/credentials";
import Discord from "next-auth/providers/discord";
import Google from "next-auth/providers/google";
import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@kensai/db";
import { users } from "@kensai/db/schema";
import { guestDisplayName, verifyGuestToken } from "@/lib/guest";
import { LINK_GUEST_COOKIE, profileEmailVerified, resolveOAuthUser } from "@/lib/oauth";
import { clientIp, consumeToken, RATE_LIMITS } from "@/lib/rateLimit";
import authConfig from "./auth.config";

/** OAuth providers are enabled only when their credentials are configured. */
function oauthProviders(): NonNullable<NextAuthConfig["providers"]> {
  const providers: NonNullable<NextAuthConfig["providers"]> = [];
  if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) providers.push(Google);
  if (process.env.AUTH_DISCORD_ID && process.env.AUTH_DISCORD_SECRET) providers.push(Discord);
  return providers;
}

/** The guest who started an OAuth sign-in (see /api/auth/link-guest), read once. */
async function takeLinkingGuest(): Promise<string | null> {
  try {
    const store = await cookies();
    const value = store.get(LINK_GUEST_COOKIE)?.value;
    store.delete(LINK_GUEST_COOKIE);
    return value ? verifyGuestToken(value) : null;
  } catch {
    return null;
  }
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  session: { strategy: "jwt", maxAge: 60 * 60 * 24 * 365 },
  providers: [
    Credentials({
      id: "credentials",
      credentials: {
        email: {},
        password: {},
      },
      authorize: async (credentials, request) => {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }
        const email = String(credentials.email).trim().toLowerCase();
        const password = String(credentials.password);
        const db = getDb();
        // Slows down password guessing per IP and per account.
        if (!(await consumeToken(db, `signin:${clientIp(request)}`, RATE_LIMITS.signInIp))) return null;
        if (!(await consumeToken(db, `signin-email:${email}`, RATE_LIMITS.signInEmail))) return null;

        const [user] = await db
          .select()
          .from(users)
          .where(sql`lower(${users.email}) = ${email}`)
          .limit(1);

        if (!user || !user.passwordHash) {
          return null;
        }

        const valid = await bcrypt.compare(password, user.passwordHash);
        if (!valid) {
          return null;
        }

        return { id: user.id, email: user.email, name: user.displayName, isGuest: false };
      },
    }),
    Credentials({
      // Guests play without an account. A signed token (kept in localStorage)
      // restores the same guest; without one, a new guest row is created.
      id: "guest",
      credentials: {
        token: {},
      },
      authorize: async (credentials, request) => {
        const db = getDb();
        const token = typeof credentials?.token === "string" ? credentials.token : "";
        const restoredId = token ? verifyGuestToken(token) : null;
        if (restoredId !== null) {
          const [existing] = await db
            .select()
            .from(users)
            .where(and(eq(users.id, restoredId), eq(users.isGuest, true)))
            .limit(1);
          if (existing) return { id: existing.id, email: null, name: existing.displayName, isGuest: true };
        }
        // Creating guests is rate limited per IP; restoring an existing guest is not.
        if (!(await consumeToken(db, `guest:${clientIp(request)}`, RATE_LIMITS.guestSignIn))) return null;
        const [created] = await db
          .insert(users)
          .values({ displayName: guestDisplayName(), isGuest: true })
          .returning();
        if (!created) return null;
        return { id: created.id, email: null, name: created.displayName, isGuest: true };
      },
    }),
    ...oauthProviders(),
  ],
  callbacks: {
    ...authConfig.callbacks,
    async jwt({ token, user, account, profile, trigger, session }) {
      if (account?.type === "oauth" || account?.type === "oidc") {
        const resolved = await resolveOAuthUser(
          getDb(),
          {
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            email: typeof user?.email === "string" ? user.email.trim().toLowerCase() : null,
            emailVerified: profileEmailVerified(profile),
            name: typeof user?.name === "string" ? user.name : null,
          },
          await takeLinkingGuest()
        );
        token.id = resolved.id;
        token.email = resolved.email;
        token.name = resolved.name;
        token.isGuest = false;
        return token;
      }
      if (user) {
        token.id = user.id;
        token.email = user.email ?? null;
        token.name = user.name ?? null;
        token.isGuest = user.isGuest === true;
      }
      // Sign-up upgrades a guest in place: the client calls update({ upgraded: true, name, email }).
      if (trigger === "update" && typeof session === "object" && session !== null && "upgraded" in session) {
        token.isGuest = false;
        if ("name" in session && typeof session.name === "string") token.name = session.name;
        if ("email" in session && typeof session.email === "string") token.email = session.email;
      }
      return token;
    },
    session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.email = typeof token.email === "string" ? token.email : "";
        session.user.name = token.name ? String(token.name) : null;
        session.user.isGuest = token.isGuest === true;
      }
      return session;
    },
  },
});
