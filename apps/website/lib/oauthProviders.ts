/**
 * OAuth providers Kensai supports, in button order. Each is on only when its client id and
 * secret are set. Google and Discord are Better Auth social providers; madtsuki is OpenID
 * Connect through the `genericOAuth` plugin (lib/madtsukiOAuth.ts).
 */
export const OAUTH_PROVIDERS = [
  { id: "madtsuki", name: "madtsuki", idEnv: "MADTSUKI_CLIENT_ID", secretEnv: "MADTSUKI_CLIENT_SECRET" },
  { id: "google", name: "Google", idEnv: "AUTH_GOOGLE_ID", secretEnv: "AUTH_GOOGLE_SECRET" },
  { id: "discord", name: "Discord", idEnv: "AUTH_DISCORD_ID", secretEnv: "AUTH_DISCORD_SECRET" },
] as const;

/**
 * Better Auth account linking (lib/auth.ts): an OAuth sign-in joins an existing account of the
 * same email only when the provider says that email is verified. No `trustedProviders`:
 * madtsuki does not require email verification, so trusting it would let anyone with a
 * madtsuki account take over the Kensai account of that email.
 */
export const ACCOUNT_LINKING = { enabled: true } as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]["id"];

export interface OAuthProviderOption {
  readonly id: OAuthProviderId;
  readonly name: string;
}

export interface OAuthCredentials {
  readonly clientId: string;
  readonly clientSecret: string;
}

/** Credentials for each configured provider (server only). */
export function configuredOAuthProviders(env: Readonly<Record<string, string | undefined>> = process.env): Partial<Record<OAuthProviderId, OAuthCredentials>> {
  const configured: Partial<Record<OAuthProviderId, OAuthCredentials>> = {};
  for (const provider of OAUTH_PROVIDERS) {
    const clientId = env[provider.idEnv];
    const clientSecret = env[provider.secretEnv];
    if (clientId && clientSecret) configured[provider.id] = { clientId, clientSecret };
  }
  return configured;
}

/** Providers to show as buttons (ids and names only, safe to pass to the client). */
export function enabledOAuthProviders(env: Readonly<Record<string, string | undefined>> = process.env): readonly OAuthProviderOption[] {
  const configured = configuredOAuthProviders(env);
  return OAUTH_PROVIDERS.filter((provider) => configured[provider.id] !== undefined).map((provider) => ({ id: provider.id, name: provider.name }));
}
