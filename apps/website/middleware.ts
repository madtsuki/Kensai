import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";
import { allowedOriginsFromEnv, corsHeaders } from "@/lib/cors";

// Game-shell pages (/game, /profile, ...) are open: visitors get a guest session on the client.
// These APIs need a session (account or guest). This is only a fast first
// check on the cookie or bearer token; routes verify the session themselves.
const PROTECTED_ROUTES = [
  /^\/api\/runs(\/.*)?$/,
  /^\/api\/profile(\/.*)?$/,
  /^\/api\/settings(\/.*)?$/,
  /^\/api\/account(\/.*)?$/,
];

function hasSessionCredential(request: NextRequest): boolean {
  if (getSessionCookie(request) !== null) return true;
  return /^Bearer\s+\S+/i.test(request.headers.get("authorization") ?? "");
}

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isApi = pathname.startsWith("/api/");
  const cors = isApi ? corsHeaders(request.headers.get("origin"), allowedOriginsFromEnv()) : null;

  if (isApi && request.method === "OPTIONS" && cors !== null) {
    return new NextResponse(null, { status: 204, headers: cors });
  }

  const response =
    PROTECTED_ROUTES.some((pattern) => pattern.test(pathname)) && !hasSessionCredential(request)
      ? NextResponse.json({ error: "Unauthorized" }, { status: 401 })
      : NextResponse.next();
  if (cors !== null) {
    for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
  }
  return response;
}

export const config = {
  matcher: ["/api/:path*"],
};
