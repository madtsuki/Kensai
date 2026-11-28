import { getDb, isDatabaseConfigured } from "@kensai/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

/** Deploy metadata so each environment can be checked at a glance. */
function deployInfo() {
  return {
    environment: process.env.VERCEL_ENV ?? "local",
    commit: process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
  };
}

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({ ok: false, db: "not-configured", ...deployInfo() }, { status: 503 });
  }
  try {
    await getDb().execute(sql`SELECT 1`);
    return Response.json({ ok: true, db: "connected", ...deployInfo() }, { status: 200 });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ ok: false, db: "error", ...deployInfo() }, { status: 500 });
  }
}
