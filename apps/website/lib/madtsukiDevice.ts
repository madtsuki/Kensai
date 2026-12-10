import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import type { Auth } from "@/lib/auth";
import {
  madtsukiCredentials,
  madtsukiDiscoveryUrl,
  madtsukiIssuer,
  madtsukiProfileToUser,
  madtsukiResource,
  MADTSUKI_PROVIDER_ID,
  MADTSUKI_SCOPES,
} from "@/lib/madtsukiOAuth";

/**
 * Device-code sign-in with madtsuki (RFC 8628) for builds hosted elsewhere (itch.io,
 * CrazyGames, standalone), where the browser can't be redirected through our site. Kensai's
 * server is the client: it asks madtsuki for a code with its client id and secret, keeps the
 * device code to itself, polls madtsuki's token endpoint, checks the ID token and signs the
 * player in to the Kensai user of that madtsuki account (the same `accounts` row the redirect
 * flow uses). The game only ever talks to our API (app/api/madtsuki/device).
 */

const DEVICE_CODE_GRANT = "urn:ietf:params:oauth:grant-type:device_code";
/** RFC 8628: poll every 5 seconds unless the server says otherwise; slow_down adds 5. */
export const DEFAULT_POLL_INTERVAL_SECONDS = 5;
export const SLOW_DOWN_STEP_SECONDS = 5;

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

export interface MadtsukiClient {
  readonly issuer: string;
  readonly clientId: string;
  readonly clientSecret: string;
  /** Resource the access token is for (Kensai's API); also binds the device code. */
  readonly resource: string;
}

/** The configured client, or null while madtsuki sign-in is off. */
export function madtsukiClient(env: Readonly<Record<string, string | undefined>> = process.env): MadtsukiClient | null {
  const credentials = madtsukiCredentials(env);
  if (credentials === null) return null;
  return { issuer: madtsukiIssuer(env), resource: madtsukiResource(env), ...credentials };
}

/** Something madtsuki answered that the flow can't go on from (misconfigured client, outage). */
export class MadtsukiError extends Error {
  constructor(
    message: string,
    /** The OAuth error code, when madtsuki sent one. */
    readonly code: string | null = null
  ) {
    super(message);
    this.name = "MadtsukiError";
  }
}

const metadataSchema = z.object({
  issuer: z.string(),
  token_endpoint: z.string(),
  device_authorization_endpoint: z.string(),
  jwks_uri: z.string(),
  userinfo_endpoint: z.string().optional(),
});
type ProviderMetadata = z.infer<typeof metadataSchema>;

const metadataCache = new Map<string, Promise<ProviderMetadata>>();
const keySets = new Map<string, JWTVerifyGetKey>();

/** Discovery document of the issuer, fetched once per server instance (retried after a failure). */
async function providerMetadata(issuer: string, fetchFn: FetchLike): Promise<ProviderMetadata> {
  const cached = metadataCache.get(issuer);
  if (cached !== undefined) return cached;
  const loading = (async () => {
    const response = await fetchFn(madtsukiDiscoveryUrl(issuer), { headers: { accept: "application/json" } });
    if (!response.ok) throw new MadtsukiError(`madtsuki discovery failed: ${response.status}`);
    const parsed = metadataSchema.safeParse(await response.json());
    if (!parsed.success) throw new MadtsukiError("madtsuki discovery has no device authorization endpoint");
    if (parsed.data.issuer.replace(/\/+$/, "") !== issuer) throw new MadtsukiError(`madtsuki discovery names another issuer: ${parsed.data.issuer}`);
    return parsed.data;
  })();
  metadataCache.set(issuer, loading);
  loading.catch(() => metadataCache.delete(issuer));
  return loading;
}

/** Test-only: forget cached discovery documents and key sets. */
export function resetMadtsukiCaches(): void {
  metadataCache.clear();
  keySets.clear();
}

/** client_secret_basic: id and secret form-encoded, then Base64 (RFC 6749 section 2.3.1). */
function basicAuthorization(client: MadtsukiClient): string {
  const credentials = `${encodeURIComponent(client.clientId)}:${encodeURIComponent(client.clientSecret)}`;
  return `Basic ${btoa(credentials)}`;
}

function formPost(client: MadtsukiClient, fields: Readonly<Record<string, string>>): RequestInit {
  return {
    method: "POST",
    headers: {
      authorization: basicAuthorization(client),
      "content-type": "application/x-www-form-urlencoded",
      accept: "application/json",
    },
    body: new URLSearchParams(fields).toString(),
  };
}

const oauthErrorSchema = z.object({ error: z.string(), error_description: z.string().optional() });

async function oauthError(response: Response): Promise<MadtsukiError> {
  const body: unknown = await response.json().catch(() => null);
  const parsed = oauthErrorSchema.safeParse(body);
  if (!parsed.success) return new MadtsukiError(`madtsuki answered ${response.status}`);
  return new MadtsukiError(parsed.data.error_description ?? parsed.data.error, parsed.data.error);
}

const deviceCodeSchema = z.object({
  device_code: z.string().min(1),
  user_code: z.string().min(1),
  verification_uri: z.string().url(),
  verification_uri_complete: z.string().url().optional(),
  expires_in: z.number().int().positive(),
  interval: z.number().int().positive().optional(),
});

export interface DeviceCode {
  /** Secret: stays on our server. */
  readonly deviceCode: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete: string;
  readonly intervalSeconds: number;
  readonly expiresInSeconds: number;
}

/** Starts a device sign-in at madtsuki (`/device/code`). */
export async function requestDeviceCode(client: MadtsukiClient, fetchFn: FetchLike = fetch): Promise<DeviceCode> {
  const metadata = await providerMetadata(client.issuer, fetchFn);
  const response = await fetchFn(
    metadata.device_authorization_endpoint,
    formPost(client, { client_id: client.clientId, scope: MADTSUKI_SCOPES.join(" "), resource: client.resource })
  );
  if (!response.ok) throw await oauthError(response);
  const parsed = deviceCodeSchema.safeParse(await response.json());
  if (!parsed.success) throw new MadtsukiError("madtsuki sent an unexpected device code response");
  const code = parsed.data;
  const complete = new URL(code.verification_uri_complete ?? code.verification_uri);
  if (code.verification_uri_complete === undefined) complete.searchParams.set("user_code", code.user_code);
  return {
    deviceCode: code.device_code,
    userCode: code.user_code,
    verificationUri: code.verification_uri,
    verificationUriComplete: complete.toString(),
    intervalSeconds: code.interval ?? DEFAULT_POLL_INTERVAL_SECONDS,
    expiresInSeconds: code.expires_in,
  };
}

const tokenSchema = z.object({
  access_token: z.string(),
  id_token: z.string().optional(),
  refresh_token: z.string().optional(),
  expires_in: z.number().optional(),
  scope: z.string().optional(),
});

export interface MadtsukiTokens {
  readonly accessToken: string;
  readonly idToken: string | null;
  readonly refreshToken: string | null;
  readonly accessTokenExpiresAt: Date | null;
  readonly scope: string | null;
}

export type DeviceTokenPoll =
  | { readonly kind: "pending" }
  | { readonly kind: "slow_down" }
  | { readonly kind: "denied" }
  | { readonly kind: "expired" }
  | { readonly kind: "approved"; readonly tokens: MadtsukiTokens };

/** One poll of madtsuki's token endpoint with the device code. */
export async function pollDeviceToken(client: MadtsukiClient, deviceCode: string, fetchFn: FetchLike = fetch, now: Date = new Date()): Promise<DeviceTokenPoll> {
  const metadata = await providerMetadata(client.issuer, fetchFn);
  const response = await fetchFn(
    metadata.token_endpoint,
    formPost(client, { grant_type: DEVICE_CODE_GRANT, device_code: deviceCode, client_id: client.clientId, resource: client.resource })
  );
  if (!response.ok) {
    const error = await oauthError(response);
    switch (error.code) {
      case "authorization_pending":
        return { kind: "pending" };
      case "slow_down":
        return { kind: "slow_down" };
      case "access_denied":
        return { kind: "denied" };
      // A device code that is gone, already used or unknown can't be approved any more.
      case "expired_token":
      case "invalid_grant":
        return { kind: "expired" };
      default:
        throw error;
    }
  }
  const parsed = tokenSchema.safeParse(await response.json());
  if (!parsed.success) throw new MadtsukiError("madtsuki sent an unexpected token response");
  const tokens = parsed.data;
  return {
    kind: "approved",
    tokens: {
      accessToken: tokens.access_token,
      idToken: tokens.id_token ?? null,
      refreshToken: tokens.refresh_token ?? null,
      accessTokenExpiresAt: tokens.expires_in === undefined ? null : new Date(now.getTime() + tokens.expires_in * 1000),
      scope: tokens.scope ?? null,
    },
  };
}

/** Who madtsuki says the player is: a verified ID token, plus userinfo for the profile claims. */
export interface MadtsukiIdentity {
  /** The madtsuki user id: Kensai's `accounts.account_id`. */
  readonly sub: string;
  readonly email: string;
  readonly name?: string;
  readonly image?: string;
  readonly emailVerified: boolean;
}

const claimsSchema = z.object({ sub: z.string().min(1), email: z.string().email().optional() }).passthrough();

/**
 * Checks the ID token's signature against madtsuki's JWKS, its issuer and that it was issued to
 * Kensai (`aud`), then reads the player. madtsuki's ID tokens may carry only the subject; the
 * profile (email, name, picture) then comes from the userinfo endpoint with the access token,
 * which must name the same subject (as Better Auth's redirect flow does). Throws MadtsukiError
 * when either doesn't pass.
 */
export async function verifyIdentity(
  client: MadtsukiClient,
  tokens: Pick<MadtsukiTokens, "idToken" | "accessToken">,
  fetchFn: FetchLike = fetch,
  keys?: JWTVerifyGetKey
): Promise<MadtsukiIdentity> {
  if (tokens.idToken === null) throw new MadtsukiError("madtsuki sent no ID token", "invalid_id_token");
  const metadata = await providerMetadata(client.issuer, fetchFn);
  let keySet = keys ?? keySets.get(metadata.jwks_uri);
  if (keySet === undefined) {
    keySet = createRemoteJWKSet(new URL(metadata.jwks_uri));
    keySets.set(metadata.jwks_uri, keySet);
  }
  let payload: unknown;
  try {
    ({ payload } = await jwtVerify(tokens.idToken, keySet, { issuer: metadata.issuer, audience: client.clientId }));
  } catch (error) {
    throw new MadtsukiError(`madtsuki ID token rejected: ${error instanceof Error ? error.message : String(error)}`, "invalid_id_token");
  }
  const idClaims = claimsSchema.safeParse(payload);
  if (!idClaims.success) throw new MadtsukiError("madtsuki ID token has no subject", "invalid_id_token");
  const claims = idClaims.data.email === undefined ? await userInfo(metadata, tokens.accessToken, idClaims.data.sub, fetchFn) : idClaims.data;
  if (claims.email === undefined) throw new MadtsukiError("madtsuki account has no email", "email_not_found");
  const profile = madtsukiProfileToUser(claims);
  return { sub: idClaims.data.sub, email: claims.email.toLowerCase(), ...profile };
}

/** The userinfo claims for the access token; refused unless they are about `sub`. */
async function userInfo(metadata: ProviderMetadata, accessToken: string, sub: string, fetchFn: FetchLike): Promise<z.infer<typeof claimsSchema>> {
  if (metadata.userinfo_endpoint === undefined) throw new MadtsukiError("madtsuki ID token has no email and there is no userinfo endpoint", "email_not_found");
  const response = await fetchFn(metadata.userinfo_endpoint, { headers: { authorization: `Bearer ${accessToken}`, accept: "application/json" } });
  if (!response.ok) throw new MadtsukiError(`madtsuki userinfo failed: ${response.status}`);
  const parsed = claimsSchema.safeParse(await response.json());
  if (!parsed.success) throw new MadtsukiError("madtsuki sent an unexpected userinfo response");
  if (parsed.data.sub !== sub) throw new MadtsukiError("madtsuki userinfo is about another user", "invalid_id_token");
  return parsed.data;
}

/** The Better Auth calls the device sign-in needs (`(await getAuth().$context).internalAdapter`). */
export type MadtsukiAccountStore = Pick<
  Awaited<Auth["$context"]>["internalAdapter"],
  "findAccountByKey" | "findUserByEmail" | "createOAuthUser" | "updateAccount" | "createSession" | "deleteUser"
>;

/** A sign-in whose email belongs to another Kensai user: never joined by email (lib/auth.ts). */
export class AccountEmailTakenError extends Error {
  constructor() {
    super("account_not_linked");
    this.name = "AccountEmailTakenError";
  }
}

function accountTokenFields(tokens: MadtsukiTokens) {
  return {
    accessToken: tokens.accessToken,
    idToken: tokens.idToken ?? undefined,
    refreshToken: tokens.refreshToken ?? undefined,
    accessTokenExpiresAt: tokens.accessTokenExpiresAt ?? undefined,
    scope: tokens.scope ?? undefined,
  };
}

/**
 * The Kensai user of a madtsuki account, found by its `accounts` row (provider "madtsuki",
 * account id = `sub`) like the redirect flow, or created with that row. An email already used by
 * another Kensai user refuses the sign-in (AccountEmailTakenError), as the redirect flow does.
 */
export async function findOrCreateMadtsukiUser(
  store: MadtsukiAccountStore,
  identity: MadtsukiIdentity,
  tokens: MadtsukiTokens
): Promise<{ readonly userId: string; readonly created: boolean }> {
  const existing = await store.findAccountByKey({ providerId: MADTSUKI_PROVIDER_ID, accountId: identity.sub });
  if (existing !== null) {
    await store.updateAccount(existing.id, accountTokenFields(tokens));
    return { userId: existing.userId, created: false };
  }
  if ((await store.findUserByEmail(identity.email)) !== null) throw new AccountEmailTakenError();
  const { user } = await store.createOAuthUser(
    {
      email: identity.email,
      emailVerified: identity.emailVerified,
      // The create hook (lib/auth.ts) turns this into a valid display name.
      name: identity.name ?? "",
      image: identity.image ?? null,
    },
    { providerId: MADTSUKI_PROVIDER_ID, accountId: identity.sub, ...accountTokenFields(tokens) }
  );
  return { userId: user.id, created: true };
}

/** A guest whose progress should move to the account (the bearer the game sent along). */
export interface SigningInGuest {
  readonly id: string;
}

/**
 * Signs the player in after madtsuki approved: finds or creates the Kensai user, moves a guest's
 * progress over and deletes the guest (what the anonymous plugin's `onLinkAccount` does for the
 * redirect flow), then opens a Kensai session. Returns the session token, which the game keeps
 * as its bearer token.
 */
export async function completeDeviceSignIn(input: {
  readonly store: MadtsukiAccountStore;
  readonly identity: MadtsukiIdentity;
  readonly tokens: MadtsukiTokens;
  readonly guest: SigningInGuest | null;
  readonly transferGuest: (guestId: string, userId: string) => Promise<unknown>;
}): Promise<{ readonly userId: string; readonly token: string; readonly created: boolean }> {
  const { store, identity, tokens, guest } = input;
  const { userId, created } = await findOrCreateMadtsukiUser(store, identity, tokens);
  if (guest !== null && guest.id !== userId) {
    await input.transferGuest(guest.id, userId);
    await store.deleteUser(guest.id);
  }
  const session = await store.createSession(userId);
  return { userId, token: session.token, created };
}
