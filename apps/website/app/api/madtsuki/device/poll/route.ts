import { z } from "zod";
import { getDb } from "@kensai/db";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { MadtsukiError, madtsukiClient } from "@/lib/madtsukiDevice";
import { pollDeviceSignIn } from "@/lib/madtsukiDeviceRequests";
import { currentUser } from "@/lib/profiles";
import { clientIp, RATE_LIMITS, rateLimited } from "@/lib/rateLimit";

const pollSchema = z.object({ requestId: z.uuid() });

/**
 * One poll of a madtsuki device sign-in: `{ status: "pending" | "denied" | "expired" }`,
 * `{ status: "slow_down", interval }`, `{ status: "approved", token }` (a Kensai session token,
 * the game's bearer token from now on) or `{ status: "error", error }`. A guest's bearer token
 * sent along moves that guest's progress to the account, as the redirect sign-in does.
 */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const client = madtsukiClient();
    if (client === null) return jsonError(503, "madtsuki sign-in is not configured");
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = pollSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid body: requestId (uuid)");

    const db = getDb();
    const limited = await rateLimited(db, `madtsuki-device-poll:${clientIp(request)}`, RATE_LIMITS.madtsukiDevicePoll);
    if (limited !== null) return limited;
    try {
      return Response.json(await pollDeviceSignIn(db, client, parsed.data.requestId, await currentUser()));
    } catch (error) {
      if (!(error instanceof MadtsukiError)) throw error;
      console.error("madtsuki device sign-in failed:", error.message);
      return jsonError(502, "madtsuki sign-in failed. Try again.");
    }
  });
}
