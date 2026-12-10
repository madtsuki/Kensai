import type { GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins";

/**
 * "Sign in with madtsuki": madtsuki.com is an OpenID Connect provider and the only way to sign
 * in to a Kensai account (guests aside). Kensai's server is the OAuth client: it holds
 * MADTSUKI_CLIENT_ID and MADTSUKI_CLIENT_SECRET, keeps its own users and sessions and stores
 * the madtsuki user id (`sub`) as an `accounts` row with provider "madtsuki". Two flows share
 * that row: the browser redirect on our site (Better Auth's `genericOAuth`, lib/auth.ts) and
 * the device code for builds hosted elsewhere (lib/madtsukiDevice.ts).
 */
export const MADTSUKI_PROVIDER_ID = "madtsuki";

export const DEFAULT_MADTSUKI_ISSUER = "https://madtsuki.com/api/auth";

/** Kensai's API as a madtsuki resource: device sign-in asks for tokens for it. */
export const DEFAULT_MADTSUKI_RESOURCE = "https://kensai.madtsuki.com";

/**
 * Better Auth account linking (lib/auth.ts): off. A madtsuki login never joins an existing Kensai
 * user by email; accounts are found by the madtsuki user id only, and a sign-in whose email
 * belongs to another user fails with `account_not_linked`.
 */
export const ACCOUNT_LINKING = { enabled: false } as const;

/** `offline_access` gets a refresh token; the provider requires PKCE for it. */
export const MADTSUKI_SCOPES = ["openid", "profile", "email", "offline_access"] as const;

type Env = Readonly<Record<string, string | undefined>>;

export interface MadtsukiCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** The client id and secret, or null while madtsuki sign-in is not configured (server only). */
export function madtsukiCredentials(env: Env = process.env): MadtsukiCredentials | null {
  const clientId = env.MADTSUKI_CLIENT_ID?.trim();
  const clientSecret = env.MADTSUKI_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function madtsukiEnabled(env: Env = process.env): boolean {
  return madtsukiCredentials(env) !== null;
}

/** The issuer from `MADTSUKI_ISSUER` (a local madtsuki, staging), else madtsuki.com. No trailing slash. */
export function madtsukiIssuer(env: Env = process.env): string {
  const issuer = env.MADTSUKI_ISSUER?.trim() || DEFAULT_MADTSUKI_ISSUER;
  return issuer.replace(/\/+$/, "");
}

/** The resource device tokens are requested for (`MADTSUKI_RESOURCE`, else kensai.madtsuki.com). */
export function madtsukiResource(env: Env = process.env): string {
  return env.MADTSUKI_RESOURCE?.trim() || DEFAULT_MADTSUKI_RESOURCE;
}

/** OIDC discovery document of the issuer (authorize, token, device, userinfo and JWKS URLs). */
export function madtsukiDiscoveryUrl(issuer: string): string {
  return `${issuer}/.well-known/openid-configuration`;
}

function stringClaim(profile: Readonly<Record<string, unknown>>, key: string): string | undefined {
  const value = profile[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/** A type alias, not an interface: Better Auth's mapped user has an index signature. */
export type MadtsukiUserFields = {
  readonly name?: string;
  readonly image?: string;
  readonly emailVerified: boolean;
};

/**
 * madtsuki profile → Kensai user fields. The name is cleaned up into a valid display name
 * when the user is created (`databaseHooks.user.create.before` in lib/auth.ts).
 * `emailVerified` only records what madtsuki says; nothing in Kensai depends on it, and
 * account linking by email is off (lib/auth.ts), so an email never joins two accounts.
 */
export function madtsukiProfileToUser(profile: Readonly<Record<string, unknown>>): MadtsukiUserFields {
  const name = stringClaim(profile, "name") ?? stringClaim(profile, "preferred_username") ?? stringClaim(profile, "nickname");
  const image = stringClaim(profile, "picture");
  const verified = profile.email_verified;
  return {
    ...(name !== undefined ? { name } : {}),
    ...(image !== undefined ? { image } : {}),
    emailVerified: verified === true || verified === "true",
  };
}

/** `genericOAuth` config for madtsuki: discovery, PKCE, ID tokens checked against the issuer's JWKS. */
export function madtsukiOAuthConfig(credentials: MadtsukiCredentials, env: Env = process.env): GenericOAuthConfig<typeof MADTSUKI_PROVIDER_ID> {
  return {
    providerId: MADTSUKI_PROVIDER_ID,
    name: "madtsuki",
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    discoveryUrl: madtsukiDiscoveryUrl(madtsukiIssuer(env)),
    requireIdTokenVerification: true,
    scopes: [...MADTSUKI_SCOPES],
    pkce: true,
    // Keep the Kensai display name and avatar the player has; madtsuki fills them only on sign-up.
    overrideUserInfo: false,
    mapProfileToUser: (profile: GenericOAuthUserInfo) => madtsukiProfileToUser(profile),
  };
}
