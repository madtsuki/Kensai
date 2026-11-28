import { getDb } from "@kensai/db";
import { events } from "@kensai/db/schema";
import { handleRoute, jsonError, readJson } from "@/lib/api";
import { currentUser } from "@/lib/profiles";
import { clientIp, rateLimited } from "@/lib/rateLimit";
import { analyticsBatchSchema } from "@kensai/game/shared/analytics";
import { maybePruneExpiredData } from "@/lib/retention";

const EVENTS_RATE = { capacity: 30, refillPerSecond: 30 / 60 } as const;

/** Batched analytics events from the game. Anonymous visitors are allowed. */
export async function POST(request: Request) {
  return handleRoute(async () => {
    const json = await readJson(request);
    if (!json.ok) return jsonError(400, "Invalid JSON");
    const parsed = analyticsBatchSchema.safeParse(json.body);
    if (!parsed.success) return jsonError(400, "Invalid events batch");

    const db = getDb();
    const user = await currentUser();
    const limited = await rateLimited(db, `events:${user?.id ?? clientIp(request)}`, EVENTS_RATE);
    if (limited !== null) return limited;

    if (parsed.data.events.length > 0) {
      await db.insert(events).values(
        parsed.data.events.map((event) => ({
          userId: user?.id ?? null,
          name: event.name,
          props: event.props,
          platform: parsed.data.platform,
        }))
      );
    }
    await maybePruneExpiredData(db);
    return Response.json({ ok: true, accepted: parsed.data.events.length });
  });
}
