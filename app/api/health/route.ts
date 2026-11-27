import { getDb, isDatabaseConfigured } from "@/lib/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  if (!isDatabaseConfigured()) {
    return Response.json({ ok: false, db: "not-configured" }, { status: 503 });
  }
  try {
    await getDb().execute(sql`SELECT 1`);
    return Response.json({ ok: true, db: "connected" }, { status: 200 });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json({ ok: false, db: "error" }, { status: 500 });
  }
}
