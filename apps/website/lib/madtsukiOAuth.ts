import type { GenericOAuthConfig, GenericOAuthUserInfo } from "better-auth/plugins";
import type { OAuthCredentials } from "@/lib/oauthProviders";

/**
 * "Sign in with madtsuki": madtsuki.com is an OpenID Connect provider (Better Auth's
 * oauth-provider plugin). Kensai keeps its own users and sessions; madtsuki is one more
 * sign-in method, wired through Better Auth's `genericOAuth` plugin (lib/auth.ts).
 */
export const MADTSUKI_PROVIDER_ID = "madtsuki";

export const DEFAULT_MADTSUKI_ISSUER = "https://madtsuki.com/api/auth";

/** `offline_access` gets a refresh token; the provider requires PKCE for it. */
export const MADTSUKI_SCOPES = ["openid", "profile", "email", "offline_access"] as const;

/** The issuer from `MADTSUKI_ISSUER` (a local stub, staging), else madtsuki.com. No trailing slash. */
export function madtsukiIssuer(env: Readonly<Record<string, string | undefined>> = process.env): string {
  const issuer = env.MADTSUKI_ISSUER?.trim() || DEFAULT_MADTSUKI_ISSUER;
  return issuer.replace(/\/+$/, "");
}

/** OIDC discovery document of the issuer (authorize, token, userinfo and JWKS URLs). */
export function madtsukiDiscoveryUrl(issuer: string): string {
  return `${issuer}/.well-known/openid-configuration`;
}

function stringClaim(profile: GenericOAuthUserInfo, key: string): string | undefined {
  const value = profile[key];
  return typeof value === "string" && value.trim() !== "" ? value : undefined;
}

/**
 * madtsuki profile → Kensai user fields. The name is cleaned up into a valid display name
 * when the user is created (`databaseHooks.user.create.before` in lib/auth.ts).
 * `emailVerified` is only what madtsuki says: madtsuki does not require email verification,
 * so an unverified madtsuki email never links to an existing Kensai account (Better Auth
 * refuses implicit linking for untrusted providers; madtsuki is not in `trustedProviders`).
 */
export function madtsukiProfileToUser(profile: GenericOAuthUserInfo): { name?: string; image?: string; emailVerified: boolean } {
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
export function madtsukiOAuthConfig(
  credentials: OAuthCredentials,
  env: Readonly<Record<string, string | undefined>> = process.env
): GenericOAuthConfig<typeof MADTSUKI_PROVIDER_ID> {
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
    mapProfileToUser: madtsukiProfileToUser,
  };
}
