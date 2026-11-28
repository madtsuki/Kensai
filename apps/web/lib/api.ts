import { DatabaseNotConfiguredError } from "@kensai/db";
import { captureServerError } from "@/lib/monitoring/server";

export function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export type JsonReadResult = { ok: true; body: unknown } | { ok: false };

export async function readJson(request: Request): Promise<JsonReadResult> {
  try {
    const body: unknown = await request.json();
    return { ok: true, body };
  } catch {
    return { ok: false };
  }
}

/** Wraps a route handler so a missing database returns 503 instead of crashing. */
export async function handleRoute(handler: () => Promise<Response>): Promise<Response> {
  try {
    return await handler();
  } catch (error) {
    if (error instanceof DatabaseNotConfiguredError) {
      return jsonError(503, "Database not configured");
    }
    console.error(error);
    captureServerError(error);
    return jsonError(500, "Internal server error");
  }
}
