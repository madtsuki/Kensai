/**
 * Cross-origin access for portal builds (CrazyGames iframe or standalone
 * upload). Those clients authenticate with a bearer token, never cookies, so
 * responses don't allow credentials. Edge-safe: used by middleware.ts.
 */

/** Response header carrying a new bearer token (Better Auth bearer plugin). */
export const AUTH_TOKEN_HEADER = "set-auth-token";

/**
 * Parses CORS_ALLOWED_ORIGINS: a comma-separated list of origins, where a
 * leading "*." in the host matches any subdomain, e.g. "https://*.crazygames.com".
 */
export function parseAllowedOrigins(value: string | undefined): readonly string[] {
  return (value ?? "")
    .split(",")
    .map((entry) => entry.trim().replace(/\/+$/, "").toLowerCase())
    .filter((entry) => entry.length > 0);
}

function originParts(origin: string): { protocol: string; host: string } | null {
  try {
    const url = new URL(origin);
    return { protocol: url.protocol, host: url.host.toLowerCase() };
  } catch {
    return null;
  }
}

export function isOriginAllowed(origin: string | null, allowed: readonly string[]): boolean {
  if (!origin) return false;
  const actual = originParts(origin);
  if (actual === null) return false;
  return allowed.some((pattern) => {
    const wildcard = pattern.match(/^([a-z]+:)\/\/\*\.(.+)$/);
    if (wildcard) {
      const [, protocol, suffix] = wildcard;
      return actual.protocol === protocol && actual.host.endsWith(`.${suffix}`);
    }
    const expected = originParts(pattern);
    return expected !== null && expected.protocol === actual.protocol && expected.host === actual.host;
  });
}

export function allowedOriginsFromEnv(): readonly string[] {
  return parseAllowedOrigins(process.env.CORS_ALLOWED_ORIGINS);
}

/** CORS headers for an allowed origin, or null when the origin isn't allowed. */
export function corsHeaders(origin: string | null, allowed: readonly string[]): Record<string, string> | null {
  if (origin === null || !isOriginAllowed(origin, allowed)) return null;
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Expose-Headers": AUTH_TOKEN_HEADER,
    "Access-Control-Max-Age": "600",
    Vary: "Origin",
  };
}
