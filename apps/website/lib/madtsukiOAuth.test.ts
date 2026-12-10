import { afterEach, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { anonymous, genericOAuth, type GenericOAuthUserInfo } from "better-auth/plugins";
import { displayNameFromProvider } from "@/lib/displayName";
import {
  DEFAULT_MADTSUKI_ISSUER,
  madtsukiIssuer,
  madtsukiOAuthConfig,
  madtsukiProfileToUser,
  MADTSUKI_PROVIDER_ID,
} from "@/lib/madtsukiOAuth";
import { ACCOUNT_LINKING, configuredOAuthProviders, enabledOAuthProviders } from "@/lib/oauthProviders";

const CREDENTIALS = { clientId: "kensai", clientSecret: "secret" };

describe("madtsuki config", () => {
  it("is off without both env values", () => {
    expect(configuredOAuthProviders({ MADTSUKI_CLIENT_ID: "kensai" }).madtsuki).toBeUndefined();
    expect(enabledOAuthProviders({ MADTSUKI_CLIENT_SECRET: "secret" })).toEqual([]);
    expect(enabledOAuthProviders({ MADTSUKI_CLIENT_ID: "kensai", MADTSUKI_CLIENT_SECRET: "secret" })).toEqual([
      { id: "madtsuki", name: "madtsuki" },
    ]);
  });

  it("uses madtsuki.com unless MADTSUKI_ISSUER is set", () => {
    expect(madtsukiIssuer({})).toBe(DEFAULT_MADTSUKI_ISSUER);
    expect(madtsukiIssuer({ MADTSUKI_ISSUER: " " })).toBe(DEFAULT_MADTSUKI_ISSUER);
    expect(madtsukiIssuer({ MADTSUKI_ISSUER: "http://localhost:4000/api/auth/" })).toBe("http://localhost:4000/api/auth");
  });

  it("discovers the issuer, uses PKCE and verifies ID tokens", () => {
    const config = madtsukiOAuthConfig(CREDENTIALS, {});
    expect(config).toMatchObject({
      providerId: "madtsuki",
      clientId: "kensai",
      clientSecret: "secret",
      discoveryUrl: "https://madtsuki.com/api/auth/.well-known/openid-configuration",
      scopes: ["openid", "profile", "email", "offline_access"],
      pkce: true,
      requireIdTokenVerification: true,
      overrideUserInfo: false,
    });
  });
});

/** A userinfo / ID token profile; `emailVerified` is Better Auth's own field, `email_verified` the claim. */
function claims(profile: { readonly sub: string; readonly email: string; readonly [claim: string]: unknown }): GenericOAuthUserInfo {
  return { emailVerified: false, ...profile };
}

describe("madtsukiProfileToUser", () => {
  it("maps name, picture and email_verified", () => {
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", name: "Ronin", picture: "https://x/y.png", email_verified: true }))).toEqual({
      name: "Ronin",
      image: "https://x/y.png",
      emailVerified: true,
    });
  });

  it("treats a missing or false email_verified as unverified", () => {
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", name: "Ronin" })).emailVerified).toBe(false);
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", email_verified: false })).emailVerified).toBe(false);
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", email_verified: "true" })).emailVerified).toBe(true);
  });

  it("falls back to preferred_username and leaves the name out when there is none", () => {
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", preferred_username: "ronin" })).name).toBe("ronin");
    expect(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", name: "  " }))).toEqual({ emailVerified: false });
  });

  it("gives names that the display-name cleanup accepts or replaces", () => {
    expect(displayNameFromProvider(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", name: "Rönin Blade!" })).name)).toBe("Ronin Blade");
    expect(displayNameFromProvider(madtsukiProfileToUser(claims({ sub: "u1", email: "a@b.c", name: "admin" })).name)).toMatch(/^Player-[0-9A-F]{4}$/);
  });
});

/**
 * The OAuth flow against a stub madtsuki (discovery, token and userinfo), with Kensai's
 * account-linking options and the anonymous plugin: what Better Auth does with the profile.
 */
describe("madtsuki sign-in flow", () => {
  const BASE_URL = "http://localhost:3000";
  const ISSUER = "http://madtsuki.test/api/auth";

  interface Profile {
    readonly sub: string;
    readonly email: string;
    readonly email_verified: boolean;
    readonly name: string;
  }

  function stubProvider(profile: Profile): void {
    const responses: Readonly<Record<string, unknown>> = {
      [`${ISSUER}/.well-known/openid-configuration`]: {
        issuer: ISSUER,
        authorization_endpoint: `${ISSUER}/oauth2/authorize`,
        token_endpoint: `${ISSUER}/oauth2/token`,
        userinfo_endpoint: `${ISSUER}/oauth2/userinfo`,
        // OIDC (the account is keyed by `sub`); no jwks_uri, so no ID token here.
        id_token_signing_alg_values_supported: ["EdDSA"],
      },
      [`${ISSUER}/oauth2/token`]: { access_token: "access", token_type: "Bearer", expires_in: 3600 },
      [`${ISSUER}/oauth2/userinfo`]: profile,
    };
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      const url = input instanceof Request ? input.url : String(input);
      const body = responses[url.split("?")[0] ?? url];
      if (body === undefined) return new Response("not found", { status: 404 });
      return Response.json(body);
    });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function createTestAuth(onLinkAccount: (anonymousUserId: string, newUserId: string) => void) {
    const config = madtsukiOAuthConfig(CREDENTIALS, { MADTSUKI_ISSUER: ISSUER });
    return betterAuth({
      baseURL: BASE_URL,
      secret: "test-secret-test-secret-test-secret",
      database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
      emailAndPassword: { enabled: true },
      account: { accountLinking: ACCOUNT_LINKING },
      plugins: [
        anonymous({ onLinkAccount: ({ anonymousUser, newUser }) => onLinkAccount(anonymousUser.user.id, newUser.user.id) }),
        // The stub has no JWKS: ID token verification is tested by Better Auth, not here.
        genericOAuth({ config: [{ ...config, requireIdTokenVerification: false }] }),
      ],
    });
  }

  type TestAuth = ReturnType<typeof createTestAuth>;

  function cookiesFrom(response: Response, jar: Map<string, string>): void {
    for (const header of response.headers.getSetCookie()) {
      const [pair] = header.split(";");
      const separator = pair?.indexOf("=") ?? -1;
      if (pair === undefined || separator < 0) continue;
      jar.set(pair.slice(0, separator), pair.slice(separator + 1));
    }
  }

  function cookieHeader(jar: Map<string, string>): string {
    return [...jar].map(([name, value]) => `${name}=${value}`).join("; ");
  }

  async function post(auth: TestAuth, path: string, body: unknown, jar: Map<string, string>): Promise<Response> {
    const response = await auth.handler(
      new Request(`${BASE_URL}/api/auth${path}`, {
        method: "POST",
        headers: { "content-type": "application/json", origin: BASE_URL, cookie: cookieHeader(jar) },
        body: JSON.stringify(body),
      })
    );
    cookiesFrom(response, jar);
    return response;
  }

  /** Starts a madtsuki sign-in and follows the callback; returns the authorize URL and where Kensai redirects. */
  async function signInWithMadtsuki(auth: TestAuth, jar: Map<string, string>): Promise<{ authorizeUrl: URL; location: string }> {
    const start = await post(auth, "/sign-in/social", { provider: MADTSUKI_PROVIDER_ID, callbackURL: "/game", errorCallbackURL: "/sign-in" }, jar);
    const started: unknown = await start.json();
    const url = typeof started === "object" && started !== null && "url" in started ? started.url : undefined;
    if (typeof url !== "string") throw new Error(`sign-in did not return a URL: ${JSON.stringify(started)}`);
    const authorizeUrl = new URL(url);
    const callback = await auth.handler(
      new Request(`${BASE_URL}/api/auth/callback/${MADTSUKI_PROVIDER_ID}?code=code&state=${authorizeUrl.searchParams.get("state") ?? ""}`, {
        headers: { cookie: cookieHeader(jar) },
      })
    );
    cookiesFrom(callback, jar);
    return { authorizeUrl, location: callback.headers.get("location") ?? "" };
  }

  it("redirects to madtsuki's authorize URL with PKCE and the callback URL", async () => {
    stubProvider({ sub: "m1", email: "new@example.com", email_verified: true, name: "Ronin" });
    const auth = createTestAuth(() => undefined);
    const { authorizeUrl, location } = await signInWithMadtsuki(auth, new Map());
    expect(`${authorizeUrl.origin}${authorizeUrl.pathname}`).toBe(`${ISSUER}/oauth2/authorize`);
    expect(authorizeUrl.searchParams.get("client_id")).toBe("kensai");
    expect(authorizeUrl.searchParams.get("redirect_uri")).toBe(`${BASE_URL}/api/auth/callback/madtsuki`);
    expect(authorizeUrl.searchParams.get("code_challenge_method")).toBe("S256");
    expect(authorizeUrl.searchParams.get("code_challenge")).toBeTruthy();
    expect(authorizeUrl.searchParams.get("scope")?.split(" ")).toEqual(expect.arrayContaining(["openid", "profile", "email", "offline_access"]));
    expect(location).toBe("/game");
  });

  it("does not link to an existing account by an unverified madtsuki email", async () => {
    stubProvider({ sub: "m1", email: "taken@example.com", email_verified: false, name: "Ronin" });
    const auth = createTestAuth(() => undefined);
    await auth.api.signUpEmail({ body: { email: "taken@example.com", password: "password123", name: "Owner" } });
    const { location } = await signInWithMadtsuki(auth, new Map());
    expect(location).toBe("/sign-in?error=account_not_linked");
  });

  it("moves a guest to the new madtsuki account through onLinkAccount", async () => {
    stubProvider({ sub: "m2", email: "guest-upgrade@example.com", email_verified: false, name: "Ronin" });
    const linked: Array<[string, string]> = [];
    const auth = createTestAuth((anonymousUserId, newUserId) => linked.push([anonymousUserId, newUserId]));
    const jar = new Map<string, string>();
    const guest = await post(auth, "/sign-in/anonymous", {}, jar);
    const guestBody: unknown = await guest.json();
    const guestId =
      typeof guestBody === "object" && guestBody !== null && "user" in guestBody && typeof guestBody.user === "object" && guestBody.user !== null && "id" in guestBody.user
        ? guestBody.user.id
        : undefined;
    const { location } = await signInWithMadtsuki(auth, jar);
    expect(location).toBe("/game");
    expect(linked).toHaveLength(1);
    expect(linked[0]?.[0]).toBe(guestId);
    expect(linked[0]?.[1]).not.toBe(guestId);
  });
});
