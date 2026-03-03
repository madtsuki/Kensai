import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    if (!sql) {
      return Response.json(
        { ok: true, db: "not configured" },
        { status: 200 }
      );
    }

    await sql`SELECT 1`;
    return Response.json({ ok: true, db: "connected" }, { status: 200 });
  } catch (error) {
    console.error("Health check failed:", error);
    return Response.json(
      { ok: false, db: "error", error: String(error) },
      { status: 500 }
    );
  }
}
