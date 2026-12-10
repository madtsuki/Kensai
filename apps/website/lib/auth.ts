import { betterAuth, type BetterAuthOptions } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { anonymous, bearer, genericOAuth } from "better-auth/plugins";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { getDb, type Database } from "@kensai/db";
import { accounts, authRateLimits, sessions, users, verifications } from "@kensai/db/schema";
import { allowedOriginsFromEnv } from "@/lib/cors";
import { displayNameFromProvider, guestDisplayName, validateDisplayName } from "@/lib/displayName";
import { configuredBaseUrl, sendEmail } from "@/lib/email";
import { transferGuestData } from "@/lib/guestTransfer";
import { ACCEPT_TERMS_HEADER } from "@/lib/authLinks";
import { ALREADY_SIGNED_IN, isGuestUser } from "@/lib/guestSession";
import { MINIMUM_AGE } from "@/lib/legal";
import { madtsukiOAuthConfig } from "@/lib/madtsukiOAuth";
import { ACCOUNT_LINKING, configuredOAuthProviders } from "@/lib/oauthProviders";
import { consumeToken, RATE_LIMITS } from "@/lib/rateLimit";

/** Guests get a placeholder email on this reserved domain; it is never shown, exported or mailed. */
export const GUEST_EMAIL_DOMAIN = "guest.kensai.invalid";

export function isGuestEmail(email: string): boolean {
  return email.toLowerCase().endsWith(`@${GUEST_EMAIL_DOMAIN}`);
}

const SECONDS_PER_DAY = 60 * 60 * 24;

/** Better Auth's own limiter for /api/auth/* (fixed window per IP and path). */
const AUTH_RATE_RULES = {
  "/sign-in/email": { window: 600, max: 20 },
  "/sign-up/email": { window: 600, max: 5 },
  "/sign-in/anonymous": { window: 600, max: 10 },
  "/request-password-reset": { window: 3600, max: 5 },
  "/reset-password": { window: 600, max: 10 },
  "/send-verification-email": { window: 3600, max: 3 },
  "/verify-email": { window: 600, max: 10 },
} as const;

const signUpBodySchema = z.object({ name: z.string() });

const emailBodySchema = z.object({ email: z.string() });

function badRequest(message: string): APIError {
  return new APIError("BAD_REQUEST", { message });
}

function tooManyRequests(): APIError {
  return new APIError("TOO_MANY_REQUESTS", { message: "Too many requests, slow down" });
}

/** OAuth providers are enabled only when their credentials are configured. */
function socialProviders(): BetterAuthOptions["socialProviders"] {
  const { google, discord } = configuredOAuthProviders();
  return { ...(google ? { google } : {}), ...(discord ? { discord } : {}) };
}

/**
 * OpenID Connect providers (genericOAuth), also only when configured. They share the social
 * providers' routes (`/sign-in/social`, `/callback/:id`, `/link-social`), so guest transfer,
 * account linking and the hooks below treat them like Google and Discord.
 */
function oidcPlugins() {
  const { madtsuki } = configuredOAuthProviders();
  return madtsuki ? [genericOAuth({ config: [madtsukiOAuthConfig(madtsuki)] })] : [];
}

async function mail(to: string, subject: string, text: string): Promise<void> {
  if (isGuestEmail(to)) return;
  const delivery = await sendEmail({ to, subject, text });
  if (delivery === "failed") throw new APIError("BAD_GATEWAY", { message: "Email could not be sent, try again later" });
}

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
    // Rename and delete go through /api/account (name rules, guest checks, confirmation).
    disabledPaths: ["/update-user", "/delete-user", "/change-email"],
    user: { modelName: "users", fields: { name: "displayName" } },
    session: {
      modelName: "sessions",
      expiresIn: 365 * SECONDS_PER_DAY,
      updateAge: SECONDS_PER_DAY,
      // No cookie cache: every request checks the sessions table, so sign-out,
      // password reset and account deletion take effect at once.
      cookieCache: { enabled: false },
    },
    account: {
      modelName: "accounts",
      // Links an OAuth sign-in to an existing account only when the provider says the email is verified.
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
    emailAndPassword: {
      enabled: true,
      minPasswordLength: 8,
      maxPasswordLength: 128,
      autoSignIn: true,
      revokeSessionsOnPasswordReset: true,
      resetPasswordTokenExpiresIn: 60 * 60,
      sendResetPassword: async ({ user, url }) => {
        await mail(
          user.email,
          "Reset your Kensai password",
          `Someone asked to reset the password for this Kensai account. To pick a new password, open:\n\n${url}\n\nThe link works once and expires in 1 hour. If this wasn't you, ignore this email; your password stays the same.`
        );
      },
      // Following the reset link proves the player owns the email.
      onPasswordReset: async ({ user }) => {
        await db.update(users).set({ emailVerified: true }).where(eq(users.id, user.id));
      },
    },
    emailVerification: {
      sendOnSignUp: true,
      autoSignInAfterVerification: true,
      expiresIn: SECONDS_PER_DAY,
      sendVerificationEmail: async ({ user, url }) => {
        await mail(
          user.email,
          "Verify your Kensai email",
          `Confirm this email address for your Kensai account:\n\n${url}\n\nThe link expires in 24 hours. If you didn't sign up, ignore this email.`
        );
      },
    },
    socialProviders: socialProviders(),
    databaseHooks: {
      user: {
        create: {
          before: async (user, context) => {
            if (user.isAnonymous === true) return;
            if (context?.path === "/sign-up/email") {
              const result = validateDisplayName(user.name);
              if (!result.ok) throw badRequest(result.error);
              return { data: { ...user, name: result.name } };
            }
            // OAuth: provider names often break the rules, so clean them up or generate one.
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
          return;
        }
        if (context.path === "/sign-up/email") {
          if (context.headers?.get(ACCEPT_TERMS_HEADER) !== "1") {
            throw badRequest(`Please confirm you are ${MINIMUM_AGE} or older and accept the terms`);
          }
          const body = signUpBodySchema.safeParse(context.body);
          if (!body.success) throw badRequest("Name is required");
          const name = validateDisplayName(body.data.name);
          if (!name.ok) throw badRequest(name.error);
          return;
        }
        // Per-email limits on top of the per-IP rules above, against password guessing and email floods.
        if (context.path === "/sign-in/email" || context.path === "/request-password-reset") {
          const body = emailBodySchema.safeParse(context.body);
          if (!body.success) return;
          const email = body.data.email.trim().toLowerCase();
          const [key, rule] =
            context.path === "/sign-in/email"
              ? [`signin-email:${email}`, RATE_LIMITS.signInEmail]
              : [`reset-email:${email}`, RATE_LIMITS.passwordResetEmail];
          if (!(await consumeToken(db, key, rule))) throw tooManyRequests();
        }
      }),
    },
    plugins: [
      anonymous({
        emailDomainName: GUEST_EMAIL_DOMAIN,
        generateName: () => guestDisplayName(),
        schema: { user: { fields: { isAnonymous: "isGuest" } } },
        // Sign-up or OAuth from a guest session: carry the guest's progress over, then Better Auth deletes the guest.
        onLinkAccount: async ({ anonymousUser, newUser }) => {
          await transferGuestData(db, anonymousUser.user.id, newUser.user.id);
        },
      }),
      bearer(),
      ...oidcPlugins(),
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
