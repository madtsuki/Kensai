import { db } from "@/lib/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`SELECT 1`);
    return Response.json({ ok: true, db: "connected" }, { status: 200 });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json(
      { ok: false, db: "error", error: String(error) },
      { status: 500 }
    );
  }
}
