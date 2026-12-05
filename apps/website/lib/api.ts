import { DatabaseNotConfiguredError } from "@kensai/db";
import { captureServerError } from "@/lib/monitoring/server";

export function jsonError(status: number, error: string): Response {
  return Response.json({ error }, { status });
}

export type JsonReadResult = { ok: true; body: unknown } | { ok: false };

/** Request bodies above this are refused unread. Every JSON body the game sends is far smaller. */
export const DEFAULT_MAX_JSON_BYTES = 64 * 1024;
/** A full run log (30 floors of rooms, medals and talent spends) stays well under this. */
export const RUN_LOG_MAX_JSON_BYTES = 2 * 1024 * 1024;

/** Reads the body as text, giving up as soon as it passes `maxBytes` (a client can lie about Content-Length). */
async function readTextWithin(request: Request, maxBytes: number): Promise<string | null> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) return null;
  if (request.body === null) return "";
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(bytes);
}

export async function readJson(request: Request, maxBytes: number = DEFAULT_MAX_JSON_BYTES): Promise<JsonReadResult> {
  try {
    const text = await readTextWithin(request, maxBytes);
    if (text === null) return { ok: false };
    const body: unknown = JSON.parse(text);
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
