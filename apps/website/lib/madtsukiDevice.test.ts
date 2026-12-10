import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { betterAuth } from "better-auth";
import { memoryAdapter } from "better-auth/adapters/memory";
import { anonymous, bearer } from "better-auth/plugins";
import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT, type JWTVerifyGetKey, type CryptoKey } from "jose";
import {
  AccountEmailTakenError,
  completeDeviceSignIn,
  MadtsukiError,
  pollDeviceToken,
  requestDeviceCode,
  resetMadtsukiCaches,
  verifyIdentity,
  type MadtsukiClient,
  type MadtsukiIdentity,
  type MadtsukiTokens,
} from "@/lib/madtsukiDevice";
import { ACCOUNT_LINKING, MADTSUKI_PROVIDER_ID } from "@/lib/madtsukiOAuth";

const ISSUER = "http://madtsuki.test/api/auth";
const CLIENT: MadtsukiClient = { issuer: ISSUER, clientId: "kensai-client", clientSecret: "s3cret/+=", resource: "https://kensai.madtsuki.com" };

const DISCOVERY = {
  issuer: ISSUER,
  authorization_endpoint: `${ISSUER}/oauth2/authorize`,
  token_endpoint: `${ISSUER}/oauth2/token`,
  device_authorization_endpoint: `${ISSUER}/device/code`,
  jwks_uri: `${ISSUER}/jwks`,
  userinfo_endpoint: `${ISSUER}/oauth2/userinfo`,
};

interface RecordedRequest {
  readonly url: string;
  readonly headers: Headers;
  readonly form: URLSearchParams;
}

/** A stub madtsuki: discovery plus whatever the test answers on the device and token endpoints. */
function stubMadtsuki(answers: { readonly device?: () => Response; readonly token?: () => Response; readonly userinfo?: () => Response }) {
  const requests: RecordedRequest[] = [];
  const fetchFn = async (input: string, init?: RequestInit): Promise<Response> => {
    const url = String(input);
    requests.push({ url, headers: new Headers(init?.headers), form: new URLSearchParams(typeof init?.body === "string" ? init.body : "") });
    if (url === `${ISSUER}/.well-known/openid-configuration`) return Response.json(DISCOVERY);
    if (url === DISCOVERY.device_authorization_endpoint && answers.device) return answers.device();
    if (url === DISCOVERY.token_endpoint && answers.token) return answers.token();
    if (url === DISCOVERY.userinfo_endpoint && answers.userinfo) return answers.userinfo();
    return new Response("not found", { status: 404 });
  };
  return { fetchFn, requests };
}

function oauthError(error: string, status = 400): Response {
  return Response.json({ error, error_description: `${error} (stub)` }, { status });
}

afterEach(() => {
  resetMadtsukiCaches();
  vi.unstubAllGlobals();
});

describe("requestDeviceCode", () => {
  it("asks madtsuki for a code with client_secret_basic, Kensai's scopes and resource", async () => {
    const { fetchFn, requests } = stubMadtsuki({
      device: () =>
        Response.json({
          device_code: "secret-device-code",
          user_code: "WXYZ1234",
          verification_uri: "https://madtsuki.test/device",
          verification_uri_complete: "https://madtsuki.test/device?user_code=WXYZ1234",
          expires_in: 1800,
          interval: 5,
        }),
    });
    const code = await requestDeviceCode(CLIENT, fetchFn);
    expect(code).toEqual({
      deviceCode: "secret-device-code",
      userCode: "WXYZ1234",
      verificationUri: "https://madtsuki.test/device",
      verificationUriComplete: "https://madtsuki.test/device?user_code=WXYZ1234",
      intervalSeconds: 5,
      expiresInSeconds: 1800,
    });
    const device = requests.find((request) => request.url === DISCOVERY.device_authorization_endpoint);
    expect(device?.headers.get("authorization")).toBe(`Basic ${btoa("kensai-client:s3cret%2F%2B%3D")}`);
    expect(device?.form.get("client_id")).toBe("kensai-client");
    expect(device?.form.get("scope")).toBe("openid profile email offline_access");
    expect(device?.form.get("resource")).toBe("https://kensai.madtsuki.com");
  });

  it("builds the complete URL and default interval when madtsuki leaves them out", async () => {
    const { fetchFn } = stubMadtsuki({
      device: () => Response.json({ device_code: "d", user_code: "AB CD", verification_uri: "https://madtsuki.test/device", expires_in: 600 }),
    });
    const code = await requestDeviceCode(CLIENT, fetchFn);
    expect(code.verificationUriComplete).toBe("https://madtsuki.test/device?user_code=AB+CD");
    expect(code.intervalSeconds).toBe(5);
  });

  it("throws madtsuki's error when the client is refused", async () => {
    const { fetchFn } = stubMadtsuki({ device: () => oauthError("invalid_client", 401) });
    await expect(requestDeviceCode(CLIENT, fetchFn)).rejects.toMatchObject({ name: "MadtsukiError", code: "invalid_client" });
  });
});

describe("pollDeviceToken", () => {
  it.each([
    ["authorization_pending", "pending"],
    ["slow_down", "slow_down"],
    ["access_denied", "denied"],
    ["expired_token", "expired"],
    ["invalid_grant", "expired"],
  ])("maps %s to %s", async (error, kind) => {
    const { fetchFn } = stubMadtsuki({ token: () => oauthError(error) });
    expect(await pollDeviceToken(CLIENT, "device-code", fetchFn)).toEqual({ kind });
  });

  it("sends the device grant with the client's credentials", async () => {
    const { fetchFn, requests } = stubMadtsuki({ token: () => oauthError("authorization_pending") });
    await pollDeviceToken(CLIENT, "device-code", fetchFn);
    const token = requests.find((request) => request.url === DISCOVERY.token_endpoint);
    expect(token?.headers.get("authorization")).toMatch(/^Basic /);
    expect(token?.form.get("grant_type")).toBe("urn:ietf:params:oauth:grant-type:device_code");
    expect(token?.form.get("device_code")).toBe("device-code");
    expect(token?.form.get("resource")).toBe(CLIENT.resource);
  });

  it("returns the tokens once approved", async () => {
    const { fetchFn } = stubMadtsuki({
      token: () => Response.json({ access_token: "at", id_token: "it", refresh_token: "rt", expires_in: 3600, scope: "openid email", token_type: "Bearer" }),
    });
    const now = new Date("2026-12-10T00:00:00Z");
    expect(await pollDeviceToken(CLIENT, "device-code", fetchFn, now)).toEqual({
      kind: "approved",
      tokens: { accessToken: "at", idToken: "it", refreshToken: "rt", accessTokenExpiresAt: new Date("2026-12-10T01:00:00Z"), scope: "openid email" },
    });
  });

  it("throws on errors the flow can't continue from", async () => {
    const { fetchFn } = stubMadtsuki({ token: () => oauthError("invalid_client", 401) });
    await expect(pollDeviceToken(CLIENT, "device-code", fetchFn)).rejects.toBeInstanceOf(MadtsukiError);
  });
});

describe("verifyIdentity", () => {
  let privateKey: CryptoKey;
  let keys: JWTVerifyGetKey;
  const { fetchFn } = stubMadtsuki({});
  const identify = (idToken: string | null, fetchWith = fetchFn, keySet?: JWTVerifyGetKey) =>
    verifyIdentity(CLIENT, { idToken, accessToken: "at-1" }, fetchWith, keySet);

  beforeAll(async () => {
    const pair = await generateKeyPair("EdDSA");
    privateKey = pair.privateKey;
    keys = createLocalJWKSet({ keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "EdDSA" }] });
  });

  function idToken(claims: Record<string, unknown>, options: { readonly issuer?: string; readonly audience?: string } = {}): Promise<string> {
    return new SignJWT(claims)
      .setProtectedHeader({ alg: "EdDSA", kid: "k1" })
      .setIssuer(options.issuer ?? ISSUER)
      .setAudience(options.audience ?? CLIENT.clientId)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(privateKey);
  }

  it("reads the player from a token madtsuki signed for Kensai", async () => {
    const token = await idToken({ sub: "m-1", email: "Ronin@Example.com", email_verified: false, name: "Ronin", picture: "https://x/y.png" });
    expect(await identify(token, fetchFn, keys)).toEqual({
      sub: "m-1",
      email: "ronin@example.com",
      name: "Ronin",
      image: "https://x/y.png",
      emailVerified: false,
    });
  });

  it("refuses tokens for another client or from another issuer", async () => {
    await expect(identify(await idToken({ sub: "m-1", email: "a@b.test" }, { audience: "blockbro" }), fetchFn, keys)).rejects.toMatchObject({
      code: "invalid_id_token",
    });
    await expect(
      identify(await idToken({ sub: "m-1", email: "a@b.test" }, { issuer: "https://evil.test/api/auth" }), fetchFn, keys)
    ).rejects.toMatchObject({ code: "invalid_id_token" });
  });

  it("refuses tokens signed with another key", async () => {
    const other = await generateKeyPair("EdDSA");
    const forged = await new SignJWT({ sub: "m-1", email: "a@b.test" })
      .setProtectedHeader({ alg: "EdDSA", kid: "k1" })
      .setIssuer(ISSUER)
      .setAudience(CLIENT.clientId)
      .setExpirationTime("10m")
      .sign(other.privateKey);
    await expect(identify(forged, fetchFn, keys)).rejects.toMatchObject({ code: "invalid_id_token" });
  });

  it("needs an ID token", async () => {
    await expect(identify(null, fetchFn, keys)).rejects.toMatchObject({ code: "invalid_id_token" });
  });

  it("reads the profile from userinfo when the ID token has only the subject (madtsuki's tokens)", async () => {
    const madtsuki = stubMadtsuki({
      userinfo: () => Response.json({ sub: "m-1", email: "Ronin@Example.com", email_verified: false, name: "Ronin" }),
    });
    expect(await identify(await idToken({ sub: "m-1" }), madtsuki.fetchFn, keys)).toEqual({
      sub: "m-1",
      email: "ronin@example.com",
      name: "Ronin",
      emailVerified: false,
    });
    const call = madtsuki.requests.find((request) => request.url === DISCOVERY.userinfo_endpoint);
    expect(call?.headers.get("authorization")).toBe("Bearer at-1");
  });

  it("refuses userinfo about another user", async () => {
    const madtsuki = stubMadtsuki({ userinfo: () => Response.json({ sub: "m-2", email: "other@b.test" }) });
    await expect(identify(await idToken({ sub: "m-1" }), madtsuki.fetchFn, keys)).rejects.toMatchObject({ code: "invalid_id_token" });
  });

  it("needs an email from the ID token or userinfo", async () => {
    const madtsuki = stubMadtsuki({ userinfo: () => Response.json({ sub: "m-1" }) });
    await expect(identify(await idToken({ sub: "m-1" }), madtsuki.fetchFn, keys)).rejects.toMatchObject({ code: "email_not_found" });
  });

  it("fetches madtsuki's JWKS when no key set is given", async () => {
    const pair = await generateKeyPair("EdDSA");
    const jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: "remote", alg: "EdDSA" }] };
    vi.stubGlobal("fetch", async (input: string | URL | Request) =>
      String(input instanceof Request ? input.url : input) === DISCOVERY.jwks_uri ? Response.json(jwks) : new Response("not found", { status: 404 })
    );
    const token = await new SignJWT({ sub: "m-2", email: "remote@b.test" })
      .setProtectedHeader({ alg: "EdDSA", kid: "remote" })
      .setIssuer(ISSUER)
      .setAudience(CLIENT.clientId)
      .setExpirationTime("10m")
      .sign(pair.privateKey);
    expect((await identify(token, fetchFn)).sub).toBe("m-2");
  });
});

describe("completeDeviceSignIn", () => {
  const TOKENS: MadtsukiTokens = { accessToken: "at", idToken: "it", refreshToken: "rt", accessTokenExpiresAt: null, scope: "openid profile email offline_access" };
  const RONIN: MadtsukiIdentity = { sub: "m-ronin", email: "ronin@example.com", name: "Ronin", emailVerified: false };
  const BASE_URL = "http://localhost:3000";

  /** Kensai's account options and plugins over an in-memory database. */
  function createTestAuth() {
    return betterAuth({
      baseURL: BASE_URL,
      secret: "test-secret-test-secret-test-secret",
      database: memoryAdapter({ user: [], session: [], account: [], verification: [] }),
      account: { accountLinking: ACCOUNT_LINKING },
      plugins: [anonymous(), bearer()],
    });
  }

  async function signIn(auth: ReturnType<typeof createTestAuth>, identity: MadtsukiIdentity, guest: { readonly id: string } | null = null) {
    const transfers: Array<[string, string]> = [];
    const result = await completeDeviceSignIn({
      store: (await auth.$context).internalAdapter,
      identity,
      tokens: TOKENS,
      guest,
      transferGuest: async (guestId, userId) => {
        transfers.push([guestId, userId]);
      },
    });
    return { ...result, transfers };
  }

  it("creates the user and its madtsuki account, and the token is a working bearer session", async () => {
    const auth = createTestAuth();
    const { userId, token, created } = await signIn(auth, RONIN);
    expect(created).toBe(true);
    const context = await auth.$context;
    const account = await context.internalAdapter.findAccountByKey({ providerId: MADTSUKI_PROVIDER_ID, accountId: "m-ronin" });
    expect(account).toMatchObject({ userId, accessToken: "at", refreshToken: "rt", idToken: "it" });
    const session = await auth.api.getSession({ headers: new Headers({ authorization: `Bearer ${token}` }) });
    expect(session?.user).toMatchObject({ id: userId, email: "ronin@example.com" });
  });

  it("finds the same user on the next sign-in, by madtsuki user id", async () => {
    const auth = createTestAuth();
    const first = await signIn(auth, RONIN);
    const second = await signIn(auth, { ...RONIN, email: "changed@example.com" });
    expect(second.userId).toBe(first.userId);
    expect(second.created).toBe(false);
    expect(second.token).not.toBe(first.token);
  });

  it("never joins another user by email", async () => {
    const auth = createTestAuth();
    await (await auth.$context).internalAdapter.createUser({ email: "ronin@example.com", name: "Owner", emailVerified: true }, { method: "email" });
    await expect(signIn(auth, RONIN)).rejects.toBeInstanceOf(AccountEmailTakenError);
  });

  it("moves a guest's progress to the account and deletes the guest", async () => {
    const auth = createTestAuth();
    const guest = await auth.api.signInAnonymous({ headers: new Headers() });
    const guestId = guest?.user.id ?? "";
    const { userId, transfers } = await signIn(auth, RONIN, { id: guestId });
    expect(transfers).toEqual([[guestId, userId]]);
    expect(await (await auth.$context).internalAdapter.findUserById(guestId)).toBeNull();
  });

  it("leaves the account alone when the bearer was already that account", async () => {
    const auth = createTestAuth();
    const { userId } = await signIn(auth, RONIN);
    const again = await signIn(auth, RONIN, { id: userId });
    expect(again.transfers).toEqual([]);
    expect(await (await auth.$context).internalAdapter.findUserById(userId)).not.toBeNull();
  });
});
