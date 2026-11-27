import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import bcrypt from "bcryptjs";
import { and, eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { users } from "@/lib/db/schema";
import { guestDisplayName, verifyGuestToken } from "@/lib/guest";
import { clientIp, consumeToken, RATE_LIMITS } from "@/lib/rateLimit";
import authConfig from "./auth.config";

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
      authorize: async (credentials) => {
        if (!credentials?.email || !credentials?.password) {
          return null;
        }
        const email = String(credentials.email).trim().toLowerCase();
        const password = String(credentials.password);

        const [user] = await getDb()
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
  ],
  callbacks: {
    ...authConfig.callbacks,
    jwt({ token, user, trigger, session }) {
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
