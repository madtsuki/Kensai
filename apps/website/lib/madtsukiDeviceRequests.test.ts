import { randomUUID } from "node:crypto";
import { eq, inArray, like } from "drizzle-orm";
import { exportJWK, generateKeyPair, SignJWT, type CryptoKey } from "jose";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getDb, type Database } from "@kensai/db";
import { accounts, madtsukiDeviceRequests, playerProfiles, users } from "@kensai/db/schema";
import { resetMadtsukiCaches, type MadtsukiClient } from "./madtsukiDevice";
import { pollDeviceSignIn, startDeviceSignIn } from "./madtsukiDeviceRequests";

/**
 * The device sign-in routes' server side against a real database and a stub madtsuki.
 * TEST_DATABASE_URL must point at a migrated, disposable Postgres (see mythics.test.ts). Skipped otherwise.
 */
const testUrl = process.env.TEST_DATABASE_URL;

const ISSUER = "http://madtsuki.test/api/auth";
const CLIENT: MadtsukiClient = { issuer: ISSUER, clientId: "kensai-test", clientSecret: "secret", resource: "https://kensai.madtsuki.com" };
const EMAIL_DOMAIN = "device-test.invalid";

describe.skipIf(testUrl === undefined)("madtsuki device sign-in (database)", () => {
  let db: Database;
  let privateKey: CryptoKey;
  let jwks: { keys: unknown[] };
  /** What the stub token endpoint answers next. */
  let tokenAnswer: () => Promise<Response> = async () => Response.json({ error: "authorization_pending" }, { status: 400 });
  let tokenCalls = 0;
  let userinfo: Record<string, unknown> = {};

  beforeAll(async () => {
    process.env.DATABASE_URL = testUrl;
    process.env.AUTH_SECRET ??= "device-test-secret-device-test-secret";
    db = getDb();
    const pair = await generateKeyPair("EdDSA");
    privateKey = pair.privateKey;
    jwks = { keys: [{ ...(await exportJWK(pair.publicKey)), kid: "k1", alg: "EdDSA" }] };
  });

  function stubMadtsuki(): void {
    vi.stubGlobal("fetch", async (input: string | URL | Request) => {
      const url = String(input instanceof Request ? input.url : input);
      if (url === `${ISSUER}/.well-known/openid-configuration`) {
        return Response.json({
          issuer: ISSUER,
          token_endpoint: `${ISSUER}/oauth2/token`,
          device_authorization_endpoint: `${ISSUER}/device/code`,
          jwks_uri: `${ISSUER}/jwks`,
          userinfo_endpoint: `${ISSUER}/oauth2/userinfo`,
        });
      }
      if (url === `${ISSUER}/device/code`) {
        return Response.json({
          device_code: `device-${randomUUID()}`,
          user_code: "WXYZ1234",
          verification_uri: "https://madtsuki.test/device",
          verification_uri_complete: "https://madtsuki.test/device?user_code=WXYZ1234",
          expires_in: 1800,
          interval: 5,
        });
      }
      if (url === `${ISSUER}/oauth2/token`) {
        tokenCalls += 1;
        return tokenAnswer();
      }
      if (url === `${ISSUER}/jwks`) return Response.json(jwks);
      if (url === `${ISSUER}/oauth2/userinfo`) return Response.json(userinfo);
      return new Response("not found", { status: 404 });
    });
  }

  /** Like madtsuki: the ID token names only the subject, userinfo has the profile. */
  function approveAs(sub: string, email: string): void {
    userinfo = { sub, email, email_verified: false, name: "Device Ronin" };
    tokenAnswer = async () => {
      const idToken = await new SignJWT({ sub })
        .setProtectedHeader({ alg: "EdDSA", kid: "k1" })
        .setIssuer(ISSUER)
        .setAudience(CLIENT.clientId)
        .setExpirationTime("10m")
        .sign(privateKey);
      return Response.json({ access_token: "at", id_token: idToken, refresh_token: "rt", expires_in: 3600, token_type: "Bearer" });
    };
  }

  /** A poll time after the request's next slot. */
  const later = (seconds = 60) => new Date(Date.now() + seconds * 1000);

  afterEach(() => {
    vi.unstubAllGlobals();
    resetMadtsukiCaches();
    tokenAnswer = async () => Response.json({ error: "authorization_pending" }, { status: 400 });
  });

  afterAll(async () => {
    await db.delete(users).where(like(users.email, `%@${EMAIL_DOMAIN}`));
  });

  it("keeps the device code on the server and answers with a request id", async () => {
    stubMadtsuki();
    const start = await startDeviceSignIn(db, CLIENT);
    expect(start).toMatchObject({ userCode: "WXYZ1234", interval: 5, expiresIn: 1800, verificationUriComplete: "https://madtsuki.test/device?user_code=WXYZ1234" });
    expect(JSON.stringify(start)).not.toContain("device-");
    const [row] = await db.select().from(madtsukiDeviceRequests).where(eq(madtsukiDeviceRequests.id, start.requestId));
    expect(row?.deviceCode).toMatch(/^device-/);
  });

  it("answers slow_down without asking madtsuki when polled before the interval", async () => {
    stubMadtsuki();
    const start = await startDeviceSignIn(db, CLIENT);
    const calls = tokenCalls;
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null)).toEqual({ status: "slow_down", interval: 5 });
    expect(tokenCalls).toBe(calls);
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later())).toEqual({ status: "pending" });
    expect(tokenCalls).toBe(calls + 1);
  });

  it("widens the interval when madtsuki says slow_down", async () => {
    stubMadtsuki();
    const start = await startDeviceSignIn(db, CLIENT);
    tokenAnswer = async () => Response.json({ error: "slow_down" }, { status: 400 });
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later())).toEqual({ status: "slow_down", interval: 10 });
  });

  it("forgets a denied request", async () => {
    stubMadtsuki();
    const start = await startDeviceSignIn(db, CLIENT);
    tokenAnswer = async () => Response.json({ error: "access_denied" }, { status: 400 });
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later())).toEqual({ status: "denied" });
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later(120))).toEqual({ status: "expired" });
  });

  it("answers expired for unknown and timed-out requests", async () => {
    stubMadtsuki();
    expect(await pollDeviceSignIn(db, CLIENT, randomUUID(), null)).toEqual({ status: "expired" });
    const start = await startDeviceSignIn(db, CLIENT);
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later(1801))).toEqual({ status: "expired" });
  });

  it("signs in on approval, moves the guest's progress and deletes the guest", async () => {
    stubMadtsuki();
    const guestId = randomUUID();
    await db.insert(users).values({ id: guestId, email: `guest-${guestId}@${EMAIL_DOMAIN}`, displayName: "Guest-TEST", isGuest: true });
    await db.insert(playerProfiles).values({ userId: guestId, souls: 77 });

    const start = await startDeviceSignIn(db, CLIENT);
    const sub = `m-${randomUUID()}`;
    approveAs(sub, `ronin-${guestId}@${EMAIL_DOMAIN}`);
    const result = await pollDeviceSignIn(db, CLIENT, start.requestId, { id: guestId, isGuest: true, email: null }, later());
    if (result.status !== "approved") throw new Error(`expected approval, got ${JSON.stringify(result)}`);

    const [account] = await db.select().from(accounts).where(eq(accounts.accountId, sub));
    expect(account?.providerId).toBe("madtsuki");
    const userId = account?.userId ?? "";
    const [user] = await db.select().from(users).where(eq(users.id, userId));
    expect(user).toMatchObject({ isGuest: false, displayName: "Device Ronin", emailVerified: false });
    const [profile] = await db.select().from(playerProfiles).where(eq(playerProfiles.userId, userId));
    expect(profile?.souls).toBe(77);
    expect(await db.select().from(users).where(eq(users.id, guestId))).toEqual([]);
    expect(await db.select().from(madtsukiDeviceRequests).where(eq(madtsukiDeviceRequests.id, start.requestId))).toEqual([]);

    // The token is a Kensai session the bearer plugin accepts.
    const { getAuth } = await import("./auth");
    const session = await getAuth().api.getSession({ headers: new Headers({ authorization: `Bearer ${result.token}` }) });
    expect(session?.user.id).toBe(userId);

    // A second device sign-in of the same madtsuki account finds the same user.
    const again = await startDeviceSignIn(db, CLIENT);
    approveAs(sub, `ronin-${guestId}@${EMAIL_DOMAIN}`);
    expect((await pollDeviceSignIn(db, CLIENT, again.requestId, null, later())).status).toBe("approved");
    expect(await db.select({ id: accounts.id }).from(accounts).where(inArray(accounts.userId, [userId]))).toHaveLength(1);
  });

  it("refuses a madtsuki account whose email another user has", async () => {
    stubMadtsuki();
    const email = `taken-${randomUUID()}@${EMAIL_DOMAIN}`;
    await db.insert(users).values({ email, displayName: "Owner" });
    const start = await startDeviceSignIn(db, CLIENT);
    approveAs(`m-${randomUUID()}`, email);
    expect(await pollDeviceSignIn(db, CLIENT, start.requestId, null, later())).toEqual({ status: "error", error: "account_not_linked" });
  });
});
