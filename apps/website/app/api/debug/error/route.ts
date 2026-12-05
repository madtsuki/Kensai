import { handleRoute, jsonError } from "@/lib/api";

export const dynamic = "force-dynamic";

/**
 * Deliberate server errors for checking error monitoring end to end.
 * `?mode=handled` (default) goes through handleRoute (500 + capture);
 * `?mode=uncaught` escapes to Next's onRequestError. Disabled in production
 * unless ENABLE_DEBUG_ERRORS=1.
 */
export async function GET(request: Request) {
  // Production builds (Vercel production and previews, `next start`) refuse it unless asked for.
  if (process.env.NODE_ENV === "production" && process.env.ENABLE_DEBUG_ERRORS !== "1") {
    return jsonError(404, "Not found");
  }
  const mode = new URL(request.url).searchParams.get("mode");
  if (mode === "uncaught") {
    throw new Error("Deliberate uncaught API error (debug route)");
  }
  return handleRoute(async () => {
    throw new Error("Deliberate API error (debug route)");
  });
}
