import { getDb } from "@kensai/db";
import { handleRoute } from "@/lib/api";
import { loadCodex } from "@/lib/mythics";

/**
 * Public: every Mythic's supply and holders, and the latest finds (granted
 * copies). Names follow the leaderboard rules (lib/mythics.ts `loadCodex`).
 * The same for every viewer, so the CDN caches it briefly: a burst of visits
 * costs one query, and a new find shows within a minute.
 */
const CODEX_CACHE_CONTROL = "public, s-maxage=30, stale-while-revalidate=60";

export async function GET() {
  return handleRoute(async () =>
    Response.json(await loadCodex(getDb()), { headers: { "Cache-Control": CODEX_CACHE_CONTROL } })
  );
}
