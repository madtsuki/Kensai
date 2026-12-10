import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { anonymous, bearer, genericOAuth } from "better-auth/plugins";
import { getDb, type Database } from "@kensai/db";
import { accounts, authRateLimits, sessions, users, verifications } from "@kensai/db/schema";
import { allowedOriginsFromEnv } from "@/lib/cors";
import { displayNameFromProvider, guestDisplayName } from "@/lib/displayName";
import { transferGuestData } from "@/lib/guestTransfer";
import { ALREADY_SIGNED_IN, isGuestUser } from "@/lib/guestSession";
import { ACCOUNT_LINKING, madtsukiCredentials, madtsukiOAuthConfig } from "@/lib/madtsukiOAuth";
import { configuredBaseUrl } from "@/lib/siteUrl";

/** Guests get a placeholder email on this reserved domain; it is never shown, exported or mailed. */
export const GUEST_EMAIL_DOMAIN = "guest.kensai.invalid";

export function isGuestEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`);
}

const SECONDS_PER_DAY = 60 * 60 * 24;

/** Better Auth's own limiter for /api/auth/* (fixed window per IP and path). */
const AUTH_RATE_RULES = {
  "/sign-in/anonymous": { window: 600, max: 10 },
  "/sign-in/social": { window: 600, max: 20 },
} as const;

/**
 * madtsuki is the only sign-in (lib/madtsukiOAuth.ts), on when its credentials are set. It uses
 * the social providers' routes (`/sign-in/social`, `/callback/madtsuki`), so the anonymous
 * plugin moves a guest's progress to the account it signs in to.
 */
function madtsukiPlugins() {
  const credentials = madtsukiCredentials();
  return credentials === null ? [] : [genericOAuth({ config: [madtsukiOAuthConfig(credentials)] })];
}

/**
 * Endpoints for sign-in methods Kensai doesn't offer. Rename and delete go through
 * /api/account (name rules, guest checks, confirmation). Linking is off: an account has exactly
 * one madtsuki login, and unlinking it would lock the player out.
 */
const DISABLED_PATHS = ["/update-user", "/delete-user", "/change-email", "/link-social", "/unlink-account"];

function createAuth(db: Database) {
  const baseURL = configuredBaseUrl();
  return betterAuth({
    secret: process.env.AUTH_SECRET,
    ...(baseURL ? { baseURL } : {}),
    // `next dev` may land on another port (worktrees, a second server), so trust any localhost port there.
    trustedOrigins: [
      ...allowedOriginsFromEnv(),
      ...(process.env.NODE_ENV === "development" ? ["http://localhost:*", "http://127.0.0.1:*"] : []),
    ],
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: { users, sessions, accounts, verifications, authRateLimits },
    }),
    disabledPaths: DISABLED_PATHS,
    user: { modelName: "users", fields: { name: "displayName" } },
    session: {
      modelName: "sessions",
      expiresIn: 365 * SECONDS_PER_DAY,
      updateAge: SECONDS_PER_DAY,
      // No cookie cache: every request checks the sessions table, so sign-out
      // and account deletion take effect at once.
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "accounts",
      // Never join a madtsuki login to an existing Kensai user by email (lib/madtsukiOAuth.ts).
      accountLinking: ACCOUNT_LINKING,
    },
    verification: { modelName: "verifications" },
    rateLimit: {
      enabled: true,
      storage: "database",
      modelName: "authRateLimits",
      customRules: AUTH_RATE_RULES,
    },
    advanced: {
      database: { generateId: "uuid" },
      ipAddress: { ipAddressHeaders: ["x-forwarded-for", "x-real-ip"] },
    },
    databaseHooks: {
      user: {
        create: {
          before: async (user) => {
            if (user.isAnonymous === true) return;
            // madtsuki names often break Kensai's name rules, so clean them up or generate one.
            return { data: { ...user, name: displayNameFromProvider(user.name) } };
          },
        },
      },
    },
    hooks: {
      before: createAuthMiddleware(async (context) => {
        // A guest sign-in from a browser that already holds an account session would
        // replace the account's cookie with a new guest: refuse it.
        if (context.path === "/sign-in/anonymous") {
          const current = await getSessionFromCtx(context, { disableRefresh: true });
          if (current !== null && !isGuestUser(current.user)) {
            throw new APIError("BAD_REQUEST", { message: "Already signed in", code: ALREADY_SIGNED_IN });
          }
        }
      }),
    },
    plugins: [
      anonymous({
        emailDomainName: GUEST_EMAIL_DOMAIN,
        generateName: () => guestDisplayName(),
        schema: { user: { fields: { isAnonymous: "isGuest" } } },
        // madtsuki sign-in from a guest session: carry the guest's progress over, then Better Auth deletes the guest.
        // The device flow (lib/madtsukiDevice.ts) does the same for builds hosted elsewhere.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await transferGuestData(db, anonymousUser.user.id, newUser.user.id);
        },
      }),
      bearer(),
      ...madtsukiPlugins(),
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof createAuth>;

let instance: Auth | null = null;

/** Lazily built, so importing never needs DATABASE_URL; throws DatabaseNotConfiguredError without it. */
export function getAuth(): Auth {
  if (instance === null) instance = createAuth(getDb());
  return instance;
}
