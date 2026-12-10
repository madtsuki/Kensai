import { and, eq, gt, lte, sql } from "drizzle-orm";
import type { Database } from "@kensai/db";
import { madtsukiDeviceRequests } from "@kensai/db/schema";
import { getAuth } from "@/lib/auth";
import { transferGuestData } from "@/lib/guestTransfer";
import {
  AccountEmailTakenError,
  completeDeviceSignIn,
  MadtsukiError,
  pollDeviceToken,
  requestDeviceCode,
  SLOW_DOWN_STEP_SECONDS,
  verifyIdentity,
  type MadtsukiClient,
} from "@/lib/madtsukiDevice";
import type { SessionUser } from "@/lib/profiles";

/**
 * Server side of the device sign-in routes (app/api/madtsuki/device): the device code is stored in
 * `madtsuki_device_requests` and the game polls with the row id. Response shapes match Blockbro's,
 * so every madtsuki game's client works the same way.
 */

export interface DeviceSignInStart {
  readonly requestId: string;
  readonly userCode: string;
  readonly verificationUri: string;
  readonly verificationUriComplete: string;
  /** Seconds between polls. */
  readonly interval: number;
  /** Seconds until the code expires. */
  readonly expiresIn: number;
}

export type DeviceSignInPoll =
  | { readonly status: "pending" }
  | { readonly status: "slow_down"; readonly interval: number }
  | { readonly status: "denied" }
  | { readonly status: "expired" }
  /** `token` is a Kensai session token, used as the bearer token from now on. */
  | { readonly status: "approved"; readonly token: string }
  | { readonly status: "error"; readonly error: "account_not_linked" | "email_not_found" };

/** Starts a device sign-in at madtsuki and stores its device code; old requests are pruned on the way. */
export async function startDeviceSignIn(db: Database, client: MadtsukiClient, now: Date = new Date()): Promise<DeviceSignInStart> {
  await db.delete(madtsukiDeviceRequests).where(lte(madtsukiDeviceRequests.expiresAt, now));
  const code = await requestDeviceCode(client);
  const [row] = await db
    .insert(madtsukiDeviceRequests)
    .values({
      deviceCode: code.deviceCode,
      intervalSeconds: code.intervalSeconds,
      nextPollAt: new Date(now.getTime() + code.intervalSeconds * 1000),
      expiresAt: new Date(now.getTime() + code.expiresInSeconds * 1000),
    })
    .returning({ id: madtsukiDeviceRequests.id });
  if (row === undefined) throw new Error("madtsuki device request insert returned no row");
  return {
    requestId: row.id,
    userCode: code.userCode,
    verificationUri: code.verificationUri,
    verificationUriComplete: code.verificationUriComplete,
    interval: code.intervalSeconds,
    expiresIn: code.expiresInSeconds,
  };
}

/**
 * Takes the request's poll slot: only one poll per interval reaches madtsuki, even when a client
 * polls too fast or twice at once. Null when the request is gone or expired.
 */
async function claimPoll(db: Database, requestId: string, now: Date) {
  const [claimed] = await db
    .update(madtsukiDeviceRequests)
    .set({ nextPollAt: sql`${now.toISOString()}::timestamptz + make_interval(secs => ${madtsukiDeviceRequests.intervalSeconds})` })
    .where(and(eq(madtsukiDeviceRequests.id, requestId), lte(madtsukiDeviceRequests.nextPollAt, now), gt(madtsukiDeviceRequests.expiresAt, now)))
    .returning({ deviceCode: madtsukiDeviceRequests.deviceCode, intervalSeconds: madtsukiDeviceRequests.intervalSeconds });
  if (claimed !== undefined) return { kind: "claimed" as const, ...claimed };
  const [row] = await db
    .select({ intervalSeconds: madtsukiDeviceRequests.intervalSeconds, expiresAt: madtsukiDeviceRequests.expiresAt })
    .from(madtsukiDeviceRequests)
    .where(eq(madtsukiDeviceRequests.id, requestId))
    .limit(1);
  if (row === undefined || row.expiresAt <= now) return { kind: "gone" as const };
  return { kind: "too-soon" as const, intervalSeconds: row.intervalSeconds };
}

async function forget(db: Database, requestId: string): Promise<void> {
  await db.delete(madtsukiDeviceRequests).where(eq(madtsukiDeviceRequests.id, requestId));
}

/**
 * One poll from the game. On approval the madtsuki ID token is checked, the Kensai user found
 * or created through its `accounts` row, a signed-in guest's progress moved over, and a session
 * opened. The request is single use: it is deleted once madtsuki answers for good.
 */
export async function pollDeviceSignIn(
  db: Database,
  client: MadtsukiClient,
  requestId: string,
  viewer: SessionUser | null,
  now: Date = new Date()
): Promise<DeviceSignInPoll> {
  const claim = await claimPoll(db, requestId, now);
  if (claim.kind === "gone") {
    await forget(db, requestId);
    return { status: "expired" };
  }
  if (claim.kind === "too-soon") return { status: "slow_down", interval: claim.intervalSeconds };

  const result = await pollDeviceToken(client, claim.deviceCode);
  switch (result.kind) {
    case "pending":
      return { status: "pending" };
    case "slow_down": {
      const interval = claim.intervalSeconds + SLOW_DOWN_STEP_SECONDS;
      await db
        .update(madtsukiDeviceRequests)
        .set({ intervalSeconds: interval, nextPollAt: new Date(now.getTime() + interval * 1000) })
        .where(eq(madtsukiDeviceRequests.id, requestId));
      return { status: "slow_down", interval };
    }
    case "denied":
      await forget(db, requestId);
      return { status: "denied" };
    case "expired":
      await forget(db, requestId);
      return { status: "expired" };
    case "approved":
      break;
    default: {
      const exhaustiveCheck: never = result;
      throw new Error(`Unhandled device poll: ${JSON.stringify(exhaustiveCheck)}`);
    }
  }

  // madtsuki answered for good: the device code is spent whatever happens next.
  await forget(db, requestId);
  const { tokens } = result;
  const store = (await getAuth().$context).internalAdapter;
  try {
    const identity = await verifyIdentity(client, tokens);
    const { token } = await completeDeviceSignIn({
      store,
      identity,
      tokens,
      guest: viewer !== null && viewer.isGuest ? { id: viewer.id } : null,
      transferGuest: (guestId, userId) => transferGuestData(db, guestId, userId),
    });
    return { status: "approved", token };
  } catch (error) {
    if (error instanceof AccountEmailTakenError) return { status: "error", error: "account_not_linked" };
    if (error instanceof MadtsukiError && error.code === "email_not_found") return { status: "error", error: "email_not_found" };
    throw error;
  }
}
