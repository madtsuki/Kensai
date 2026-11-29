import { getDb } from "@kensai/db";
import { handleRoute } from "@/lib/api";
import { loadCodex } from "@/lib/mythics";

/**
 * Public: every Mythic's supply and holders, and the latest finds (granted
 * copies). Names follow the leaderboard rules (lib/mythics.ts `loadCodex`).
 */
export async function GET() {
  return handleRoute(async () => Response.json(await loadCodex(getDb())));
}
