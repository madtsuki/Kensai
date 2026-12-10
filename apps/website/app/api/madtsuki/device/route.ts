import { getDb } from "@kensai/db";
import { handleRoute, jsonError } from "@/lib/api";
import { MadtsukiError, madtsukiClient } from "@/lib/madtsukiDevice";
import { startDeviceSignIn } from "@/lib/madtsukiDeviceRequests";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

/**
 * Starts a madtsuki device sign-in for builds hosted elsewhere (lib/madtsukiDevice.ts) →
 * `{ requestId, userCode, verificationUri, verificationUriComplete, interval, expiresIn }`.
 * No session needed. The game shows the code, opens `verificationUriComplete` and polls
 * POST /api/madtsuki/device/poll with the `requestId`.
 */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const client = madtsukiClient();
    if (client === null) return jsonError(503, "madtsuki sign-in is not configured");
    const db = getDb();
    const limited = await rateLimited(db, `madtsuki-device:${clientIp(request)}`, RATE_LIMITS.madtsukiDeviceStart);
    if (limited !== null) return limited;
    try {
      return Response.json(await startDeviceSignIn(db, client));
    } catch (error) {
      if (!(error instanceof MadtsukiError)) throw error;
      console.error("madtsuki device sign-in could not start:", error.message);
      return jsonError(502, "madtsuki is not reachable right now. Try again later.");
    }
  });
}
